import { NextResponse, type NextRequest } from 'next/server';

import { DheergayushClient } from '@dheergayush/client-ts';

import {
  PROTECTED_PREFIXES,
  SIGNED_OUT_ONLY,
  DEFAULT_SIGNED_IN_PATH,
  homePathForRole,
  matchesPrefix,
  safeNextPath,
} from '@/lib/routes';
import {
  SESSION_COOKIE,
  accessTokenRole,
  decodeSession,
  encodeSession,
  isAccessTokenStale,
  sessionCookieOptions,
} from '@/lib/session-token';

/**
 * Route protection and access-token freshness.
 *
 * These two jobs live together because only the middleware can do the second one. A
 * refresh rotates the token — the presented one is consumed — so whoever refreshes
 * **must** be able to persist the result, and a server component cannot write cookies.
 * A component that refreshed anyway would leave the next request replaying a consumed
 * token, which trips the API's reuse detection and revokes the user's whole family.
 *
 * Doing it here means every protected page renders with a token that is known good,
 * and no server component needs a fallback path of its own.
 *
 * The login page is the mirror image: a signed-in visitor is bounced into the app, so
 * pressing Back after signing in does not show an empty phone form.
 */

function redirectToLogin(request: NextRequest): NextResponse {
  const url = new URL('/login', request.url);
  url.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search);

  const response = NextResponse.redirect(url);
  response.cookies.delete(SESSION_COOKIE);
  return response;
}

export async function middleware(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  const session = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);

  if (matchesPrefix(pathname, SIGNED_OUT_ONLY)) {
    if (!session) return NextResponse.next();
    const explicitNext = request.nextUrl.searchParams.get('next');
    const target =
      explicitNext && safeNextPath(explicitNext) !== DEFAULT_SIGNED_IN_PATH
        ? safeNextPath(explicitNext)
        : homePathForRole(
            (accessTokenRole(session.accessToken) ?? 'patient') as 'patient' | 'doctor' | 'admin',
          );
    return NextResponse.redirect(new URL(target, request.url));
  }

  if (!matchesPrefix(pathname, PROTECTED_PREFIXES)) return NextResponse.next();
  if (!session) return redirectToLogin(request);
  if (!isAccessTokenStale(session.accessToken)) return NextResponse.next();

  const rotated = await rotate(session.refreshToken);
  if (!rotated) return redirectToLogin(request);

  // The new cookie has to be visible to *this* request as well as the next one: the
  // server components downstream read `request.cookies`, not the response.
  const cookie = encodeSession(rotated);
  request.cookies.set(SESSION_COOKIE, cookie);

  const response = NextResponse.next({ request: { headers: request.headers } });
  response.cookies.set(SESSION_COOKIE, cookie, sessionCookieOptions());
  return response;
}

async function rotate(
  refreshToken: string,
): Promise<{ accessToken: string; refreshToken: string } | null> {
  // The generated client, not a hand-rolled fetch (CLAUDE.md rule 7). It is plain
  // fetch underneath, so it runs unchanged on the edge runtime.
  const client = new DheergayushClient({
    baseUrl: `${process.env['API_URL'] ?? 'http://localhost:4000'}/v1`,
    timeoutMs: 5_000,
  });

  try {
    const session = await client.refreshSession({ body: { refreshToken } });
    return { accessToken: session.accessToken, refreshToken: session.refreshToken };
  } catch {
    // Expired, revoked, replayed, or the API is down. All four end the same way for
    // the person holding the browser: sign in again.
    return null;
  }
}

export const config = {
  /**
   * Static assets and Next's own routes are excluded rather than protected routes
   * being listed positively. A new protected route group should be caught by
   * `PROTECTED_PREFIXES`, not skipped because nobody remembered to widen a matcher.
   */
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
