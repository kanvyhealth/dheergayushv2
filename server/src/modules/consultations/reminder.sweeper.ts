import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PinoLogger } from 'nestjs-pino';

import { NotificationsService } from '../notifications/notifications.service';
import { Consultation } from './consultation.schema';

/** How often to look. A reminder that is a minute late is still a reminder. */
const SWEEP_INTERVAL_MS = 60_000;

/**
 * The two reminder windows, and how wide each one's net is.
 *
 * The window has to be at least as wide as the sweep interval or a consultation can
 * slip between two ticks and never be reminded. It is deliberately wider than that —
 * a slow tick, a restart, a GC pause — and being wide is free, because
 * **`dedupeKey` makes a second send impossible** rather than merely unlikely.
 */
const WINDOWS = [
  { key: '24h', leadMs: 24 * 60 * 60 * 1000, widthMs: 10 * 60 * 1000 },
  { key: '1h', leadMs: 60 * 60 * 1000, widthMs: 10 * 60 * 1000 },
] as const;

/**
 * Appointment reminders, 24 hours and 1 hour before a scheduled consultation (task 6).
 *
 * **Idempotent, and the idempotency is a unique index rather than a check.** Every send
 * carries `reminder:{consultationId}:{window}` as its `dedupeKey`, which is uniquely
 * indexed where present — so a job that runs twice, two API instances sweeping at once,
 * or a restart mid-run all collide at the database and send once. An application-level
 * "have I sent this?" is the version two processes can both answer "no" to in the same
 * millisecond, and a patient getting the same reminder four times is the kind of thing
 * that makes people turn notifications off entirely.
 *
 * A sweeper rather than a scheduled job per consultation, for the same reason as the
 * ring timeout: a timer lives in one process's memory and dies with a deploy.
 *
 * It lives in `ConsultationsModule` rather than `NotificationsModule` because a
 * reminder is a *consultation* concern — notifications are only how it travels — and
 * because the other direction is a module cycle: consultations already import
 * notifications for the ring.
 */
@Injectable()
export class ReminderSweeper implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;

  constructor(
    @InjectModel(Consultation.name)
    private readonly consultations: Model<Consultation>,
    private readonly notifications: NotificationsService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ReminderSweeper.name);
  }

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.sweep().catch((error: unknown) => {
        // A failed sweep must not kill the interval, or reminders stop silently.
        this.logger.error({ err: error }, 'reminder sweep failed');
      });
    }, SWEEP_INTERVAL_MS);

    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /**
   * Sends what is due. Returns how many were actually sent, not how many were due —
   * a re-run of the same minute returns 0, which is the property under test.
   */
  async sweep(now = new Date()): Promise<number> {
    let sent = 0;

    for (const window of WINDOWS) {
      const target = now.getTime() + window.leadMs;

      const due = await this.consultations.find({
        // Only a consultation somebody actually booked for a time. On-demand
        // consultations have `scheduledAt: null` and there is nothing to remind about.
        scheduledAt: {
          $gte: new Date(target - window.widthMs / 2),
          $lte: new Date(target + window.widthMs / 2),
        },
        // Not one that has already happened, been cancelled, or been refunded.
        status: { $in: ['created', 'awaiting_payment', 'ringing', 'accepted'] },
      });

      for (const consultation of due) {
        const result = await this.notifications.notify(
          consultation.patientId,
          'appointment_reminder',
          {
            consultationId: consultation._id.toString(),
            doctorName: consultation.snapshot.doctorName,
            window: window.key,
          },
          // The whole guarantee, in one string.
          { dedupeKey: `reminder:${consultation._id.toString()}:${window.key}` },
        );

        if (!result.duplicate && result.notificationId) sent += 1;
      }
    }

    if (sent > 0) this.logger.info({ sent }, 'appointment reminders sent');
    return sent;
  }
}
