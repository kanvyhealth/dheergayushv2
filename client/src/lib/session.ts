import 'server-only';

import { cookies } from 'next/headers';

import { ApiError, DheergayushClient, NetworkError } from '@dheergayush/client-ts';
import type { CurrentUser, SessionResponse } from '@dheergayush/client-ts';

import {
  SESSION_COOKIE,
  type StoredSession,
  decodeSession,
  encodeSession,
  sessionCookieOptions,
} from './session-token';

export { SESSION_COOKIE, type StoredSession };

export function apiBaseUrl(): string {
  return `${process.env['API_URL'] ?? 'http://localhost:4000'}/v1`;
}

/** An unauthenticated client, for the endpoints that issue a session. */
export function anonymousApi(): DheergayushClient {
  return new DheergayushClient({ baseUrl: apiBaseUrl(), timeoutMs: 10_000 });
}

/** A client that presents the given access token. */
export function apiWithToken(accessToken: string): DheergayushClient {
  return new DheergayushClient({
    baseUrl: apiBaseUrl(),
    timeoutMs: 10_000,
    getAccessToken: () => accessToken,
  });
}

/** Reads the session in a server component, server action or route handler. */
export async function readSession(): Promise<StoredSession | null> {
  const store = await cookies();
  return decodeSession(store.get(SESSION_COOKIE)?.value);
}

/**
 * The API client for the signed-in caller, or `null` when there is no session.
 *
 * Safe in a server component. The middleware has already refreshed the token if it
 * was close to expiry, so the token this hands out is fresh.
 */
export async function userApi(): Promise<DheergayushClient | null> {
  const session = await readSession();
  return session ? apiWithToken(session.accessToken) : null;
}

/** Loads the signed-in user for app shells. Returns null when the session is missing or rejected. */
export async function loadCurrentUser(): Promise<CurrentUser | null> {
  const api = await userApi();
  if (!api) return null;

  try {
    return await api.getCurrentUser({ init: { cache: 'no-store' } });
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return null;
    throw error;
  }
}

/**
 * Writes the session cookie.
 *
 * Only callable from a server action or a route handler — Next forbids cookie writes
 * during a server component render. That restriction is load-bearing rather than an
 * inconvenience; see `withFreshSession`.
 */
export async function writeSession(
  session: SessionResponse | StoredSession,
): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, encodeSession(toStored(session)), sessionCookieOptions());
}

export async function clearSession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export function toStored(session: SessionResponse | StoredSession): StoredSession {
  return { accessToken: session.accessToken, refreshToken: session.refreshToken };
}

/**
 * Exchanges a refresh token for a new pair.
 *
 * Returns `null` when the API rejects it, which is the normal end of a session: the
 * token expired, a logout elsewhere revoked it, or it was replayed and took its whole
 * family down with it.
 */
export async function rotateSession(refreshToken: string): Promise<SessionResponse | null> {
  try {
    return await anonymousApi().refreshSession({ body: { refreshToken } });
  } catch (error) {
    if (error instanceof ApiError || error instanceof NetworkError) return null;
    throw error;
  }
}

/** Thrown when there is no usable session left and the caller must sign in again. */
export class SessionExpiredError extends Error {
  constructor() {
    super('Session expired.');
    this.name = 'SessionExpiredError';
  }
}

/**
 * Runs `call` with a valid access token, refreshing **once** if the API rejects it.
 *
 * Only for server actions and route handlers. A refresh consumes the presented refresh
 * token and issues a new one; a caller that cannot persist the new token would leave
 * the next request replaying a consumed one, which trips the API's reuse detection and
 * revokes the user's whole token family. So the retry lives where the cookie can be
 * written, and nowhere else — server components read the token as-is and let the
 * middleware keep it fresh.
 *
 * One retry, not a loop. A second 401 after a successful rotation is not a stale token;
 * it is a revoked or suspended account, and retrying only delays saying so.
 */
export async function withFreshSession<T>(
  call: (client: DheergayushClient) => Promise<T>,
): Promise<T> {
  const session = await readSession();
  if (!session) throw new SessionExpiredError();

  try {
    return await call(apiWithToken(session.accessToken));
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;

    const rotated = await rotateSession(session.refreshToken);
    if (!rotated) {
      await clearSession();
      throw new SessionExpiredError();
    }

    await writeSession(rotated);
    return call(apiWithToken(rotated.accessToken));
  }
}

export { ApiError, NetworkError };
