import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type {
  CreateMedicineReminderRequest,
  MedicineReminder as MedicineReminderDto,
  MedicineReminderInput,
  ReminderStatus,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { AuditService } from '../audit/audit.module';
import { PrescriptionsService } from '../clinical/prescriptions.service';
import { DEFAULT_TIMEZONE, isValidTime, isValidTimezone } from '../doctors/availability';
import { UsersService } from '../users/users.service';
import {
  MedicineReminder,
  type MedicineReminderDocument,
} from './medicine-reminder.schema';
import { nextOccurrence, type ScheduleSpec } from './medicine-reminder.schedule';
import { assertReminderTransition, isAlreadySatisfied } from './reminder.state-machine';

/**
 * How many reminders one patient may have running at once.
 *
 * A cap rather than a policy about medicine: twenty is far past any real regimen, and it
 * exists so a bug or a script cannot fill the sweeper's working set from one account.
 */
const MAX_ACTIVE_REMINDERS = 20;

/** Mongo's duplicate-key error. */
function isDuplicateKey(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;
}

@Injectable()
export class RemindersService {
  constructor(
    @InjectModel(MedicineReminder.name)
    private readonly reminders: Model<MedicineReminder>,
    private readonly prescriptions: PrescriptionsService,
    private readonly users: UsersService,
    private readonly audit: AuditService,
  ) {}

  // ------------------------------------------------------------------ reads --

  async listForPatient(
    patientId: Types.ObjectId,
    query: { page?: number; limit?: number; status?: ReminderStatus },
  ): Promise<{ data: MedicineReminderDto[]; total: number; page: number; limit: number }> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));

    const filter = {
      patientId,
      ...(query.status ? { status: query.status } : {}),
    };

    const [docs, total] = await Promise.all([
      this.reminders
        .find(filter)
        .sort({ status: 1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      this.reminders.countDocuments(filter),
    ]);

    return { data: await this.toDtos(docs), total, page, limit };
  }

  async get(reminderId: string, patientId: Types.ObjectId): Promise<MedicineReminderDto> {
    const doc = await this.require(reminderId, patientId);
    return (await this.toDtos([doc]))[0] as MedicineReminderDto;
  }

  // ----------------------------------------------------------------- writes --

  async create(
    patientId: Types.ObjectId,
    body: CreateMedicineReminderRequest,
  ): Promise<{ reminder: MedicineReminderDto; created: boolean }> {
    /*
      Both or neither. A `prescriptionId` without an index names a document, not a
      medicine, and an index without a prescription names nothing at all. Zod cannot
      express the dependency through the generator, so it is checked here — and the
      schema's own shape means no other write path can bypass it.
    */
    const hasPrescription = Boolean(body.prescriptionId);
    const hasIndex = body.medicineIndex !== undefined && body.medicineIndex !== null;
    if (hasPrescription !== hasIndex) {
      throw new AppException(
        ErrorCode.VALIDATION_FAILED,
        'A reminder from a prescription needs both the prescription and which medicine on it.',
        422,
      );
    }

    const times = this.normaliseTimes(body.times);
    const timezone = await this.resolveTimezone(patientId, body.timezone);
    this.assertDateRange(body.startsOn, body.endsOn ?? null);

    const active = await this.reminders.countDocuments({ patientId, status: 'active' });
    if (active >= MAX_ACTIVE_REMINDERS) {
      throw new AppException(
        ErrorCode.REMINDER_LIMIT_REACHED,
        'You already have the maximum number of active reminders.',
        422,
        { limit: MAX_ACTIVE_REMINDERS, active },
      );
    }

    const snapshot = hasPrescription
      ? await this.snapshotFromPrescription(
          body.prescriptionId as string,
          body.medicineIndex as number,
          patientId,
        )
      : { medicineName: this.requireName(body.medicineName), dosage: null, anupana: null, form: null };

    const doc = new this.reminders({
      patientId,
      prescriptionId: hasPrescription ? new Types.ObjectId(body.prescriptionId) : null,
      medicineIndex: hasPrescription ? body.medicineIndex : null,
      source: hasPrescription ? 'prescription' : 'standalone',
      snapshot,
      times,
      timezone,
      daysOfWeek: [...new Set(body.daysOfWeek ?? [])].sort(),
      startsOn: body.startsOn,
      endsOn: body.endsOn ?? null,
      status: 'active',
    });

    this.refreshNextDue(doc, new Date());

    try {
      await doc.save();
    } catch (error) {
      /*
        The unique partial index caught a second reminder for the same prescribed
        medicine. The right answer to a second tap is the thing that already exists, not
        an error the patient cannot act on — `DpdpService.requestDeletion` sets the
        precedent. `created: false` lets the controller answer 200 instead of 201.
      */
      if (isDuplicateKey(error) && hasPrescription) {
        const existing = await this.reminders.findOne({
          patientId,
          prescriptionId: new Types.ObjectId(body.prescriptionId),
          medicineIndex: body.medicineIndex,
        });
        if (existing) {
          return { reminder: (await this.toDtos([existing]))[0] as MedicineReminderDto, created: false };
        }
      }
      throw error;
    }

    await this.audit.record({
      actorId: patientId,
      actorRole: 'patient',
      action: 'reminder.created',
      entityType: 'medicineReminder',
      entityId: doc._id,
      // Shape, never the medicine name. An audit row is append-only and readable by
      // support; a medicine name in one is a health disclosure that cannot be unwritten.
      after: { source: doc.source, timeCount: times.length, hasEndDate: Boolean(doc.endsOn) },
    });

    return { reminder: (await this.toDtos([doc]))[0] as MedicineReminderDto, created: true };
  }

  async update(
    reminderId: string,
    patientId: Types.ObjectId,
    patch: MedicineReminderInput,
  ): Promise<MedicineReminderDto> {
    const doc = await this.require(reminderId, patientId);

    // A finished course is not a schedule to edit. Reopening one is what `stop` and a
    // new reminder are for — see the note on terminal statuses in the state machine.
    if (doc.status === 'completed' || doc.status === 'cancelled') {
      assertReminderTransition(doc.status, 'active');
    }

    if (patch.times !== undefined) doc.times = this.normaliseTimes(patch.times);
    if (patch.timezone !== undefined) doc.timezone = await this.resolveTimezone(patientId, patch.timezone);
    if (patch.daysOfWeek !== undefined) doc.daysOfWeek = [...new Set(patch.daysOfWeek)].sort();
    if (patch.startsOn !== undefined) doc.startsOn = patch.startsOn;
    if (patch.endsOn !== undefined) doc.endsOn = patch.endsOn;

    this.assertDateRange(doc.startsOn, doc.endsOn);

    /*
      Recomputed from *now*, which is what makes a timezone change behave sanely: a dose
      whose wall-clock time has already passed today in the new zone is skipped rather
      than fired retroactively, and one still ahead fires at its new wall-clock time.
    */
    if (doc.status === 'active') this.refreshNextDue(doc, new Date());

    await doc.save();
    return (await this.toDtos([doc]))[0] as MedicineReminderDto;
  }

  async pause(reminderId: string, patientId: Types.ObjectId): Promise<MedicineReminderDto> {
    return this.transition(reminderId, patientId, 'paused');
  }

  async resume(reminderId: string, patientId: Types.ObjectId): Promise<MedicineReminderDto> {
    return this.transition(reminderId, patientId, 'active');
  }

  async stop(reminderId: string, patientId: Types.ObjectId): Promise<MedicineReminderDto> {
    return this.transition(reminderId, patientId, 'cancelled');
  }

  private async transition(
    reminderId: string,
    patientId: Types.ObjectId,
    to: ReminderStatus,
  ): Promise<MedicineReminderDto> {
    const doc = await this.require(reminderId, patientId);

    // Pausing an already-paused reminder is a no-op; pausing a completed one is still an
    // error, because those mean different things.
    if (!isAlreadySatisfied(doc.status, to)) {
      assertReminderTransition(doc.status, to);
      doc.status = to;

      if (to === 'active') {
        /*
          Resume computes from now and deliberately does **not** back-fill the doses that
          fell due while paused. Being told at 6pm about four doses whose moments have
          passed is noise, and it would score a patient against reminders they had
          explicitly silenced.
        */
        this.refreshNextDue(doc, new Date());
      } else {
        this.clearNextDue(doc);
      }

      await doc.save();

      if (to === 'cancelled') {
        await this.audit.record({
          actorId: patientId,
          actorRole: 'patient',
          action: 'reminder.stopped',
          entityType: 'medicineReminder',
          entityId: doc._id,
          after: { status: doc.status },
        });
      }
    }

    return (await this.toDtos([doc]))[0] as MedicineReminderDto;
  }

  // ------------------------------------------------------- the one writer --

  /**
   * The only place `nextDueAt` and its two companions are assigned.
   *
   * Everything that can change when the next dose falls due — create, a schedule patch, a
   * resume, and the sweeper advancing past a dose it has just fired — comes through here.
   * A second writer is how the cache and the schedule drift apart, and the symptom would
   * be a reminder that fires at the wrong time or not at all.
   *
   * Returns false when the course is over, which the caller turns into `completed`.
   */
  refreshNextDue(doc: MedicineReminderDocument, after: Date): boolean {
    const spec: ScheduleSpec = {
      times: doc.times,
      timezone: doc.timezone,
      daysOfWeek: doc.daysOfWeek,
      startsOn: doc.startsOn,
      endsOn: doc.endsOn,
    };

    const next = nextOccurrence(spec, after);
    if (!next) {
      this.clearNextDue(doc);
      return false;
    }

    doc.nextDueAt = next.instant;
    doc.nextDueLocalDate = next.localDate;
    doc.nextDueTime = next.localTime;
    return true;
  }

  clearNextDue(doc: MedicineReminderDocument): void {
    doc.nextDueAt = null;
    doc.nextDueLocalDate = null;
    doc.nextDueTime = null;
  }

  // ----------------------------------------------------------------- helpers --

  private async require(
    reminderId: string,
    patientId: Types.ObjectId,
  ): Promise<MedicineReminderDocument> {
    const doc = Types.ObjectId.isValid(reminderId)
      ? await this.reminders.findOne({ _id: new Types.ObjectId(reminderId), patientId })
      : null;

    /*
      404, never 403. An id the caller may not see must be indistinguishable from one
      that does not exist, or the endpoint becomes a way to enumerate other people's
      reminders. Same rule as `/reports/{reportId}`.
    */
    if (!doc) throw new AppException(ErrorCode.NOT_FOUND, 'No such reminder.', 404);
    return doc;
  }

  private normaliseTimes(times: string[]): string[] {
    const cleaned = [...new Set(times)].sort();
    if (cleaned.length === 0 || !cleaned.every(isValidTime)) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, 'Reminder times must be HH:mm.', 422);
    }
    return cleaned;
  }

  private assertDateRange(startsOn: string, endsOn: string | null): void {
    if (endsOn && endsOn < startsOn) {
      throw new AppException(
        ErrorCode.VALIDATION_FAILED,
        'A reminder cannot end before it starts.',
        422,
      );
    }
  }

  private requireName(name: string | undefined): string {
    const trimmed = (name ?? '').trim();
    if (!trimmed) {
      throw new AppException(
        ErrorCode.VALIDATION_FAILED,
        'A standalone reminder needs the name of the medicine.',
        422,
      );
    }
    return trimmed;
  }

  /** Falls back to the patient's profile zone, then to the platform default. */
  private async resolveTimezone(patientId: Types.ObjectId, given?: string): Promise<string> {
    if (given) {
      if (!isValidTimezone(given)) {
        throw new AppException(
          ErrorCode.VALIDATION_FAILED,
          'That is not a timezone this server recognises.',
          422,
        );
      }
      return given;
    }

    const user = await this.users.requireById(patientId);
    return user.timezone || DEFAULT_TIMEZONE;
  }

  /**
   * Reads the medicine off the prescription **through `PrescriptionsService`**, never by
   * importing its model — the cross-module rule. That also means the ownership check
   * ("is this the caller's prescription") stays in the module that owns the answer.
   */
  private async snapshotFromPrescription(
    prescriptionId: string,
    medicineIndex: number,
    patientId: Types.ObjectId,
  ): Promise<{
    medicineName: string;
    dosage: string | null;
    anupana: string | null;
    form: MedicineReminderDocument['snapshot']['form'];
  }> {
    const prescription = await this.prescriptions.get(prescriptionId, {
      userId: patientId,
      role: 'patient',
    });

    const medicine = prescription.medicines?.[medicineIndex];
    if (!medicine) {
      throw new AppException(
        ErrorCode.VALIDATION_FAILED,
        'That prescription has no medicine at that position.',
        422,
      );
    }

    return {
      medicineName: medicine.name,
      dosage: medicine.dosage ?? null,
      anupana: medicine.anupana ?? null,
      form: medicine.form ?? null,
    };
  }

  /**
   * Adds `prescriptionSuperseded` to each row.
   *
   * Asked of `PrescriptionsService` rather than read from the prescriptions collection,
   * and only for the ids on this page. The reminder is **not** stopped when its
   * prescription is corrected — it is about a medicine, and silently ending somebody's
   * course because their Vaidya fixed a typo in the dosage text is the wrong failure. The
   * client shows a banner instead.
   */
  private async toDtos(docs: MedicineReminderDocument[]): Promise<MedicineReminderDto[]> {
    const superseded = new Map<string, boolean>();
    await Promise.all(
      docs
        .filter((doc) => doc.prescriptionId)
        .map(async (doc) => {
          const id = (doc.prescriptionId as Types.ObjectId).toString();
          if (superseded.has(id)) return;
          superseded.set(id, await this.prescriptions.isSuperseded(doc.prescriptionId as Types.ObjectId));
        }),
    );

    return docs.map((doc) => ({
      id: doc._id.toString(),
      source: doc.source,
      ...(doc.prescriptionId ? { prescriptionId: doc.prescriptionId.toString() } : {}),
      medicineIndex: doc.medicineIndex,
      snapshot: {
        medicineName: doc.snapshot.medicineName,
        dosage: doc.snapshot.dosage,
        anupana: doc.snapshot.anupana,
        ...(doc.snapshot.form ? { form: doc.snapshot.form } : {}),
      },
      times: doc.times,
      timezone: doc.timezone,
      daysOfWeek: doc.daysOfWeek,
      startsOn: doc.startsOn,
      endsOn: doc.endsOn,
      status: doc.status,
      nextDueAt: doc.nextDueAt ? doc.nextDueAt.toISOString() : null,
      prescriptionSuperseded: doc.prescriptionId
        ? (superseded.get(doc.prescriptionId.toString()) ?? false)
        : false,
      createdAt: (doc.get('createdAt') as Date).toISOString(),
    }));
  }

  // ------------------------------------------------------------------- DPDP --

  /** Every reminder this patient holds, for the data export. */
  async listAllForExport(patientId: Types.ObjectId): Promise<MedicineReminderDto[]> {
    const docs = await this.reminders.find({ patientId }).sort({ createdAt: -1 });
    return this.toDtos(docs);
  }
}
