'use client';

import * as React from 'react';
import { SERVER_EVENTS, type Notification } from '@dheergayush/client-ts';

import { myNotificationsAction } from '@/app/(app)/notification-actions';
import { ReminderAlertModal } from '@/components/reminder-alert-modal';
import { useReminderChime } from '@/lib/use-reminder-chime';
import { useRealtimeEvent } from '@/lib/realtime';

/** Poll interval when the socket is quiet — reminders should not wait a full minute. */
const POLL_MS = 30_000;

type SocketNotification = Pick<Notification, 'id' | 'type' | 'title' | 'body'> & {
  createdAt?: string;
};

/**
 * Surfaces medicine reminders loudly while the app is open.
 *
 * The bell panel still lists them; this is the "do not miss your dose" layer — a chime
 * and a modal on `notification:new`, with polling as the REST equivalent when the socket
 * never connected.
 */
export function ReminderAlertListener(): React.ReactElement | null {
  const [alert, setAlert] = React.useState<Notification | null>(null);
  const knownIds = React.useRef(new Set<string>());
  const bootstrapped = React.useRef(false);

  useReminderChime(alert !== null);

  const showReminder = React.useCallback((notification: Notification): void => {
    if (document.visibilityState !== 'visible') return;
    setAlert(notification);
  }, []);

  const ingest = React.useCallback(
    (items: Notification[]): void => {
      const pending = items.filter(
        (item) => item.type === 'medicine_reminder' && !item.readAt,
      );

      if (!bootstrapped.current) {
        for (const item of pending) knownIds.current.add(item.id);
        bootstrapped.current = true;
        return;
      }

      for (const item of pending) {
        if (knownIds.current.has(item.id)) continue;
        knownIds.current.add(item.id);
        showReminder(item);
        return;
      }
    },
    [showReminder],
  );

  const refresh = React.useCallback(async (): Promise<void> => {
    const result = await myNotificationsAction();
    if (!result.ok) return;
    ingest(result.data.data);
  }, [ingest]);

  useRealtimeEvent(SERVER_EVENTS.NOTIFICATION_NEW, (payload: unknown) => {
    const incoming = normalizeSocketNotification(payload);
    if (!incoming || incoming.type !== 'medicine_reminder') return;
    if (knownIds.current.has(incoming.id)) return;

    knownIds.current.add(incoming.id);
    showReminder(toNotification(incoming));
    void refresh();
  });

  React.useEffect(() => {
    void refresh();

    const timer = setInterval(() => void refresh(), POLL_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  React.useEffect(() => {
    if (!alert) return;

    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setAlert(null);
    };

    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [alert]);

  if (!alert) return null;

  return <ReminderAlertModal notification={alert} onDismiss={() => setAlert(null)} />;
}

function normalizeSocketNotification(payload: unknown): SocketNotification | null {
  if (!payload || typeof payload !== 'object') return null;

  const record = payload as Record<string, unknown>;
  const nested =
    record.notification && typeof record.notification === 'object'
      ? (record.notification as Record<string, unknown>)
      : record;

  if (typeof nested.type !== 'string' || typeof nested.title !== 'string') return null;

  return {
    id: String(nested.id ?? ''),
    type: nested.type,
    title: nested.title,
    body: typeof nested.body === 'string' ? nested.body : '',
    createdAt: typeof nested.createdAt === 'string' ? nested.createdAt : undefined,
  };
}

function toNotification(incoming: SocketNotification): Notification {
  return {
    id: incoming.id,
    type: incoming.type,
    title: incoming.title,
    body: incoming.body,
    createdAt: incoming.createdAt ?? new Date().toISOString(),
  };
}
