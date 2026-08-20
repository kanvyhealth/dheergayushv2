'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Calendar, Mail, Save, UserRound, Users } from 'lucide-react';
import { Gender, type User } from '@dheergayush/client-ts';

import { homePathForRole } from '@/lib/routes';
import { skipProfileOnboardingAction, updateProfileAction } from './actions';

export function ProfileForm({
  user,
  onboarding = false,
}: {
  user: User;
  onboarding?: boolean;
}): React.ReactElement {
  const t = useTranslations('profile');
  const router = useRouter();
  const destination = homePathForRole(user.role);

  const [name, setName] = React.useState(user.name);
  const [email, setEmail] = React.useState(user.email ?? '');
  const [gender, setGender] = React.useState<string>(user.gender ?? '');
  const [dateOfBirth, setDateOfBirth] = React.useState(user.dateOfBirth ?? '');
  const [status, setStatus] = React.useState<'idle' | 'saved' | 'error'>('idle');
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [skipping, setSkipping] = React.useState(false);

  async function onSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    setStatus('idle');

    if (!name.trim()) {
      setError(t('errors.nameRequired'));
      setStatus('error');
      return;
    }

    setPending(true);
    try {
      const result = await updateProfileAction({
        name: name.trim(),
        email: email.trim() || null,
        ...(gender ? { gender: gender as Gender } : {}),
        dateOfBirth: dateOfBirth || null,
      });

      if (!result.ok) {
        setError(
          result.code === 'CONFLICT' ? t('errors.emailTaken') : t('errors.saveFailed'),
        );
        setStatus('error');
        return;
      }

      if (onboarding) {
        router.replace(destination);
        router.refresh();
        return;
      }

      setStatus('saved');
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  async function onSkip(): Promise<void> {
    setError(null);
    setSkipping(true);
    try {
      const result = await skipProfileOnboardingAction();
      if (!result.ok) {
        setError(t('errors.saveFailed'));
        return;
      }

      router.replace(destination);
      router.refresh();
    } finally {
      setSkipping(false);
    }
  }

  return (
    <form className="landing-card w-full overflow-hidden border-dg-border-subtle shadow-sm" onSubmit={onSubmit} noValidate>
      <div className="border-b border-dg-border-subtle bg-dg-clay-50 px-4 py-3.5 md:px-8">
        <h2 className="text-sm font-semibold text-dg-ink-900">{t('detailsHeading')}</h2>
      </div>

      <div className="space-y-6 px-4 py-6 md:space-y-8 md:px-8 md:py-8">
        <div className="grid gap-6 md:grid-cols-2 md:gap-8">
          <FieldRow
            icon={UserRound}
            label={t('nameLabel')}
            required
            htmlFor="profile-name"
          >
            <input
              id="profile-name"
              name="name"
              required
              autoComplete="name"
              value={name}
              data-testid="profile-name"
              onChange={(event) => setName(event.target.value)}
              className={fieldInputClass}
            />
          </FieldRow>

          <FieldRow icon={Mail} label={t('emailLabel')} htmlFor="profile-email">
            <input
              id="profile-email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              data-testid="profile-email"
              onChange={(event) => setEmail(event.target.value)}
              className={fieldInputClass}
            />
            <p className="mt-1.5 text-xs text-dg-text-muted">{t('emailHelp')}</p>
          </FieldRow>
        </div>

        <div className="grid gap-6 md:grid-cols-2 md:gap-8">
          <FieldRow icon={Users} label={t('genderLabel')} htmlFor="profile-gender">
            <select
              id="profile-gender"
              name="gender"
              value={gender}
              data-testid="profile-gender"
              onChange={(event) => setGender(event.target.value)}
              className={fieldInputClass}
            >
              <option value="">{t('genderUnset')}</option>
              <option value={Gender.male}>{t('gender.male')}</option>
              <option value={Gender.female}>{t('gender.female')}</option>
              <option value={Gender.other}>{t('gender.other')}</option>
            </select>
          </FieldRow>

          <FieldRow icon={Calendar} label={t('dobLabel')} htmlFor="profile-dob">
            <input
              id="profile-dob"
              name="dateOfBirth"
              type="date"
              autoComplete="bday"
              value={dateOfBirth}
              data-testid="profile-dob"
              onChange={(event) => setDateOfBirth(event.target.value)}
              className={fieldInputClass}
            />
          </FieldRow>
        </div>

        {error ? (
          <p role="alert" data-testid="profile-error" className="text-sm font-medium text-dg-danger">
            {error}
          </p>
        ) : null}

        {!onboarding && status === 'saved' ? (
          <p role="status" data-testid="profile-saved" className="text-sm text-dg-success">
            {t('saved')}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-dg-border-subtle bg-dg-clay-50/60 px-4 py-4 md:px-8 md:py-5">
        <button
          type="submit"
          disabled={pending}
          data-testid="profile-save"
          className="landing-solid-btn min-h-touch px-8 disabled:opacity-60"
        >
          <Save className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
          {pending
            ? t('saving')
            : onboarding
              ? t('onboarding.save')
              : t('save')}
        </button>

        {onboarding ? (
          <button
            type="button"
            disabled={skipping}
            data-testid="profile-skip"
            onClick={() => void onSkip()}
            className="rounded-lg border border-dg-border-subtle bg-white px-5 py-2.5 text-sm font-medium text-dg-ink-900 transition hover:bg-dg-clay-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {skipping ? t('saving') : t('onboarding.skip')}
          </button>
        ) : null}
      </div>
    </form>
  );
}

const fieldInputClass =
  'w-full rounded-lg border border-dg-border-subtle bg-dg-surface-raised px-3 py-2.5 text-sm text-dg-ink-900 outline-none transition focus:border-dg-saffron-400 focus:ring-2 focus:ring-dg-saffron-100';

function FieldRow({
  icon: Icon,
  label,
  htmlFor,
  required,
  children,
}: {
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean; strokeWidth?: number }>;
  label: string;
  htmlFor: string;
  required?: boolean;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-dg-saffron-50 text-dg-saffron-600">
        <Icon className="h-4 w-4" aria-hidden={true} strokeWidth={1.5} />
      </span>
      <div className="min-w-0 flex-1">
        <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-dg-ink-900">
          {label}
          {required ? <span className="text-dg-saffron-600"> *</span> : null}
        </label>
        {children}
      </div>
    </div>
  );
}
