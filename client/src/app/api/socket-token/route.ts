import { NextResponse } from 'next/server';

import { readSession } from '@/lib/session';

/**
 * Hands the browser its **access** token, and only that, for the Socket.io handshake.
 *
 * The session lives in an httpOnly cookie precisely so that script cannot read it, and
 * this endpoint deliberately punches a small hole in that. The trade is explicit:
 *
 *   - what leaves is the 15-minute access token, never the 30-day refresh token, so an
 *     XSS that calls this gets a short-lived credential it cannot renew;
 *   - a socket handshake has to carry a bearer token, and the alternatives are worse.
 *     Passing it in the query string puts it in every proxy log; putting the whole
 *     session in a readable cookie gives away the refresh token permanently.
 *
 * A signed-out visitor gets `null` rather than a 401. That is not an error condition —
 * the doctor list connects anonymously to receive public presence updates, and it needs
 * a plain answer to "do I have a token", not an exception.
 */
export async function GET(): Promise<NextResponse> {
  const session = await readSession();

  return NextResponse.json(
    { accessToken: session?.accessToken ?? null },
    // Never cached, anywhere. A CDN or a shared browser cache holding one user's
    // access token and serving it to the next is the failure that would matter.
    { headers: { 'Cache-Control': 'no-store, private' } },
  );
}
