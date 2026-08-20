import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { ConsultationsModule } from '../consultations/consultations.module';
import { DoctorsModule } from '../doctors/doctors.module';
import { UploadsModule } from '../uploads/uploads.module';
import { UsersModule } from '../users/users.module';
import { ClinicalController } from './clinical.controller';
import { ConsultationNotes, ConsultationNotesSchema } from './consultation-notes.schema';
import { MedicalReport, MedicalReportSchema } from './medical-report.schema';
import { NotesService } from './notes.service';
import { PatientContextService } from './patient-context.service';
import { Prescription, PrescriptionSchema } from './prescription.schema';
import { PrescriptionPdfService } from './prescription-pdf.service';
import { PrescriptionsService } from './prescriptions.service';
import { ReportsService } from './reports.service';

/**
 * What the patient takes home.
 *
 * Depends on `ConsultationsModule` in one direction only, and for one thing: the
 * definition of "a party to this consultation". Every authorisation decision in this
 * module reduces to that question, and asking the owning service means there is one
 * answer rather than a copy here that drifts. Nothing in consultations imports this.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: MedicalReport.name, schema: MedicalReportSchema },
      { name: ConsultationNotes.name, schema: ConsultationNotesSchema },
      { name: Prescription.name, schema: PrescriptionSchema },
    ]),
    ConsultationsModule,
    DoctorsModule,
    UsersModule,
    UploadsModule,
  ],
  controllers: [ClinicalController],
  providers: [
    ReportsService,
    NotesService,
    PrescriptionsService,
    PrescriptionPdfService,
    PatientContextService,
  ],
  exports: [ReportsService, PrescriptionsService, PatientContextService, MongooseModule],
})
export class ClinicalModule {}
