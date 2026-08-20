'use server';

import { redirect } from 'next/navigation';

import type { CountResponse, NotificationList } from '@dheergayush/client-ts';

import { type ActionResult, attemptAction } from '@/lib/action-result';
import { SessionExpiredError, withFreshSession } from '@/lib/session';

/**
 * The notification centre's actions.
 *
 * Server actions, because the access token is in an httpOnly cookie — the same reason
 * as everywhere else in this app.
 */
async function run<T>(call: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return await attemptAction(call);
  } catch (error) {
    if (error instanceof SessionExpiredError) redirect('/login');
    throw error;
  }
}

/** The REST equivalent of `notification:new`, and the badge count with it. */
export async function myNotificationsAction(): Promise<ActionResult<NotificationList>> {
  return run(() => withFreshSession((api) => api.listMyNotifications({ limit: 20 })));
}

/** Omitting the id clears the whole badge. Scoped to the caller by the API. */
export async function markNotificationsReadAction(
  notificationId?: string,
): Promise<ActionResult<CountResponse>> {
  return run(() =>
    withFreshSession((api) =>
      api.markNotificationsRead({ body: notificationId ? { notificationId } : {} }),
    ),
  );
}
