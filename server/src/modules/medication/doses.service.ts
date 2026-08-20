import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type {
  AdherenceSummary,
  DoseLog as DoseLogDto,
  DoseLogAction,
  DoseStatus,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { zonedNow } from '../doctors/availability';
import { summarise, type DoseCounts } from './adherence';
import { DoseLog, type DoseLogDocument } from './dose-log.schema';
import { assertDoseTransition, isAlreadySatisfied } from './reminder.state-machine';

/** The adherence window, and its ceiling. */
const DEFAULT_WINDOW_DAYS = 30;
const MAX_WINDOW_DAYS = 90;

@Injectable()
export class DosesService {
  constructor(
    @InjectModel(DoseLog.name)
    private readonly doses: Model<DoseLog>,
  ) {}

  async listForPatient(
    patientId: Types.ObjectId,
    query: {
      page?: number;
      limit?: number;
      from?: string;
      to?: string;
      status?: DoseStatus;
      reminderId?: string;
    },
  ): Promise<{ data: DoseLogDto[]; total: number; page: number; limit: number }> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));

    const filter: Record<string, unknown> = { patientId };
    if (query.status) filter['status'] = query.status;
    if (query.reminderId && Types.ObjectId.isValid(query.reminderId)) {
      filter['reminderId'] = new Types.ObjectId(query.reminderId);
    }
    const range = this.range(query.from, query.to);
    filter['dueAt'] = { $gte: range.from, $lt: range.to };

    const [docs, total] = await Promise.all([
      this.doses
        .find(filter)
        .sort({ dueAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      this.doses.countDocuments(filter),
    ]);

    return { data: docs.map(toDoseDto), total, page, limit };
  }

  /**
   * Records what the patient did with a dose.
   *
   * The wire enum is `DoseLogAction` (`taken | skipped`), narrower than the stored
   * `DoseStatus`, so a client can never assert `missed` or reset one to `pending`. The
   * transition table decides the rest — including the back-fill from `missed`, which is
   * the case for somebody who took their medicine and did not reach for their phone.
   */
  async log(
    doseId: string,
    patientId: Types.ObjectId,
    action: DoseLogAction,
  ): Promise<DoseLogDto> {
    const doc = Types.ObjectId.isValid(doseId)
      ? await this.doses.findOne({ _id: new Types.ObjectId(doseId), patientId })
      : null;

    // 404 rather than 403, for the same reason as everywhere else.
    if (!doc) throw new AppException(ErrorCode.NOT_FOUND, 'No such dose.', 404);

    /*
      Logging the same thing twice returns the row unchanged rather than answering 409. A
      retried tap on a flaky connection is not a failure, and the patient tapping "taken"
      again has told us nothing new.
    */
    if (!isAlreadySatisfied(doc.status, action)) {
      assertDoseTransition(doc.status, action);
      doc.status = action;
      doc.actedAt = new Date();
      await doc.save();
    }

    return toDoseDto(doc);
  }

  /**
   * Adherence over a window, computed on read.
   *
   * Two queries rather than one: a `$group` by status for the counts, and a second pass
   * over local dates for the streak. Both are served by `{ patientId: 1, dueAt: -1 }`, and
   * the window is capped so neither can turn into a collection scan.
   */
  async summaryFor(
    patientId: Types.ObjectId,
    query: { from?: string; to?: string; reminderId?: string },
  ): Promise<AdherenceSummary> {
    const range = this.range(query.from, query.to);
    const match: Record<string, unknown> = {
      patientId,
      dueAt: { $gte: range.from, $lt: range.to },
    };
    if (query.reminderId && Types.ObjectId.isValid(query.reminderId)) {
      match['reminderId'] = new Types.ObjectId(query.reminderId);
    }

    const grouped = await this.doses.aggregate<{ _id: DoseStatus; count: number }>([
      { $match: match },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);

    const counts: DoseCounts = { pending: 0, taken: 0, skipped: 0, missed: 0 };
    for (const row of grouped) counts[row._id] = row.count;

    /*
      A day is "perfect" when it had at least one dose and every dose that came due on it
      was taken. Grouping by the stored `localDate` rather than by `dueAt` is what makes
      that mean "a day where the patient was", not "a day in UTC".
    */
    const byDay = await this.doses.aggregate<{ _id: string; total: number; taken: number }>([
      { $match: { ...match, status: { $ne: 'pending' } } },
      {
        $group: {
          _id: '$localDate',
          total: { $sum: 1 },
          taken: { $sum: { $cond: [{ $eq: ['$status', 'taken'] }, 1, 0] } },
        },
      },
      { $sort: { _id: -1 } },
    ]);

    const perfectDaysDescending = byDay
      .filter((day) => day.total > 0 && day.total === day.taken)
      .map((day) => day._id);

    // Yesterday in the patient's own reckoning. The streak stops at yesterday so a day
    // still in progress cannot break it — see `adherence.ts`.
    const yesterdayInstant = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const timezone = (await this.doses.findOne({ patientId }).sort({ dueAt: -1 }))?.timezone;

    return summarise({
      counts,
      from: range.from,
      to: range.to,
      perfectDaysDescending,
      yesterday: zonedNow(yesterdayInstant, timezone).date,
    });
  }

  /** Every dose this patient holds, for the data export. */
  async listAllForExport(patientId: Types.ObjectId): Promise<DoseLogDto[]> {
    const docs = await this.doses.find({ patientId }).sort({ dueAt: -1 });
    return docs.map(toDoseDto);
  }

  /**
   * Clamps the window.
   *
   * Defaults to the last 30 days and refuses to look back more than 90 — an unbounded
   * `from` is how a read endpoint becomes a collection scan somebody can trigger from a
   * URL bar.
   */
  private range(from?: string, to?: string): { from: Date; to: Date } {
    const end = to ? new Date(to) : new Date();
    const requestedStart = from ? new Date(from) : new Date(end.getTime() - DEFAULT_WINDOW_DAYS * 86_400_000);
    const floor = new Date(end.getTime() - MAX_WINDOW_DAYS * 86_400_000);

    return {
      from: requestedStart < floor ? floor : requestedStart,
      to: end,
    };
  }
}

export function toDoseDto(doc: DoseLogDocument): DoseLogDto {
  return {
    id: doc._id.toString(),
    reminderId: doc.reminderId.toString(),
    medicineName: doc.medicineName,
    dueAt: doc.dueAt.toISOString(),
    localDate: doc.localDate,
    localTime: doc.localTime,
    timezone: doc.timezone,
    status: doc.status,
    actedAt: doc.actedAt ? doc.actedAt.toISOString() : null,
  };
}
