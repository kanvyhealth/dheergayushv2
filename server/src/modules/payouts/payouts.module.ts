import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { Consultation, ConsultationSchema } from '../consultations/consultation.schema';
import { ConsultationsModule } from '../consultations/consultations.module';
import { DoctorsModule } from '../doctors/doctors.module';
import { Refund, RefundSchema } from '../payments/refund.schema';
import { UsersModule } from '../users/users.module';
import { AdminPayoutsController } from './admin-payouts.controller';
import {
  DoctorPayoutDetails,
  DoctorPayoutDetailsSchema,
} from './doctor-payout-details.schema';
import { DoctorPayout, DoctorPayoutSchema } from './doctor-payout.schema';
import { EarningsService } from './earnings.service';
import { PayoutDetailsService } from './payout-details.service';
import { DoctorEarningsController } from './payouts.controller';
import { PayoutsService } from './payouts.service';

/**
 * Consultation revenue, practitioner earnings, and the payout ledger.
 *
 * A module of its own rather than fields on `doctors` or methods on `payments`,
 * because it is genuinely about the relationship between the two: it reads
 * consultations, refunds and doctors, and owns nothing except `doctorPayouts`.
 *
 * **`Consultation` and `Refund` are registered here rather than reached through their
 * services**, and both are the same deliberate exception `AdminModule` already
 * documents. Everything this module does with them is a **read for aggregation**:
 * `ConsultationsService` owns every transition and `RefundsService` owns every refund,
 * and neither is touched from here. Routing a reporting `$lookup` through a service
 * would mean adding an aggregation method to it for every figure an earnings screen
 * grows.
 *
 * Note what is absent: any Razorpay client, and any import that could reach one. A
 * payout in this system is a record of a transfer somebody made at a bank, not an
 * instruction to move money — and the module graph is what keeps that honest.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: DoctorPayout.name, schema: DoctorPayoutSchema },
      { name: DoctorPayoutDetails.name, schema: DoctorPayoutDetailsSchema },
      { name: Consultation.name, schema: ConsultationSchema },
      { name: Refund.name, schema: RefundSchema },
    ]),
    DoctorsModule,
    // For the dashboard's ringing queue and today's counts — through the owning
    // service, because those are questions about live consultation state rather than
    // historical aggregation.
    ConsultationsModule,
    UsersModule,
  ],
  controllers: [DoctorEarningsController, AdminPayoutsController],
  providers: [EarningsService, PayoutsService, PayoutDetailsService],
  exports: [EarningsService, PayoutsService, PayoutDetailsService],
})
export class PayoutsModule {}
