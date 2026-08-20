import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type {
  AvailableSlot,
  DoctorAvailability as DoctorAvailabilityDto,
  DoctorAvailabilityInput,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { DoctorAvailability } from './doctor-availability.schema';
import { DEFAULT_TIMEZONE, nextAvailableSlots, validateSchedule } from './availability';

@Injectable()
export class AvailabilityService {
  constructor(
    @InjectModel(DoctorAvailability.name)
    private readonly schedules: Model<DoctorAvailability>,
  ) {}

  async get(doctorId: Types.ObjectId): Promise<DoctorAvailabilityDto> {
    const record = await this.schedules.findOne({ doctorId }).lean();

    // An absent schedule is an empty one, not a 404. A newly created doctor has not
    // set hours yet, and that is a normal state the editor has to be able to open.
    return {
      doctorId: doctorId.toString(),
      timezone: record?.timezone ?? DEFAULT_TIMEZONE,
      weekly: (record?.weekly ?? []).map((day) => ({
        dayOfWeek: day.dayOfWeek,
        slots: day.slots.map((slot) => ({ start: slot.start, end: slot.end })),
      })),
      overrides: (record?.overrides ?? []).map((entry) => ({
        date: entry.date,
        isUnavailable: entry.isUnavailable,
        slots: entry.slots.map((slot) => ({ start: slot.start, end: slot.end })),
      })),
    };
  }

  /**
   * Replaces the whole schedule.
   *
   * A PUT, not a PATCH: a week of hours is edited as a unit, and merging partial
   * updates into it is how a Tuesday nobody meant to keep survives three edits.
   *
   * Validation happens here rather than only in Zod because the interesting rules are
   * relational — slots must not overlap and must end after they start — and a schema
   * that could express that would be unreadable.
   */
  async replace(
    doctorId: Types.ObjectId,
    input: DoctorAvailabilityInput,
  ): Promise<DoctorAvailabilityDto> {
    const problems = validateSchedule(input.weekly);

    if (problems.length > 0) {
      throw new AppException(
        ErrorCode.VALIDATION_FAILED,
        'That schedule cannot be saved.',
        422,
        { problems },
      );
    }

    await this.schedules.updateOne(
      { doctorId },
      {
        $set: {
          timezone: input.timezone || DEFAULT_TIMEZONE,
          weekly: input.weekly,
          overrides: input.overrides ?? [],
        },
      },
      { upsert: true },
    );

    return this.get(doctorId);
  }

  /** The openings shown on the public profile, so an out-of-hours visitor knows when to return. */
  async nextSlots(doctorId: Types.ObjectId, limit = 5): Promise<AvailableSlot[]> {
    const record = await this.schedules.findOne({ doctorId }).lean();
    if (!record) return [];

    return nextAvailableSlots(
      {
        timezone: record.timezone || DEFAULT_TIMEZONE,
        weekly: record.weekly,
        overrides: record.overrides,
      },
      new Date(),
      limit,
    );
  }
}
