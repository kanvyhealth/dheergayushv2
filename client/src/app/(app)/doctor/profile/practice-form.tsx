'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  BadgeCheck,
  Clock,
  FileText,
  GraduationCap,
  IndianRupee,
  Info,
  Landmark,
  Languages,
  MapPin,
  Pill,
  Save,
  Send,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import type { DoctorProfile, DoctorProfileChange } from '@dheergayush/client-ts';

import { DOCTOR_LANGUAGES } from '@/lib/doctor-vocabulary';
import { submitProfileChangeAction, updateDoctorProfileAction } from '../actions';

const BIO_MAX = 300;

/**
 * The practitioner's own profile, in two halves that behave differently.
 *
 * **Applies now** — bio, languages, accepting-patients. Operational, not a claim about
 * credentials, and putting a review queue in front of "I am not taking patients this
 * week" is how a workflow gets routed around.
 *
 * **Needs review** — name, specialisations, qualifications, registration, location,
 * experience and fee. These are what a patient chooses a Vaidya on and agrees to pay,
 * so the values on this page stay live until an admin approves the request. The form
 * says so plainly rather than saving and hoping the practitioner notices later.
 *
 * The split is visible in the UI because it is real: two forms, two buttons, two
 * different promises about what happens next.
 */
export function PracticeForm({
  profile,
  pendingChange,
}: {
  profile: DoctorProfile;
  pendingChange: DoctorProfileChange | null;
}): React.ReactElement {
  const t = useTranslations('doctorPractice');

  return (
    <div className="w-full space-y-5">
      <LockedFacts profile={profile} t={t} />
      {pendingChange ? <PendingNotice change={pendingChange} t={t} /> : null}
      <ImmediateForm profile={profile} t={t} />
      <ReviewedForm profile={profile} locked={pendingChange !== null} t={t} />
    </div>
  );
}

type T = ReturnType<typeof useTranslations<'doctorPractice'>>;

// ------------------------------------------------------------- locked facts --

function LockedFacts({ profile, t }: { profile: DoctorProfile; t: T }): React.ReactElement {
  return (
    <section className="landing-card overflow-hidden border-dg-border-subtle bg-dg-clay-50/80 shadow-sm">
      <div className="px-5 py-6 md:px-8 md:py-7">
        <dl className="grid gap-8 sm:grid-cols-2">
          <Fact
            icon={ShieldCheck}
            label={t('registrationNumber')}
            value={profile.registrationNumber}
            testId="practice-registration"
          />
          <Fact
            icon={Landmark}
            label={t('council')}
            value={profile.registrationCouncil || '—'}
          />
        </dl>
      </div>
      <p className="border-t border-dg-border-subtle px-5 py-3 text-xs leading-relaxed text-dg-text-muted md:px-8">
        {t('registrationLocked')}
      </p>
    </section>
  );
}

// ---------------------------------------------------------- pending notice --

function PendingNotice({
  change,
  t,
}: {
  change: DoctorProfileChange;
  t: T;
}): React.ReactElement {
  const fields = Object.keys(change.requested);

  return (
    <section
      className="flex items-start gap-3 rounded-xl border border-dg-saffron-200 bg-dg-saffron-50/70 px-5 py-4"
      data-testid="practice-pending-change"
    >
      <Info className="mt-0.5 h-5 w-5 shrink-0 text-dg-saffron-600" aria-hidden="true" strokeWidth={1.5} />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-dg-ink-900">{t('pendingHeading')}</p>
        <p className="mt-1 text-sm leading-relaxed text-dg-text">
          {t('pendingBody', { fields: fields.map((field) => t(`field.${field}` as 'field.name')).join(', ') })}
        </p>
      </div>
    </section>
  );
}

// ------------------------------------------------------------ applies now --

function ImmediateForm({ profile, t }: { profile: DoctorProfile; t: T }): React.ReactElement {
  const router = useRouter();

  const [bio, setBio] = React.useState(profile.bio ?? '');
  const [languages, setLanguages] = React.useState<string[]>(profile.languages);
  const [accepting, setAccepting] = React.useState(profile.isAcceptingPatients);

  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  async function onSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (languages.length === 0) {
      setError(t('errors.languages'));
      return;
    }

    setPending(true);
    try {
      const result = await updateDoctorProfileAction({
        bio,
        languages,
        isAcceptingPatients: accepting,
      });

      if (!result.ok) {
        setError(t('errors.saveFailed'));
        return;
      }

      setNotice(t('saved'));
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      className="landing-card overflow-hidden border-dg-border-subtle bg-white shadow-sm"
      onSubmit={onSubmit}
      noValidate
    >
      <SectionHeader
        title={t('immediateHeading')}
        description={t('immediateBody')}
        tone="plain"
      />

      <div className="space-y-8 px-5 py-6 md:px-8 md:py-8">
        <FieldRow icon={FileText} label={t('bioLabel')} hint={t('bioHint')} htmlFor="bio">
          <textarea
            id="bio"
            rows={5}
            maxLength={BIO_MAX}
            value={bio}
            data-testid="practice-bio"
            onChange={(event) => setBio(event.target.value)}
            className={TEXTAREA}
          />
          <p className="mt-1.5 text-right text-xs text-dg-text-muted">
            {t('bioCounter', { count: bio.length, max: BIO_MAX })}
          </p>
        </FieldRow>

        <FieldRow icon={Languages} label={t('languagesLabel')} hint={t('languagesHint')}>
          <div className="flex flex-wrap gap-2" data-testid="practice-languages">
            {DOCTOR_LANGUAGES.map((code) => {
              const checked = languages.includes(code);

              return (
                <label
                  key={code}
                  className={checked ? CHIP_ON : CHIP_OFF}
                  data-testid={`language-${code}`}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={checked}
                    onChange={() =>
                      setLanguages((current) =>
                        checked
                          ? current.filter((entry) => entry !== code)
                          : [...current, code],
                      )
                    }
                  />
                  {t(`language.${code}` as 'language.en')}
                </label>
              );
            })}
          </div>
        </FieldRow>

        <label htmlFor="accepting" className={TOGGLE}>
          <input
            id="accepting"
            type="checkbox"
            checked={accepting}
            data-testid="practice-accepting"
            onChange={(event) => setAccepting(event.target.checked)}
            className="mt-0.5 size-4 shrink-0 accent-dg-saffron-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dg-border-focus"
          />
          <span>
            <span className="block text-sm font-medium text-dg-ink-900">
              {t('acceptingLabel')}
            </span>
            <span className="mt-1 block text-xs leading-relaxed text-dg-text-muted">
              {t('acceptingHelp')}
            </span>
          </span>
        </label>

        <Actions
          pending={pending}
          error={error}
          notice={notice}
          icon={Save}
          label={pending ? t('saving') : t('save')}
          testId="practice-save"
          errorTestId="practice-error"
          noticeTestId="practice-saved"
        />
      </div>
    </form>
  );
}

// ----------------------------------------------------------- needs review --

function ReviewedForm({
  profile,
  locked,
  t,
}: {
  profile: DoctorProfile;
  locked: boolean;
  t: T;
}): React.ReactElement {
  const router = useRouter();

  const [name, setName] = React.useState(profile.name);
  const [specialisations, setSpecialisations] = React.useState(
    profile.specialisations.join(', '),
  );
  const [qualifications, setQualifications] = React.useState(
    profile.qualifications.join(', '),
  );
  const [city, setCity] = React.useState(profile.city ?? '');
  const [state, setState] = React.useState(profile.state ?? '');
  const [experience, setExperience] = React.useState(String(profile.experienceYears));
  const [fee, setFee] = React.useState(String(Math.round(profile.consultationFee / 100)));

  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  async function onSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const rupees = Number(fee);
    if (!Number.isInteger(rupees) || rupees < 0) {
      setError(t('errors.fee'));
      return;
    }

    const years = Number(experience);
    if (!Number.isInteger(years) || years < 0) {
      setError(t('errors.experience'));
      return;
    }

    /*
      Only what actually changed is sent.

      A request carrying every field would make the admin's diff show six unchanged
      rows and one real one, which is how a reviewer starts approving without reading.
    */
    const requested: Record<string, unknown> = {};

    if (name.trim() !== profile.name) requested['name'] = name.trim();
    if (!sameList(specialisations, profile.specialisations)) {
      requested['specialisations'] = splitList(specialisations);
    }
    if (!sameList(qualifications, profile.qualifications)) {
      requested['qualifications'] = splitList(qualifications);
    }
    if (city.trim() !== (profile.city ?? '')) requested['city'] = city.trim();
    if (state.trim() !== (profile.state ?? '')) requested['state'] = state.trim();
    if (years !== profile.experienceYears) requested['experienceYears'] = years;
    // Rupees in the box, paise on the wire — the conversion happens at this boundary
    // and nowhere else (CLAUDE.md rule 5).
    if (rupees * 100 !== profile.consultationFee) requested['consultationFee'] = rupees * 100;

    if (Object.keys(requested).length === 0) {
      setError(t('errors.noChanges'));
      return;
    }

    setPending(true);
    try {
      const result = await submitProfileChangeAction(requested);

      if (!result.ok) {
        setError(
          result.code === 'CONFLICT' ? t('errors.alreadyPending') : t('errors.saveFailed'),
        );
        return;
      }

      setNotice(t('changeSubmitted'));
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      className="landing-card overflow-hidden border-dg-border-subtle bg-white shadow-sm"
      onSubmit={onSubmit}
      noValidate
    >
      <SectionHeader
        title={t('reviewedHeading')}
        description={t('reviewedBody')}
        tone="review"
      />

      <fieldset disabled={locked} className="space-y-8 px-5 py-6 disabled:opacity-60 md:px-8 md:py-8">
        <div className="grid gap-8 md:grid-cols-2">
          <FieldRow icon={UserRound} label={t('nameLabel')} htmlFor="doctor-name">
            <input
              id="doctor-name"
              type="text"
              value={name}
              data-testid="practice-name"
              onChange={(event) => setName(event.target.value)}
              className={INPUT}
            />
          </FieldRow>

          <FieldRow
            icon={Pill}
            label={t('specialisationsLabel')}
            hint={t('commaSeparated')}
            htmlFor="specialisations"
          >
            <input
              id="specialisations"
              type="text"
              value={specialisations}
              data-testid="practice-specialisations"
              onChange={(event) => setSpecialisations(event.target.value)}
              className={INPUT}
            />
          </FieldRow>

          <FieldRow
            icon={GraduationCap}
            label={t('qualificationsLabel')}
            hint={t('commaSeparated')}
            htmlFor="qualifications"
          >
            <input
              id="qualifications"
              type="text"
              value={qualifications}
              data-testid="practice-qualifications"
              onChange={(event) => setQualifications(event.target.value)}
              className={INPUT}
            />
          </FieldRow>

          <FieldRow icon={Clock} label={t('experienceLabel')} htmlFor="experience">
            <input
              id="experience"
              type="number"
              min={0}
              value={experience}
              data-testid="practice-experience"
              onChange={(event) => setExperience(event.target.value)}
              className={INPUT}
            />
          </FieldRow>

          <FieldRow icon={MapPin} label={t('cityLabel')} htmlFor="city">
            <input
              id="city"
              type="text"
              value={city}
              data-testid="practice-city"
              onChange={(event) => setCity(event.target.value)}
              className={INPUT}
            />
          </FieldRow>

          <FieldRow icon={MapPin} label={t('stateLabel')} htmlFor="state">
            <input
              id="state"
              type="text"
              value={state}
              data-testid="practice-state"
              onChange={(event) => setState(event.target.value)}
              className={INPUT}
            />
          </FieldRow>

          <FieldRow icon={IndianRupee} label={t('feeLabel')} hint={t('feeHelp')} htmlFor="fee">
            <input
              id="fee"
              type="number"
              min={0}
              step={1}
              value={fee}
              data-testid="practice-fee"
              onChange={(event) => setFee(event.target.value)}
              className={INPUT}
            />
          </FieldRow>
        </div>

        <Actions
          pending={pending}
          error={error}
          notice={notice}
          icon={Send}
          label={pending ? t('submitting') : t('submitChange')}
          testId="practice-submit-change"
          errorTestId="practice-change-error"
          noticeTestId="practice-change-submitted"
        />
      </fieldset>
    </form>
  );
}

// -------------------------------------------------------------- fragments --

function SectionHeader({
  title,
  description,
  tone,
}: {
  title: string;
  description: string;
  tone: 'plain' | 'review';
}): React.ReactElement {
  return (
    <div
      className={
        tone === 'review'
          ? 'flex items-start gap-3 border-b border-dg-border-subtle bg-dg-clay-50/60 px-5 py-4 md:px-8'
          : 'border-b border-dg-border-subtle px-5 py-4 md:px-8'
      }
    >
      {tone === 'review' ? (
        <BadgeCheck
          className="mt-0.5 h-5 w-5 shrink-0 text-dg-saffron-600"
          aria-hidden="true"
          strokeWidth={1.5}
        />
      ) : null}
      <div>
        <h2 className="font-display text-lg text-dg-ink-900">{title}</h2>
        <p className="mt-1 text-sm leading-relaxed text-dg-text-muted">{description}</p>
      </div>
    </div>
  );
}

function Actions({
  pending,
  error,
  notice,
  icon: Icon,
  label,
  testId,
  errorTestId,
  noticeTestId,
}: {
  pending: boolean;
  error: string | null;
  notice: string | null;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  label: string;
  testId: string;
  errorTestId: string;
  noticeTestId: string;
}): React.ReactElement {
  return (
    <div className="flex flex-wrap items-center gap-3 pt-1">
      <button
        type="submit"
        disabled={pending}
        data-testid={testId}
        className="landing-solid-btn min-h-touch px-8 disabled:opacity-60"
      >
        <Icon className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
        {label}
      </button>

      {error ? (
        <p role="alert" data-testid={errorTestId} className="text-sm font-medium text-dg-danger">
          {error}
        </p>
      ) : null}

      <p role="status" data-testid={noticeTestId} className="text-sm text-dg-success">
        {notice ?? ''}
      </p>
    </div>
  );
}

function Fact({
  icon: Icon,
  label,
  value,
  testId,
}: {
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  label: string;
  value: string;
  testId?: string;
}): React.ReactElement {
  return (
    <div className="flex gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-dg-saffron-100 bg-white">
        <Icon className="h-4 w-4 text-dg-saffron-600" aria-hidden="true" strokeWidth={1.5} />
      </span>
      <div className="min-w-0">
        <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-dg-text-muted">
          {label}
        </dt>
        <dd className="mt-1.5 text-sm font-semibold text-dg-ink-900" data-testid={testId}>
          {value}
        </dd>
      </div>
    </div>
  );
}

function FieldRow({
  icon: Icon,
  label,
  hint,
  htmlFor,
  children,
}: {
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  label: string;
  hint?: string;
  htmlFor?: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div className="flex gap-4">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-dg-saffron-100 bg-dg-clay-50">
        <Icon className="h-4 w-4 text-dg-saffron-600" aria-hidden="true" strokeWidth={1.5} />
      </span>
      <div className="min-w-0 flex-1">
        {htmlFor ? (
          <label htmlFor={htmlFor} className="block text-sm font-semibold text-dg-ink-900">
            {label}
          </label>
        ) : (
          <span className="block text-sm font-semibold text-dg-ink-900">{label}</span>
        )}
        {hint ? <p className="mt-0.5 text-xs text-dg-text-muted">{hint}</p> : null}
        <div className="mt-2.5">{children}</div>
      </div>
    </div>
  );
}

const INPUT =
  'h-11 w-full rounded-lg border border-dg-border-subtle bg-white px-3 text-sm text-dg-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-dg-border-focus';

const TEXTAREA =
  'w-full rounded-lg border border-dg-border-subtle bg-white px-3 py-2.5 text-sm leading-relaxed text-dg-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-dg-border-focus';

const CHIP_BASE =
  'cursor-pointer rounded-full border px-4 py-2 text-sm transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-dg-border-focus';
const CHIP_ON = `${CHIP_BASE} border-dg-saffron-600 bg-dg-saffron-600 text-white`;
const CHIP_OFF = `${CHIP_BASE} border-dg-border-subtle bg-white text-dg-text hover:border-dg-saffron-300`;

const TOGGLE =
  'flex cursor-pointer items-start gap-3 rounded-lg border border-dg-saffron-200 bg-dg-clay-50 px-4 py-4';

function splitList(value: string): string[] {
  return value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

/** Whether a comma-separated box still says what the profile says. */
function sameList(value: string, current: readonly string[]): boolean {
  const next = splitList(value);
  return next.length === current.length && next.every((entry, index) => entry === current[index]);
}
