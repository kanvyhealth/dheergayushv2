import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Leaf, MapPin, UserRound } from 'lucide-react';
import { Badge } from '@dheergayush/ui';
import type { Address, User } from '@dheergayush/client-ts';

import { homePathForRole, needsProfileOnboarding } from '@/lib/routes';
import { ApiError, loadCurrentUser, userApi } from '@/lib/session';
import { AddressBook } from '../addresses/address-book';
import { ProfileForm } from './profile-form';

export const dynamic = 'force-dynamic';

async function loadAddresses(): Promise<Address[] | null> {
  const api = await userApi();
  if (!api) return null;

  try {
    const list = await api.listMyAddresses({ init: { cache: 'no-store' } });
    return list.data;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      return null;
    }
    throw error;
  }
}

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<React.ReactElement> {
  const t = await getTranslations('profile');
  const tAddresses = await getTranslations('addresses');
  const params = await searchParams;
  const current = await loadCurrentUser();

  if (!current) redirect('/login?next=/profile');

  const { user } = current;
  const onboardingRequested = params['onboarding'] === '1';
  const onboarding = needsProfileOnboarding(user);

  if (onboardingRequested && !onboarding) {
    redirect(homePathForRole(user.role));
  }

  const showAddresses = !onboarding && user.role === 'patient';
  const addresses = showAddresses ? await loadAddresses() : null;

  if (showAddresses && addresses === null) {
    redirect('/login?next=/profile');
  }

  const accountLabels = {
    heading: t('accountHeading'),
    phone: t('phoneLabel'),
    role: t('roleLabel'),
    status: t('statusLabel'),
    statusActive: t('statusActive'),
    consent: t('consentLabel'),
    consentGiven: t('consentGiven'),
    consentMissing: t('consentMissing'),
    roleName: t(`role.${user.role}`),
  };

  return (
    <main id="main" className="min-h-screen bg-dg-surface-sunken">
      <div className="border-b border-dg-border-subtle bg-dg-surface-raised">
        <div className="dg-shell py-6 md:py-8">
          <ProfileHero
            name={user.name}
            heading={
              onboarding ? t('onboarding.heading') : t('heading', { name: user.name })
            }
            intro={onboarding ? t('onboarding.intro') : t('intro')}
            headingTestId="profile-heading"
          />
        </div>
      </div>

      <div className="dg-shell space-y-6 py-6 md:space-y-8 md:py-8">
        {!onboarding ? <AccountCard user={user} labels={accountLabels} /> : null}
        <ProfileForm user={user} onboarding={onboarding} />
        {showAddresses && addresses ? (
          <section
            id="delivery-addresses"
            className="landing-card overflow-hidden border-dg-border-subtle shadow-sm scroll-mt-24"
          >
            <div className="border-b border-dg-border-subtle bg-dg-clay-50 px-4 py-3.5 md:px-8">
              <div className="flex items-start gap-2.5">
                <MapPin
                  className="mt-0.5 h-4 w-4 shrink-0 text-dg-saffron-600"
                  aria-hidden="true"
                  strokeWidth={1.5}
                />
                <div>
                  <h2 className="text-sm font-semibold text-dg-ink-900">{tAddresses('heading')}</h2>
                  <p className="mt-1 text-sm text-dg-text-muted">{tAddresses('intro')}</p>
                </div>
              </div>
            </div>
            <div className="px-4 py-5 md:px-8 md:py-6">
              <AddressBook addresses={addresses} embedded />
            </div>
          </section>
        ) : null}
      </div>
    </main>
  );
}

function ProfileHero({
  name,
  heading,
  intro,
  headingTestId,
}: {
  name: string;
  heading: string;
  intro: string;
  headingTestId: string;
}): React.ReactElement {
  return (
    <div className="flex items-start gap-5 md:gap-6">
      <div className="relative shrink-0">
        <span className="flex h-20 w-20 items-center justify-center rounded-full border border-dg-saffron-100 bg-dg-clay-100 text-2xl font-semibold text-dg-saffron-800 md:h-24 md:w-24 md:text-3xl">
          {initials(name)}
        </span>
        <span className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border border-dg-saffron-100 bg-dg-clay-50">
          <Leaf className="h-4 w-4 text-dg-saffron-600" aria-hidden="true" strokeWidth={1.5} />
        </span>
      </div>
      <div className="min-w-0 pt-1">
        <h1
          className="font-display text-[clamp(1.625rem,2.5vw,2.25rem)] leading-tight text-dg-ink-900"
          data-testid={headingTestId}
        >
          {heading}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-dg-text-muted">{intro}</p>
      </div>
    </div>
  );
}

function AccountCard({
  user,
  labels,
}: {
  user: User;
  labels: {
    heading: string;
    phone: string;
    role: string;
    status: string;
    statusActive: string;
    consent: string;
    consentGiven: string;
    consentMissing: string;
    roleName: string;
  };
}): React.ReactElement {
  return (
    <section className="landing-card overflow-hidden border-dg-border-subtle shadow-sm">
      <div className="flex items-center gap-2.5 border-b border-dg-border-subtle bg-dg-clay-50 px-4 py-3.5 md:px-8">
        <UserRound className="h-4 w-4 text-dg-saffron-600" aria-hidden="true" strokeWidth={1.5} />
        <h2 className="text-sm font-semibold text-dg-ink-900">{labels.heading}</h2>
      </div>
      <dl className="grid gap-6 px-4 py-5 sm:grid-cols-2 lg:grid-cols-4 md:px-8 md:py-6">
        <AccountFact label={labels.phone} value={user.phone} testId="account-phone" />
        <AccountFact label={labels.role} value={labels.roleName} testId="account-role" />
        <div>
          <dt className="text-xs font-medium uppercase tracking-[0.12em] text-dg-text-muted">
            {labels.status}
          </dt>
          <dd className="mt-1.5" data-testid="account-status">
            <Badge tone={user.status === 'active' ? 'success' : 'danger'}>
              {user.status === 'active' ? labels.statusActive : user.status}
            </Badge>
          </dd>
        </div>
        <AccountFact
          label={labels.consent}
          value={user.consentedAt ? labels.consentGiven : labels.consentMissing}
          testId="account-consent"
        />
      </dl>
    </section>
  );
}

function AccountFact({
  label,
  value,
  testId,
}: {
  label: string;
  value: string;
  testId: string;
}): React.ReactElement {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-[0.12em] text-dg-text-muted">{label}</dt>
      <dd className="mt-1 text-sm font-medium text-dg-ink-900" data-testid={testId}>
        {value}
      </dd>
    </div>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 1).toUpperCase();
  return `${parts[0]!.slice(0, 1)}${parts[parts.length - 1]!.slice(0, 1)}`.toUpperCase();
}
