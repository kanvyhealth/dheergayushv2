import 'server-only';

import { ApiError, DheergayushClient, NetworkError } from '@dheergayush/client-ts';

/**
 * The API client for server components.
 *
 * `DheergayushClient` is generated from `packages/contracts/openapi.yaml`. Phase 1
 * hand-typed the health response in `lib/health.ts`; that file is gone, because a
 * hand-written API client is exactly what CLAUDE.md rule 7 forbids and exactly how
 * the web app and the Flutter app drift apart.
 *
 * Access tokens are wired here in phase 3, once there are sessions to read.
 */
export function serverApi(options?: { timeoutMs?: number }): DheergayushClient {
  return new DheergayushClient({
    baseUrl: `${process.env['API_URL'] ?? 'http://localhost:4000'}/v1`,
    timeoutMs: options?.timeoutMs ?? 10_000,
  });
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; reason: string };

/**
 * Turns a failed call into a value rather than an exception.
 *
 * For a status page an unreachable API is a normal state to render, not a crash. Use
 * this where the failure is part of the design; let `ApiError` throw everywhere else,
 * so an unexpected 500 is not quietly swallowed into an empty list.
 */
export async function attempt<T>(call: Promise<T>): Promise<ApiResult<T>> {
  try {
    return { ok: true, data: await call };
  } catch (error) {
    if (error instanceof ApiError) {
      // The code, not the message: the message is free to change, the code is not.
      return { ok: false, reason: error.code };
    }
    if (error instanceof NetworkError) {
      return { ok: false, reason: error.message };
    }
    throw error;
  }
}

export { ApiError, NetworkError };
