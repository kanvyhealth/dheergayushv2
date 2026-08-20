import { Controller, Delete, Get, HttpCode, Module, Param, Post, Query } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import {
  deletionActionInputSchema,
  deletionRequestInputSchema,
} from '@dheergayush/contracts/schemas';
import type {
  Acknowledgement,
  DataExport,
  DeletionActionInput,
  DeletionRequest as DeletionRequestDto,
  DeletionRequestEnvelope,
  DeletionRequestInput,
  DeletionRequestList,
  DeletionRequestStatus,
} from '@dheergayush/contracts';

import { Throttle } from '../../common/rate-limit.guard';
import { ZodBody } from '../../common/zod.decorators';
import { CurrentUserId, Roles } from '../auth/auth.decorators';
import { ClinicalModule } from '../clinical/clinical.module';
import { ConsultationsModule } from '../consultations/consultations.module';
import { MedicationModule } from '../medication/medication.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { StoreModule } from '../store/store.module';
import { UsersModule } from '../users/users.module';
import { User, UserSchema } from '../users/user.schema';
import { DeletionRequest, DeletionRequestSchema } from './deletion-request.schema';
import { DpdpService } from './dpdp.service';

/**
 * The patient's own rights. Every route is scoped to the caller by construction — there
 * is no id parameter on any of them, so there is nothing to substitute for somebody
 * else's.
 */
@Controller('me')
export class DpdpController {
  constructor(private readonly dpdp: DpdpService) {}

  /**
   * Tighter than the global limit by a wide margin.
   *
   * One export reads every collection the caller appears in and mints a signed URL per
   * document. Nobody needs it twice a minute, and left at the default it is the cheapest
   * way to make the API do expensive work.
   */
  @Throttle({ limit: 3, windowSeconds: 3600 })
  @Get('data-export')
  export(@CurrentUserId() userId: Types.ObjectId): Promise<DataExport> {
    return this.dpdp.exportFor(userId);
  }

  @Get('deletion-request')
  async deletionRequest(
    @CurrentUserId() userId: Types.ObjectId,
  ): Promise<DeletionRequestEnvelope> {
    const request = await this.dpdp.openRequestFor(userId);
    return request ? { request } : {};
  }

  @Post('deletion-request')
  requestDeletion(
    @CurrentUserId() userId: Types.ObjectId,
    @ZodBody(deletionRequestInputSchema) body: DeletionRequestInput,
  ): Promise<DeletionRequestDto> {
    return this.dpdp.requestDeletion(userId, body);
  }

  @Delete('deletion-request')
  async cancelDeletion(@CurrentUserId() userId: Types.ObjectId): Promise<Acknowledgement> {
    await this.dpdp.cancelRequest(userId);
    return { ok: true };
  }
}

@Controller('admin/deletion-requests')
@Roles('admin')
export class AdminDeletionController {
  constructor(private readonly dpdp: DpdpService) {}

  @Get()
  list(@Query() query: Record<string, string | undefined>): Promise<DeletionRequestList> {
    return this.dpdp.listRequests({
      page: Number(query['page']) || undefined,
      limit: Number(query['limit']) || undefined,
      ...(query['status'] ? { status: query['status'] as DeletionRequestStatus } : {}),
    });
  }

  // 200: the request is actioned, not created. The contract says so.
  @HttpCode(200)
  @Post(':requestId/action')
  action(
    @Param('requestId') requestId: string,
    @CurrentUserId() adminId: Types.ObjectId,
    @ZodBody(deletionActionInputSchema) body: DeletionActionInput,
  ): Promise<DeletionRequestDto> {
    return this.dpdp.action(requestId, adminId, body);
  }
}

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: DeletionRequest.name, schema: DeletionRequestSchema },
      // The erasure writes the user document directly rather than through a service
      // method, because it must join the transaction that closes the request.
      { name: User.name, schema: UserSchema },
    ]),
    UsersModule,
    ConsultationsModule,
    ClinicalModule,
    StoreModule,
    NotificationsModule,
    MedicationModule,
  ],
  controllers: [DpdpController, AdminDeletionController],
  providers: [DpdpService],
})
export class DpdpModule {}
