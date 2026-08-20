import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model } from 'mongoose';
import { PinoLogger } from 'nestjs-pino';

import { NotificationsService } from '../notifications/notifications.service';
import { DoseLog } from './dose-log.schema';
import { MedicineReminder } from './medicine-reminder.schema';
import { RemindersService } from './reminders.service';
import { assertReminderTransition, MISSABLE_DOSE_STATUSES } from './reminder.state-machine';

/**
 * How far ahead of the tick to reach.
 *
 * Half the sweep interval. A dose due at 09:00:20 goes out on the 09:00:00 tick rather
 * than the 09:01:00 one — thirty seconds early instead of forty late, and early is the
 * right side to err on for a medicine.
 */
const LOOKAHEAD_MS = 30_000;

/**
 * Past this, a dose is recorded but not announced.
 *
 * A deploy outage or a restored backup can leave a reminder hours overdue. Firing all of
 * them sends fourteen alerts in one second, which is how somebody turns notifications off
 * permanently. Anything this late is written as `missed` with no ping and logged at
 * `warn` — which is also the only symptom a `nextDueAt` advance bug would ever produce,
 * because the dedupe index swallows the retries silently.
 */
const MAX_LATENESS_MS = 2 * 60 * 60 * 1000;

/**
 * How long a dose stays `pending` before it counts as missed.
 *
 * Four hours: somebody who takes their 09:00 dose at 11:30 and taps then should not have
 * been marked missed at 09:15.
 */
const MISS_GRACE_MS = 4 * 60 * 60 * 1000;

/** A ceiling on one tick's work, so a backlog drains over several sweeps rather than blocking one. */
const BATCH = 500;

/**
 * The filter, as a value.
 *
 * Extracted so `reminder-sweep.int-spec.ts` can run **the real query** against real
 * documents rather than a paraphrase of it — the same reason `stuckCallFilter` exists.
 * The `$ne: null` is load-bearing twice over: it states the intent, and it documents that
 * a paused reminder is excluded by its null `nextDueAt` as well as by its status.
 */
export function dueReminderFilter(now: Date): FilterQuery<MedicineReminder> {
  return {
    status: 'active',
    nextDueAt: { $ne: null, $lte: new Date(now.getTime() + LOOKAHEAD_MS) },
  };
}

/**
 * Fires medicine reminders, and records the doses they were for.
 *
 * **A sweeper, not a timer per dose** — the same reasoning as the ring timeout and the
 * appointment reminder next door: a timer lives in one process's memory and dies with a
 * deploy, so a release during the evening would silently strand every dose due that
 * night. This reconstructs the work from the database on every tick, and a restart costs
 * at most one interval.
 *
 * **Running in every instance is harmless by design.** The guarantee is not that one
 * process sweeps; it is that the dose log's `dedupeKey` is uniquely indexed, so N
 * instances sweeping in the same millisecond produce exactly one dose and one
 * notification between them. An application-level "have I sent this?" is the version two
 * processes can both answer "no" to at the same instant.
 *
 * It lives in `MedicationModule` rather than `NotificationsModule` because a dose is a
 * *medication* concern and notifications are only how it travels — the same placement
 * rule `reminder.sweeper.ts` states, and the other direction would be a module cycle.
 */
@Injectable()
export class DoseSweeper implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private readonly intervalMs: number;

  constructor(
    @InjectModel(MedicineReminder.name)
    private readonly reminders: Model<MedicineReminder>,
    @InjectModel(DoseLog.name)
    private readonly doses: Model<DoseLog>,
    private readonly remindersService: RemindersService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(DoseSweeper.name);
    // Configurable so the e2e run does not spend seventy seconds waiting for a tick.
    this.intervalMs = this.config.get<number>('DOSE_SWEEP_INTERVAL_MS') ?? 60_000;
  }

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.sweep().catch((error: unknown) => {
        // A failed sweep must not kill the interval, or reminders stop silently.
        this.logger.error({ err: error }, 'dose sweep failed');
      });
    }, this.intervalMs);

    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /**
   * Sends what is due and closes out what has lapsed.
   *
   * Returns how many notifications were actually sent, not how many doses were due — a
   * second run over the same minute returns 0, which is the property under test.
   */
  async sweep(now = new Date()): Promise<number> {
    const sent = await this.fireDue(now);
    await this.markMissed(now);
    return sent;
  }

  private async fireDue(now: Date): Promise<number> {
    const due = await this.reminders.find(dueReminderFilter(now)).sort({ nextDueAt: 1 }).limit(BATCH);

    let sent = 0;

    for (const reminder of due) {
      const dueAt = reminder.nextDueAt;
      const localDate = reminder.nextDueLocalDate;
      const localTime = reminder.nextDueTime;

      // The three move together or not at all; a half-written cache is a bug elsewhere.
      if (!dueAt || !localDate || !localTime) {
        this.logger.warn({ reminderId: reminder._id.toString() }, 'reminder due with no cached slot');
        continue;
      }

      const lateBy = now.getTime() - dueAt.getTime();
      const tooLate = lateBy > MAX_LATENESS_MS;

      /*
        `dose:{reminderId}:{localDate}:{localTime}` — local, never the UTC instant. A DST
        shift or a timezone edit changes when a dose falls due without changing which dose
        it is, and keying on the instant would mint two keys for one dose.
      */
      const dedupeKey = `dose:${reminder._id.toString()}:${localDate}:${localTime}`;

      /*
        Step 1: write the dose.

        The insert's duplicate-key result **is** this sweeper's idempotency check — one
        guard, not two. Whoever loses the race skips the notify and still advances the
        cursor below, because advancing is idempotent.
      */
      let created = false;
      let doseId: string | null = null;
      try {
        const dose = await this.doses.create({
          reminderId: reminder._id,
          patientId: reminder.patientId,
          dueAt,
          localDate,
          localTime,
          timezone: reminder.timezone,
          status: tooLate ? 'missed' : 'pending',
          dedupeKey,
          medicineName: reminder.snapshot.medicineName,
        });
        created = true;
        doseId = dose._id.toString();
      } catch (error: unknown) {
        if ((error as { code?: number }).code !== 11000) throw error;
      }

      /*
        Step 2: advance the cursor, before announcing anything.

        Dying between 1 and 2 is recoverable — the next sweep collides on the key and
        re-advances. Dying between 2 and 3 leaves a dose the patient can see with no ping,
        which is strictly better than a ping pointing at a dose that does not exist.
      */
      const hasNext = this.remindersService.refreshNextDue(reminder, dueAt);
      if (!hasNext) {
        assertReminderTransition(reminder.status, 'completed');
        reminder.status = 'completed';
      }
      await reminder.save();

      if (!created) continue;

      if (tooLate) {
        this.logger.warn(
          { reminderId: reminder._id.toString(), lateByMs: lateBy },
          'dose recorded as missed without notifying — too far past due',
        );
        continue;
      }

      // Step 3. The same key again: belt and braces, and it still holds if the dose row
      // is removed by an erasure running at the same moment.
      const result = await this.notifications.notify(
        reminder.patientId,
        'medicine_reminder',
        {
          reminderId: reminder._id.toString(),
          ...(doseId ? { doseLogId: doseId } : {}),
          medicineName: reminder.snapshot.medicineName,
          slot: localTime,
        },
        { dedupeKey },
      );

      if (!result.duplicate && result.notificationId) sent += 1;
    }

    if (sent > 0) this.logger.info({ sent }, 'medicine reminders sent');
    return sent;
  }

  /**
   * Turns doses nobody acted on into `missed`.
   *
   * A bulk `updateMany` rather than a per-document `assertDoseTransition` — that would be
   * thousands of round trips. **The filter is the guard:** `pending` is the only status
   * from which `missed` is legal, which is asserted by a unit test against
   * `MISSABLE_DOSE_STATUSES` so the query and the table cannot drift apart.
   */
  private async markMissed(now: Date): Promise<void> {
    await this.doses.updateMany(
      {
        status: { $in: MISSABLE_DOSE_STATUSES },
        dueAt: { $lte: new Date(now.getTime() - MISS_GRACE_MS) },
      },
      { $set: { status: 'missed' } },
    );
  }
}
