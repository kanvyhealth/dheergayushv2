'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Phone, Volume2, VolumeX } from 'lucide-react';
import { Button } from '@dheergayush/ui';
import { SERVER_EVENTS, SHARED_CONSTANTS, type Consultation } from '@dheergayush/client-ts';

import { useRealtimeEvent } from '@/lib/realtime';
import { useRingAlert } from '@/lib/use-ring-alert';
import { acceptRingAction, refreshRingingAction, rejectRingAction } from './actions';

export function RingPanel({
  initial,
  variant = 'default',
}: {
  initial: Consultation[];
  variant?: 'default' | 'dashboard' | 'compact';
}): React.ReactElement {
  const t = useTranslations('ring');
  const router = useRouter();

  const [ringing, setRinging] = React.useState(initial);
  const [busy, setBusy] = React.useState<string | null>(null);

  const refresh = React.useCallback(async (): Promise<void> => {
    const result = await refreshRingingAction();
    if (result.ok) setRinging(result.data.data);
  }, []);

  useRealtimeEvent(SERVER_EVENTS.CONSULTATION_RING, () => void refresh());
  useRealtimeEvent(SERVER_EVENTS.CONSULTATION_CANCELLED, () => void refresh());
  useRealtimeEvent(SERVER_EVENTS.CONSULTATION_TIMEOUT, () => void refresh());

  React.useEffect(() => {
    const timer = setInterval(() => void refresh(), SHARED_CONSTANTS.CONSULTATION_POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  const first = ringing[0] ?? null;

  const alert = useRingAlert(first ? first.id : null, {
    spoken: t('spoken'),
    notificationTitle: t('notificationTitle'),
    notificationBody: t('notificationBody'),
  });

  async function accept(consultationId: string): Promise<void> {
    setBusy(consultationId);
    try {
      const result = await acceptRingAction(consultationId);
      if (result.ok) router.push(`/consultations/${consultationId}`);
    } finally {
      setBusy(null);
    }
  }

  async function reject(consultationId: string): Promise<void> {
    setBusy(consultationId);
    try {
      await rejectRingAction(consultationId);
      await refresh();
    } finally {
      setBusy(null);
    }
  }

  const ringtoneControl = (
    <button
      type="button"
      data-testid="toggle-ringtone"
      aria-pressed={alert.soundOn}
      onClick={alert.toggleSound}
      className={`inline-flex min-h-touch w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors ${
        alert.soundOn
          ? 'bg-dg-saffron-600 text-white hover:bg-dg-saffron-700'
          : 'border border-dg-border-subtle bg-white text-dg-ink-900 hover:border-dg-saffron-300'
      }`}
    >
      {alert.soundOn ? (
        <Volume2 className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
      ) : (
        <VolumeX className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
      )}
      {alert.soundOn ? t('soundOn') : t('soundOff')}
    </button>
  );

  const dashboardLayout = variant === 'dashboard' || variant === 'compact';

  if (dashboardLayout) {
    return (
      <section
        className="landing-card flex h-full min-h-[13rem] flex-col p-5 md:min-h-[14rem] md:p-6"
        data-testid="ring-panel"
        data-ringing={ringing.length}
      >
        <p role="status" className="sr-only" data-testid="ring-announcement">
          {first ? t('from', { name: first.snapshot.doctorName }) : ''}
        </p>

        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-dg-clay-50">
            <Phone className="h-5 w-5 text-dg-saffron-600" aria-hidden="true" strokeWidth={1.5} />
          </span>
          <h2 className="pt-2 text-sm font-semibold text-dg-ink-900">{t('dashboardHeading')}</h2>
        </div>

        <div className="flex flex-1 flex-col justify-center py-4">
          {ringing.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full border border-dg-border-subtle bg-dg-surface-sunken">
                <Phone className="h-5 w-5 text-dg-text-muted/60" aria-hidden="true" strokeWidth={1.5} />
              </span>
              <p className="text-sm text-dg-text-muted" data-testid="ring-empty">
                {t('none')}
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {ringing.map((consultation) => (
                <li
                  key={consultation.id}
                  data-testid="ring-item"
                  data-consultation-id={consultation.id}
                  className="rounded-lg border border-dg-saffron-200 bg-dg-clay-50 p-3"
                >
                  <p className="text-sm font-medium text-dg-ink-900">{t('heading')}</p>
                  <p className="mt-0.5 text-xs text-dg-text-muted" data-testid="ring-fee">
                    {t('fee', { amount: (consultation.snapshot.fee / 100).toFixed(0) })}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      loading={busy === consultation.id}
                      data-testid="ring-accept"
                      onClick={() => void accept(consultation.id)}
                    >
                      {t('accept')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      loading={busy === consultation.id}
                      data-testid="ring-reject"
                      onClick={() => void reject(consultation.id)}
                    >
                      {t('reject')}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-auto space-y-2 pt-2">
          {ringtoneControl}
          {alert.canAskForNotifications ? (
            <Button
              size="sm"
              variant="ghost"
              className="w-full"
              data-testid="enable-notifications"
              onClick={() => void alert.askForNotifications()}
            >
              {t('enableNotifications')}
            </Button>
          ) : null}
        </div>
      </section>
    );
  }

  return (
    <div data-testid="ring-panel" data-ringing={ringing.length}>
      <p role="status" className="sr-only" data-testid="ring-announcement">
        {first ? t('from', { name: first.snapshot.doctorName }) : ''}
      </p>

      {ringing.length === 0 ? (
        <p className="text-sm text-dg-text-muted" data-testid="ring-empty">
          {t('none')}
        </p>
      ) : (
        <ul className="grid gap-4">
          {ringing.map((consultation) => (
            <li
              key={consultation.id}
              data-testid="ring-item"
              data-consultation-id={consultation.id}
              className="dg-glass dg-glow border-dg-primary p-4"
            >
              <p className="font-display text-lg text-dg-text">{t('heading')}</p>
              <p className="mt-1 text-sm text-dg-text-muted" data-testid="ring-fee">
                {t('fee', { amount: (consultation.snapshot.fee / 100).toFixed(0) })}
              </p>

              <div className="mt-4 flex flex-wrap gap-3">
                <Button
                  loading={busy === consultation.id}
                  data-testid="ring-accept"
                  onClick={() => void accept(consultation.id)}
                >
                  {t('accept')}
                </Button>
                <Button
                  variant="ghost"
                  loading={busy === consultation.id}
                  data-testid="ring-reject"
                  onClick={() => void reject(consultation.id)}
                >
                  {t('reject')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap gap-3">
        {ringtoneControl}
        {alert.canAskForNotifications ? (
          <Button
            variant="ghost"
            data-testid="enable-notifications"
            onClick={() => void alert.askForNotifications()}
          >
            {t('enableNotifications')}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
