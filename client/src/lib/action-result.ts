import { ApiError, NetworkError } from '@dheergayush/client-ts';

/**
 * What a server action hands back to a form.
 *
 * A failed API call is a value here, not an exception. Throwing out of a server action
 * gives the browser Next's generic error boundary and a digest hash in the console —
 * which is the right treatment for a bug and the wrong one for "that code was wrong"
 * or "you have asked for too many codes".
 *
 * `code` is the stable error code from the API, never its message (CLAUDE.md
 * conventions). The UI switches on the code and looks up its own copy; `message` is
 * the fallback for codes a screen has no specific wording for.
 */
export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; details?: unknown };

export function failure(
  code: string,
  message: string,
  details?: unknown,
): ActionResult<never> {
  return details === undefined
    ? { ok: false, code, message }
    : { ok: false, code, message, details };
}

/**
 * Runs an API call and turns its failures into an `ActionResult`.
 *
 * Only `ApiError` and `NetworkError` are caught. Anything else is a bug in our code
 * and is left to throw, because swallowing it here would turn a crash into a form that
 * mysteriously does nothing.
 */
export async function attemptAction<T>(call: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await call() };
  } catch (error) {
    if (error instanceof ApiError) {
      return failure(error.code, error.message, error.details);
    }
    if (error instanceof NetworkError) {
      return failure(
        'NETWORK_ERROR',
        'We could not reach Dheergayush. Check your connection and try again.',
      );
    }
    throw error;
  }
}

/** `details.retryAfterSeconds` from a `RATE_LIMITED` response, when present. */
export function retryAfterSeconds(details: unknown): number | null {
  if (typeof details !== 'object' || details === null) return null;
  const value = (details as { retryAfterSeconds?: unknown }).retryAfterSeconds;
  return typeof value === 'number' ? value : null;
}
