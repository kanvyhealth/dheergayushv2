import { BadgeCheck } from 'lucide-react';
import type { DoctorProfileChange, DoctorProfileChangeList } from '@dheergayush/client-ts';

import {
  DateText,
  EmptyState,
  FilterLink,
  PageHeader,
  Panel,
  Pill,
} from '@/components/ui/primitives';
import { withFreshSession } from '@/lib/session';
import { ChangeDecision } from './change-decision';

export const dynamic = 'force-dynamic';

const STATUSES = ['pending', 'approved', 'rejected'] as const;

/** Field keys → what an admin should read them as. */
const FIELD_LABELS: Record<string, string> = {
  name: 'Full name',
  specialisations: 'Specialisations',
  qualifications: 'Qualifications',
  registrationNumber: 'AYUSH registration number',
  registrationCouncil: 'Council',
  city: 'City',
  state: 'State',
  experienceYears: 'Years of experience',
  consultationFee: 'Consultation fee',
  photoObjectKey: 'Profile photo',
  documents: 'Verification documents',
};

/**
 * The practitioner profile approval queue.
 *
 * This screen exists because the values on it are what a patient chooses a Vaidya on
 * and agrees to pay. A specialisation, a registration number and a fee all now wait
 * here — where before only the fee did, and everything else reached patients unreviewed.
 *
 * The layout is a **diff, not a form**. An admin's job is to decide whether a change is
 * acceptable, which means seeing exactly what is changing and nothing else: only the
 * fields in the request are shown, current on the left, requested on the right. A
 * screen that showed the whole profile with one altered row is a screen where the
 * altered row gets missed.
 */
export default async function AdminProfileChangesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}): Promise<React.ReactElement> {
  const params = await searchParams;
  const status = STATUSES.includes(params.status as (typeof STATUSES)[number])
    ? (params.status as (typeof STATUSES)[number])
    : 'pending';

  const changes = (await withFreshSession((api) =>
    api.adminListProfileChanges({ status, limit: 50 }, { init: { cache: 'no-store' } }),
  )) as DoctorProfileChangeList;

  return (
    <main id="main" className="dg-shell space-y-5 py-6 md:space-y-6 md:py-8">
      <PageHeader
        icon={BadgeCheck}
        eyebrow="Practitioners"
        title="Profile changes"
        description="Requested changes to what patients see. The published profile — including the fee patients are charged — is unchanged until you approve."
        testId="changes-heading"
      />

      <nav aria-label="Filter" className="flex flex-wrap gap-2">
        {STATUSES.map((value) => (
          <FilterLink
            key={value}
            href={`/admin/profile-changes?status=${value}`}
            label={value}
            active={status === value}
            testId={`filter-changes-${value}`}
          />
        ))}
      </nav>

      {changes.data.length === 0 ? (
        <Panel>
          <EmptyState
            icon={BadgeCheck}
            title={status === 'pending' ? 'Nothing waiting for review' : `No ${status} changes`}
            description={
              status === 'pending'
                ? 'When a practitioner asks to change their fee, specialisations or registration, it appears here.'
                : undefined
            }
            testId="changes-empty"
          />
        </Panel>
      ) : (
        <div className="grid gap-4">
          {changes.data.map((change) => (
            <ChangeCard key={change.id} change={change} />
          ))}
        </div>
      )}
    </main>
  );
}

function ChangeCard({ change }: { change: DoctorProfileChange }): React.ReactElement {
  const fields = Object.keys(change.requested);

  return (
    <Panel testId={`change-${change.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display text-lg text-dg-ink-900">{change.doctorName}</p>
          <p className="mt-0.5 text-sm text-dg-text-muted">
            Requested <DateText iso={change.createdAt} withTime />
          </p>
        </div>
        <Pill
          tone={
            change.status === 'approved'
              ? 'success'
              : change.status === 'rejected'
                ? 'danger'
                : 'warning'
          }
        >
          {change.status}
        </Pill>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-dg-border-subtle">
              <th scope="col" className="px-3 py-2 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-dg-text-muted">
                Field
              </th>
              <th scope="col" className="px-3 py-2 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-dg-text-muted">
                Currently published
              </th>
              <th scope="col" className="px-3 py-2 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-dg-saffron-700">
                Requested
              </th>
            </tr>
          </thead>
          <tbody>
            {fields.map((field) => (
              <tr key={field} className="border-b border-dg-border-subtle last:border-0">
                <th scope="row" className="px-3 py-2.5 text-start font-medium text-dg-ink-900">
                  {FIELD_LABELS[field] ?? field}
                </th>
                <td className="px-3 py-2.5 text-dg-text-muted" data-testid={`current-${field}`}>
                  {renderValue(field, (change.current as Record<string, unknown>)[field])}
                </td>
                <td
                  className="bg-dg-saffron-50/50 px-3 py-2.5 font-medium text-dg-ink-900"
                  data-testid={`requested-${field}`}
                >
                  {renderValue(field, (change.requested as Record<string, unknown>)[field])}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {change.reviewerNote ? (
        <p className="mt-4 rounded-lg border border-dg-border-subtle bg-dg-surface-sunken px-3 py-2 text-sm text-dg-text">
          <span className="text-dg-text-muted">Reviewer note:</span> {change.reviewerNote}
        </p>
      ) : null}

      {change.status === 'pending' ? (
        <div className="mt-4 border-t border-dg-border-subtle pt-4">
          <ChangeDecision changeId={change.id} />
        </div>
      ) : (
        <p className="mt-4 text-xs text-dg-text-muted">
          Reviewed <DateText iso={change.reviewedAt} withTime />
        </p>
      )}
    </Panel>
  );
}

/**
 * One value, readable.
 *
 * The fee is the one that matters most: it is stored in paise and an admin comparing
 * "49900" with "60000" is doing mental arithmetic on a decision about somebody's
 * income. Rendered as rupees, like everywhere else money is shown to a person.
 */
function renderValue(field: string, value: unknown): React.ReactNode {
  if (value === undefined || value === null) return <span className="text-dg-text-muted">—</span>;

  if (field === 'consultationFee' && typeof value === 'number') {
    return `₹${(value / 100).toLocaleString('en-IN')}`;
  }

  if (field === 'documents' && Array.isArray(value)) {
    return `${value.length} document${value.length === 1 ? '' : 's'}`;
  }

  if (field === 'photoObjectKey') return 'A new photo';

  if (Array.isArray(value)) {
    return value.length > 0 ? value.join(', ') : <span className="text-dg-text-muted">None</span>;
  }

  return String(value);
}
