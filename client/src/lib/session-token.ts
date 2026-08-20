/**
 * Session cookie encoding and access-token inspection.
 *
 * Deliberately free of `next/headers`, `server-only` and `node:buffer`: this module is
 * imported by `middleware.ts`, which runs on the edge runtime where `Buffer` is not
 * guaranteed. Everything here uses Web APIs that exist in both runtimes.
 */

/**
 * Where the session lives.
 *
 * An httpOnly cookie, not `localStorage`. A 30-day refresh token in `localStorage` is
 * readable by any script that ends up on the page, and one XSS then buys a month of
 * silent access to a patient's medical history. httpOnly puts it out of reach of
 * `document.cookie` entirely, at the cost of the browser never seeing the token —
 * which costs nothing here, because every API call the web app makes is server-side.
 */
export const SESSION_COOKIE = 'dg_session';

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

/**
 * Serialised as base64url JSON. Not encrypted and not signed — there is no point. The
 * value is two bearer tokens the API issued and verifies on every use; signing the
 * envelope would protect nothing the tokens do not already protect themselves.
 */
export function encodeSession(session: StoredSession): string {
  const json = JSON.stringify({
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
  });
  return toBase64Url(new TextEncoder().encode(json));
}

export function decodeSession(raw: string | undefined | null): StoredSession | null {
  if (!raw) return null;

  try {
    const json = new TextDecoder().decode(fromBase64Url(raw));
    const parsed: unknown = JSON.parse(json);
    if (typeof parsed !== 'object' || parsed === null) return null;

    const { accessToken, refreshToken } = parsed as Record<string, unknown>;
    if (typeof accessToken !== 'string' || typeof refreshToken !== 'string') return null;
    if (!accessToken || !refreshToken) return null;

    return { accessToken, refreshToken };
  } catch {
    // A cookie we cannot read is one from an older format or a corrupted one. Treat
    // it as no session rather than as an error the user has to understand.
    return null;
  }
}

/**
 * The access token's own expiry, read from the JWT rather than from a second field
 * stored beside it.
 *
 * A separate `expiresAt` would be two homes for one fact (CLAUDE.md rule 1), and the
 * copy is the one that goes stale. The token carries `exp`; that is the fact.
 *
 * This does **not** verify the signature, and does not need to: the value only decides
 * whether to refresh early. The API verifies for real on every request, so a forged
 * `exp` buys an attacker nothing but a wasted refresh call.
 */
export function accessTokenExpiresAt(accessToken: string): number | null {
  const payload = accessToken.split('.')[1];
  if (!payload) return null;

  try {
    const claims: unknown = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)));
    const exp = (claims as { exp?: unknown }).exp;
    return typeof exp === 'number' ? exp * 1000 : null;
  } catch {
    return null;
  }
}

/**
 * Refresh this long before the token actually expires.
 *
 * Without the skew, a token that is valid when the middleware checks it can be expired
 * by the time the API sees it — which shows up as a 401 every few hundred requests and
 * is miserable to reproduce.
 */
export const REFRESH_SKEW_MS = 30_000;

export function isAccessTokenStale(accessToken: string, now: number = Date.now()): boolean {
  const expiresAt = accessTokenExpiresAt(accessToken);
  // An unreadable token is stale by definition: one wasted refresh beats a certain 401.
  if (expiresAt === null) return true;
  return expiresAt - REFRESH_SKEW_MS <= now;
}

/** Reads the role claim without verifying the signature — same trade as `accessTokenExpiresAt`. */
export function accessTokenRole(accessToken: string): string | null {
  const payload = accessToken.split('.')[1];
  if (!payload) return null;

  try {
    const claims: unknown = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)));
    const role = (claims as { role?: unknown }).role;
    return typeof role === 'string' ? role : null;
  } catch {
    return null;
  }
}

/** Cookie attributes, shared by the middleware and the server actions. */
export function sessionCookieOptions(maxAgeSeconds = 60 * 60 * 24 * 30): {
  httpOnly: true;
  sameSite: 'lax';
  path: string;
  secure: boolean;
  maxAge: number;
} {
  return {
    httpOnly: true,
    // `lax` rather than `strict`: `strict` drops the cookie on the first navigation in
    // from an external link, so a patient following a consultation reminder from their
    // email would land on the login screen despite having a live session.
    sameSite: 'lax',
    path: '/',
    secure: process.env.NODE_ENV === 'production',
    maxAge: maxAgeSeconds,
  };
}
