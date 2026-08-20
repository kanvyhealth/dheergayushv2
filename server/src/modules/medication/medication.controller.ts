import { Controller, Get, HttpCode, Param, Patch, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import {
  createMedicineReminderRequestSchema,
  logDoseRequestSchema,
  medicineReminderInputSchema,
} from '@dheergayush/contracts/schemas';
import type {
  AdherenceSummary,
  CreateMedicineReminderRequest,
  DoseLog,
  DoseLogList,
  DoseStatus,
  LogDoseRequest,
  MedicineReminder,
  MedicineReminderInput,
  MedicineReminderList,
  ReminderStatus,
} from '@dheergayush/contracts';

import { ZodBody } from '../../common/zod.decorators';
import { CurrentUserId, Roles } from '../auth/auth.decorators';
import { DosesService } from './doses.service';
import { RemindersService } from './reminders.service';
import { Types } from 'mongoose';

/**
 * Medicine reminders and the dose log.
 *
 * Every route is `@Roles('patient')` and scoped to the caller by construction — there is
 * no reminder id in a path that is not also filtered by `patientId` in the service, and
 * a miss answers 404 rather than 403 so ids cannot be enumerated.
 *
 * There is deliberately no doctor-facing route here. Adherence is a patient's record
 * about themselves; a Vaidya reading it is a consent question we have not asked, and
 * leaving the door shut is cheaper than closing it later.
 */
@Controller()
export class MedicationController {
  constructor(
    private readonly reminders: RemindersService,
    private readonly doses: DosesService,
  ) {}

  @Roles('patient')
  @Get('me/medicine-reminders')
  async list(
    @CurrentUserId() userId: Types.ObjectId,
    @Query() query: Record<string, string | undefined>,
  ): Promise<MedicineReminderList> {
    const result = await this.reminders.listForPatient(userId, {
      ...(query['page'] ? { page: Number(query['page']) } : {}),
      ...(query['limit'] ? { limit: Number(query['limit']) } : {}),
      ...(query['status'] ? { status: query['status'] as ReminderStatus } : {}),
    });

    return { data: result.data, meta: { page: result.page, limit: result.limit, total: result.total } };
  }

  /**
   * 201 for a new reminder, 200 when one already existed for this prescribed medicine.
   *
   * The status code is the whole answer to "did my second tap create a duplicate?", which
   * is why the service reports it rather than the controller guessing.
   */
  @Roles('patient')
  @Post('me/medicine-reminders')
  async create(
    @CurrentUserId() userId: Types.ObjectId,
    @ZodBody(createMedicineReminderRequestSchema) body: CreateMedicineReminderRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<MedicineReminder> {
    const { reminder, created } = await this.reminders.create(userId, body);
    response.status(created ? 201 : 200);
    return reminder;
  }

  @Roles('patient')
  @Get('me/medicine-reminders/:reminderId')
  get(
    @CurrentUserId() userId: Types.ObjectId,
    @Param('reminderId') reminderId: string,
  ): Promise<MedicineReminder> {
    return this.reminders.get(reminderId, userId);
  }

  @Roles('patient')
  @Patch('me/medicine-reminders/:reminderId')
  update(
    @CurrentUserId() userId: Types.ObjectId,
    @Param('reminderId') reminderId: string,
    @ZodBody(medicineReminderInputSchema) body: MedicineReminderInput,
  ): Promise<MedicineReminder> {
    return this.reminders.update(reminderId, userId, body);
  }

  @Roles('patient')
  @Post('me/medicine-reminders/:reminderId/pause')
  @HttpCode(200)
  pause(
    @CurrentUserId() userId: Types.ObjectId,
    @Param('reminderId') reminderId: string,
  ): Promise<MedicineReminder> {
    return this.reminders.pause(reminderId, userId);
  }

  @Roles('patient')
  @Post('me/medicine-reminders/:reminderId/resume')
  @HttpCode(200)
  resume(
    @CurrentUserId() userId: Types.ObjectId,
    @Param('reminderId') reminderId: string,
  ): Promise<MedicineReminder> {
    return this.reminders.resume(reminderId, userId);
  }

  @Roles('patient')
  @Post('me/medicine-reminders/:reminderId/stop')
  @HttpCode(200)
  stop(
    @CurrentUserId() userId: Types.ObjectId,
    @Param('reminderId') reminderId: string,
  ): Promise<MedicineReminder> {
    return this.reminders.stop(reminderId, userId);
  }

  @Roles('patient')
  @Get('me/doses')
  async listDoses(
    @CurrentUserId() userId: Types.ObjectId,
    @Query() query: Record<string, string | undefined>,
  ): Promise<DoseLogList> {
    const result = await this.doses.listForPatient(userId, {
      ...(query['page'] ? { page: Number(query['page']) } : {}),
      ...(query['limit'] ? { limit: Number(query['limit']) } : {}),
      ...(query['from'] ? { from: query['from'] } : {}),
      ...(query['to'] ? { to: query['to'] } : {}),
      ...(query['status'] ? { status: query['status'] as DoseStatus } : {}),
      ...(query['reminderId'] ? { reminderId: query['reminderId'] } : {}),
    });

    return { data: result.data, meta: { page: result.page, limit: result.limit, total: result.total } };
  }

  @Roles('patient')
  @Post('me/doses/:doseId/log')
  @HttpCode(200)
  logDose(
    @CurrentUserId() userId: Types.ObjectId,
    @Param('doseId') doseId: string,
    @ZodBody(logDoseRequestSchema) body: LogDoseRequest,
  ): Promise<DoseLog> {
    return this.doses.log(doseId, userId, body.action);
  }

  @Roles('patient')
  @Get('me/adherence')
  adherence(
    @CurrentUserId() userId: Types.ObjectId,
    @Query() query: Record<string, string | undefined>,
  ): Promise<AdherenceSummary> {
    return this.doses.summaryFor(userId, {
      ...(query['from'] ? { from: query['from'] } : {}),
      ...(query['to'] ? { to: query['to'] } : {}),
      ...(query['reminderId'] ? { reminderId: query['reminderId'] } : {}),
    });
  }
}
