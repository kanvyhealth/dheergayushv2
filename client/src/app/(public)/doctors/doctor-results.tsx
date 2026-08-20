'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  ArrowRight,
  Briefcase,
  CalendarCheck,
  Grid3X3,
  HeartHandshake,
  LayoutList,
  MapPin,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import { Card, CardBody } from '@dheergayush/ui';
import {
  SERVER_EVENTS,
  type DoctorList,
  type DoctorProfile,
  type PresenceStatus,
} from '@dheergayush/client-ts';

import { isKnownSpecialisation } from '@/lib/doctor-vocabulary';
import { useRealtimeEvent } from '@/lib/realtime';

export function DoctorResults({
  initial,
  activeFilters,
}: {
  initial: DoctorList;
  activeFilters: number;
}): React.ReactElement {
  const t = useTranslations('doctors');
  const [presence, setPresence] = React.useState<Record<string, PresenceStatus>>({});
  const [view, setView] = React.useState<'grid' | 'list'>('grid');

  React.useEffect(() => {
    setPresence({});
  }, [initial]);

  useRealtimeEvent<{ doctorId: string; status: PresenceStatus }>(
    SERVER_EVENTS.PRESENCE_UPDATE,
    (event) => {
      setPresence((current) => ({ ...current, [event.doctorId]: event.status }));
    },
    { deferMs: 2_000 },
  );

  if (initial.data.length === 0) {
    return (
      <Card className="landing-card border-dg-border-subtle shadow-sm" data-testid="doctors-empty">
        <CardBody className="p-8">
          <p className="font-display text-lg text-dg-ink-900">{t('empty.heading')}</p>
          <p className="mt-2 text-sm text-dg-text-muted">
            {activeFilters > 0 ? t('empty.withFilters', { count: activeFilters }) : t('empty.noFilters')}
          </p>
        </CardBody>
      </Card>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-dg-text-muted" data-testid="doctors-count">
          {t('resultCountFound', { count: initial.meta.total })}
        </p>

        <div
          className="inline-flex rounded-lg border border-dg-border-subtle bg-white p-1"
          role="group"
          aria-label={t('viewToggleLabel')}
        >
          <ViewToggle
            active={view === 'grid'}
            label={t('viewGrid')}
            testId="view-grid"
            onClick={() => setView('grid')}
          >
            <Grid3X3 className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
          </ViewToggle>
          <ViewToggle
            active={view === 'list'}
            label={t('viewList')}
            testId="view-list"
            onClick={() => setView('list')}
          >
            <LayoutList className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
          </ViewToggle>
        </div>
      </div>

      <TrustBadges />

      <ul
        className={
          view === 'grid'
            ? 'mt-6 grid gap-5 sm:grid-cols-2'
            : 'mt-6 flex flex-col gap-4'
        }
        data-testid="doctor-list"
      >
        {initial.data.map((doctor) => (
          <DoctorCard
            key={doctor.id}
            doctor={doctor}
            status={presence[doctor.id] ?? doctor.presence ?? 'offline'}
            layout={view}
          />
        ))}
      </ul>
    </div>
  );
}

function TrustBadges(): React.ReactElement {
  const t = useTranslations('doctors');

  const items = [
    { icon: ShieldCheck, title: t('trust.verifiedTitle'), body: t('trust.verifiedBody') },
    { icon: HeartHandshake, title: t('trust.trustedTitle'), body: t('trust.trustedBody') },
    { icon: CalendarCheck, title: t('trust.appointmentsTitle'), body: t('trust.appointmentsBody') },
  ];

  return (
    <div className="mt-5 grid gap-3 rounded-xl border border-dg-border-subtle bg-dg-clay-50/80 p-4 sm:grid-cols-3">
      {items.map((item) => (
        <div key={item.title} className="flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-dg-saffron-600 shadow-sm">
            <item.icon className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
          </span>
          <div>
            <p className="text-sm font-semibold text-dg-ink-900">{item.title}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-dg-text-muted">{item.body}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function ViewToggle({
  active,
  label,
  testId,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  testId: string;
  onClick: () => void;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={active}
      onClick={onClick}
      className={[
        'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.08em] transition',
        active
          ? 'bg-dg-saffron-600 text-white'
          : 'text-dg-text-muted hover:bg-dg-clay-50 hover:text-dg-ink-900',
      ].join(' ')}
    >
      {children}
      {label}
    </button>
  );
}

function DoctorCard({
  doctor,
  status,
  layout,
}: {
  doctor: DoctorProfile;
  status: PresenceStatus;
  layout: 'grid' | 'list';
}): React.ReactElement {
  const t = useTranslations('doctors');
  const initial = doctor.name.replace(/^Dr\.?\s+/i, '').charAt(0);
  const location = [doctor.city, doctor.state].filter(Boolean).join(', ');
  const specialisations = doctor.specialisations
    .map((value) => formatSpecialisation(value, t))
    .join(' • ');

  const cardInner = (
    <>
      <div className={layout === 'list' ? 'flex flex-col gap-4 lg:flex-row lg:items-center' : ''}>
        <div className={layout === 'list' ? 'flex min-w-0 flex-1 items-start gap-4' : ''}>
          {layout === 'grid' ? (
            <div className="flex items-start justify-between gap-3">
              <span
                aria-hidden="true"
                className="font-display inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-dg-tulsi-50 text-2xl text-dg-tulsi-800 transition-colors group-hover:bg-dg-saffron-50 group-hover:text-dg-saffron-800"
              >
                {initial}
              </span>
              <PresencePill status={status} doctorId={doctor.id} />
            </div>
          ) : (
            <span
              aria-hidden="true"
              className="font-display inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-dg-tulsi-50 text-2xl text-dg-tulsi-800"
            >
              {initial}
            </span>
          )}

          <div className={layout === 'grid' ? 'mt-4 min-w-0' : 'min-w-0 flex-1'}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-xl text-dg-ink-900 transition-colors group-hover:text-dg-saffron-700">
                  {doctor.name}
                </h2>
                <p className="mt-1 text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-dg-copper-700">
                  {specialisations}
                </p>
              </div>
              {layout === 'list' ? <PresencePill status={status} doctorId={doctor.id} /> : null}
            </div>

            <ul className={`space-y-2 text-sm text-dg-text-muted ${layout === 'grid' ? 'mt-4' : 'mt-3'}`}>
              <MetaRow icon={Briefcase} label={t('years', { count: doctor.experienceYears })} />
              {location ? <MetaRow icon={MapPin} label={location} /> : null}
              <MetaRow icon={MessageCircle} label={doctor.languages.join(', ')} />
            </ul>
          </div>
        </div>

        <div
          className={
            layout === 'list'
              ? 'flex shrink-0 flex-col items-stretch gap-3 border-t border-dg-border-subtle pt-4 lg:flex-row lg:items-center lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0'
              : 'mt-5 flex items-end justify-between gap-3 border-t border-dg-border-subtle pt-4'
          }
        >
          <div>
            <p className="font-display text-2xl text-dg-tulsi-800" data-testid={`fee-${doctor.id}`}>
              ₹{(doctor.consultationFee / 100).toFixed(0)}
            </p>
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-dg-text-muted">
              {t('perConsultation')}
            </p>
          </div>
          <span className="landing-outline-btn shrink-0 px-4 py-2 text-sm group-hover:border-dg-saffron-600 group-hover:text-dg-saffron-700">
            {t('viewProfile')}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" strokeWidth={2} />
          </span>
        </div>
      </div>
    </>
  );

  return (
    <li className="h-full">
      <Link
        href={`/doctors/${doctor.id}`}
        className="group block h-full rounded-[var(--dg-radius-xl)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dg-border-focus"
      >
        <Card
          className="landing-card doctor-card-interactive h-full cursor-pointer border-dg-border-subtle bg-white shadow-sm"
          data-testid="doctor-card"
          data-doctor-id={doctor.id}
          data-presence={status}
        >
          <CardBody className="p-5 md:p-6">{cardInner}</CardBody>
        </Card>
      </Link>
    </li>
  );
}

function PresencePill({
  status,
  doctorId,
}: {
  status: PresenceStatus;
  doctorId: string;
}): React.ReactElement {
  const t = useTranslations('doctors');
  const tone =
    status === 'available'
      ? 'border-dg-success/30 bg-dg-success-subtle text-dg-success'
      : status === 'busy'
        ? 'border-dg-warning/30 bg-dg-warning-subtle text-dg-warning'
        : 'border-dg-border-subtle bg-dg-clay-50 text-dg-text-muted';

  return (
    <span
      data-testid={`presence-${doctorId}`}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${tone}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          status === 'available'
            ? 'bg-dg-success'
            : status === 'busy'
              ? 'bg-dg-warning'
              : 'bg-dg-text-muted'
        }`}
        aria-hidden="true"
      />
      {t(`presence.${status}`)}
    </span>
  );
}

function MetaRow({
  icon: Icon,
  label,
}: {
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean; strokeWidth?: number }>;
  label: string;
}): React.ReactElement {
  return (
    <li className="flex items-center gap-2">
      <Icon className="h-4 w-4 shrink-0 text-dg-saffron-600" aria-hidden={true} strokeWidth={1.5} />
      <span>{label}</span>
    </li>
  );
}

function formatSpecialisation(
  value: string,
  t: ReturnType<typeof useTranslations<'doctors'>>,
): string {
  if (isKnownSpecialisation(value)) {
    return t(`specialisation.${value}` as 'specialisation.panchakarma').toUpperCase();
  }
  return value.replace(/_/g, ' ').toUpperCase();
}
