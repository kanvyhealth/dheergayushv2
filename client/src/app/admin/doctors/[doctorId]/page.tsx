import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, FileText, ShieldCheck, UserRound } from 'lucide-react';
import type { AdminDoctorDetail } from '@dheergayush/client-ts';

import {
  DateText,
  DefinitionList,
  EmptyState,
  Money,
  PageHeader,
  Panel,
  Pill,
} from '@/components/ui/primitives';
import { ApiError, withFreshSession } from '@/lib/session';
import { SuspendAccount, VerificationDecision } from '../doctor-actions';
import { RevealPayoutDetails } from './reveal-payout-details';

export const dynamic = 'force-dynamic';

/**
 * Everything needed to verify a practitioner, on one screen.
 *
 * Before this, an admin approving an AYUSH registration saw a name, a number and a
 * dropdown. The documents field had existed since phase 4 and was written by nothing,
 * so there was literally no evidence attached to the decision — the verification was a
 * formality performed on faith.
 *
 * Two things are handled carefully here:
 *
 * - **Documents are short-TTL signed URLs, minted for this request.** They are not on
 *   any public payload and are not reachable from the practitioner's own profile
 *   endpoint. Opening one is a normal link; leaving the page invalidates it shortly.
 * - **Payout details arrive masked.** Checking a degree certificate should not also
 *   decrypt somebody's bank account, so the plaintext is a separate, audited action.
 */
export default async function AdminDoctorDetailPage({
  params,
}: {
  params: Promise<{ doctorId: string }>;
}): Promise<React.ReactElement> {
  const { doctorId } = await params;

  let detail: AdminDoctorDetail;

  try {
    detail = (await withFreshSession((api) =>
      api.adminGetDoctor({ doctorId }, { init: { cache: 'no-store' } }),
    )) as AdminDoctorDetail;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  const { doctor } = detail;

  return (
    <main id="main" className="dg-shell space-y-5 py-6 md:space-y-6 md:py-8">
      <Link
        href="/admin/doctors"
        className="inline-flex items-center gap-1.5 text-sm text-dg-text-muted underline-offset-4 hover:text-dg-text hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
        All doctors
      </Link>

      <PageHeader
        icon={UserRound}
        eyebrow="Registration"
        title={doctor.name}
        description={doctor.registrationNumber}
        testId="admin-doctor-heading"
        actions={
          <div className="flex flex-col gap-2">
            <Pill
              tone={
                doctor.verificationStatus === 'verified'
                  ? 'success'
                  : doctor.verificationStatus === 'rejected'
                    ? 'danger'
                    : 'warning'
              }
              testId="admin-doctor-status"
            >
              {doctor.verificationStatus}
            </Pill>
            {doctor.hasPendingChange ? (
              <Link
                href="/admin/profile-changes"
                className="text-xs text-dg-text-link underline-offset-4 hover:underline"
              >
                A change is awaiting review →
              </Link>
            ) : null}
          </div>
        }
      />

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Panel title="Registration details">
            <DefinitionList
              columns={2}
              items={[
                { label: 'Full name', value: doctor.name },
                { label: 'AYUSH registration', value: doctor.registrationNumber, testId: 'detail-registration' },
                { label: 'Council', value: doctor.registrationCouncil || '—' },
                { label: 'Qualifications', value: doctor.qualifications.join(', ') || '—' },
                { label: 'Specialisations', value: doctor.specialisations.join(', ') || '—' },
                { label: 'Languages', value: doctor.languages.join(', ') || '—' },
                { label: 'Experience', value: `${doctor.experienceYears} years` },
                { label: 'Location', value: [doctor.city, doctor.state].filter(Boolean).join(', ') || '—' },
                {
                  label: 'Consultation fee',
                  value: <Money paise={doctor.consultationFee} />,
                  testId: 'detail-fee',
                },
                { label: 'Slot length', value: `${doctor.slotMinutes ?? 60} minutes` },
                { label: 'Email', value: detail.email ?? '—' },
                { label: 'Phone', value: detail.phone ?? '—' },
              ]}
            />

            {doctor.bio ? (
              <div className="mt-5 border-t border-dg-border-subtle pt-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-dg-text-muted">
                  Bio
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-dg-text">{doctor.bio}</p>
              </div>
            ) : null}
          </Panel>

          <Panel
            title="Verification documents"
            description="Short-lived links, generated for this page view."
            testId="admin-doctor-documents"
          >
            {detail.documents.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="No documents attached"
                description="This practitioner has not provided supporting documents. Ask for them before verifying an AYUSH registration."
                testId="documents-empty"
              />
            ) : (
              <ul className="grid gap-2">
                {detail.documents.map((document) => (
                  <li
                    key={document.objectKey ?? document.fileName}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dg-border-subtle px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-dg-ink-900">
                        {document.label || document.fileName}
                      </p>
                      <p className="text-xs text-dg-text-muted">
                        {document.fileName} · {Math.round(document.sizeBytes / 1024)} KB ·{' '}
                        <DateText iso={document.uploadedAt} />
                      </p>
                    </div>
                    {document.url ? (
                      <a
                        href={document.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid="open-document"
                        className="landing-outline-btn min-h-touch px-4 py-1.5 text-sm"
                      >
                        Open
                      </a>
                    ) : (
                      <span className="text-xs text-dg-text-muted">Unavailable</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Availability" description="What patients can book.">
            {detail.availability && detail.availability.weekly.length > 0 ? (
              <ul className="grid gap-1.5 text-sm">
                {detail.availability.weekly.map((day) => (
                  <li key={day.dayOfWeek} className="flex gap-3">
                    <span className="w-24 shrink-0 text-dg-text-muted">
                      {DAY_NAMES[day.dayOfWeek] ?? day.dayOfWeek}
                    </span>
                    <span className="text-dg-text">
                      {day.slots.length > 0
                        ? day.slots.map((slot) => `${slot.start}–${slot.end}`).join(', ')
                        : 'Not available'}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-dg-text-muted">No hours published yet.</p>
            )}
          </Panel>
        </div>

        <div className="space-y-5">
          <Panel title="Decision" testId="admin-doctor-decision">
            <p className="mb-3 text-sm leading-relaxed text-dg-text-muted">
              A practitioner cannot sign in or appear in search until their registration is
              verified.
            </p>
            <div className="space-y-3">
              <VerificationDecision
                doctorId={doctor.id}
                registrationNumber={doctor.registrationNumber}
              />
              <SuspendAccount doctorId={doctor.id} />
            </div>

            {detail.verificationNote ? (
              <p className="mt-4 rounded-lg border border-dg-border-subtle bg-dg-surface-sunken px-3 py-2 text-sm text-dg-text">
                <span className="text-dg-text-muted">Previous note:</span>{' '}
                {detail.verificationNote}
              </p>
            ) : null}
          </Panel>

          <Panel title="Payout details" testId="admin-doctor-payout">
            {detail.payoutDetails.configured ? (
              <>
                <DefinitionList
                  columns={1}
                  items={[
                    { label: 'Method', value: detail.payoutDetails.method ?? '—' },
                    {
                      label: 'Account',
                      value: detail.payoutDetails.last4
                        ? `•••• ${detail.payoutDetails.last4}`
                        : '—',
                    },
                    ...(detail.payoutDetails.bankName
                      ? [{ label: 'Bank', value: detail.payoutDetails.bankName }]
                      : []),
                    {
                      label: 'Updated',
                      value: <DateText iso={detail.payoutDetails.updatedAt} />,
                    },
                  ]}
                />
                <div className="mt-4 border-t border-dg-border-subtle pt-4">
                  <RevealPayoutDetails doctorId={doctor.id} />
                </div>
              </>
            ) : (
              <p className="text-sm text-dg-text-muted" data-testid="payout-not-configured">
                This practitioner has not provided payout details. They cannot be paid until
                they do.
              </p>
            )}
          </Panel>

          <Panel title="Consent" testId="admin-doctor-consent">
            <DefinitionList
              columns={1}
              items={[
                {
                  label: 'Privacy notice',
                  value: detail.consents.privacyAcceptedAt ? (
                    <>
                      <DateText iso={detail.consents.privacyAcceptedAt} /> ·{' '}
                      {detail.consents.privacyVersion ?? 'version not recorded'}
                    </>
                  ) : (
                    <Pill tone="warning">Not accepted</Pill>
                  ),
                },
                {
                  label: 'Terms',
                  value: detail.consents.termsAcceptedAt ? (
                    <>
                      <DateText iso={detail.consents.termsAcceptedAt} /> ·{' '}
                      {detail.consents.termsVersion ?? 'version not recorded'}
                    </>
                  ) : (
                    <Pill tone="warning">Not accepted</Pill>
                  ),
                },
              ]}
            />
          </Panel>

          <Panel title="Public profile">
            <Link
              href={`/doctors/${doctor.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm text-dg-text-link underline-offset-4 hover:underline"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
              See what patients see
            </Link>
          </Panel>
        </div>
      </div>
    </main>
  );
}

const DAY_NAMES: Record<number, string> = {
  0: 'Sunday',
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
};
