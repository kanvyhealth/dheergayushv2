import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { AuditModule } from '../audit/audit.module';
import { ClinicalModule } from '../clinical/clinical.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { UsersModule } from '../users/users.module';
import { DoseLog, DoseLogSchema } from './dose-log.schema';
import { DoseSweeper } from './dose.sweeper';
import { DosesService } from './doses.service';
import { MedicationController } from './medication.controller';
import { MedicationService } from './medication.service';
import { MedicineReminder, MedicineReminderSchema } from './medicine-reminder.schema';
import { RemindersService } from './reminders.service';

/**
 * What the patient does with a prescription after the call ends.
 *
 * A module of its own rather than part of `clinical`, and the split is along ownership:
 * `clinical` holds a practitioner's records *about* a patient — notes, prescriptions,
 * reports — and this holds a patient's record about *themselves*. They have different
 * authors, different authorisation rules, and different obligations under the DPDP Act:
 * a prescription is kept for three years, a reminder is erased on request.
 *
 * The dependency on `ClinicalModule` points one way and is for one thing: reading the
 * medicine off a prescription to snapshot it. Nothing in clinical imports this.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: MedicineReminder.name, schema: MedicineReminderSchema },
      { name: DoseLog.name, schema: DoseLogSchema },
    ]),
    ClinicalModule,
    NotificationsModule,
    UsersModule,
    AuditModule,
  ],
  controllers: [MedicationController],
  providers: [RemindersService, DosesService, MedicationService, DoseSweeper],
  /*
    `DoseSweeper` is exported so an integration spec can drive `sweep(now)` with its own
    clock rather than waiting on an interval — the same reason `ConsultationsModule`
    exports its sweepers.

    `MedicationService` is the seam the DPDP module erases and exports through, so it
    never touches these models directly.
  */
  exports: [MedicationService, DoseSweeper],
})
export class MedicationModule {}
