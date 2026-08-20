import { Controller, Get, Put, Query } from '@nestjs/common';
import { payoutDetailsInputSchema } from '@dheergayush/contracts/schemas';
import type {
  DoctorDashboard,
  DoctorPayoutList,
  EarningsReport,
  PayoutDetailsInput,
  PayoutDetailsSummary,
} from '@dheergayush/contracts';
import type { UserDocument } from '../users/user.schema';

import { AppException, ErrorCode } from '../../common/errors';
import { startOfIstDay, startOfIstMonth } from '../../common/ist';
import { ZodBody } from '../../common/zod.decorators';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import { ConsultationsService } from '../consultations/consultations.service';
import { DoctorsService } from '../doctors/doctors.service';
import { EarningsService } from './earnings.service';
import { PayoutDetailsService } from './payout-details.service';
import { PayoutsService } from './payouts.service';

/** The default earnings window when the client asks for none. */
const DEFAULT_WINDOW_DAYS = 30;

/** Longest window the report will build. A year of lines is a download, not a screen. */
const MAX_WINDOW_DAYS = 400;

/**
 * The practitioner's own money.
 *
 * `@Roles('doctor')` at the class level and **no endpoint takes a doctor id** — the
 * profile is resolved from the access token, so there is no parameter through which
 * one practitioner could read another's earnings. The same structural approach as
 * `DoctorsController`, and it matters more here.
 *
 * These two routes have existed in `openapi.yaml` since phase 4 and had no server
 * behind them: `getMyDoctorDashboard` and `getMyEarnings` were generated into both the
 * TypeScript and Dart clients and answered 404 at runtime. The contract was not wrong
 * about what should exist — it was just never built.
 */
@Roles('doctor')
@Controller('doctors/me')
export class DoctorEarningsController {
  constructor(
    private readonly doctors: DoctorsService,
    private readonly earnings: EarningsService,
    private readonly payouts: PayoutsService,
    private readonly payoutDetails: PayoutDetailsService,
    private readonly consultations: ConsultationsService,
  ) {}

  @Get('dashboard')
  async dashboard(@CurrentUser() user: UserDocument): Promise<DoctorDashboard> {
    const profile = await this.doctors.requireProfileByUserId(user._id);
    const now = new Date();

    const dayStart = startOfIstDay(now);
    const monthStart = startOfIstMonth(now);

    const [today, month, balances, ringing, completedToday] = await Promise.all([
      this.earnings.totals(profile._id, { from: dayStart, to: now }),
      this.earnings.totals(profile._id, { from: monthStart, to: now }),
      this.earnings.balances(profile._id),
      this.consultations.ringingFor(profile._id),
      this.consultations.countCompletedSince(profile._id, dayStart),
    ]);

    const bookedToday = await this.consultations.countCreatedSince(profile._id, dayStart);

    return {
      todayConsultations: bookedToday,
      completedToday,
      grossToday: today.gross,
      // Net. The tile is labelled "you earned", and showing gross under that label is
      // how a practitioner ends up expecting 15% more than arrives.
      earningsToday: today.net,
      monthGross: month.gross,
      monthEarnings: month.net,
      pendingPayout: balances.pending,
      paidToDate: balances.paid,
      ringing,
    };
  }

  @Get('earnings')
  async earningsReport(
    @CurrentUser() user: UserDocument,
    @Query() query: Record<string, string | undefined>,
  ): Promise<EarningsReport> {
    const profile = await this.doctors.requireProfileByUserId(user._id);

    return this.earnings.report(profile._id, windowFrom(query));
  }

  @Get('payouts')
  async myPayouts(
    @CurrentUser() user: UserDocument,
    @Query() query: Record<string, string | undefined>,
  ): Promise<DoctorPayoutList> {
    const profile = await this.doctors.requireProfileByUserId(user._id);

    return this.payouts.listForDoctor(profile._id, {
      page: Number(query['page']) || undefined,
      limit: Number(query['limit']) || undefined,
    });
  }

  // ------------------------------------------------------- payout details --

  /**
   * Masked, always — even for the practitioner they belong to.
   *
   * There is no endpoint anywhere that decrypts these for a doctor. The value of
   * showing somebody their own full account number is a moment's reassurance; the cost
   * is a plaintext bank account on a screen that gets screenshotted, shared with
   * support, and cached. `last4` plus the bank name is enough to recognise which
   * account is on file, which is the actual question being asked.
   */
  @Get('payout-details')
  async getPayoutDetails(
    @CurrentUser() user: UserDocument,
  ): Promise<PayoutDetailsSummary> {
    const profile = await this.doctors.requireProfileByUserId(user._id);
    return this.payoutDetails.summary(profile._id);
  }

  /**
   * Replaces what is on file.
   *
   * Not gated by admin approval, unlike the reviewable profile fields: where a
   * practitioner is paid is their own arrangement, invisible to patients, and a review
   * queue in front of it would delay somebody's income without protecting anybody.
   */
  @Put('payout-details')
  async setPayoutDetails(
    @CurrentUser() user: UserDocument,
    @ZodBody(payoutDetailsInputSchema) body: PayoutDetailsInput,
  ): Promise<PayoutDetailsSummary> {
    const profile = await this.doctors.requireProfileByUserId(user._id);
    return this.payoutDetails.replace(profile._id, user._id, body);
  }
}

/**
 * Parses `from`/`to`, with a sane default and a hard ceiling.
 *
 * `from` after `to` is refused rather than silently returning nothing — an empty chart
 * from a typo looks exactly like an empty chart from a quiet month, which is the same
 * reasoning the admin analytics endpoint already applies.
 */
export function windowFrom(
  query: Record<string, string | undefined>,
  now = new Date(),
): { from: Date; to: Date } {
  const to = query['to'] ? new Date(query['to']) : now;
  const from = query['from']
    ? new Date(query['from'])
    : new Date(to.getTime() - DEFAULT_WINDOW_DAYS * 86_400_000);

  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    throw new AppException(ErrorCode.BAD_REQUEST, 'That is not a valid date range.', 400);
  }

  if (from > to) {
    throw new AppException(ErrorCode.BAD_REQUEST, 'The start date is after the end date.', 400);
  }

  if (to.getTime() - from.getTime() > MAX_WINDOW_DAYS * 86_400_000) {
    throw new AppException(
      ErrorCode.BAD_REQUEST,
      `An earnings range cannot be longer than ${MAX_WINDOW_DAYS} days.`,
      400,
    );
  }

  return { from, to };
}
