'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button, Input } from '@dheergayush/ui';

import { postAuthPath } from '@/lib/routes';
import { loginAction } from './actions';

/** Matches `scripts/seed.ts`. Shown on the login screen in development only. */
const DEV_PASSWORD = 'Demo1234!';
const DEV_ACCOUNTS = [
  { label: 'Patient', email: 'patient@demo.dheergayush.local' },
  { label: 'Doctor', email: 'anjali@demo.dheergayush.local' },
  { label: 'Admin', email: 'admin@dheergayush.net' },
] as const;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type LoginField = 'email' | 'password';

export function LoginForm({
  nextPath,
  showDemoLogin = false,
}: {
  nextPath: string;
  showDemoLogin?: boolean;
}): React.ReactElement {
  const t = useTranslations('login');
  const router = useRouter();

  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [fieldErrors, setFieldErrors] = React.useState<Partial<Record<LoginField, string>>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  function clearField(field: LoginField): void {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function validate(): boolean {
    const next: Partial<Record<LoginField, string>> = {};

    if (!email.trim()) next.email = t('errors.emailRequired');
    else if (!EMAIL_PATTERN.test(email.trim())) next.email = t('errors.emailFormat');

    if (!password) next.password = t('errors.passwordRequired');
    else if (password.length < 8) next.password = t('errors.passwordTooShort');

    setFieldErrors(next);
    return Object.keys(next).length === 0;
  }

  async function onSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setFormError(null);
    if (!validate()) return;

    setPending(true);
    try {
      const session = await loginAction(email, password);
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
    if (code === 'UNAUTHORIZED') return t('errors.invalidCredentials');
    if (code === 'FORBIDDEN') return t('errors.forbidden');
    if (code === 'VALIDATION_FAILED') return t('errors.emailFormat');
    return t('errors.generic');
  }

  function fillDemo(account: (typeof DEV_ACCOUNTS)[number]): void {
    setEmail(account.email);
    setPassword(DEV_PASSWORD);
    setFieldErrors({});
    setFormError(null);
  }

  return (
    <>
      <h2 className="text-sm font-medium text-dg-ink-900">{t('stepEmail')}</h2>
      <p className="mt-1 text-sm text-dg-text-muted">{t('intro')}</p>

      <form className="mt-7 flex flex-col gap-5" onSubmit={onSubmit} noValidate>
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
          name="password"
          type="password"
          autoComplete="current-password"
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

        {formError ? <FormError message={formError} /> : null}

        {showDemoLogin ? (
          <div
            className="rounded-md border border-dashed border-dg-border-subtle bg-dg-surface-sunken p-3 text-sm"
            data-testid="dev-credentials"
          >
            <p className="font-medium text-dg-text">Development shortcuts</p>
            <p className="mt-1 text-dg-text-muted">
              Password for all demo accounts: <span className="font-mono">{DEV_PASSWORD}</span>
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {DEV_ACCOUNTS.map((account) => (
                <Button
                  key={account.email}
                  type="button"
                  variant="secondary"
                  size="sm"
                  data-testid={`fill-demo-${account.label.toLowerCase()}`}
                  onClick={() => fillDemo(account)}
                >
                  Fill {account.label}
                </Button>
              ))}
            </div>
          </div>
        ) : null}

        <Button type="submit" loading={pending} data-testid="sign-in">
          {t('signIn')}
        </Button>

        <p className="text-center text-sm text-dg-text-muted">
          {t('noAccount')}{' '}
          <Link
            href={`/register?next=${encodeURIComponent(nextPath)}`}
            className="font-medium text-dg-text-link underline-offset-2 hover:underline"
            data-testid="register-link"
          >
            {t('createAccount')}
          </Link>
        </p>
        <p className="text-center text-sm text-dg-text-muted">
          <Link
            href="/register?as=practitioner"
            className="font-medium text-dg-text-link underline-offset-2 hover:underline"
            data-testid="practitioner-register-link"
          >
            {t('forPractitioners')}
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
      data-testid="login-error"
      className="rounded-md bg-dg-danger-subtle px-3 py-2 text-sm font-medium text-dg-danger"
    >
      {message}
    </p>
  );
}
