import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { PinoLogger } from 'nestjs-pino';
import { SERVER_EVENTS, SHARED_CONSTANTS } from '@dheergayush/contracts';
import type { DoctorPresence as DoctorPresenceDto, PresenceStatus } from '@dheergayush/contracts';

import { RealtimeService } from '../realtime/realtime.service';
import { DoctorAvailability } from './doctor-availability.schema';
import { DoctorPresence } from './doctor-presence.schema';
import { DoctorProfile } from './doctor-profile.schema';
import { DEFAULT_TIMEZONE, isWithinSchedule } from './availability';
import { resolvePresence } from './presence.resolver';

/**
 * Doctor presence: heartbeats in, effective status out, and a sweeper that catches the
 * sockets that die without saying goodbye.
 *
 * The effective status is computed on every read by `resolvePresence` and is never
 * stored. `doctorPresence.status` is the last value broadcast, kept so the sweeper can
 * tell whether anything actually changed — emitting `presence:update` fifteen times a
 * minute per doctor with the same value would drown the namespace.
 *
 * **The heartbeat lives in Mongo, not in a Redis key with a TTL.** The data model
 * sketches `presence:doctor:{id}` with a 45s TTL, and that is a fine way to answer "is
 * this doctor live" — but it cannot answer the question the sweeper actually asks,
 * which is "*which* doctors just went stale, so I can tell their watchers". An expired
 * Redis key is gone, not enumerable; keyspace notifications are opt-in, at-most-once,
 * and lost entirely while no subscriber is connected — which is exactly the window
 * after an API restart. A `lastHeartbeatAt` index is one query. Redis still carries the
 * Socket.io adapter backplane, which is what makes multi-instance broadcast work.
 */
@Injectable()
export class PresenceService implements OnModuleInit, OnModuleDestroy {
  private sweeper: NodeJS.Timeout | null = null;

  constructor(
    @InjectModel(DoctorPresence.name)
    private readonly presences: Model<DoctorPresence>,
    @InjectModel(DoctorAvailability.name)
    private readonly availability: Model<DoctorAvailability>,
    @InjectModel(DoctorProfile.name)
    private readonly profiles: Model<DoctorProfile>,
    private readonly realtime: RealtimeService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PresenceService.name);
  }

  onModuleInit(): void {
    // Plain `setInterval` rather than @nestjs/schedule: this is one job, and a cron
    // library would be a dependency added to express "every 15 seconds".
    this.sweeper = setInterval(() => {
      void this.sweep().catch((error: unknown) => {
        // A failed sweep must not kill the interval, or presence silently freezes
        // for every doctor until the next deploy.
        this.logger.error({ err: error }, 'presence sweep failed');
      });
    }, SHARED_CONSTANTS.HEARTBEAT_INTERVAL_MS);

    // Node keeps the process alive for a pending timer; a background sweep is not a
    // reason to refuse to shut down.
    this.sweeper.unref();
  }

  onModuleDestroy(): void {
    if (this.sweeper) clearInterval(this.sweeper);
    this.sweeper = null;
  }

  // ------------------------------------------------------------------ reads --

  /**
   * Effective status for many doctors at once.
   *
   * A `Map`, and one query per collection rather than per doctor: this runs on the
   * public doctor list, which is the most-hit page on the site and the one that has to
   * be server-rendered fast enough to be indexable.
   */
  async statusesFor(doctorIds: Types.ObjectId[]): Promise<Map<string, PresenceStatus>> {
    const result = new Map<string, PresenceStatus>();
    if (doctorIds.length === 0) return result;

    const [presences, schedules, profiles] = await Promise.all([
      this.presences.find({ doctorId: { $in: doctorIds } }).lean(),
      this.availability.find({ doctorId: { $in: doctorIds } }).lean(),
      this.profiles.find({ _id: { $in: doctorIds } }, { isAcceptingPatients: 1 }).lean(),
    ]);

    const presenceBy = new Map(presences.map((row) => [row.doctorId.toString(), row]));
    const scheduleBy = new Map(schedules.map((row) => [row.doctorId.toString(), row]));
    const acceptingBy = new Map(
      profiles.map((row) => [row._id.toString(), row.isAcceptingPatients !== false]),
    );

    const now = new Date();

    for (const doctorId of doctorIds) {
      const key = doctorId.toString();
      const presence = presenceBy.get(key);
      const schedule = scheduleBy.get(key);

      result.set(
        key,
        resolvePresence({
          manualOverride: presence?.manualOverride ?? null,
          lastHeartbeatAt: presence?.lastHeartbeatAt ?? null,
          withinSchedule: schedule
            ? isWithinSchedule(
                {
                  timezone: schedule.timezone || DEFAULT_TIMEZONE,
                  weekly: schedule.weekly,
                  overrides: schedule.overrides,
                },
                now,
              )
            : false,
          isAcceptingPatients: acceptingBy.get(key) ?? true,
          now,
        }),
      );
    }

    return result;
  }

  async statusFor(doctorId: Types.ObjectId): Promise<PresenceStatus> {
    return (await this.statusesFor([doctorId])).get(doctorId.toString()) ?? 'offline';
  }

  async presenceFor(doctorId: Types.ObjectId): Promise<DoctorPresenceDto> {
    const record = await this.presences.findOne({ doctorId }).lean();

    return {
      doctorId: doctorId.toString(),
      status: await this.statusFor(doctorId),
      ...(record?.manualOverride ? { manualOverride: record.manualOverride } : {}),
      lastHeartbeatAt: record?.lastHeartbeatAt?.toISOString() ?? null,
    };
  }

  // ----------------------------------------------------------------- writes --

  /**
   * One heartbeat from one of the doctor's sockets.
   *
   * This is the single client→server socket event that writes anything, and the
   * exception is deliberate (CLAUDE.md rule 3): it records *liveness of the connection*,
   * which only the connection can know, and it changes no domain state. Everything the
   * patient or the doctor can decide — accepting a consultation, going busy — is a REST
   * call. `PUT /v1/doctors/me/presence` is the REST equivalent for the manual half.
   */
  async heartbeat(doctorId: Types.ObjectId, socketId: string): Promise<void> {
    await this.presences.updateOne(
      { doctorId },
      {
        $set: { lastHeartbeatAt: new Date() },
        $addToSet: { activeSocketIds: socketId },
        $setOnInsert: { manualOverride: null, status: 'offline' },
      },
      { upsert: true },
    );

    await this.publishIfChanged(doctorId);
  }

  /**
   * A socket closed.
   *
   * Only the last one going away ends presence: a doctor with the dashboard on a laptop
   * and the app on a phone has two, and closing one must not mark them offline.
   * `lastHeartbeatAt` is cleared rather than left to age out, so a clean disconnect
   * takes effect immediately instead of 45 seconds later.
   */
  async socketClosed(doctorId: Types.ObjectId, socketId: string): Promise<void> {
    const record = await this.presences.findOneAndUpdate(
      { doctorId },
      { $pull: { activeSocketIds: socketId } },
      { new: true },
    );

    if (record && record.activeSocketIds.length === 0) {
      record.lastHeartbeatAt = null;
      await record.save();
    }

    await this.publishIfChanged(doctorId);
  }

  /**
   * The doctor's manual override, from `PUT /v1/doctors/me/presence`.
   *
   * `'available'` as an override is not the same as clearing it: it means "I am here,
   * treat me as available", and it holds outside published hours. Clearing is
   * `manualOverride: null`, which hands the decision back to the schedule.
   */
  async setManualOverride(
    doctorId: Types.ObjectId,
    manualOverride: PresenceStatus | null,
  ): Promise<DoctorPresenceDto> {
    await this.presences.updateOne(
      { doctorId },
      { $set: { manualOverride }, $setOnInsert: { status: 'offline' } },
      { upsert: true },
    );

    await this.publishIfChanged(doctorId);
    return this.presenceFor(doctorId);
  }

  /**
   * Recomputes and broadcasts if the effective status moved.
   *
   * Called by anything that changes an *input* to `resolvePresence` without touching
   * the presence record itself — today that is the `isAcceptingPatients` toggle, and
   * from phase 5 it will be a consultation starting. Without it the change waits up
   * to fifteen seconds for the sweeper, which is long enough for a patient to ring a
   * doctor who has just closed their books.
   */
  async republish(doctorId: Types.ObjectId): Promise<void> {
    await this.publishIfChanged(doctorId);
  }

  // ---------------------------------------------------------------- sweeper --

  /**
   * Every 15 seconds: recompute, and broadcast anything that moved.
   *
   * This is what catches the connections that die without a `disconnect` — a laptop
   * lid closing, a train tunnel, a process killed with SIGKILL. Without it a doctor who
   * dropped off the network stays "available" until they come back, and patients pay to
   * ring an empty room.
   *
   * It also catches schedule boundaries, which no event announces: 13:00 arrives and a
   * doctor whose slot just ended has to stop being available without anything having
   * happened.
   *
   * Scoped to doctors who *might* have moved rather than the whole collection: a
   * doctor with no override, no heartbeat and a stored `offline` cannot change without
   * a heartbeat arriving, and a heartbeat publishes on its own.
   */
  async sweep(): Promise<number> {
    const candidates = await this.presences
      .find(
        { $or: [{ status: { $ne: 'offline' } }, { lastHeartbeatAt: { $ne: null } }, { manualOverride: { $ne: null } }] },
        { doctorId: 1, status: 1 },
      )
      .lean();

    if (candidates.length === 0) return 0;

    const statuses = await this.statusesFor(candidates.map((row) => row.doctorId));
    let changed = 0;

    for (const candidate of candidates) {
      const key = candidate.doctorId.toString();
      const effective = statuses.get(key) ?? 'offline';
      if (effective === candidate.status) continue;

      await this.presences.updateOne({ doctorId: candidate.doctorId }, { $set: { status: effective } });
      this.publish(key, effective);
      changed += 1;
    }

    if (changed > 0) this.logger.debug({ changed }, 'presence sweep broadcast');
    return changed;
  }

  // --------------------------------------------------------------- internal --

  /** Recomputes one doctor and emits only if the effective status moved. */
  private async publishIfChanged(doctorId: Types.ObjectId): Promise<void> {
    const effective = await this.statusFor(doctorId);

    const updated = await this.presences.findOneAndUpdate(
      { doctorId, status: { $ne: effective } },
      { $set: { status: effective } },
      { new: false },
    );

    // `findOneAndUpdate` matched nothing when the stored status already agreed, which
    // means nobody needs telling. Doing the comparison in the query rather than in
    // JavaScript also makes it atomic: two API instances handling heartbeats for the
    // same doctor emit once between them, not twice.
    if (updated) this.publish(doctorId.toString(), effective);
  }

  private publish(doctorId: string, status: PresenceStatus): void {
    // Namespace-wide, not room-scoped: the audience is every patient looking at the
    // doctor list, and they have not subscribed to anything. The payload carries no
    // PII — an id and a status.
    this.realtime.broadcast(SERVER_EVENTS.PRESENCE_UPDATE, { doctorId, status });
  }
}
