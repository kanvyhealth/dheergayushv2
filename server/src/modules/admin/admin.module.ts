import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { AuditLog, AuditLogSchema } from '../audit/audit-log.schema';
import { Consultation, ConsultationSchema } from '../consultations/consultation.schema';
import { ConsultationsModule } from '../consultations/consultations.module';
import { DoctorsModule } from '../doctors/doctors.module';
import { PaymentsCoreModule } from '../payments/payments-core.module';
import { ReviewsModule } from '../reviews/reviews.module';
import { StoreModule } from '../store/store.module';
import { PayoutsModule } from '../payouts/payouts.module';
import { UploadsModule } from '../uploads/uploads.module';
import { UsersModule } from '../users/users.module';
import { AdminController } from './admin.controller';
import { AdminDoctorsController } from './admin-doctors.controller';
import { AdminDoctorsService } from './admin-doctors.service';
import { AdminService } from './admin.service';

/**
 * The admin surface (phase 10, tasks 1–9).
 *
 * The dashboard route used to live here as a 501 so that the phase-3 role guard could be
 * verified against a real registered path. It is now real; the reason it was registered
 * early still holds and is worth keeping in mind — **authorization is not part of the
 * handler**, and a route that answers 404 to a patient tells a prober "no such thing"
 * and tells the verification nothing.
 *
 * Two models are registered here rather than reached through a service, and both are
 * deliberate exceptions to the cross-module rule:
 *
 * - **`AuditLog`** has no read service anywhere else, and never will. `AuditService`
 *   exposes `record()` and nothing more, which is what makes the collection append-only
 *   by construction rather than by convention. Giving that service a `find()` would put
 *   a read path next to the write path, which is the shape that eventually grows an
 *   update.
 * - **`Consultation`** is read here for aggregation only — the funnel and the per-doctor
 *   earnings. `ConsultationsService` owns every *transition*; a `$group` over historical
 *   rows is a reporting query, and routing it through the service would mean adding an
 *   aggregation method there for every chart this screen grows.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AuditLog.name, schema: AuditLogSchema },
      { name: Consultation.name, schema: ConsultationSchema },
    ]),
    DoctorsModule,
    ConsultationsModule,
    StoreModule,
    // `PaymentsCoreModule`, not `PaymentsModule`: the admin needs `RefundsService`,
    // and it is the same entry point the automatic refunds use — so the unique-index
    // double-guard (CLAUDE.md rule 6) covers a manual refund exactly as it covers a
    // timeout refund. Importing the outer module would drag in the webhook controller.
    PaymentsCoreModule,
    ReviewsModule,
    // The verification screen assembles a practitioner from five owners; each is read
    // through the service that owns it rather than by reaching for its model.
    UsersModule,
    UploadsModule,
    // For the masked payout summary on the verification screen and the audited reveal.
    PayoutsModule,
  ],
  controllers: [AdminController, AdminDoctorsController],
  providers: [AdminService, AdminDoctorsService],
})
export class AdminModule {}
