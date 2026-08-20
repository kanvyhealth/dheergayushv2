'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  Briefcase,
  FileText,
  Phone,
  Pill as PillIcon,
  Stethoscope,
  User,
} from 'lucide-react';
import type { PatientContext } from '@dheergayush/client-ts';

import { DateText, EmptyState, Pill, formatDate } from '@/components/ui/primitives';

type Tab = 'overview' | 'history' | 'prescriptions' | 'reports';

/**
 * The patient, beside the call.
 *
 * One component, used in two places that need exactly the same information: the
 * consultation workspace, where a Vaidya reads it while talking, and the patient detail
 * page, where they read it beforehand. Writing it twice would have guaranteed the two
 * diverged.
 *
 * **Tabs rather than one long column.** During a live call the practitioner is looking
 * at a person, not a screen; the four questions they actually ask — who is this, what
 * has happened before, what are they taking, what did they send me — each get one tap
 * and no scrolling past the others.
 *
 * Allergies are pulled out of the tab structure entirely and pinned above it. They are
 * the one fact that changes what may safely be prescribed, and a prescriber who has to
 * open a tab to find them will eventually not open it.
 */
export function PatientContextPanel({
  context,
  compact = false,
}: {
  context: PatientContext;
  compact?: boolean;
}): React.ReactElement {
  const [tab, setTab] = React.useState<Tab>('overview');

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'history', label: 'History', count: context.consultations.length },
    { key: 'prescriptions', label: 'Medicines', count: context.prescriptions.length },
    { key: 'reports', label: 'Reports', count: context.reports.length },
  ];

  return (
    <div className="flex h-full flex-col" data-testid="patient-context">
      <PatientHeader context={context} compact={compact} />

      {context.patient.allergies.length > 0 ? (
        <div
          className="mx-4 mt-3 flex items-start gap-2 rounded-lg border border-dg-danger/30 bg-dg-danger-subtle px-3 py-2"
          data-testid="patient-allergies"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-dg-danger"
            aria-hidden="true"
            strokeWidth={2}
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-dg-danger">
              Allergies
            </p>
            <p className="mt-0.5 text-sm text-dg-text">
              {context.patient.allergies.join(', ')}
            </p>
          </div>
        </div>
      ) : null}

      <nav
        aria-label="Patient information"
        className="mt-3 flex gap-1 overflow-x-auto border-b border-dg-border-subtle px-4"
      >
        {tabs.map((entry) => (
          <button
            key={entry.key}
            type="button"
            onClick={() => setTab(entry.key)}
            aria-current={tab === entry.key ? 'true' : undefined}
            data-testid={`patient-tab-${entry.key}`}
            className={
              tab === entry.key
                ? 'min-h-touch whitespace-nowrap border-b-2 border-dg-saffron-600 px-3 py-2 text-sm font-medium text-dg-ink-900'
                : 'min-h-touch whitespace-nowrap border-b-2 border-transparent px-3 py-2 text-sm text-dg-text-muted hover:text-dg-text'
            }
          >
            {entry.label}
            {entry.count !== undefined && entry.count > 0 ? (
              <span className="ms-1.5 rounded-full bg-dg-clay-100 px-1.5 py-0.5 text-[10px] tabular-nums text-dg-text-muted">
                {entry.count}
              </span>
            ) : null}
          </button>
        ))}
      </nav>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {tab === 'overview' ? <Overview context={context} /> : null}
        {tab === 'history' ? <History context={context} /> : null}
        {tab === 'prescriptions' ? <Prescriptions context={context} /> : null}
        {tab === 'reports' ? <Reports context={context} /> : null}
      </div>
    </div>
  );
}

// ----------------------------------------------------------------- header --

function PatientHeader({
  context,
  compact,
}: {
  context: PatientContext;
  compact: boolean;
}): React.ReactElement {
  const { patient, totals } = context;

  return (
    <div className="flex items-start gap-3 px-4 pt-4">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-dg-clay-50">
        <User className="h-5 w-5 text-dg-saffron-600" aria-hidden="true" strokeWidth={1.5} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-lg text-dg-ink-900" data-testid="patient-name">
          {patient.name}
        </p>
        <p className="mt-0.5 text-sm text-dg-text-muted" data-testid="patient-demographics">
          {[
            patient.age === null || patient.age === undefined ? null : `${patient.age} years`,
            patient.gender ?? null,
          ]
            .filter(Boolean)
            .join(' · ') || 'Age and sex not recorded'}
        </p>

        {!compact ? (
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-dg-text-muted">
            {patient.occupation ? (
              <span className="inline-flex items-center gap-1">
                <Briefcase className="h-3.5 w-3.5" aria-hidden="true" strokeWidth={1.5} />
                {patient.occupation}
              </span>
            ) : null}
            {patient.phone ? (
              <a
                href={`tel:${patient.phone}`}
                className="inline-flex items-center gap-1 text-dg-text-link underline-offset-4 hover:underline"
                data-testid="patient-phone"
              >
                <Phone className="h-3.5 w-3.5" aria-hidden="true" strokeWidth={1.5} />
                {patient.phone}
              </a>
            ) : null}
            <span>
              {totals.consultations} consultation{totals.consultations === 1 ? '' : 's'}
              {totals.withMe !== totals.consultations ? ` · ${totals.withMe} with you` : ''}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// --------------------------------------------------------------- overview --

function Overview({ context }: { context: PatientContext }): React.ReactElement {
  const recent = context.consultations[0];
  const currentMedicines = context.prescriptions
    .filter((prescription) => !prescription.superseded)
    .flatMap((prescription) => prescription.medicines)
    .slice(0, 6);

  return (
    <div className="space-y-4">
      <Facts
        items={[
          {
            label: 'First seen',
            value: context.totals.firstSeenAt ? (
              <DateText iso={context.totals.firstSeenAt} />
            ) : (
              '—'
            ),
          },
          {
            label: 'Last seen',
            value: context.totals.lastSeenAt ? <DateText iso={context.totals.lastSeenAt} /> : '—',
          },
          { label: 'Consultations', value: String(context.totals.consultations) },
          { label: 'With you', value: String(context.totals.withMe) },
          { label: 'Occupation', value: context.patient.occupation ?? '—' },
          {
            label: 'Allergies',
            value:
              context.patient.allergies.length > 0
                ? context.patient.allergies.join(', ')
                : 'None recorded',
          },
        ]}
      />

      {recent ? (
        <Section title="Most recent visit" icon={Stethoscope}>
          <p className="text-xs text-dg-text-muted">
            <DateText iso={recent.at} /> · {recent.doctorName}
            {recent.mine ? '' : ' (another practitioner)'}
          </p>
          {recent.chiefComplaint ? (
            <p className="mt-2 text-sm text-dg-text">{recent.chiefComplaint}</p>
          ) : null}
          {recent.diagnoses.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {recent.diagnoses.map((diagnosis) => (
                <Pill key={diagnosis.name} tone="brand">
                  {diagnosis.name}
                </Pill>
              ))}
            </div>
          ) : null}
        </Section>
      ) : null}

      {currentMedicines.length > 0 ? (
        <Section title="Currently prescribed" icon={PillIcon}>
          <ul className="space-y-1.5 text-sm">
            {currentMedicines.map((medicine, index) => (
              <li key={`${medicine.name}-${index}`} className="flex flex-wrap gap-x-2">
                <span className="font-medium text-dg-ink-900">{medicine.name}</span>
                <span className="text-dg-text-muted">
                  {medicine.dosage} · {medicine.timing}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------- history --

function History({ context }: { context: PatientContext }): React.ReactElement {
  if (context.consultations.length === 0) {
    return (
      <EmptyState
        icon={Stethoscope}
        title="No previous consultations"
        description="This is the first time this patient has been seen on the platform."
        testId="patient-history-empty"
      />
    );
  }

  return (
    <ol className="space-y-3" data-testid="patient-history">
      {context.consultations.map((entry) => (
        <li
          key={entry.id}
          className="rounded-lg border border-dg-border-subtle bg-white p-3"
          data-testid="patient-history-item"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-dg-ink-900">
              <DateText iso={entry.at} />
            </p>
            {/*
              Attribution, not decoration. A Vaidya reading a colleague's diagnosis may
              want to ring them about it, and cross-doctor history without a name is a
              list of labels nobody can follow up.
            */}
            <Pill tone={entry.mine ? 'success' : 'neutral'}>
              {entry.mine ? 'You' : entry.doctorName}
            </Pill>
          </div>

          {entry.chiefComplaint ? (
            <p className="mt-2 text-sm text-dg-text">{entry.chiefComplaint}</p>
          ) : null}

          {entry.diagnoses.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {entry.diagnoses.map((diagnosis) => (
                <Pill key={diagnosis.name} tone="brand">
                  {diagnosis.name}
                </Pill>
              ))}
            </div>
          ) : null}

          {entry.findings ? (
            <p className="mt-2 text-xs leading-relaxed text-dg-text-muted">{entry.findings}</p>
          ) : null}

          {entry.prakriti ? (
            <p className="mt-1 text-xs text-dg-text-muted">Prakriti: {entry.prakriti}</p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

// ---------------------------------------------------------- prescriptions --

function Prescriptions({ context }: { context: PatientContext }): React.ReactElement {
  if (context.prescriptions.length === 0) {
    return (
      <EmptyState
        icon={PillIcon}
        title="No prescriptions yet"
        description="Prescriptions issued to this patient — by you or by another practitioner — appear here."
        testId="patient-prescriptions-empty"
      />
    );
  }

  return (
    <ol className="space-y-3" data-testid="patient-prescriptions">
      {context.prescriptions.map((prescription) => (
        <li
          key={prescription.id}
          className={`rounded-lg border p-3 ${
            prescription.superseded
              ? 'border-dg-border-subtle bg-dg-surface-sunken'
              : 'border-dg-border-subtle bg-white'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-dg-ink-900">
              <DateText iso={prescription.at} />
            </p>
            <div className="flex gap-1.5">
              {/*
                A superseded prescription is shown and marked rather than hidden. A
                later correction changed the dose, and a prescriber who cannot see that
                the earlier one was replaced may repeat it.
              */}
              {prescription.superseded ? <Pill tone="warning">Replaced</Pill> : null}
              <Pill tone={prescription.mine ? 'success' : 'neutral'}>
                {prescription.mine ? 'You' : prescription.doctorName}
              </Pill>
            </div>
          </div>

          <ul className="mt-2 space-y-1.5 text-sm">
            {prescription.medicines.map((medicine, index) => (
              <li key={`${medicine.name}-${index}`}>
                <span className="font-medium text-dg-ink-900">{medicine.name}</span>
                <span className="text-dg-text-muted">
                  {' '}
                  — {medicine.dosage}, {medicine.timing}, {medicine.durationDays} days
                  {medicine.anupana ? ` · with ${medicine.anupana}` : ''}
                </span>
              </li>
            ))}
          </ul>

          {prescription.advice ? (
            <p className="mt-2 text-xs leading-relaxed text-dg-text-muted">
              {prescription.advice}
            </p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

// ---------------------------------------------------------------- reports --

function Reports({ context }: { context: PatientContext }): React.ReactElement {
  if (context.reports.length === 0) {
    return (
      <EmptyState
        icon={FileText}
        title="No reports on your consultations"
        description="Reports a patient attaches to a consultation with you appear here. Files they attached to another practitioner's call are not shown."
        testId="patient-reports-empty"
      />
    );
  }

  return (
    <ul className="space-y-2" data-testid="patient-reports">
      {context.reports.map((report) => (
        <li
          key={report.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dg-border-subtle bg-white px-3 py-2"
        >
          <div className="min-w-0">
            <p className="truncate text-sm text-dg-ink-900">{report.fileName}</p>
            <p className="text-xs text-dg-text-muted">{formatDate(report.createdAt)}</p>
          </div>
          {report.fileUrl ? (
            <a
              href={report.fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="landing-outline-btn min-h-touch px-4 py-1.5 text-sm"
            >
              Open
            </a>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

// -------------------------------------------------------------- fragments --

function Section({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <section className="rounded-lg border border-dg-border-subtle bg-white p-3">
      <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-dg-text-muted">
        <Icon className="h-3.5 w-3.5 text-dg-saffron-600" aria-hidden="true" strokeWidth={1.5} />
        {title}
      </h3>
      <div className="mt-2">{children}</div>
    </section>
  );
}

function Facts({
  items,
}: {
  items: { label: string; value: React.ReactNode }[];
}): React.ReactElement {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border border-dg-border-subtle bg-white p-3">
      {items.map((item) => (
        <div key={item.label}>
          <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-dg-text-muted">
            {item.label}
          </dt>
          <dd className="mt-0.5 text-sm text-dg-ink-900">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A link out to the full patient file, for the in-call panel's footer. */
export function PatientFileLink({ patientId }: { patientId: string }): React.ReactElement {
  return (
    <Link
      href={`/doctor/patients/${patientId}`}
      className="inline-flex items-center gap-1 text-sm text-dg-text-link underline-offset-4 hover:underline"
      data-testid="open-patient-file"
    >
      <Activity className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
      Open full patient file
    </Link>
  );
}
