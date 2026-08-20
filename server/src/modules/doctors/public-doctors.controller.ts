import { Controller, Get, Param, Query } from '@nestjs/common';
import type { DoctorList, DoctorSort, PublicDoctorDetail } from '@dheergayush/contracts';

import { Public } from '../auth/auth.decorators';
import { DoctorsService } from './doctors.service';

const SORTS: readonly DoctorSort[] = ['rating', 'fee_asc', 'fee_desc', 'experience'];

/**
 * Doctor search and profiles, unauthenticated.
 *
 * These two endpoints are the ones Google sees. They are `@Public()` and server-rendered
 * by Next, so the page has doctors' names in its HTML rather than in a fetch that runs
 * after hydration — the phase-4 spec reads the raw response to prove it.
 */
@Public()
@Controller('public/doctors')
export class PublicDoctorsController {
  constructor(private readonly doctors: DoctorsService) {}

  /**
   * Query parameters are parsed here rather than with a Zod body schema — there is no
   * body. They are coerced defensively: everything in a query string is a string, and
   * `minFee=abc` must narrow to "no filter" rather than to `NaN`, which Mongo compares
   * against nothing at all and silently returns an empty list for.
   */
  @Get()
  list(@Query() query: Record<string, string | undefined>): Promise<DoctorList> {
    return this.doctors.search({
      page: positiveInt(query['page']),
      limit: positiveInt(query['limit']),
      ...(query['specialisation'] ? { specialisation: query['specialisation'] } : {}),
      ...(query['language'] ? { language: query['language'] } : {}),
      ...(query['city'] ? { city: query['city'] } : {}),
      ...(query['state'] ? { state: query['state'] } : {}),
      minFee: nonNegativeInt(query['minFee']),
      maxFee: nonNegativeInt(query['maxFee']),
      // Only the literal string "true" enables it. `availableNow=false` reading as
      // truthy is the classic query-string bug.
      availableNow: query['availableNow'] === 'true',
      ...(isSort(query['sort']) ? { sort: query['sort'] } : {}),
    });
  }

  @Get(':doctorId')
  detail(@Param('doctorId') doctorId: string): Promise<PublicDoctorDetail> {
    return this.doctors.publicDetail(doctorId);
  }
}

function positiveInt(value: string | undefined): number | undefined {
  const parsed = Number(value);
  return value !== undefined && Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function nonNegativeInt(value: string | undefined): number | undefined {
  const parsed = Number(value);
  return value !== undefined && Number.isInteger(parsed) && parsed >= 0 ? parsed : undefined;
}

function isSort(value: string | undefined): value is DoctorSort {
  return value !== undefined && (SORTS as readonly string[]).includes(value);
}
