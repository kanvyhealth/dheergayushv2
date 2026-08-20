import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import {
  cancelConsultationRequestSchema,
  createConsultationRequestSchema,
  eligibilityRequestSchema,
  rejectConsultationRequestSchema,
  reportFailureRequestSchema,
} from '@dheergayush/contracts/schemas';
import type {
  CancelConsultationRequest,
  Consultation,
  CountResponse,
  JoinResponse,
  ConsultationList,
  ConsultationStatus,
  CreateConsultationRequest,
  EligibilityRequest,
  EligibilityResponse,
  FollowUpPlanList,
  RejectConsultationRequest,
  ReportFailureRequest,
} from '@dheergayush/contracts';

import { agoraChannel, agoraUid } from '@dheergayush/contracts';

import { ZodBody } from '../../common/zod.decorators';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { UserDocument } from '../users/user.schema';
import { DoctorsService } from '../doctors/doctors.service';
import { VideoService } from '../video/video.service';
import { ConsultationsService, type Actor } from './consultations.service';

/**
 * Consultations, for both sides of the call.
 *
 * The transition endpoints are **idempotent** (task 11): a repeated `accept` returns the
 * same consultation rather than a 409. A doctor's tap on a train is going to be retried
 * by the browser, and an error there reads as "it did not work" and produces a second
 * tap, which is exactly how a double-accept happens.
 *
 * Nothing here takes a patient id or a doctor id. The actor comes from the verified
 * token, so there is no parameter for one party to point at another's consultation, and
 * a consultation the caller is not party to answers **404 rather than 403** — a 403
 * confirms the id exists.
 */
@Controller()
export class ConsultationsController {
  constructor(
    private readonly consultations: ConsultationsService,
    private readonly doctors: DoctorsService,
    private readonly video: VideoService,
  ) {}

  /** Builds the actor, resolving a doctor's profile id once per request. */
  private async actorFor(user: UserDocument): Promise<Actor> {
    if (user.role !== 'doctor') return { userId: user._id, role: user.role };

    const profile = await this.doctors.requireProfileByUserId(user._id);
    return { userId: user._id, role: 'doctor', doctorId: profile._id };
  }

  // ------------------------------------------------------------------ patient --

  @Roles('patient')
  @Post('consultations/eligibility')
  @HttpCode(200)
  eligibility(
    @CurrentUser() user: UserDocument,
    @ZodBody(eligibilityRequestSchema) body: EligibilityRequest,
  ): Promise<EligibilityResponse> {
    return this.consultations.eligibility(user._id, body.doctorId);
  }

  @Roles('patient')
  @Post('consultations')
  @HttpCode(201)
  create(
    @CurrentUser() user: UserDocument,
    @ZodBody(createConsultationRequestSchema) body: CreateConsultationRequest,
  ): Promise<Consultation> {
    return this.consultations.create(user._id, body);
  }

  @Get('me/consultations')
  async listMine(
    @CurrentUser() user: UserDocument,
    @Query() query: Record<string, string | undefined>,
  ): Promise<ConsultationList> {
    const result = await this.consultations.listForPatient(user._id, {
      page: Number(query['page']) || undefined,
      limit: Number(query['limit']) || undefined,
      ...(query['status'] ? { status: query['status'] as ConsultationStatus } : {}),
    });

    return {
      data: result.data,
      meta: { page: result.page, limit: result.limit, total: result.total },
    };
  }

  @Get('me/follow-up-plans')
  async myPlans(@CurrentUser() user: UserDocument): Promise<FollowUpPlanList> {
    return { data: await this.consultations.plansFor(user._id) };
  }

  // ------------------------------------------------------------------- shared --

  /**
   * The polling fallback (task 12).
   *
   * Every server→client socket event names this as its REST equivalent, so a client that
   * lost its socket recovers by calling this on a timer rather than sitting on stale
   * state (spec P3).
   */
  @Get('consultations/:consultationId')
  async get(
    @CurrentUser() user: UserDocument,
    @Param('consultationId') consultationId: string,
  ): Promise<Consultation> {
    return this.consultations.get(consultationId, await this.actorFor(user));
  }

  @Post('consultations/:consultationId/cancel')
  @HttpCode(200)
  async cancel(
    @CurrentUser() user: UserDocument,
    @Param('consultationId') consultationId: string,
    @ZodBody(cancelConsultationRequestSchema) body: CancelConsultationRequest,
  ): Promise<Consultation> {
    return this.consultations.cancel(consultationId, await this.actorFor(user), body.reason);
  }

  /**
   * Joins the call, and mints the RTC credentials for it.
   *
   * Two halves, deliberately kept apart. `ConsultationsService.join` owns the state —
   * `accepted → in_call` and the participant stamps — because that is consultation
   * state and it must be true whether or not Agora is reachable. `VideoService` owns the
   * token, which is a pure function of the channel and the uid and touches no database.
   *
   * The channel and the uid come from `packages/contracts`, the module both languages
   * share. **They are the two values that must match byte for byte between the web app
   * and Flutter**: a mismatch does not error, it puts the two participants in different
   * rooms, and each of them sees an empty call and blames their network.
   */
  @Post('consultations/:consultationId/join')
  @HttpCode(200)
  async join(
    @CurrentUser() user: UserDocument,
    @Param('consultationId') consultationId: string,
  ): Promise<JoinResponse> {
    const consultation = await this.consultations.join(
      consultationId,
      await this.actorFor(user),
    );

    const channel = agoraChannel(consultation._id.toString());
    const uid = agoraUid(user._id.toString());
    const credentials = this.video.credentialsFor(channel, uid);

    return {
      channel,
      token: credentials.token,
      uid,
      expiresAt: credentials.expiresAt.toISOString(),
      appId: credentials.appId,
    };
  }

  /**
   * "I am still in this call" (task 9).
   *
   * A liveness report and nothing else — it moves no status. Its only reader is the
   * call sweeper, which needs **both** sides silent for `CALL_GRACE_MS` before it will
   * end anything, so a client that stops beating for twenty seconds has cost nothing.
   */
  @Post('consultations/:consultationId/heartbeat')
  @HttpCode(200)
  async heartbeat(
    @CurrentUser() user: UserDocument,
    @Param('consultationId') consultationId: string,
  ): Promise<Consultation> {
    return this.consultations.heartbeat(consultationId, await this.actorFor(user));
  }

  /**
   * Records a participant leaving. **Does not end the consultation** (task 10).
   *
   * A dropped network is not a completed call. Rejoining is `join` again, which is
   * idempotent in `in_call` and clears the departure.
   */
  @Post('consultations/:consultationId/leave')
  @HttpCode(200)
  async leave(
    @CurrentUser() user: UserDocument,
    @Param('consultationId') consultationId: string,
  ): Promise<Consultation> {
    return this.consultations.leave(consultationId, await this.actorFor(user));
  }

  @Post('consultations/:consultationId/report-failure')
  @HttpCode(200)
  async reportFailure(
    @CurrentUser() user: UserDocument,
    @Param('consultationId') consultationId: string,
    @ZodBody(reportFailureRequestSchema) body: ReportFailureRequest,
  ): Promise<Consultation> {
    return this.consultations.reportFailure(
      consultationId,
      await this.actorFor(user),
      body.reason,
    );
  }

  // ------------------------------------------------------------------- doctor --

  @Roles('doctor')
  @Post('consultations/:consultationId/accept')
  @HttpCode(200)
  async accept(
    @CurrentUser() user: UserDocument,
    @Param('consultationId') consultationId: string,
  ): Promise<Consultation> {
    return this.consultations.accept(consultationId, await this.actorFor(user));
  }

  @Roles('doctor')
  @Post('consultations/:consultationId/reject')
  @HttpCode(200)
  async reject(
    @CurrentUser() user: UserDocument,
    @Param('consultationId') consultationId: string,
    @ZodBody(rejectConsultationRequestSchema) body: RejectConsultationRequest,
  ): Promise<Consultation> {
    return this.consultations.reject(consultationId, await this.actorFor(user), body.reason);
  }

  @Roles('doctor')
  @Post('consultations/:consultationId/complete')
  @HttpCode(200)
  async complete(
    @CurrentUser() user: UserDocument,
    @Param('consultationId') consultationId: string,
  ): Promise<Consultation> {
    return this.consultations.complete(consultationId, await this.actorFor(user));
  }

  /**
   * Force-ends whatever this doctor has left hanging (task 12).
   *
   * Called when a doctor goes offline. A call both sides actually joined is
   * `completed`; one only the doctor ever reached is `failed` and refunded. Completing
   * everything would quietly keep the fee for calls that never connected.
   */
  @Roles('doctor')
  @Post('doctors/me/end-active-calls')
  @HttpCode(200)
  async endActiveCalls(@CurrentUser() user: UserDocument): Promise<CountResponse> {
    return { count: await this.consultations.endActiveCalls(await this.actorFor(user)) };
  }

  /** Recovery for a doctor who missed the ring event (task 13). */
  @Roles('doctor')
  @Get('doctors/me/consultations/ringing')
  async ringing(@CurrentUser() user: UserDocument): Promise<ConsultationList> {
    const profile = await this.doctors.requireProfileByUserId(user._id);
    const data = await this.consultations.ringingFor(profile._id);

    return { data, meta: { page: 1, limit: data.length, total: data.length } };
  }

  @Roles('doctor')
  @Get('doctors/me/consultations')
  async listForDoctor(
    @CurrentUser() user: UserDocument,
    @Query() query: Record<string, string | undefined>,
  ): Promise<ConsultationList> {
    const profile = await this.doctors.requireProfileByUserId(user._id);

    const result = await this.consultations.listForDoctor(profile._id, {
      page: Number(query['page']) || undefined,
      limit: Number(query['limit']) || undefined,
      ...(query['status'] ? { status: query['status'] as ConsultationStatus } : {}),
    });

    return {
      data: result.data,
      meta: { page: result.page, limit: result.limit, total: result.total },
    };
  }
}
