import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import type { DoseLog as DoseLogDto, MedicineReminder as MedicineReminderDto } from '@dheergayush/contracts';

import { DoseLog } from './dose-log.schema';
import { DosesService } from './doses.service';
import { MedicineReminder } from './medicine-reminder.schema';
import { RemindersService } from './reminders.service';

/**
 * The module's face to the rest of the platform.
 *
 * `DpdpService` must not import another module's Mongoose model, so erasure and export
 * both come through here. That is also what keeps the export self-maintaining: a field
 * added to a reminder appears in the data export without anybody editing `dpdp`.
 */
@Injectable()
export class MedicationService {
  constructor(
    @InjectModel(MedicineReminder.name)
    private readonly reminders: Model<MedicineReminder>,
    @InjectModel(DoseLog.name)
    private readonly doses: Model<DoseLog>,
    private readonly remindersService: RemindersService,
    private readonly dosesService: DosesService,
  ) {}

  /**
   * Erases a patient's reminders and dose history.
   *
   * **Hard delete, and inside the caller's transaction.** These are the patient's own
   * record about themselves — unlike a prescription there is no statutory basis to keep
   * them, so there is nothing to detach and nothing to anonymise. Taking the session
   * means a partial erasure that left dose logs behind cannot happen, which is the exact
   * failure `DpdpService`'s transaction exists to prevent.
   */
  async eraseFor(userId: Types.ObjectId, session: ClientSession): Promise<void> {
    await this.doses.deleteMany({ patientId: userId }, { session });
    await this.reminders.deleteMany({ patientId: userId }, { session });
  }

  listRemindersForExport(userId: Types.ObjectId): Promise<MedicineReminderDto[]> {
    return this.remindersService.listAllForExport(userId);
  }

  listDosesForExport(userId: Types.ObjectId): Promise<DoseLogDto[]> {
    return this.dosesService.listAllForExport(userId);
  }
}
