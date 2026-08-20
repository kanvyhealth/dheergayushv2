'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { BellRing, X } from 'lucide-react';
import type { Notification } from '@dheergayush/client-ts';

export function ReminderAlertModal({
  notification,
  onDismiss,
}: {
  notification: Notification;
  onDismiss: () => void;
}): React.ReactElement {
  const t = useTranslations('notifications.reminderAlert');

  return (
    <div
      className="fixed inset-0 z-[var(--dg-z-dialog)] flex items-center justify-center bg-dg-ink-900/45 p-4"
      data-testid="reminder-alert-modal"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="reminder-alert-title"
      aria-describedby="reminder-alert-body"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onDismiss();
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-dg-saffron-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-dg-saffron-100 bg-dg-saffron-50 px-5 py-4">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-dg-saffron-600 text-white">
              <BellRing className="h-5 w-5" aria-hidden="true" strokeWidth={1.5} />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-dg-saffron-700">
                {t('eyebrow')}
              </p>
              <h2 id="reminder-alert-title" className="font-display mt-1 text-xl text-dg-ink-900">
                {notification.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            aria-label={t('dismiss')}
            data-testid="reminder-alert-dismiss"
            onClick={onDismiss}
            className="rounded-full p-1.5 text-dg-text-muted transition hover:bg-white hover:text-dg-ink-900"
          >
            <X className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
          </button>
        </div>

        <div className="px-5 py-5">
          <p id="reminder-alert-body" className="text-base leading-relaxed text-dg-text">
            {notification.body}
          </p>

          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onDismiss}
              className="inline-flex min-h-touch items-center justify-center rounded-lg border border-dg-border-subtle px-4 text-sm font-medium text-dg-ink-900 transition hover:bg-dg-surface-sunken"
            >
              {t('dismiss')}
            </button>
            <Link
              href="/reminders"
              data-testid="reminder-alert-view"
              onClick={onDismiss}
              className="landing-solid-btn min-h-touch px-5"
            >
              {t('viewReminders')}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
