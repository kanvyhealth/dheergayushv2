'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button, Input } from '@dheergayush/ui';

import { postAuthPath } from '@/lib/routes';
import { registerAction } from './actions';
import { DoctorRegisterForm } from './doctor-register-form';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type RegisterAudience = 'patient' | 'practitioner';

export function RegisterForm({
  nextPath,
  audience,
}: {
  nextPath: string;
  audience: RegisterAudience;
}): React.ReactElement {
  const t = useTranslations('register');
  const nextQuery = nextPath ? `&next=${encodeURIComponent(nextPath)}` : '';

  return (
    <>
      <div
        role="tablist"
        aria-label={t('audienceLabel')}
        className="mb-5 grid grid-cols-2 gap-1 rounded-md border border-dg-border-subtle bg-dg-surface-sunken p-1"
      >
        <AudienceTab
          href={`/register?as=patient${nextQuery}`}
          active={audience === 'patient'}
          testId="register-as-patient"
        >
          {t('audiencePatient')}
        </AudienceTab>
        <AudienceTab
          href={`/register?as=practitioner${nextQuery}`}
          active={audience === 'practitioner'}
          testId="register-as-practitioner"
        >
          {t('audiencePractitioner')}
        </AudienceTab>
      </div>

      {audience === 'practitioner' ? <DoctorRegisterForm /> : <PatientRegister nextPath={nextPath} />}
    </>
  );
}

function AudienceTab({
  href,
  active,
  testId,
  children,
}: {
  href: string;
  active: boolean;
  testId: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <Link
      href={href}
      role="tab"
      aria-selected={active}
      data-testid={testId}
      className={
        active
          ? 'rounded-sm bg-dg-surface-raised px-3 py-2 text-center text-sm font-medium text-dg-ink-900'
          : 'rounded-sm px-3 py-2 text-center text-sm text-dg-text-muted hover:text-dg-ink-900'
      }
    >
      {children}
    </Link>
  );
}

type PatientField = 'email' | 'password' | 'confirmPassword' | 'consent';

function PatientRegister({ nextPath }: { nextPath: string }): React.ReactElement {
  const t = useTranslations('register');
  const router = useRouter();

  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [consent, setConsent] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<Partial<Record<PatientField, string>>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  function clearField(field: PatientField): void {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function validate(): boolean {
    const next: Partial<Record<PatientField, string>> = {};

    if (!email.trim()) next.email = t('errors.emailRequired');
    else if (!EMAIL_PATTERN.test(email.trim())) next.email = t('errors.emailFormat');

    if (!password) next.password = t('errors.passwordRequired');
    else if (password.length < 8) next.password = t('errors.passwordTooShort');

    if (!confirmPassword) next.confirmPassword = t('errors.confirmPasswordRequired');
    else if (password !== confirmPassword) next.confirmPassword = t('errors.passwordMismatch');

    if (!consent) next.consent = t('errors.consentRequired');

    setFieldErrors(next);
    return Object.keys(next).length === 0;
  }

  async function onSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setFormError(null);
    if (!validate()) return;

    setPending(true);
    try {
      const session = await registerAction(email, password, consent);
      if (!session.ok) {
        setFormError(messageFor(session.code));
        return;
      }

      router.replace(postAuthPath(session.data, nextPath));
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  function messageFor(code: string): string {
    if (code === 'CONFLICT') return t('errors.emailTaken');
    if (code === 'VALIDATION_FAILED') return t('errors.emailFormat');
    return t('errors.generic');
  }

  return (
    <>
      <h2 className="text-sm font-medium text-dg-ink-900">{t('heading')}</h2>
      <p className="mt-1 text-sm text-dg-text-muted">{t('intro')}</p>

      <form className="mt-5 flex flex-col gap-4" onSubmit={onSubmit} noValidate>
        <Input
          label={t('emailLabel')}
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          error={fieldErrors.email}
          data-testid="email-input"
          onChange={(event) => {
            setEmail(event.target.value);
            clearField('email');
          }}
        />

        <Input
          label={t('passwordLabel')}
          description={t('passwordHelp')}
          name="password"
          type="password"
          autoComplete="new-password"
          required
          value={password}
          error={fieldErrors.password}
          revealLabel={t('showPassword')}
          hideLabel={t('hidePassword')}
          data-testid="password-input"
          onChange={(event) => {
            setPassword(event.target.value);
            clearField('password');
          }}
        />

        <Input
          label={t('confirmPasswordLabel')}
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          value={confirmPassword}
          error={fieldErrors.confirmPassword}
          revealLabel={t('showPassword')}
          hideLabel={t('hidePassword')}
          data-testid="confirm-password-input"
          onChange={(event) => {
            setConfirmPassword(event.target.value);
            clearField('confirmPassword');
          }}
        />

        <ConsentBox
          checked={consent}
          error={fieldErrors.consent}
          messageKey="consent"
          onChange={(next) => {
            setConsent(next);
            clearField('consent');
          }}
        />

        {formError ? <FormError message={formError} /> : null}

        <Button type="submit" loading={pending} data-testid="register-submit">
          {t('submit')}
        </Button>

        <p className="text-center text-sm text-dg-text-muted">
          {t('hasAccount')}{' '}
          <Link
            href={`/login?next=${encodeURIComponent(nextPath)}`}
            className="font-medium text-dg-text-link underline-offset-2 hover:underline"
            data-testid="login-link"
          >
            {t('signIn')}
          </Link>
        </p>
      </form>
    </>
  );
}

function FormError({ message }: { message: string }): React.ReactElement {
  return (
    <p
      role="alert"
      data-testid="register-error"
      className="rounded-md bg-dg-danger-subtle px-3 py-2 text-sm font-medium text-dg-danger"
    >
      {message}
    </p>
  );
}

function ConsentBox({
  checked,
  onChange,
  messageKey,
  error,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  messageKey: 'consent' | 'practitionerConsent';
  error?: string;
}): React.ReactElement {
  const t = useTranslations('register');
  const id = React.useId();

  return (
    <div
      className={
        error
          ? 'flex gap-3 rounded-md border border-dg-danger bg-dg-surface-sunken p-3'
          : 'flex gap-3 rounded-md border border-dg-border-subtle bg-dg-surface-sunken p-3'
      }
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        data-testid="consent"
        aria-invalid={error ? true : undefined}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 size-5 shrink-0 accent-dg-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dg-border-focus"
      />
      <div>
        <label htmlFor={id} className="text-sm text-dg-text">
          {t(messageKey)}
        </label>
        {error ? (
          <p role="alert" className="mt-1 text-sm font-medium text-dg-danger">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
