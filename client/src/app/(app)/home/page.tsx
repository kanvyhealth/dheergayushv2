import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import {
  ArrowRight,
  BellRing,
  ClipboardList,
  Clock,
  MapPin,
  ShoppingBag,
  ShoppingCart,
  Stethoscope,
  UserRound,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Badge, buttonClasses } from '@dheergayush/ui';
import type { Consultation, CurrentUser } from '@dheergayush/client-ts';
import { ConsultationStatus } from '@dheergayush/client-ts';

import { HeroVisual } from '@/components/landing/hero-visual';
import { WellnessTip } from '@/components/patient/wellness-tip';
import { homePathForRole } from '@/lib/routes';
import { ApiError, userApi } from '@/lib/session';

export const dynamic = 'force-dynamic';

const ACTIVE_STATUSES: ConsultationStatus[] = [
  'awaiting_payment',
  'ringing',
  'accepted',
  'in_call',
];

interface PatientHome {
  user: CurrentUser['user'];
  consultations: Consultation[];
  cartCount: number;
}

interface ActionCard {
  href: string;
  icon: LucideIcon;
  title: string;
  body: string;
  linkLabel: string;
  testId: string;
  iconWrap: string;
  iconColor: string;
  linkColor: string;
}

async function load(): Promise<PatientHome | null> {
  const api = await userApi();
  if (!api) return null;

  try {
    const init = { init: { cache: 'no-store' as const } };
    const [current, consultations, cart] = await Promise.all([
      api.getCurrentUser(init),
      api.listMyConsultations({ limit: 5 }, init),
      api.getCart(init).catch(() => ({ items: [] as { quantity: number }[] })),
    ]);

    const cartCount = cart.items.reduce((sum, item) => sum + item.quantity, 0);

    return {
      user: current.user,
      consultations: consultations.data,
      cartCount,
    };
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return null;
    throw error;
  }
}

export default async function PatientHomePage(): Promise<React.ReactElement> {
  const t = await getTranslations('patientDashboard');
  const result = await load();

  if (!result) redirect('/login?next=/home');

  const { user, consultations, cartCount } = result;

  if (user.role !== 'patient') {
    redirect(homePathForRole(user.role));
  }

  const active = consultations.find((entry) => ACTIVE_STATUSES.includes(entry.status));

  const actions: ActionCard[] = [
    {
      href: '/doctors',
      icon: Stethoscope,
      title: t('actions.findDoctor'),
      body: t('actions.findDoctorBody'),
      linkLabel: t('actions.findDoctorLink'),
      testId: 'action-find-doctor',
      iconWrap: 'bg-dg-tulsi-50',
      iconColor: 'text-dg-tulsi-700',
      linkColor: 'text-dg-tulsi-700',
    },
    {
      href: '/store',
      icon: ShoppingBag,
      title: t('actions.store'),
      body: t('actions.storeBody'),
      linkLabel: t('actions.storeLink'),
      testId: 'action-store',
      iconWrap: 'bg-dg-tulsi-50',
      iconColor: 'text-dg-tulsi-700',
      linkColor: 'text-dg-tulsi-700',
    },
    {
      href: '/reminders',
      icon: BellRing,
      title: t('actions.reminders'),
      body: t('actions.remindersBody'),
      linkLabel: t('actions.remindersLink'),
      testId: 'action-reminders',
      iconWrap: 'bg-dg-saffron-50',
      iconColor: 'text-dg-saffron-700',
      linkColor: 'text-dg-saffron-700',
    },
    {
      href: '/records',
      icon: ClipboardList,
      title: t('actions.records'),
      body: t('actions.recordsBody'),
      linkLabel: t('actions.recordsLink'),
      testId: 'action-records',
      iconWrap: 'bg-dg-manuscript-100',
      iconColor: 'text-dg-copper-800',
      linkColor: 'text-dg-copper-800',
    },
    {
      href: '/profile#delivery-addresses',
      icon: MapPin,
      title: t('actions.addresses'),
      body: t('actions.addressesBody'),
      linkLabel: t('actions.addressesLink'),
      testId: 'action-addresses',
      iconWrap: 'bg-dg-clay-100',
      iconColor: 'text-dg-copper-700',
      linkColor: 'text-dg-copper-700',
    },
    {
      href: '/cart',
      icon: ShoppingCart,
      title: t('actions.cart'),
      body: t('actions.cartBody', { count: cartCount }),
      linkLabel: t('actions.cartLink'),
      testId: 'action-cart',
      iconWrap: 'bg-dg-saffron-100',
      iconColor: 'text-dg-saffron-800',
      linkColor: 'text-dg-saffron-800',
    },
    {
      href: '/profile',
      icon: UserRound,
      title: t('actions.profile'),
      body: t('actions.profileBody'),
      linkLabel: t('actions.profileLink'),
      testId: 'action-profile',
      iconWrap: 'bg-dg-tulsi-100',
      iconColor: 'text-dg-tulsi-800',
      linkColor: 'text-dg-tulsi-800',
    },
  ];

  return (
    <main id="main" className="dg-shell py-5 md:py-6">
      <section className="overflow-hidden rounded-2xl border border-dg-saffron-100/80 bg-dg-clay-50/90">
        <div className="grid items-center gap-3 px-5 py-4 md:grid-cols-[minmax(0,1fr)_9rem] md:gap-4 md:px-6 md:py-5 lg:grid-cols-[minmax(0,1fr)_11rem]">
          <div className="min-w-0">
            <h1
              className="font-display text-[clamp(1.5rem,2.8vw,2rem)] leading-snug text-dg-ink-900"
              data-testid="patient-home-heading"
            >
              {t('headingPrefix')}{' '}
              <span className="relative inline-block pb-0.5">
                {user.name}
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-dg-saffron-500"
                />
              </span>
            </h1>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-dg-text-muted">{t('intro')}</p>
          </div>
          <div className="hidden shrink-0 origin-right scale-[0.52] md:block lg:scale-[0.58]">
            <HeroVisual />
          </div>
        </div>
      </section>

      {active ? (
        <section
          className="landing-card mt-5 border-dg-tulsi-300 bg-dg-tulsi-50 p-4 md:p-5"
          data-testid="active-consultation-banner"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-dg-text">{t('activeHeading')}</p>
              <p className="mt-0.5 text-sm text-dg-text-muted">
                {t('activeBody', {
                  doctor: active.snapshot.doctorName,
                  status: t(`status.${active.status}`),
                })}
              </p>
            </div>
            <Link
              href={`/consultations/${active.id}`}
              className={buttonClasses({ variant: 'primary' })}
              data-testid="active-consultation-link"
            >
              {t('activeCta')}
            </Link>
          </div>
        </section>
      ) : null}

      <section className="mt-7">
        <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-dg-text-muted">
          {t('actionsHeading')}
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {actions.map((action) => (
            <Link
              key={action.href}
              href={action.href}
              data-testid={action.testId}
              className="landing-card group flex h-full flex-col p-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dg-border-focus"
            >
              <span
                className={`flex h-10 w-10 items-center justify-center rounded-lg ${action.iconWrap}`}
              >
                <action.icon
                  className={`h-[1.125rem] w-[1.125rem] ${action.iconColor}`}
                  aria-hidden="true"
                  strokeWidth={1.5}
                />
              </span>
              <p className="mt-4 text-base font-semibold leading-snug text-dg-ink-900">
                {action.title}
              </p>
              <p className="mt-1.5 flex-1 text-sm leading-relaxed text-dg-text-muted">
                {action.body}
              </p>
              <span
                className={`mt-4 inline-flex items-center gap-1 text-sm font-semibold transition-[gap] group-hover:gap-2 ${action.linkColor}`}
              >
                {action.linkLabel}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <div className="mt-7 grid gap-6 xl:grid-cols-[minmax(0,1fr)_17.5rem] xl:items-start">
        <section>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-base font-semibold text-dg-ink-900">
              <Clock className="h-4 w-4 text-dg-saffron-600" aria-hidden="true" strokeWidth={1.5} />
              {t('recentHeading')}
            </h2>
            <Link
              href="/records"
              className="inline-flex items-center gap-1 text-sm font-medium text-dg-saffron-600 transition hover:gap-1.5"
              data-testid="recent-all-link"
            >
              {t('recentAll')}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {consultations.length === 0 ? (
            <div className="landing-card mt-4 flex flex-col items-center px-6 py-8 text-center md:py-10">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-dg-saffron-100">
                <ClipboardList
                  className="h-6 w-6 text-dg-saffron-600"
                  aria-hidden="true"
                  strokeWidth={1.5}
                />
              </span>
              <p
                className="mt-4 max-w-md text-sm leading-relaxed text-dg-text-muted"
                data-testid="recent-empty"
              >
                {t('recentEmpty')}
              </p>
              <Link
                href="/doctors"
                className="landing-solid-btn mt-5 px-6"
                data-testid="recent-empty-cta"
              >
                {t('recentEmptyCta')}
              </Link>
            </div>
          ) : (
            <ul className="landing-card mt-4 divide-y divide-dg-border-subtle px-2 md:px-4">
              {consultations.map((consultation) => (
                <li
                  key={consultation.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-2 py-3.5 first:pt-3 last:pb-3 md:px-0"
                >
                  <div>
                    <p className="font-medium text-dg-text">{consultation.snapshot.doctorName}</p>
                    <p className="text-sm text-dg-text-muted">
                      {t('recentMeta', { status: t(`status.${consultation.status}`) })}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge tone={statusTone(consultation.status)}>
                      {t(`status.${consultation.status}`)}
                    </Badge>
                    <Link
                      href={`/consultations/${consultation.id}`}
                      className={buttonClasses({ variant: 'ghost', size: 'sm' })}
                    >
                      {t('recentView')}
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <WellnessTip />
      </div>
    </main>
  );
}

function statusTone(status: ConsultationStatus): 'success' | 'warning' | 'neutral' | 'danger' {
  if (status === 'completed') return 'success';
  if (status === 'in_call' || status === 'accepted' || status === 'ringing') return 'warning';
  if (status === 'cancelled' || status === 'failed' || status === 'timeout' || status === 'rejected') {
    return 'danger';
  }
  return 'neutral';
}
