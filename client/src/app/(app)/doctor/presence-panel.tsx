'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { CalendarDays, Check, CircleOff, Clock } from 'lucide-react';
import { Button } from '@dheergayush/ui';
import {
  CLIENT_EVENTS,
  SERVER_EVENTS,
  SHARED_CONSTANTS,
  type DoctorPresence,
  type PresenceStatus,
} from '@dheergayush/client-ts';

import { useHeartbeat, useRealtimeEvent } from '@/lib/realtime';
import { endActiveCallsAction, setPresenceAction } from './actions';

const CHOICES: PresenceStatus[] = ['available', 'busy', 'offline'];

const CHOICE_ICONS: Record<PresenceStatus, React.ComponentType<React.SVGProps<SVGSVGElement>>> = {
  available: Check,
  busy: Clock,
  offline: CircleOff,
};

export function PresencePanel({
  initial,
  variant = 'default',
}: {
  initial: DoctorPresence;
  variant?: 'default' | 'dashboard';
}): React.ReactElement {
  const t = useTranslations('doctorDashboard');
  const router = useRouter();

  const [status, setStatus] = React.useState<PresenceStatus>(initial.status);
  const [override, setOverride] = React.useState<PresenceStatus | undefined>(
    initial.manualOverride,
  );
  const [pending, setPending] = React.useState<PresenceStatus | 'auto' | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [endedCalls, setEndedCalls] = React.useState(0);

  useHeartbeat(CLIENT_EVENTS.PRESENCE_HEARTBEAT, SHARED_CONSTANTS.HEARTBEAT_INTERVAL_MS);

  const { connected } = useRealtimeEvent<{ doctorId: string; status: PresenceStatus }>(
    SERVER_EVENTS.PRESENCE_UPDATE,
    (event) => {
      if (event.doctorId === initial.doctorId) setStatus(event.status);
    },
  );

  async function choose(next: PresenceStatus | null): Promise<void> {
    setError(null);
    setPending(next ?? 'auto');

    try {
      const result = await setPresenceAction(next);
      if (!result.ok) {
        setError(t('presenceFailed'));
        return;
      }

      if (next === 'offline') {
        const ended = await endActiveCallsAction();
        if (ended.ok && ended.data.count > 0) setEndedCalls(ended.data.count);
      }

      setStatus(result.data.status);
      setOverride(result.data.manualOverride);
      router.refresh();
    } finally {
      setPending(null);
    }
  }

  const activeChoice = override ?? status;

  const statusLine = (
    <p className="text-sm text-dg-text" data-testid="current-presence">
      <span className="text-dg-text-muted">{t('currentStatus')} </span>
      <span className="mt-1 inline-flex items-center rounded-full bg-dg-success-subtle px-2.5 py-0.5 text-xs font-semibold text-dg-success sm:mt-0">
        {t(`presence.${status}`)}
        {connected ? ` · ${t('socketConnected')}` : ''}
      </span>
    </p>
  );

  const toggles = (
    <div className="flex flex-wrap gap-2" role="group" aria-label={t('presenceHeading')}>
      {CHOICES.map((choice) => {
        const active = activeChoice === choice;
        const Icon = CHOICE_ICONS[choice];
        return (
          <button
            key={choice}
            type="button"
            disabled={pending === choice}
            data-testid={`set-${choice}`}
            aria-pressed={active}
            onClick={() => void choose(choice)}
            className={`inline-flex min-h-10 items-center gap-2 rounded-full px-5 py-2 text-sm font-medium transition-colors disabled:opacity-60 ${
              active
                ? 'bg-dg-saffron-600 text-white shadow-sm'
                : 'border border-dg-border-subtle bg-white text-dg-ink-900 hover:border-dg-saffron-300'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" strokeWidth={1.5} />
            {t(`presence.${choice}`)}
          </button>
        );
      })}
    </div>
  );

  if (variant === 'dashboard') {
    return (
      <div data-testid="presence-panel" data-presence={status} data-connected={connected}>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            {statusLine}
            <div className="mt-4">{toggles}</div>

            {override ? (
              <div className="mt-3">
                <Button
                  size="sm"
                  variant="ghost"
                  loading={pending === 'auto'}
                  data-testid="follow-schedule"
                  onClick={() => void choose(null)}
                >
                  {t('followSchedule')}
                </Button>
              </div>
            ) : null}

            <p className="mt-3 text-sm text-dg-text-muted" data-testid="override-note">
              {override
                ? t('overrideActive', { status: t(`presence.${override}`) })
                : t('overrideNone')}
            </p>
          </div>

          <div
            aria-hidden="true"
            className="hidden shrink-0 rounded-2xl border border-dg-saffron-100 bg-gradient-to-br from-dg-clay-50 to-white px-7 py-6 sm:block"
          >
            <CalendarDays className="h-24 w-24 text-dg-saffron-200" strokeWidth={1} />
          </div>
        </div>

        {endedCalls > 0 ? (
          <p role="status" data-testid="ended-active-calls" className="mt-3 text-sm text-dg-text-muted">
            {t('endedActiveCalls', { count: endedCalls })}
          </p>
        ) : null}

        {error ? (
          <p role="alert" data-testid="presence-error" className="mt-3 text-sm font-medium text-dg-danger">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div data-testid="presence-panel" data-presence={status} data-connected={connected}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-dg-text-muted">{t('currentStatus')}</span>
        <span data-testid="current-presence">
          <span className="font-medium text-dg-ink-900">
            {t(`presence.${status}`)}
            {connected ? ` · ${t('socketConnected')}` : ''}
          </span>
        </span>
      </div>

      <div className="mt-4">{toggles}</div>

      {override ? (
        <div className="mt-3">
          <Button
            size="sm"
            variant="ghost"
            loading={pending === 'auto'}
            data-testid="follow-schedule"
            onClick={() => void choose(null)}
          >
            {t('followSchedule')}
          </Button>
        </div>
      ) : null}

      <p className="mt-3 text-sm text-dg-text-muted" data-testid="override-note">
        {override ? t('overrideActive', { status: t(`presence.${override}`) }) : t('overrideNone')}
      </p>

      {endedCalls > 0 ? (
        <p role="status" data-testid="ended-active-calls" className="mt-2 text-sm text-dg-text-muted">
          {t('endedActiveCalls', { count: endedCalls })}
        </p>
      ) : null}

      {error ? (
        <p role="alert" data-testid="presence-error" className="mt-2 text-sm font-medium text-dg-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
