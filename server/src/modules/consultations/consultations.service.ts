import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { ClientSession, Connection, Model, Types } from 'mongoose';
import { PinoLogger } from 'nestjs-pino';
import { SERVER_EVENTS, SHARED_CONSTANTS, roomId } from '@dheergayush/contracts';
import type {
  Consultation as ConsultationDto,
  ConsultationFailureReason,
  ConsultationStatus,
  CreateConsultationRequest,
  EligibilityResponse,
  FollowUpPlan as FollowUpPlanDto,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { AuditService } from '../audit/audit.module';
import { DoctorsService } from '../doctors/doctors.service';
import type { DoctorProfileDocument } from '../doctors/doctor-profile.schema';
import { RealtimeService } from '../realtime/realtime.service';
import { PushService } from '../notifications/push.service';
import { SettingsService } from '../settings/settings.module';
import { UsersService } from '../users/users.service';
import { RefundsService } from '../payments/refunds.service';
import { Consultation, type ConsultationDocument } from './consultation.schema';
import { FollowUpPlan, type FollowUpPlanDocument } from './follow-up-plan.schema';
import { assertTransition, isAlreadySatisfied, stuckCallFilter } from './consultation.state-machine';

export interface Actor {
  userId: Types.ObjectId;
  role: 'patient' | 'doctor' | 'admin';
  /** The doctor profile id, when the actor is a doctor. */
  doctorId?: Types.ObjectId;
}

/**
 * The consultation lifecycle.
 *
 * Every state change in the product goes through `transition()`, which asserts against
 * the table in `consultation.state-machine.ts` before touching anything. There is no
 * other write path to `status` in the codebase — that is the property the whole phase
 * exists to establish, and it is the one v1 did not have.
 *
 * Three things are transactional, and each is transactional because the alternative has
 * a name:
 *
 * 1. **Capture → ringing.** Marking the payment captured and moving the consultation is
 *    one transaction, so "paid but nothing happened" cannot exist. That is the exact v1
 *    bug the phase-5 e2e replays.
 * 2. **Free follow-up booking.** The plan's counter is decremented in the same
 *    transaction that creates the consultation, by a conditional update whose match
 *    count decides the winner. Two simultaneous bookings with one call left: one wins.
 * 3. **Completion → plan grant.** A plan that exists without its source consultation
 *    having completed would be three free calls nobody earned.
 */
@Injectable()
export class ConsultationsService {
  constructor(
    @InjectModel(Consultation.name)
    private readonly consultations: Model<Consultation>,
    @InjectModel(FollowUpPlan.name)
    private readonly plans: Model<FollowUpPlan>,
    @InjectConnection() private readonly connection: Connection,
    private readonly doctors: DoctorsService,
    private readonly users: UsersService,
    private readonly refunds: RefundsService,
    private readonly realtime: RealtimeService,
    private readonly push: PushService,
    private readonly audit: AuditService,
    // Global module. Read for one number — the commission rate stamped at completion.
    private readonly settings: SettingsService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ConsultationsService.name);
  }

  // -------------------------------------------------------------- eligibility --

  /**
   * Can this patient book this doctor for free, and what does it cost otherwise?
   *
   * The booking UI calls this before showing payment. The `fee` returned is the **live**
   * fee; the one that binds is the snapshot written at creation, so a fee change between
   * this call and the booking cannot surprise the patient in either direction.
   */
  async eligibility(patientId: Types.ObjectId, doctorId: string): Promise<EligibilityResponse> {
    const doctor = await this.requireDoctor(doctorId);
    const plan = await this.usablePlan(patientId, doctor._id);

    if (!plan) return { canBookFree: false, fee: doctor.consultationFee };

    return {
      canBookFree: true,
      planId: plan._id.toString(),
      remainingCalls: plan.totalFreeCalls - plan.usedFreeCalls,
      fee: doctor.consultationFee,
    };
  }

  /**
   * A plan that can actually be spent right now.
   *
   * The conditions are evaluated in the query, not against a cached `status` field: a
   * plan that expired thirty seconds ago has `status: 'active'` until a sweep says
   * otherwise, and spending it would be free care nobody granted.
   */
  private async usablePlan(
    patientId: Types.ObjectId,
    doctorId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<FollowUpPlanDocument | null> {
    const query = this.plans
      .findOne({
        patientId,
        doctorId,
        expiresAt: { $gt: new Date() },
        $expr: { $lt: ['$usedFreeCalls', '$totalFreeCalls'] },
      })
      .sort({ expiresAt: 1 });

    return session ? query.session(session) : query;
  }

  // ------------------------------------------------------------------ booking --

  /**
   * Creates a consultation.
   *
   * A free follow-up goes straight to `ringing` — there is nothing to pay for, so
   * waiting on a webhook that will never arrive would strand it. A paid one stops at
   * `awaiting_payment` and only a verified webhook moves it on (rule 4).
   */
  async create(
    patientId: Types.ObjectId,
    body: CreateConsultationRequest,
  ): Promise<ConsultationDto> {
    const doctor = await this.requireDoctor(body.doctorId);

    if (doctor.verification.status !== 'verified') {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'That practitioner is not available for consultations.',
        403,
      );
    }

    const doctorName = (await this.doctors.findProfileByUserId(doctor.userId))?.name ?? '';

    const created = await this.connection.transaction(async (session) => {
      let planId: Types.ObjectId | null = null;

      if (body.useFollowUpPlan) {
        planId = await this.consumeFreeCall(patientId, doctor._id, session);
      }

      const id = new Types.ObjectId();

      const [record] = await this.consultations.create(
        [
          {
            _id: id,
            patientId,
            doctorId: doctor._id,
            type: planId ? 'follow_up' : 'paid',
            // A free follow-up rings immediately; a paid one waits for the webhook.
            status: planId ? 'ringing' : 'awaiting_payment',
            roomId: roomId(id.toString()),
            followUpPlanId: planId,
            symptoms: body.symptoms,
            reportIds: (body.reportIds ?? []).map((value) => new Types.ObjectId(value)),
            scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : null,
            timestamps: planId ? { ringingAt: new Date() } : {},
            // Immutable, written once. A fee change next month must not rewrite what
            // this patient agreed to today.
            snapshot: {
              doctorName,
              doctorRegNo: doctor.registrationNumber,
              fee: planId ? 0 : doctor.consultationFee,
            },
          },
        ],
        { session },
      );

      return record as ConsultationDocument;
    });

    await this.audit.record({
      actorId: patientId,
      actorRole: 'patient',
      action: 'consultation.created',
      entityType: 'consultation',
      entityId: created._id,
      after: { status: created.status, type: created.type },
    });

    if (created.status === 'ringing') await this.announceRing(created);

    return toConsultationDto(created);
  }

  /**
   * Spends one free call, atomically.
   *
   * A conditional `updateOne` whose **match count** decides the winner. Two simultaneous
   * bookings with one call remaining both see `usedFreeCalls: 2, total: 3`; both issue
   * this update; Mongo applies them in some order and the second matches nothing,
   * because by then `usedFreeCalls` is 3 and the `$expr` no longer holds. The loser
   * throws and books a paid consultation instead.
   *
   * Reading the plan and then writing it back would let both callers read 2 and both
   * write 3 — the classic lost update, and the fourth failure mode CLAUDE.md names.
   */
  private async consumeFreeCall(
    patientId: Types.ObjectId,
    doctorId: Types.ObjectId,
    session: ClientSession,
  ): Promise<Types.ObjectId> {
    const plan = await this.usablePlan(patientId, doctorId, session);

    if (!plan) {
      throw new AppException(
        ErrorCode.PLAN_EXHAUSTED,
        'You have no free follow-up calls left with this practitioner.',
        409,
      );
    }

    const claimed = await this.plans
      .updateOne(
        {
          _id: plan._id,
          expiresAt: { $gt: new Date() },
          $expr: { $lt: ['$usedFreeCalls', '$totalFreeCalls'] },
        },
        { $inc: { usedFreeCalls: 1 } },
      )
      .session(session);

    if (claimed.matchedCount !== 1) {
      throw new AppException(
        ErrorCode.PLAN_EXHAUSTED,
        'That free follow-up was just used. Please book a paid consultation.',
        409,
      );
    }

    // The cached status, updated in the same transaction so a list never shows an
    // exhausted plan as active.
    await this.plans
      .updateOne(
        { _id: plan._id, $expr: { $gte: ['$usedFreeCalls', '$totalFreeCalls'] } },
        { $set: { status: 'exhausted' } },
      )
      .session(session);

    return plan._id;
  }

  // -------------------------------------------------------------- transitions --

  /**
   * The single write path to `status`.
   *
   * `expectedFrom` narrows the update to a status the caller believed it was in, so two
   * concurrent transitions cannot both succeed — the second matches nothing and is
   * re-read. Everything else in this file goes through here.
   */
  private async transition(
    consultation: ConsultationDocument,
    to: ConsultationStatus,
    patch: Record<string, unknown> = {},
    session?: ClientSession,
  ): Promise<ConsultationDocument> {
    const from = consultation.status;
    assertTransition(from, to);

    const query = this.consultations.findOneAndUpdate(
      { _id: consultation._id, status: from },
      { $set: { status: to, ...patch } },
      { new: true },
    );

    const updated = await (session ? query.session(session) : query);

    if (!updated) {
      // Somebody moved it between our read and our write. Re-read and report the
      // conflict against the state it is actually in, which is what a client needs.
      const current = await this.consultations.findById(consultation._id);
      throw new AppException(
        ErrorCode.INVALID_TRANSITION,
        `A consultation cannot move from ${current?.status ?? from} to ${to}.`,
        409,
        { from: current?.status ?? from, to },
      );
    }

    this.logger.info(
      { consultationId: updated._id.toString(), from, to },
      'consultation transition',
    );

    return updated;
  }

  /**
   * The webhook's half of the capture.
   *
   * Called **inside** the caller's transaction, alongside the payment update, so "paid
   * but nothing happened" cannot exist as a state. If this throws, the payment update
   * rolls back with it and Razorpay retries the whole delivery.
   */
  async markPaidAndRing(
    consultationId: Types.ObjectId,
    paymentId: Types.ObjectId,
    session: ClientSession,
  ): Promise<ConsultationDocument | null> {
    const consultation = await this.consultations.findById(consultationId).session(session);
    if (!consultation) return null;

    // A replayed webhook finds it already ringing. That is a success, not a conflict —
    // Razorpay retries until it gets a 2xx and duplicates are normal traffic.
    if (consultation.status !== 'awaiting_payment') return consultation;

    return this.transition(
      consultation,
      'ringing',
      { paymentId, 'timestamps.ringingAt': new Date() },
      session,
    );
  }

  async accept(consultationId: string, actor: Actor): Promise<ConsultationDto> {
    const consultation = await this.requireParty(consultationId, actor);

    // Idempotent (task 11): a retried tap returns the same consultation rather than a
    // 409 that makes the doctor think it failed.
    if (isAlreadySatisfied(consultation.status, 'accepted')) {
      return toConsultationDto(consultation);
    }

    const updated = await this.transition(consultation, 'accepted', {
      'timestamps.acceptedAt': new Date(),
    });

    await this.audit.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'consultation.accepted',
      entityType: 'consultation',
      entityId: updated._id,
      before: { status: consultation.status },
      after: { status: updated.status },
    });

    this.emit(updated, SERVER_EVENTS.CONSULTATION_ACCEPTED, {
      consultationId: updated._id.toString(),
    });

    return toConsultationDto(updated);
  }

  async reject(consultationId: string, actor: Actor, reason?: string): Promise<ConsultationDto> {
    const consultation = await this.requireParty(consultationId, actor);

    if (isAlreadySatisfied(consultation.status, 'rejected')) {
      return toConsultationDto(consultation);
    }

    const updated = await this.transition(consultation, 'rejected', {
      'timestamps.endedAt': new Date(),
    });

    await this.audit.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'consultation.rejected',
      entityType: 'consultation',
      entityId: updated._id,
      after: { status: updated.status, reason: reason ?? null },
    });

    this.emit(updated, SERVER_EVENTS.CONSULTATION_REJECTED, {
      consultationId: updated._id.toString(),
      ...(reason ? { reason } : {}),
    });

    await this.refundFor(updated, 'doctor_no_show', actor.userId);
    return toConsultationDto(await this.reload(updated._id));
  }

  async cancel(consultationId: string, actor: Actor, reason?: string): Promise<ConsultationDto> {
    const consultation = await this.requireParty(consultationId, actor);

    if (isAlreadySatisfied(consultation.status, 'cancelled')) {
      return toConsultationDto(consultation);
    }

    const updated = await this.transition(consultation, 'cancelled', {
      cancelledBy: actor.role === 'admin' ? 'system' : actor.role,
      'timestamps.endedAt': new Date(),
    });

    await this.audit.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'consultation.cancelled',
      entityType: 'consultation',
      entityId: updated._id,
      after: { status: updated.status, reason: reason ?? null },
    });

    this.emit(updated, SERVER_EVENTS.CONSULTATION_CANCELLED, {
      consultationId: updated._id.toString(),
      by: updated.cancelledBy ?? 'system',
    });

    await this.refundFor(updated, 'cancelled', actor.userId);
    return toConsultationDto(await this.reload(updated._id));
  }

  /**
   * Completes a consultation, stamps what it earned, and grants the follow-up plan.
   *
   * One transaction, and now three things rather than two. The settlement joins it for
   * the same reason the plan grant is already inside: a consultation that reached
   * `completed` without a settlement would earn nothing and nobody would ever notice,
   * because there is no second pass that goes looking for unstamped rows. Money that
   * silently fails to accrue is worse than money that fails loudly.
   */
  async complete(consultationId: string, actor: Actor): Promise<ConsultationDto> {
    const consultation = await this.requireParty(consultationId, actor);

    if (isAlreadySatisfied(consultation.status, 'completed')) {
      return toConsultationDto(consultation);
    }

    const endedAt = new Date();

    /*
      Read **before** the transaction opens, not inside it.

      `SettingsService.current()` caches for a minute and upserts on a cold row, and
      neither wants to happen inside a transaction that is also moving a consultation
      and granting a plan. The rate is a number; fetching it early and stamping the
      value is the same outcome with a shorter transaction.
    */
    const commissionBps = await this.commissionBpsFor(consultation);

    const updated = await this.connection.transaction(async (session) => {
      const done = await this.transition(
        consultation,
        'completed',
        {
          'timestamps.endedAt': endedAt,
          ...(commissionBps === null
            ? {}
            : { settlement: { commissionBps, settledAt: endedAt } }),
        },
        session,
      );

      await this.grantFollowUpPlan(done, endedAt, session);
      return done;
    });

    await this.audit.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'consultation.completed',
      entityType: 'consultation',
      entityId: updated._id,
      after: { status: updated.status },
    });

    this.emit(updated, SERVER_EVENTS.CONSULTATION_COMPLETED, {
      consultationId: updated._id.toString(),
    });

    return toConsultationDto(updated);
  }

  /**
   * The commission rate to stamp on a completing consultation, or `null` for one that
   * earns nothing.
   *
   * A free follow-up and a zero-fee consultation return `null` rather than a rate of
   * zero, and the distinction matters downstream: `settlement: null` is how the
   * earnings aggregation tells "this earns nothing" from "this earned nothing because
   * the platform took it all". The first is a free call the practitioner agreed to
   * give; the second would be a bug worth seeing.
   */
  private async commissionBpsFor(
    consultation: ConsultationDocument,
  ): Promise<number | null> {
    if (consultation.type !== 'paid') return null;
    if (consultation.snapshot.fee <= 0) return null;

    return (await this.settings.current()).platformCommissionBps;
  }

  /**
   * Grants three free calls, once per completed consultation.
   *
   * `sourceConsultationId` is uniquely indexed, so a retried completion cannot mint a
   * second plan — the same guard-by-index reasoning as refunds. A follow-up consultation
   * does not grant a further plan, or a patient could ride one paid call indefinitely.
   */
  private async grantFollowUpPlan(
    consultation: ConsultationDocument,
    endedAt: Date,
    session: ClientSession,
  ): Promise<void> {
    if (consultation.type !== 'paid') return;

    const expiresAt = new Date(
      endedAt.getTime() + SHARED_CONSTANTS.FOLLOW_UP_PLAN_DAYS * 86_400_000,
    );

    await this.plans.updateOne(
      { sourceConsultationId: consultation._id },
      {
        $setOnInsert: {
          patientId: consultation.patientId,
          doctorId: consultation.doctorId,
          sourceConsultationId: consultation._id,
          totalFreeCalls: SHARED_CONSTANTS.FOLLOW_UP_FREE_CALLS,
          usedFreeCalls: 0,
          expiresAt,
          status: 'active',
        },
      },
      { upsert: true, session },
    );
  }

  /**
   * A participant joined the call.
   *
   * This is what moves `accepted → in_call`, and it lives here rather than in the video
   * module because it is consultation state, not an Agora concern. Phase 6 mints the
   * RTC token on top of it; the transition and the participant stamps are phase 5's.
   *
   * Idempotent: the second participant to arrive finds it already `in_call` and only
   * stamps their own join time. Both parties call this, and the order they arrive in is
   * not something the server gets to choose.
   */
  async join(consultationId: string, actor: Actor): Promise<ConsultationDocument> {
    const consultation = await this.requireParty(consultationId, actor);

    if (!['accepted', 'in_call'].includes(consultation.status)) {
      throw new AppException(
        ErrorCode.INVALID_TRANSITION,
        'This consultation is not ready to join.',
        409,
        { from: consultation.status, to: 'in_call' },
      );
    }

    const now = new Date();
    const side = actor.role === 'doctor' ? 'doctorJoinedAt' : 'patientJoinedAt';

    /*
      A rejoin after a drop clears the departure and refreshes the heartbeat (task 10).

      Without clearing `...LeftAt`, a patient who reconnected would still read as gone,
      and the doctor's screen would keep saying "the patient's connection dropped" for
      the rest of a working call. `...JoinedAt` is *not* reset on a rejoin — it is when
      they first arrived, and the call sweeper and any future duration billing both
      depend on that meaning one thing.
    */
    const rejoin = {
      [`participants.${actor.role === 'doctor' ? 'doctorLeftAt' : 'patientLeftAt'}`]: null,
      [`participants.${actor.role === 'doctor' ? 'doctorLastSeenAt' : 'patientLastSeenAt'}`]:
        now,
    };

    if (consultation.status === 'accepted') {
      const updated = await this.transition(consultation, 'in_call', {
        'timestamps.joinedAt': now,
        [`participants.${side}`]: now,
        ...rejoin,
      });

      this.emit(updated, SERVER_EVENTS.CONSULTATION_PARTICIPANT_JOINED, {
        consultationId: updated._id.toString(),
        role: actor.role,
      });

      return updated;
    }

    // Already `in_call`. Stamp the first arrival only if this side has not arrived
    // before — a rejoin must not rewrite when the participant actually got here.
    const firstArrival = consultation.participants[side] ? {} : { [`participants.${side}`]: now };

    await this.consultations.updateOne(
      { _id: consultation._id },
      { $set: { ...firstArrival, ...rejoin } },
    );

    this.emit(consultation, SERVER_EVENTS.CONSULTATION_PARTICIPANT_JOINED, {
      consultationId: consultation._id.toString(),
      role: actor.role,
    });

    return this.reload(consultation._id);
  }

  /**
   * "I am still here" (task 9).
   *
   * Writes one timestamp and changes no status. That is deliberate and it is the same
   * rule as the doctor's presence heartbeat: a heartbeat reports liveness of a
   * connection, which is a fact only the connection knows, and it never decides
   * anything on its own. What *reads* it is the call sweeper, and what the sweeper does
   * with silence is bounded by `CALL_GRACE_MS`.
   *
   * Accepted in `accepted` as well as `in_call`, because a client that has fetched its
   * token and is negotiating with Agora is alive and has not joined yet.
   */
  async heartbeat(consultationId: string, actor: Actor): Promise<ConsultationDto> {
    const consultation = await this.requireParty(consultationId, actor);

    if (!['accepted', 'in_call'].includes(consultation.status)) {
      // Not an error worth a 409 — a heartbeat racing a `complete` is ordinary. The
      // caller polls `GET /consultations/{id}` anyway and will see the real state.
      return toConsultationDto(consultation);
    }

    const side = actor.role === 'doctor' ? 'doctorLastSeenAt' : 'patientLastSeenAt';

    await this.consultations.updateOne(
      { _id: consultation._id, status: consultation.status },
      { $set: { [`participants.${side}`]: new Date() } },
    );

    return toConsultationDto(await this.reload(consultation._id));
  }

  /**
   * A participant left (task 10, and the `consultation:participant_left` event).
   *
   * **This does not end the consultation.** A dropped network is not a completed call,
   * and neither is a patient who closed the wrong tab. All it does is stamp the
   * departure and tell the other side, so their UI can say "the doctor's connection
   * dropped" instead of freezing on a still frame. Ending is `complete`, which only a
   * doctor can do, or the sweeper after `CALL_GRACE_MS`.
   *
   * Rejoining is simply calling `join` again: it is idempotent in `in_call` and stamps
   * a fresh join time.
   */
  async leave(consultationId: string, actor: Actor): Promise<ConsultationDto> {
    const consultation = await this.requireParty(consultationId, actor);
    const side = actor.role === 'doctor' ? 'doctorLeftAt' : 'patientLeftAt';

    await this.consultations.updateOne(
      { _id: consultation._id },
      { $set: { [`participants.${side}`]: new Date() } },
    );

    this.emit(consultation, SERVER_EVENTS.CONSULTATION_PARTICIPANT_LEFT, {
      consultationId: consultation._id.toString(),
      role: actor.role,
    });

    return toConsultationDto(await this.reload(consultation._id));
  }

  /**
   * Force-ends the calls a doctor has left hanging (task 12).
   *
   * Called when a doctor goes offline. The outcome depends on whether the call actually
   * happened, and the difference is money:
   *
   *   - **Both sides joined** → `completed`. A consultation took place; the patient got
   *     what they paid for and the follow-up plan is granted, exactly as a normal end.
   *   - **Only one side ever joined** → `failed` / `no_peer`, which refunds. The patient
   *     paid and sat in an empty room.
   *
   * The alternative — completing everything — would quietly keep the fee for calls that
   * never connected, and the patient would have no route to dispute it because the
   * record would say the consultation happened.
   */
  async endActiveCalls(actor: Actor): Promise<number> {
    if (!actor.doctorId) return 0;

    const active = await this.consultations.find({
      doctorId: actor.doctorId,
      status: { $in: ['accepted', 'in_call'] },
    });

    let ended = 0;

    for (const consultation of active) {
      const bothJoined =
        Boolean(consultation.participants.patientJoinedAt) &&
        Boolean(consultation.participants.doctorJoinedAt);

      try {
        if (bothJoined && consultation.status === 'in_call') {
          await this.complete(consultation._id.toString(), actor);
        } else {
          await this.reportFailure(consultation._id.toString(), actor, 'no_peer');
        }
        ended += 1;
      } catch (error) {
        // Somebody moved it first. The state machine resolved the race; carry on with
        // the rest rather than abandoning the sweep half-done.
        this.logger.debug(
          { err: error, consultationId: consultation._id.toString() },
          'end-active-calls skipped one — it moved first',
        );
      }
    }

    if (ended > 0) {
      this.logger.info({ doctorId: actor.doctorId.toString(), ended }, 'force-ended active calls');
    }

    return ended;
  }

  /**
   * Closes calls both sides have been silent in for longer than `CALL_GRACE_MS`.
   *
   * The grace window is nine missed heartbeats, and it is generous on purpose: **a
   * twenty-second network drop must not end a consultation** (spec 6.1). Ending a real
   * call because a doctor walked past a lift would be indistinguishable, from the
   * outside, from Agora dropping it — and we would refund it as a video failure.
   *
   * Silence from **both** sides is the condition. One participant losing signal while
   * the other waits is the normal case for a rejoin, and the waiting one is evidence
   * the call is still wanted.
   */
  async sweepStuckCalls(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - SHARED_CONSTANTS.CALL_GRACE_MS);

    const stuck = await this.consultations.find(stuckCallFilter(cutoff));

    let ended = 0;

    for (const consultation of stuck) {
      try {
        // Not routed through `reportFailure`: that takes an `Actor`, and inventing a
        // user id for the sweeper would put a fictitious person in the audit log of a
        // refund. The sweeper is `actorRole: 'system'` with no actor, which is what
        // `sweepTimeouts` already does for the same reason.
        const updated = await this.transition(consultation, 'failed', {
          failureReason: 'network_lost',
          'timestamps.endedAt': new Date(),
        });

        await this.audit.record({
          action: 'consultation.failed',
          entityType: 'consultation',
          entityId: updated._id,
          after: { status: updated.status, failureReason: 'network_lost' },
        });

        /*
          No socket event here, and that is not an oversight. The contract declares no
          server→client event for `failed` — `participant_left` would name one side
          when both have gone, which is worse than silence. Both screens poll
          `GET /consultations/{id}` every `CONSULTATION_POLL_INTERVAL_MS`, which is the
          declared REST equivalent and the reason polling is mandatory rather than a
          nicety (spec P3).
        */
        await this.refundFor(updated, 'video_failure', null);
        ended += 1;
      } catch (error) {
        this.logger.debug(
          { err: error, consultationId: consultation._id.toString() },
          'stuck-call sweep skipped one — it moved first',
        );
      }
    }

    return ended;
  }

  async reportFailure(
    consultationId: string,
    actor: Actor,
    reason: ConsultationFailureReason,
  ): Promise<ConsultationDto> {
    const consultation = await this.requireParty(consultationId, actor);

    if (isAlreadySatisfied(consultation.status, 'failed')) {
      return toConsultationDto(consultation);
    }

    const updated = await this.transition(consultation, 'failed', {
      failureReason: reason,
      'timestamps.endedAt': new Date(),
    });

    await this.audit.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'consultation.failed',
      entityType: 'consultation',
      entityId: updated._id,
      after: { status: updated.status, failureReason: reason },
    });

    await this.refundFor(updated, 'video_failure', actor.userId);
    return toConsultationDto(await this.reload(updated._id));
  }

  // ---------------------------------------------------------------- the money --

  /**
   * Refunds a consultation that owes one, then moves it to `refunded`.
   *
   * **A free follow-up skips refund logic entirely** (task 15). Nothing was charged, so
   * there is nothing to return, and creating a zero-value refund row would put noise in
   * the collection that reconciliation has to explain away.
   */
  private async refundFor(
    consultation: ConsultationDocument,
    reason: 'video_failure' | 'doctor_no_show' | 'cancelled',
    initiatedBy: Types.ObjectId | null,
  ): Promise<void> {
    if (consultation.type === 'follow_up' || consultation.snapshot.fee === 0) return;
    if (!consultation.paymentId) return;

    const outcome = await this.refunds.issue({
      paymentId: consultation.paymentId,
      consultationId: consultation._id,
      amount: consultation.snapshot.fee,
      reason,
      initiatedBy,
    });

    // `refunded` is terminal, so this runs once even when the refund already existed —
    // `assertTransition` refuses a second attempt and the guard above catches it.
    const fresh = await this.reload(consultation._id);
    if (fresh.status === 'refunded') return;

    await this.transition(fresh, 'refunded', {
      refundId: new Types.ObjectId(outcome.refund.id),
    });
  }

  // ---------------------------------------------------------------- the timer --

  /**
   * Times out rings that outlived `CONSULTATION_TIMEOUT_MS`.
   *
   * A sweeper rather than a per-consultation timer: a timer lives in one process's
   * memory and is lost on a deploy, which is exactly when a ring is most likely to be
   * abandoned. The query is served by `{ status: 1, 'timestamps.ringingAt': 1 }`.
   */
  async sweepTimeouts(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - SHARED_CONSTANTS.CONSULTATION_TIMEOUT_MS);

    const stale = await this.consultations.find({
      status: 'ringing',
      'timestamps.ringingAt': { $lte: cutoff },
    });

    let timedOut = 0;

    for (const consultation of stale) {
      try {
        const updated = await this.transition(consultation, 'timeout', {
          'timestamps.endedAt': new Date(),
        });

        await this.audit.record({
          action: 'consultation.timeout',
          entityType: 'consultation',
          entityId: updated._id,
          after: { status: updated.status },
        });

        this.emit(updated, SERVER_EVENTS.CONSULTATION_TIMEOUT, {
          consultationId: updated._id.toString(),
        });

        await this.refundFor(updated, 'doctor_no_show', null);
        timedOut += 1;
      } catch (error) {
        // Somebody accepted it a moment ago. Not an error — a race the state machine
        // resolved correctly, and the doctor won.
        this.logger.debug(
          { err: error, consultationId: consultation._id.toString() },
          'timeout skipped — the consultation moved first',
        );
      }
    }

    return timedOut;
  }

  // ------------------------------------------------------------------- reads --

  /** The polling fallback every client uses on socket loss (task 12). */
  async get(consultationId: string, actor: Actor): Promise<ConsultationDto> {
    return toConsultationDto(await this.requireParty(consultationId, actor));
  }

  /** Recovery for a doctor who missed the ring event (task 13). */
  async ringingFor(doctorId: Types.ObjectId): Promise<ConsultationDto[]> {
    const rows = await this.consultations
      .find({ doctorId, status: 'ringing' })
      .sort({ 'timestamps.ringingAt': 1 });

    return rows.map(toConsultationDto);
  }

  async listForPatient(
    patientId: Types.ObjectId,
    options: { page?: number; limit?: number; status?: ConsultationStatus } = {},
  ): Promise<{ data: ConsultationDto[]; total: number; page: number; limit: number }> {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(50, Math.max(1, options.limit ?? 20));
    const filter = { patientId, ...(options.status ? { status: options.status } : {}) };

    const [total, rows] = await Promise.all([
      this.consultations.countDocuments(filter),
      this.consultations
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    return { data: rows.map(toConsultationDto), total, page, limit };
  }

  /**
   * The admin live monitor (phase 10, task 3).
   *
   * `stuckOnly` reuses `stuckCallFilter` — the same predicate the sweeper runs on, so
   * the screen and the sweeper can never disagree about what "stuck" means. If they
   * could, an admin would be looking at a list of calls that the sweeper had already
   * decided were fine, or worse, not looking at ones it had missed.
   */
  async adminList(options: {
    page?: number;
    limit?: number;
    status?: ConsultationStatus;
    stuckOnly?: boolean;
    now?: Date;
  }): Promise<{ data: ConsultationDto[]; total: number; page: number; limit: number }> {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(100, Math.max(1, options.limit ?? 20));

    const filter: Record<string, unknown> = options.stuckOnly
      ? stuckCallFilter(new Date((options.now ?? new Date()).getTime() - SHARED_CONSTANTS.CALL_GRACE_MS))
      : { ...(options.status ? { status: options.status } : {}) };

    const [total, rows] = await Promise.all([
      this.consultations.countDocuments(filter),
      this.consultations
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    return { data: rows.map(toConsultationDto), total, page, limit };
  }

  /**
   * How many consultations this practitioner completed since an instant.
   *
   * Through the owning service rather than by the payouts module querying the
   * collection: "how many did I complete today" is a question about consultation
   * state, not a historical aggregation, and the distinction is the one the module
   * comments already draw.
   */
  async countCompletedSince(doctorId: Types.ObjectId, since: Date): Promise<number> {
    return this.consultations.countDocuments({
      doctorId,
      status: 'completed',
      'timestamps.endedAt': { $gte: since },
    });
  }

  /** How many were booked with this practitioner since an instant, whatever became of them. */
  async countCreatedSince(doctorId: Types.ObjectId, since: Date): Promise<number> {
    return this.consultations.countDocuments({ doctorId, createdAt: { $gte: since } });
  }

  /** How many calls are stuck right now. The dashboard's one alarming number. */
  async stuckCount(now = new Date()): Promise<number> {
    return this.consultations.countDocuments(
      stuckCallFilter(new Date(now.getTime() - SHARED_CONSTANTS.CALL_GRACE_MS)),
    );
  }

  /**
   * An admin ending a call that will not end itself (phase 10, task 3).
   *
   * **It goes to `failed`, not `completed`**, and that is the whole decision. A
   * force-ended call did not happen as sold: the patient may have sat in a room nobody
   * joined. `completed` is a clinical record and it would also silently deny the refund,
   * because `completed` is not in `REFUNDABLE_STATUSES`. Marking it `failed` refunds the
   * patient, which is the correct outcome for the situation that requires this button.
   *
   * The transition goes through the state machine like every other, so force-ending an
   * already-completed consultation throws rather than rewriting a clinical record.
   */
  async forceEnd(consultationId: string, admin: Actor, note?: string): Promise<ConsultationDto> {
    const consultation = await this.requireById(consultationId);
    const before = consultation.status;

    const updated = await this.transition(consultation, 'failed', {
      failureReason: 'network_lost',
      'timestamps.endedAt': new Date(),
    });

    await this.audit.record({
      actorId: admin.userId,
      actorRole: 'admin',
      action: 'consultation.force_ended',
      entityType: 'consultation',
      entityId: updated._id,
      before: { status: before },
      // The note is an admin's own words about an operational incident, not clinical
      // text — safe to keep, and the reason somebody will want this row in six months.
      after: { status: updated.status, ...(note ? { note } : {}) },
    });

    await this.refundFor(updated, 'video_failure', admin.userId);

    return toConsultationDto(updated);
  }

  async listForDoctor(
    doctorId: Types.ObjectId,
    options: { page?: number; limit?: number; status?: ConsultationStatus } = {},
  ): Promise<{ data: ConsultationDto[]; total: number; page: number; limit: number }> {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(50, Math.max(1, options.limit ?? 20));
    const filter = { doctorId, ...(options.status ? { status: options.status } : {}) };

    const [total, rows] = await Promise.all([
      this.consultations.countDocuments(filter),
      this.consultations
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    return { data: rows.map(toConsultationDto), total, page, limit };
  }

  /**
   * A patient's follow-up plans, each named with the practitioner who granted it.
   *
   * The name comes from the source consultation's **snapshot**, not from the doctor's
   * current profile: the plan is a promise made by the practitioner as they were on that
   * call, and it should read the same way as the consultation and prescription beside it
   * even if they have since changed their display name.
   *
   * `doctorName` has been in the contract since phase 4 and was never populated, so
   * every client had the field and none could show it — four plans rendered as four
   * identical "3 of 3 free calls left" rows with no way to tell which Vaidya to call.
   * One `$in` for the whole page rather than a lookup per plan.
   */
  async plansFor(patientId: Types.ObjectId): Promise<FollowUpPlanDto[]> {
    const rows = await this.plans.find({ patientId }).sort({ expiresAt: -1 });
    if (rows.length === 0) return [];

    const sources = await this.consultations
      .find({ _id: { $in: rows.map((row) => row.sourceConsultationId) } })
      .select({ 'snapshot.doctorName': 1 });

    const names = new Map(
      sources.map((source) => [source._id.toString(), source.snapshot?.doctorName]),
    );

    return rows.map((row) => {
      const name = names.get(row.sourceConsultationId.toString());
      const dto = toPlanDto(row);

      // Omitted rather than blanked when the source consultation is gone: the field is
      // optional, and an empty string would render as a stray dash.
      return name ? { ...dto, doctorName: name } : dto;
    });
  }

  /**
   * The patients this practitioner has actually treated.
   *
   * One aggregation rather than a query per patient. Grouped by patient, counted, and
   * sorted by when they were last seen — which is the order a clinician thinks in.
   *
   * **Only `in_call` and `completed` count**, the same definition
   * `hasSharedConsultation` uses. A booking that was rejected or timed out is not a
   * treatment relationship: otherwise anyone could ring a practitioner, let it lapse,
   * and appear on their patient list.
   *
   * The name lives on `users`, so searching by it needs a `$lookup` inside the pipeline
   * rather than a filter afterwards — filtering after paging would return short pages
   * and a wrong total.
   */
  async patientsForDoctor(
    doctorId: Types.ObjectId,
    options: { page?: number; limit?: number; q?: string } = {},
  ): Promise<{
    data: {
      patientId: Types.ObjectId;
      name: string;
      gender: string | null;
      dateOfBirth: Date | null;
      consultations: number;
      lastConsultationAt: Date;
      lastConsultationId: Types.ObjectId;
    }[];
    total: number;
    page: number;
    limit: number;
  }> {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(50, Math.max(1, options.limit ?? 20));

    const search = options.q?.trim();

    const rows = await this.consultations.aggregate<{
      data: {
        _id: Types.ObjectId;
        consultations: number;
        lastConsultationAt: Date;
        lastConsultationId: Types.ObjectId;
        user: { name: string; gender: string | null; dateOfBirth: Date | null };
      }[];
      total: { count: number }[];
    }>([
      { $match: { doctorId, status: { $in: ['in_call', 'completed'] } } },
      // Sorted before grouping so `$first` genuinely means the most recent one.
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$patientId',
          consultations: { $sum: 1 },
          lastConsultationAt: { $first: '$createdAt' },
          lastConsultationId: { $first: '$_id' },
        },
      },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
      { $unwind: '$user' },
      // Deleted accounts are tombstoned rather than removed; a patient who exercised
      // erasure should not reappear on a practitioner's list.
      { $match: { 'user._deleted': { $ne: true } } },
      ...(search
        ? [{ $match: { 'user.name': new RegExp(escapeRegExp(search), 'i') } }]
        : []),
      { $sort: { lastConsultationAt: -1 } },
      {
        $facet: {
          data: [
            { $skip: (page - 1) * limit },
            { $limit: limit },
            {
              $project: {
                _id: 1,
                consultations: 1,
                lastConsultationAt: 1,
                lastConsultationId: 1,
                'user.name': 1,
                'user.gender': 1,
                'user.dateOfBirth': 1,
              },
            },
          ],
          total: [{ $count: 'count' }],
        },
      },
    ]);

    const facet = rows[0] ?? { data: [], total: [] };

    return {
      data: facet.data.map((row) => ({
        patientId: row._id,
        name: row.user.name,
        gender: row.user.gender ?? null,
        dateOfBirth: row.user.dateOfBirth ?? null,
        consultations: row.consultations,
        lastConsultationAt: row.lastConsultationAt,
        lastConsultationId: row.lastConsultationId,
      })),
      total: facet.total[0]?.count ?? 0,
      page,
      limit,
    };
  }

  /**
   * Every consultation this patient has had, with **any** practitioner.
   *
   * Cross-doctor by design — a Vaidya needs to know what a colleague saw last month —
   * and the authorisation for it lives in `PatientContextService`, which is the only
   * caller. This method answers "what happened", not "who may see it".
   *
   * Bounded rather than complete: a patient with two hundred consultations is a screen
   * nobody reads, and the most recent fifty is the clinically useful window.
   */
  async historyForPatient(
    patientId: Types.ObjectId,
    limit = 50,
  ): Promise<ConsultationDocument[]> {
    return this.consultations
      .find({ patientId, status: { $in: ['in_call', 'completed'] } })
      .sort({ createdAt: -1 })
      .limit(limit);
  }

  /**
   * Has this doctor ever treated this patient?
   *
   * The gate on `GET /patients/{id}/diagnosis-history` (phase 7, task 6). It is a
   * query rather than a claim, and it lives here because "who has treated whom" is a
   * fact about consultations — the clinical module asking it through this service is
   * the same rule as everywhere else: cross-module reads go through the owning service.
   *
   * Only consultations that actually **happened** count. A booking the doctor rejected,
   * or one that timed out unanswered, is not a treatment relationship — otherwise
   * anyone could ring a doctor, let it lapse, and unlock that doctor's view of their
   * own history, which is a strange but real way to launder access.
   */
  async hasSharedConsultation(
    doctorId: Types.ObjectId,
    patientId: Types.ObjectId,
  ): Promise<boolean> {
    const count = await this.consultations.countDocuments({
      doctorId,
      patientId,
      status: { $in: ['in_call', 'completed'] },
    });

    return count > 0;
  }

  /** Used by the payments module to price an order without duplicating the rules. */
  async requireOwnConsultation(
    consultationId: string,
    patientId: Types.ObjectId,
  ): Promise<ConsultationDocument> {
    const consultation = await this.requireById(consultationId);

    if (!consultation.patientId.equals(patientId)) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such consultation.', 404);
    }
    return consultation;
  }

  // ---------------------------------------------------------------- internal --

  private async requireById(consultationId: string): Promise<ConsultationDocument> {
    if (!Types.ObjectId.isValid(consultationId)) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such consultation.', 404);
    }

    const consultation = await this.consultations.findById(consultationId);
    if (!consultation) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such consultation.', 404);
    }
    return consultation;
  }

  /**
   * Loads a consultation the actor is actually a party to.
   *
   * A **404 rather than a 403** for somebody else's consultation: a 403 confirms the id
   * exists, which turns this endpoint into an oracle for how many consultations the
   * platform has and who is having them.
   */
  private async requireParty(
    consultationId: string,
    actor: Actor,
  ): Promise<ConsultationDocument> {
    const consultation = await this.requireById(consultationId);

    if (actor.role === 'admin') return consultation;
    if (actor.role === 'patient' && consultation.patientId.equals(actor.userId)) {
      return consultation;
    }
    if (actor.role === 'doctor' && actor.doctorId && consultation.doctorId.equals(actor.doctorId)) {
      return consultation;
    }

    throw new AppException(ErrorCode.NOT_FOUND, 'No such consultation.', 404);
  }

  private async reload(id: Types.ObjectId): Promise<ConsultationDocument> {
    const fresh = await this.consultations.findById(id);
    if (!fresh) throw new AppException(ErrorCode.NOT_FOUND, 'No such consultation.', 404);
    return fresh;
  }

  private async requireDoctor(doctorId: string): Promise<DoctorProfileDocument> {
    const profile = await this.doctors.rawProfile(doctorId);
    if (!profile) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such practitioner.', 404);
    }
    return profile;
  }

  /**
   * The dual-channel ring (phase 6, task 3).
   *
   * **Socket and FCM, fanned out in parallel, and neither waits for the other.** The
   * socket reaches a doctor with the portal open; only the push reaches a backgrounded
   * Flutter app, which holds no socket at all. Socket-only ringing is the most likely
   * explanation for v1's missed calls, and it is not a bug any amount of reconnection
   * logic fixes — the process is not running.
   *
   * `allSettled`, not `all`: a dead FCM must not stop the socket ring, and neither must
   * stop the caller. Every path into this function has already committed a state change
   * that the patient has paid for.
   */
  private async announceRing(consultation: ConsultationDocument): Promise<void> {
    const expiresAt = new Date(
      (consultation.timestamps.ringingAt ?? new Date()).getTime() +
        SHARED_CONSTANTS.CONSULTATION_TIMEOUT_MS,
    );

    // The doctor needs to know who is calling. Names come from `users` through the
    // owning service — there is no copy of a patient's name on the consultation.
    const patientName =
      (await this.users.namesFor([consultation.patientId])).get(
        consultation.patientId.toString(),
      ) ?? '';

    const payload = {
      consultationId: consultation._id.toString(),
      patientName,
      // The fee, not the symptoms. A ring is rendered on a lock screen, and health
      // detail on a lock screen is a disclosure to whoever is standing nearby.
      fee: consultation.snapshot.fee,
      expiresAt: expiresAt.toISOString(),
    };

    const doctor = await this.doctors.rawProfile(consultation.doctorId.toString());

    const results = await Promise.allSettled([
      Promise.resolve().then(() =>
        this.realtime.emit(
          RealtimeService.doctorRoom(consultation.doctorId.toString()),
          SERVER_EVENTS.CONSULTATION_RING,
          payload,
        ),
      ),
      doctor
        ? this.push.ring(doctor.userId, {
            consultationId: payload.consultationId,
            patientName,
            fee: payload.fee,
            expiresAt,
          })
        : Promise.resolve(null),
    ]);

    const push = results[1];

    this.logger.info(
      {
        consultationId: payload.consultationId,
        socket: results[0]?.status,
        push: push?.status === 'fulfilled' ? (push.value?.outcome ?? 'skipped') : 'rejected',
        devices: push?.status === 'fulfilled' ? (push.value?.devices ?? 0) : 0,
      },
      'consultation ring fanned out',
    );
  }

  /**
   * Rings the doctor for a consultation the payment webhook just captured.
   *
   * Called by `PaymentsService` **after** its transaction commits, and deliberately not
   * from inside `markPaidAndRing`. A ring emitted inside the transaction would go out
   * even when the transaction rolled back — a doctor's phone ringing for a consultation
   * that does not exist, and no way to cancel it.
   *
   * Re-reads and checks the status rather than trusting the caller: a duplicate webhook
   * delivery reaches this with a consultation that is already `accepted`, and ringing a
   * doctor who has already picked up is worse than not ringing at all.
   */
  async ringAfterCapture(consultationId: Types.ObjectId): Promise<void> {
    const consultation = await this.consultations.findById(consultationId);
    if (!consultation || consultation.status !== 'ringing') return;

    await this.announceRing(consultation);
  }

  /** Both parties get every consultation event; a room per side would double the emits. */
  private emit(consultation: ConsultationDocument, event: string, payload: unknown): void {
    this.realtime.emit(
      RealtimeService.userRoom(consultation.patientId.toString()),
      event,
      payload,
    );
    this.realtime.emit(
      RealtimeService.doctorRoom(consultation.doctorId.toString()),
      event,
      payload,
    );
    this.realtime.emit(
      RealtimeService.consultationRoom(consultation._id.toString()),
      event,
      payload,
    );
  }
}

export function toConsultationDto(record: ConsultationDocument): ConsultationDto {
  return {
    id: record._id.toString(),
    patientId: record.patientId.toString(),
    doctorId: record.doctorId.toString(),
    type: record.type,
    status: record.status,
    roomId: record.roomId,
    // Identical by contract. Emitted rather than derived so a client never has to know
    // the rule (`packages/contracts/src/constants.ts` owns it).
    agoraChannel: record.roomId,
    ...(record.paymentId ? { paymentId: record.paymentId.toString() } : {}),
    ...(record.followUpPlanId ? { followUpPlanId: record.followUpPlanId.toString() } : {}),
    ...(record.refundId ? { refundId: record.refundId.toString() } : {}),
    symptoms: record.symptoms,
    reportIds: record.reportIds.map((id) => id.toString()),
    scheduledAt: record.scheduledAt?.toISOString() ?? null,
    timestamps: {
      ringingAt: record.timestamps.ringingAt?.toISOString() ?? null,
      acceptedAt: record.timestamps.acceptedAt?.toISOString() ?? null,
      joinedAt: record.timestamps.joinedAt?.toISOString() ?? null,
      endedAt: record.timestamps.endedAt?.toISOString() ?? null,
    },
    participants: {
      patientJoinedAt: record.participants.patientJoinedAt?.toISOString() ?? null,
      doctorJoinedAt: record.participants.doctorJoinedAt?.toISOString() ?? null,
      patientLeftAt: record.participants.patientLeftAt?.toISOString() ?? null,
      doctorLeftAt: record.participants.doctorLeftAt?.toISOString() ?? null,
      patientLastSeenAt: record.participants.patientLastSeenAt?.toISOString() ?? null,
      doctorLastSeenAt: record.participants.doctorLastSeenAt?.toISOString() ?? null,
    },
    ...(record.failureReason ? { failureReason: record.failureReason } : {}),
    ...(record.cancelledBy ? { cancelledBy: record.cancelledBy } : {}),
    snapshot: {
      doctorName: record.snapshot.doctorName,
      doctorRegNo: record.snapshot.doctorRegNo,
      fee: record.snapshot.fee,
    },
    createdAt: (record.get('createdAt') as Date).toISOString(),
  };
}

/** Anchored and escaped, so a patient's name cannot smuggle in a pattern. */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function toPlanDto(record: FollowUpPlanDocument): FollowUpPlanDto {
  return {
    id: record._id.toString(),
    patientId: record.patientId.toString(),
    doctorId: record.doctorId.toString(),
    sourceConsultationId: record.sourceConsultationId.toString(),
    totalFreeCalls: record.totalFreeCalls,
    usedFreeCalls: record.usedFreeCalls,
    expiresAt: record.expiresAt.toISOString(),
    status: record.status,
  };
}
