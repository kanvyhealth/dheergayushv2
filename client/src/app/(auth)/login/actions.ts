'use server';

import { redirect } from 'next/navigation';

import type { User } from '@dheergayush/client-ts';

import { type ActionResult, attemptAction, failure } from '@/lib/action-result';
import {
  anonymousApi,
  apiWithToken,
  clearSession,
  readSession,
  writeSession,
} from '@/lib/session';

export async function loginAction(
  email: string,
  password: string,
): Promise<ActionResult<User>> {
  const normalised = email.trim().toLowerCase();
  if (!normalised || !password) {
    return failure('VALIDATION_FAILED', 'Enter your email and password.');
  }

  const result = await attemptAction(() =>
    anonymousApi().loginWithPassword({ body: { email: normalised, password } }),
  );

  if (!result.ok) return result;

  await writeSession(result.data);
  return { ok: true, data: result.data.user };
}

/**
 * The rate-limit gate, called before the browser asks Firebase for an OTP.
 *
 * Kept for the registration flow once Firebase phone OTP is wired on the client.
 */
export async function startOtpAction(phone: string): Promise<ActionResult<{ remainingAttempts: number; windowSeconds: number }>> {
  const normalised = phone.trim();
  if (!normalised) {
    return failure('VALIDATION_FAILED', 'Enter your mobile number.');
  }

  return attemptAction(() => anonymousApi().startOtp({ body: { phone: normalised } }));
}

/**
 * Exchanges a verified Firebase ID token for our own session.
 *
 * Used during registration once Firebase is wired; not used for day-to-day sign-in.
 */
export async function createSessionAction(
  firebaseIdToken: string,
  consent: boolean,
): Promise<ActionResult<User>> {
  const result = await attemptAction(() =>
    anonymousApi().createSession({ body: { firebaseIdToken, consent } }),
  );

  if (!result.ok) return result;

  await writeSession(result.data);
  return { ok: true, data: result.data.user };
}

/**
 * Ends the session.
 *
 * The cookie is cleared whatever the API says. A logout that fails because the network
 * blipped must still log the user out of this browser — leaving a live cookie behind
 * because a request failed is the one outcome nobody expects from a sign-out button.
 */
export async function signOutAction(): Promise<never> {
  const session = await readSession();

  if (session) {
    try {
      await apiWithToken(session.accessToken).logout({
        body: { refreshToken: session.refreshToken },
      });
    } catch {
      // Already revoked, expired, or unreachable. All three are a successful logout
      // from where the user is standing.
    }
  }

  await clearSession();
  redirect('/login');
}
