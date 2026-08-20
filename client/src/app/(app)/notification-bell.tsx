'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Bell } from 'lucide-react';
import { SERVER_EVENTS, type Notification } from '@dheergayush/client-ts';

import { useRealtimeEvent } from '@/lib/realtime';
import { markNotificationsReadAction, myNotificationsAction } from './notification-actions';

/**
 * The notification centre (task 5).
 *
 * A bell with an unread count and a panel, in the header, rather than a page of its
 * own — a notification is something you glance at from wherever you are, and making it
 * a destination means it is only seen by people who go looking.
 *
 * **It listens and it polls**, like every other live surface here. `notification:new`
 * makes the badge instant; the poll is what makes it correct when a socket never
 * connected. The REST equivalent is declared in the contract for exactly this reason.
 */
export function NotificationBell({
  iconOnly = false,
}: {
  iconOnly?: boolean;
}): React.ReactElement {
  const t = useTranslations('notifications');

  const [items, setItems] = React.useState<Notification[]>([]);
  const [unread, setUnread] = React.useState(0);
  const [open, setOpen] = React.useState(false);

  const panelRef = React.useRef<HTMLDivElement | null>(null);

  const refresh = React.useCallback(async (): Promise<void> => {
    const result = await myNotificationsAction();
    if (!result.ok) return;

    setItems(result.data.data);
    setUnread(result.data.unread ?? 0);
  }, []);

  useRealtimeEvent(SERVER_EVENTS.NOTIFICATION_NEW, () => void refresh());

  React.useEffect(() => {
    void refresh();

    // A minute, not three seconds. A notification is not a call — nobody is watching
    // the bell waiting for it, and polling it hard would be load for nothing.
    const timer = setInterval(() => void refresh(), 60_000);
    return () => clearInterval(timer);
  }, [refresh]);

  // Escape and click-away, because a panel that only closes by clicking the bell again
  // is a panel people leave open over the content they wanted to read.
  React.useEffect(() => {
    if (!open) return;

    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false);
    };
    const onClick = (event: MouseEvent): void => {
      if (!panelRef.current?.contains(event.target as Node)) setOpen(false);
    };

    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);

    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  async function openPanel(): Promise<void> {
    setOpen((wasOpen) => !wasOpen);
    if (open) return;

    await refresh();
  }

  async function markAllRead(): Promise<void> {
    await markNotificationsReadAction();
    await refresh();
  }

  return (
    <div className="relative" ref={panelRef} data-testid="notification-bell" data-unread={unread}>
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={t('label')}
        data-testid="notification-toggle"
        onClick={() => void openPanel()}
        className={`relative flex min-h-11 items-center justify-center rounded-full text-dg-text-muted transition-colors hover:bg-dg-surface-sunken hover:text-dg-saffron-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dg-border-focus ${
          iconOnly ? 'h-11 w-11' : 'gap-2 rounded px-2 text-sm underline-offset-4 hover:underline'
        }`}
      >
        <Bell className="h-5 w-5" aria-hidden="true" strokeWidth={1.5} />
        {!iconOnly ? <span>{t('label')}</span> : null}
        {unread > 0 ? (
          <span
            data-testid="unread-count"
            className={`rounded-full bg-dg-saffron-600 font-semibold text-white ${
              iconOnly
                ? 'absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center px-1 text-[10px]'
                : 'px-2 py-0.5 text-xs'
            }`}
          >
            {unread}
          </span>
        ) : null}
      </button>

      {/*
        Announced as well as shown. Somebody using a screen reader should learn that a
        notification arrived without having to open the bell to find out.
      */}
      <p role="status" className="sr-only" data-testid="notification-announcement">
        {unread > 0 ? t('unreadAnnouncement', { count: unread }) : ''}
      </p>

      {open ? (
        <div
          data-testid="notification-panel"
          className="absolute end-0 z-20 mt-2 w-80 max-w-[90vw] rounded-md border border-dg-border-subtle bg-dg-surface-raised p-3 shadow-lg"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-base text-dg-text">{t('heading')}</h2>
            {unread > 0 ? (
              <button
                type="button"
                data-testid="mark-all-read"
                onClick={() => void markAllRead()}
                className="text-xs text-dg-text-muted underline underline-offset-4 hover:text-dg-text"
              >
                {t('markAllRead')}
              </button>
            ) : null}
          </div>

          {items.length === 0 ? (
            <p className="mt-3 text-sm text-dg-text-muted" data-testid="notifications-empty">
              {t('empty')}
            </p>
          ) : (
            <ul className="mt-3 grid max-h-80 gap-2 overflow-y-auto" data-testid="notification-list">
              {items.map((item) => (
                <li
                  key={item.id}
                  data-testid="notification-item"
                  data-type={item.type}
                  data-read={item.readAt ? 'yes' : 'no'}
                  className={`rounded-md border px-3 py-2 text-sm ${
                    item.readAt
                      ? 'border-dg-border-subtle text-dg-text-muted'
                      : 'border-dg-border-strong text-dg-text'
                  }`}
                >
                  <p className="font-medium">{item.title}</p>
                  <p className="mt-0.5">{item.body}</p>
                  <p className="mt-1 text-xs text-dg-text-muted">{formatWhen(item.createdAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** Pinned locale and time zone — an unpinned one differs between server and browser. */
function formatWhen(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(iso));
}
