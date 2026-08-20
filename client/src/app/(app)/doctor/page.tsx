import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Search, Users } from 'lucide-react';
import type { DoctorPatientList } from '@dheergayush/client-ts';

import {
  DateText,
  EmptyState,
  PageHeader,
  Panel,
  Pagination,
  Pill,
  ResponsiveTable,
} from '@/components/ui/primitives';
import { ApiError, userApi } from '@/lib/session';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 20;

async function load(
  page: number,
  q: string | undefined,
): Promise<DoctorPatientList | null | 'forbidden'> {
  const api = await userApi();
  if (!api) return null;

  try {
    return await api.listMyPatients(
      { page, limit: PAGE_SIZE, ...(q ? { q } : {}) },
      { init: { cache: 'no-store' } },
    );
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 403 || error.status === 404) return 'forbidden';
      if (error.status === 401) return null;
    }
    throw error;
  }
}

/**
 * The practitioner's own patients.
 *
 * Everybody on this list has been treated by the practitioner viewing it — the API
 * derives it from their own consultations and takes no patient id, so there is no
 * parameter through which the list could be widened. A patient they have never seen
 * answers 404 on the detail route, not 403, because a 403 would confirm the person
 * exists.
 *
 * The row shows what a clinician actually scans for before opening a file: when they
 * were last seen, how many times, and what the last diagnosis was.
 */
export default async function DoctorPatientsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string }>;
}): Promise<React.ReactElement> {
  const params = await searchParams;
  const page = Math.max(1, Number(params.page) || 1);
  const q = params.q?.trim() || undefined;

  const result = await load(page, q);

  if (result === null) redirect('/login?next=/doctor/patients');
  if (result === 'forbidden') redirect('/home');

  return (
    <main id="main" className="min-h-screen bg-dg-surface-sunken">
      <div className="dg-shell space-y-5 py-6 md:space-y-6 md:py-8">
        <PageHeader
          icon={Users}
          eyebrow="Your practice"
          title="Patients"
          description="Everyone you have consulted with, most recently seen first."
          testId="patients-heading"
        />

        <form
          method="get"
          role="search"
          className="flex flex-wrap items-center gap-2"
          action="/doctor/patients"
        >
          <label htmlFor="patient-search" className="sr-only">
            Search patients by name
          </label>
          <div className="relative flex-1 sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-dg-text-muted"
              aria-hidden="true"
              strokeWidth={1.5}
            />
            <input
              id="patient-search"
              name="q"
              type="search"
              defaultValue={q ?? ''}
              placeholder="Search by name"
              data-testid="patient-search"
              className="h-11 w-full rounded-lg border border-dg-border-subtle bg-white pl-9 pr-3 text-sm text-dg-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-dg-border-focus"
            />
          </div>
          <button type="submit" className="landing-solid-btn min-h-touch px-6">
            Search
          </button>
          {q ? (
            <Link href="/doctor/patients" className="landing-outline-btn min-h-touch px-5">
              Clear
            </Link>
          ) : null}
        </form>

        <Panel testId="patient-list">
          <ResponsiveTable
            rows={result.data}
            rowKey={(patient) => patient.patientId}
            empty={
              <EmptyState
                icon={Users}
                title={q ? 'No patients match that search' : 'No patients yet'}
                description={
                  q
                    ? 'Try a different name, or clear the search to see everyone.'
                    : 'Patients appear here once you have completed a consultation with them.'
                }
                testId="patients-empty"
              />
            }
            columns={[
              {
                key: 'name',
                header: 'Patient',
                render: (patient) => (
                  <Link
                    href={`/doctor/patients/${patient.patientId}`}
                    data-testid={`open-patient-${patient.patientId}`}
                    className="font-medium text-dg-text-link underline-offset-4 hover:underline"
                  >
                    {patient.name}
                  </Link>
                ),
              },
              {
                key: 'age',
                header: 'Age / sex',
                render: (patient) => (
                  <span className="text-dg-text-muted">
                    {patient.age === null || patient.age === undefined ? '—' : patient.age}
                    {patient.gender ? ` · ${patient.gender}` : ''}
                  </span>
                ),
              },
              {
                key: 'last',
                header: 'Last seen',
                render: (patient) => <DateText iso={patient.lastConsultationAt} />,
              },
              {
                key: 'count',
                header: 'Consultations',
                align: 'end',
                render: (patient) => patient.consultations,
              },
              {
                key: 'rx',
                header: 'Prescriptions',
                align: 'end',
                render: (patient) => patient.prescriptions ?? 0,
              },
              {
                key: 'diagnosis',
                header: 'Last diagnosis',
                render: (patient) =>
                  patient.lastDiagnosis ? (
                    <Pill>{patient.lastDiagnosis}</Pill>
                  ) : (
                    <span className="text-dg-text-muted">—</span>
                  ),
              },
            ]}
            card={(patient) => (
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <Link
                    href={`/doctor/patients/${patient.patientId}`}
                    className="font-medium text-dg-text-link underline-offset-4 hover:underline"
                  >
                    {patient.name}
                  </Link>
                  {patient.lastDiagnosis ? <Pill>{patient.lastDiagnosis}</Pill> : null}
                </div>
                <p className="text-xs text-dg-text-muted">
                  {patient.age === null || patient.age === undefined ? '' : `${patient.age} · `}
                  {patient.gender ? `${patient.gender} · ` : ''}
                  {patient.consultations} consultation
                  {patient.consultations === 1 ? '' : 's'} · last seen{' '}
                  <DateText iso={patient.lastConsultationAt} />
                </p>
              </div>
            )}
          />

          <Pagination
            page={result.meta.page}
            limit={result.meta.limit}
            total={result.meta.total}
            hrefFor={(next) =>
              `/doctor/patients?page=${next}${q ? `&q=${encodeURIComponent(q)}` : ''}`
            }
          />
        </Panel>
      </div>
    </main>
  );
}
