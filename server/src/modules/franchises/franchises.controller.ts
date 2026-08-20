import { Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { franchiseInputSchema } from '@dheergayush/contracts/schemas';
import type {
  Franchise,
  FranchiseFacets,
  FranchiseInput,
  FranchiseList,
  FranchiseStatus,
} from '@dheergayush/contracts';
import type { Types } from 'mongoose';

import { ZodBody } from '../../common/zod.decorators';
import { CurrentUserId, Roles } from '../auth/auth.decorators';
import { FranchisesService } from './franchises.service';

/**
 * Franchise management.
 *
 * `@Roles('admin')` at the class level. There is no franchise-facing surface anywhere —
 * no login, no scoped role, no self-service — which is what "directory only" means in
 * practice for this phase.
 */
@Roles('admin')
@Controller('admin/franchises')
export class FranchisesController {
  constructor(private readonly franchises: FranchisesService) {}

  @Get()
  list(@Query() query: Record<string, string | undefined>): Promise<FranchiseList> {
    return this.franchises.list({
      page: Number(query['page']) || undefined,
      limit: Number(query['limit']) || undefined,
      ...(query['q'] ? { q: query['q'] } : {}),
      ...(query['state'] ? { state: query['state'] } : {}),
      ...(query['district'] ? { district: query['district'] } : {}),
      ...(query['status'] ? { status: query['status'] as FranchiseStatus } : {}),
    });
  }

  /**
   * Declared **before** `:franchiseId`.
   *
   * Nest matches in declaration order, so a parameterised route placed first would read
   * `facets` as an id — and the failure would look like a missing record rather than a
   * routing mistake.
   */
  @Get('facets')
  facets(): Promise<FranchiseFacets> {
    return this.franchises.facets();
  }

  @Get(':franchiseId')
  get(@Param('franchiseId') franchiseId: string): Promise<Franchise> {
    return this.franchises.get(franchiseId);
  }

  @Post()
  @HttpCode(201)
  create(
    @CurrentUserId() adminId: Types.ObjectId,
    @ZodBody(franchiseInputSchema) body: FranchiseInput,
  ): Promise<Franchise> {
    return this.franchises.create(body, adminId);
  }

  /**
   * Edit, and activate/deactivate.
   *
   * `status` travels in the same body rather than having its own route: deactivating is
   * an edit to a directory record, not a state machine with transitions worth guarding.
   * That is different from an order or a payout, where the sequence is the point.
   */
  @Patch(':franchiseId')
  update(
    @CurrentUserId() adminId: Types.ObjectId,
    @Param('franchiseId') franchiseId: string,
    @ZodBody(franchiseInputSchema) body: FranchiseInput,
  ): Promise<Franchise> {
    return this.franchises.update(franchiseId, body, adminId);
  }
}
