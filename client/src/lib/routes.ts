/**
 * Which routes need a session, and where a sign-in returns to.
 *
 * Kept out of `middleware.ts` so a page can import `safeNextPath` without dragging the
 * middleware's API client into its module graph.
 */

import type { User, UserRole } from '@dheergayush/client-ts';

/** Route groups that require a session. Checked by prefix, so `/profile/x` counts. */
export const PROTECTED_PREFIXES = [
  '/home',
  '/profile',
  '/addresses',
  '/reminders',
  '/doctor',
  '/book',
  '/consultations',
  // The admin layout also checks the role and answers 404 to a non-admin. This entry
  // is about the *session*: without it an unauthenticated hit on /admin renders the
  // layout, which then redirects — a slower, uglier route to the same place.
  '/admin',
] as const;

/** Routes a signed-in user is bounced away from. */
export const SIGNED_OUT_ONLY = ['/login', '/register'] as const;

/** Legacy default — prefer `homePathForRole` for signed-in redirects. */
export const DEFAULT_SIGNED_IN_PATH = '/profile';

export function matchesPrefix(pathname: string, prefixes: readonly string[]): boolean {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/** Where each role lands after sign-in once onboarding is done. */
export function homePathForRole(role: UserRole): string {
  switch (role) {
    case 'admin':
      return '/admin';
    case 'doctor':
      return '/doctor';
    case 'patient':
      return '/home';
    default: {
      const _exhaustive: never = role;
      return _exhaustive;
    }
  }
}

export function needsProfileOnboarding(user: User): boolean {
  return user.profileCompletedAt == null;
}

/**
 * Where to send someone immediately after login or registration.
 *
 * First-time users owe a profile step. Everyone else goes to their role home, unless
 * they were mid-flow and arrived with an explicit `next` destination.
 */
export function postAuthPath(user: User, rawNext: string | null | undefined): string {
  if (needsProfileOnboarding(user)) {
    return '/profile?onboarding=1';
  }

  const next = rawNext?.trim();
  if (
    next &&
    next.startsWith('/') &&
    !next.startsWith('//') &&
    !next.startsWith('/login') &&
    !next.startsWith('/register') &&
    next !== '/profile' &&
    !next.startsWith('/profile?')
  ) {
    return next;
  }

  return homePathForRole(user.role);
}

/**
 * The path to return to after signing in.
 *
 * Only ever a path on this origin. Taking the value straight from the query string
 * would make `/login?next=https://evil.example` an open redirect — a credible phishing
 * route on a health platform, where being asked to sign in again is unremarkable.
 * `//host` is rejected too: browsers read it as protocol-relative and leave the site.
 */
export function safeNextPath(raw: string | null | undefined): string {
  if (!raw) return DEFAULT_SIGNED_IN_PATH;
  if (!raw.startsWith('/') || raw.startsWith('//')) return DEFAULT_SIGNED_IN_PATH;
  if (raw.startsWith('/login') || raw.startsWith('/register')) return DEFAULT_SIGNED_IN_PATH;
  return raw;
}
