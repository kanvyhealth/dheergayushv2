import Link from 'next/link';
import { Badge, Table } from '@dheergayush/ui';
import type { DoctorProfile, VerificationStatus } from '@dheergayush/client-ts';

import { withFreshSession } from '@/lib/session';
import { rupees } from '../format';
import { SuspendAccount, VerificationDecision } from './doctor-actions';

export const dynamic = 'force-dynamic';

export default async function AdminDoctorsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}): Promise<React.ReactElement> {
  const params = await searchParams;
  const status = params.status as VerificationStatus | undefined;

  const result = await withFreshSession((api) =>
    api.adminListDoctors(
      { limit: 50, ...(status ? { verificationStatus: status } : {}) },
      { init: { cache: 'no-store' } },
    ),
  );

  return (
    <main id="main" className="dg-shell py-10">
      <h1 className="font-display text-3xl text-dg-text">Doctors</h1>
      <p className="mt-2 max-w-2xl text-sm text-dg-text-muted">
        Doctors appear here after they apply on the public form, or after an admin
        creates them. They stay invisible to patients until their AYUSH registration
        is verified.
      </p>

      <nav aria-label="Filter" className="mt-4 flex gap-2 text-sm">
        <FilterLink href="/admin/doctors" label="All" active={!status} />
        {(['pending', 'verified', 'rejected'] as const).map((value) => (
          <FilterLink
            key={value}
            href={`/admin/doctors?status=${value}`}
            label={value}
            active={status === value}
            testId={`filter-doctors-${value}`}
          />
        ))}
      </nav>

      <div className="mt-8">
        <Table<DoctorProfile>
          caption="Doctor registrations"
          captionHidden
          rowKey={(row) => row.id}
          rows={result.data}
          emptyMessage="No doctors match."
          columns={[
            {
              key: 'doctor',
              header: 'Practitioner',
              render: (row) => (
                <div>
                  <p data-testid={`doctor-name-${row.id}`}>{row.name}</p>
                  {/*
                    The registration number, on the row. It is the thing being verified,
                    and the Telemedicine Practice Guidelines make it the fact that
                    decides whether this person may see a patient at all.
                  */}
                  <p className="text-xs text-dg-text-muted">{row.registrationNumber}</p>
                </div>
              ),
            },
            {
              key: 'specialisations',
              header: 'Specialisations',
              render: (row) => row.specialisations.join(', ') || '—',
            },
            {
              key: 'verification',
              header: 'Verification',
              render: (row) => (
                <span data-testid={`verification-${row.id}`}>
                  <Badge
                    tone={
                      row.verificationStatus === 'verified'
                        ? 'success'
                        : row.verificationStatus === 'rejected'
                          ? 'danger'
                          : 'warning'
                    }
                  >
                    {row.verificationStatus}
                  </Badge>
                </span>
              ),
            },
            {
              key: 'fee',
              header: 'Fee',
              align: 'end',
              render: (row) => (
                <div className="whitespace-nowrap text-end">
                  <p>{rupees(row.consultationFee)}</p>
                  {row.hasPendingChange ? (
                    <p
                      className="text-xs text-dg-text-muted"
                      data-testid={`pending-change-${row.id}`}
                    >
                      change awaiting review
                    </p>
                  ) : null}
                </div>
              ),
            },
            {
              key: 'decide',
              header: 'Actions',
              render: (row) => (
                <div className="flex flex-col gap-2">
                  <Link
                    href={`/admin/doctors/${row.id}`}
                    data-testid={`open-doctor-${row.id}`}
                    className="text-sm text-dg-text-link underline-offset-4 hover:underline"
                  >
                    Open registration
                  </Link>
                  <VerificationDecision
                    doctorId={row.id}
                    registrationNumber={row.registrationNumber}
                  />
                  <SuspendAccount doctorId={row.id} />
                </div>
              ),
            },
          ]}
        />
      </div>
    </main>
  );
}

function FilterLink({
  href,
  label,
  active,
  testId,
}: {
  href: string;
  label: string;
  active: boolean;
  testId?: string;
}): React.ReactElement {
  return (
    <Link
      href={href}
      {...(testId ? { 'data-testid': testId } : {})}
      aria-current={active ? 'page' : undefined}
      className={
        active
          ? 'rounded-full border border-dg-border-strong bg-dg-surface-sunken px-3 py-1 text-dg-text'
          : 'rounded-full border border-dg-border-subtle px-3 py-1 text-dg-text-muted hover:text-dg-text'
      }
    >
      {label}
    </Link>
  );
}
