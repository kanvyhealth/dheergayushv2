'use server';

import { redirect } from 'next/navigation';

import type {
  Consultation,
  ConsultationFailureReason,
  JoinResponse,
} from '@dheergayush/client-ts';

import { type ActionResult, attemptAction } from '@/lib/action-result';
import { SessionExpiredError, withFreshSession } from '@/lib/session';

async function run<T>(call: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return await attemptAction(call);
  } catch (error) {
    if (error instanceof SessionExpiredError) redirect('/login');
    throw error;
  }
}

/**
 * The polling read.
 *
 * Every server→client socket event declares this as its REST equivalent (spec P3), so a
 * client that lost its connection recovers by calling it rather than sitting on stale
 * state. It is a server action rather than a browser fetch because the access token
 * lives in an httpOnly cookie.
 */
export async function refreshConsultationAction(
  consultationId: string,
): Promise<ActionResult<Consultation>> {
  return run(() => withFreshSession((api) => api.getConsultation({ consultationId })));
}

export async function cancelConsultationAction(
  consultationId: string,
): Promise<ActionResult<Consultation>> {
  return run(() =>
    withFreshSession((api) => api.cancelConsultation({ consultationId, body: {} })),
  );
}

/**
 * Joins the call and returns the RTC credentials.
 *
 * A server action rather than a browser fetch for the usual reason — the access token
 * is in an httpOnly cookie — and for one more: the token this returns admits its holder
 * to the channel, so it is minted per join and never cached anywhere the page can be
 * scraped from.
 */
export async function joinConsultationAction(
  consultationId: string,
): Promise<ActionResult<JoinResponse>> {
  return run(() => withFreshSession((api) => api.joinConsultation({ consultationId })));
}

/**
 * "I am still here", every `CALL_HEARTBEAT_INTERVAL_MS`.
 *
 * Silence from **both** sides for `CALL_GRACE_MS` is what ends a call, so missing a few
 * of these costs nothing. That is why the failure path here is to do nothing at all.
 */
export async function heartbeatConsultationAction(
  consultationId: string,
): Promise<ActionResult<Consultation>> {
  return run(() => withFreshSession((api) => api.heartbeatConsultation({ consultationId })));
}

/** Records a departure. Deliberately does not end the consultation. */
export async function leaveConsultationAction(
  consultationId: string,
): Promise<ActionResult<Consultation>> {
  return run(() => withFreshSession((api) => api.leaveConsultation({ consultationId })));
}

/** The doctor ends the call. Grants the follow-up plan in the same transaction. */
export async function completeConsultationAction(
  consultationId: string,
): Promise<ActionResult<Consultation>> {
  return run(() => withFreshSession((api) => api.completeConsultation({ consultationId })));
}

/**
 * Reports a video failure (task 13).
 *
 * This moves the consultation to `failed` and queues a refund, so it is called only
 * when the call genuinely could not happen — a token Agora rejected, a join that threw,
 * or a peer who never arrived. A transient reconnect is **not** one of these; that is
 * what the grace window is for.
 */
export async function reportCallFailureAction(
  consultationId: string,
  reason: ConsultationFailureReason,
): Promise<ActionResult<Consultation>> {
  return run(() =>
    withFreshSession((api) =>
      api.reportConsultationFailure({ consultationId, body: { reason } }),
    ),
  );
}
