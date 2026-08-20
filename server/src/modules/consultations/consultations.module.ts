import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { DoctorsModule } from '../doctors/doctors.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { UsersModule } from '../users/users.module';
import { VideoModule } from '../video/video.module';
import { PaymentsCoreModule } from '../payments/payments-core.module';
import { Consultation, ConsultationSchema } from './consultation.schema';
import { ConsultationsController } from './consultations.controller';
import { ConsultationsService } from './consultations.service';
import { FollowUpPlan, FollowUpPlanSchema } from './follow-up-plan.schema';
import { CallSweeper } from './call.sweeper';
import { ReminderSweeper } from './reminder.sweeper';
import { TimeoutSweeper } from './timeout.sweeper';

/**
 * The consultation lifecycle, the follow-up plans it grants, and the sweeper that
 * closes rings nobody answered.
 *
 * `PaymentsCoreModule` rather than `PaymentsModule`: a rejected consultation owes a
 * refund, but the webhook handler in `PaymentsModule` needs *this* module, so importing
 * the whole thing would be a cycle.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Consultation.name, schema: ConsultationSchema },
      { name: FollowUpPlan.name, schema: FollowUpPlanSchema },
    ]),
    DoctorsModule,
    UsersModule,
    PaymentsCoreModule,
    // Phase 6: the push half of the ring, and the RTC token `join` returns.
    NotificationsModule,
    VideoModule,
  ],
  controllers: [ConsultationsController],
  providers: [ConsultationsService, TimeoutSweeper, CallSweeper, ReminderSweeper],
  exports: [ConsultationsService, ReminderSweeper, MongooseModule],
})
export class ConsultationsModule {}
