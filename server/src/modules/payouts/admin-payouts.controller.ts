import { Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import {
  createPayoutRequestSchema,
  updatePayoutRequestSchema,
} from '@dheergayush/contracts/schemas';
import type {
  CreatePayoutRequest,
  DoctorPayout,
  DoctorPayoutList,
  PayoutStatus,
  PayoutSummary,
  UpdatePayoutRequest,
} from '@dheergayush/contracts';
import type { Types } from 'mongoose';

import { ZodBody } from '../../common/zod.decorators';
import { CurrentUserId, Roles } from '../auth/auth.decorators';
import { PayoutsService } from './payouts.service';
import { windowFrom } from './payouts.controller';

/**
 * Doctor payout administration.
 *
 * **This controller records transfers; it does not make them.** There is no gateway
 * client reachable from here — the company pays practitioners by bank transfer or UPI
 * outside the platform, and these routes are the ledger that says which consultations
 * a given transfer covered. Building it the other way round was explicitly out of
 * scope, and keeping the money-moving code out of reach is what keeps it that way.
 *
 * `@Roles('admin')` at the class level, so a route added here is admin-only by default.
 */
@Roles('admin')
@Controller('admin/payouts')
export class AdminPayoutsController {
  constructor(private readonly payouts: PayoutsService) {}

  /**
   * Declared **before** the `:payoutId` route below.
   *
   * Nest matches routes in declaration order, so `summary` would otherwise be read as
   * an id by a parameterised route that happened to come first — and the failure would
   * be a 404 that looks like a missing record rather than a routing mistake.
   */
  @Get('summary')
  summary(@Query() query: Record<string, string | undefined>): Promise<PayoutSummary> {
    return this.payouts.summary(windowFrom(query));
  }

  @Get()
  list(@Query() query: Record<string, string | undefined>): Promise<DoctorPayoutList> {
    return this.payouts.adminList({
      page: Number(query['page']) || undefined,
      limit: Number(query['limit']) || undefined,
      ...(query['doctorId'] ? { doctorId: query['doctorId'] } : {}),
      ...(query['status'] ? { status: query['status'] as PayoutStatus } : {}),
    });
  }

  @Post()
  @HttpCode(201)
  create(
    @CurrentUserId() adminId: Types.ObjectId,
    @ZodBody(createPayoutRequestSchema) body: CreatePayoutRequest,
  ): Promise<DoctorPayout> {
    return this.payouts.create(body, adminId);
  }

  @Patch(':payoutId')
  update(
    @CurrentUserId() adminId: Types.ObjectId,
    @Param('payoutId') payoutId: string,
    @ZodBody(updatePayoutRequestSchema) body: UpdatePayoutRequest,
  ): Promise<DoctorPayout> {
    return this.payouts.update(payoutId, body, adminId);
  }
}
