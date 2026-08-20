/* eslint-disable */
/**
 * GENERATED FILE — DO NOT EDIT.
 *
 * Produced by `pnpm generate:clients` from packages/contracts/openapi.yaml.
 * Edit the spec and regenerate. CI regenerates and fails if this file changes,
 * which is what stops the web app and the Flutter app drifting apart (spec 6.2).
 */

import type { ErrorEnvelope } from '@dheergayush/contracts';

/** Thrown for every non-2xx response. Switch on `code`, never on `message`. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
    /**
     * The decoded response body, whatever shape it had. Usually the error envelope,
     * but a few endpoints answer a non-2xx with real data — `GET /health` returns
     * the full report with 503 so a status page can say *which* dependency is down.
     */
    readonly payload?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** True when the API has not implemented this endpoint yet. */
  get isNotImplemented(): boolean {
    return this.status === 501;
  }
}

/** Thrown when the request never produced a response — offline, DNS, timeout. */
export class NetworkError extends Error {
  constructor(message: string, override readonly cause?: unknown) {
    super(message);
    this.name = 'NetworkError';
  }
}

export interface ClientOptions {
  /** Including the `/v1` prefix, without a trailing slash. */
  baseUrl: string;
  /**
   * Called before every authenticated request. Async so a caller can refresh an
   * expired access token without the client knowing how tokens are stored.
   */
  getAccessToken?: () => string | null | undefined | Promise<string | null | undefined>;
  /** Injected for tests and for server-side rendering. Defaults to global fetch. */
  fetch?: typeof globalThis.fetch;
  defaultHeaders?: Record<string, string>;
  /** Per-request timeout. Defaults to 15s. */
  timeoutMs?: number;
}

export interface RequestOptions {
  signal?: AbortSignal;
  /**
   * Retry-safe mutations carry this; the server returns the original result rather
   * than performing the operation twice.
   */
  idempotencyKey?: string;
  headers?: Record<string, string>;
  /** Passed through to fetch. Next.js reads `cache` and `next` from here. */
  init?: RequestInit;
}

export interface InternalRequest {
  method: string;
  path: string;
  query?: Record<string, unknown>;
  headers?: Record<string, string>;
  body?: unknown;
  options?: RequestOptions;
}

function buildQuery(query: Record<string, unknown> | undefined): string {
  if (!query) return '';

  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      for (const entry of value) search.append(key, String(entry));
    } else {
      search.append(key, String(value));
    }
  }

  const rendered = search.toString();
  return rendered ? `?${rendered}` : '';
}

export async function performRequest<T>(
  clientOptions: ClientOptions,
  request: InternalRequest,
): Promise<T> {
  const fetchImpl = clientOptions.fetch ?? globalThis.fetch;
  const url = `${clientOptions.baseUrl}${request.path}${buildQuery(request.query)}`;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...clientOptions.defaultHeaders,
    ...request.headers,
    ...request.options?.headers,
  };

  if (request.body !== undefined) headers['Content-Type'] = 'application/json';

  const token = await clientOptions.getAccessToken?.();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  if (request.options?.idempotencyKey) {
    headers['Idempotency-Key'] = request.options.idempotencyKey;
  }

  // A caller-supplied signal wins; otherwise apply the client timeout so a hung
  // request cannot pin a server-rendered page open indefinitely.
  const signal =
    request.options?.signal ?? AbortSignal.timeout(clientOptions.timeoutMs ?? 15_000);

  let response: Response;
  try {
    response = await fetchImpl(url, {
      ...request.options?.init,
      method: request.method.toUpperCase(),
      headers,
      body: request.body === undefined ? undefined : JSON.stringify(request.body),
      signal,
    });
  } catch (error) {
    throw new NetworkError(
      error instanceof Error ? error.message : 'The request could not be sent.',
      error,
    );
  }

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  let payload: unknown;
  try {
    payload = text ? JSON.parse(text) : undefined;
  } catch {
    payload = undefined;
  }

  if (!response.ok) {
    const envelope = payload as ErrorEnvelope | undefined;
    throw new ApiError(
      response.status,
      envelope?.error?.code ?? 'UNKNOWN_ERROR',
      envelope?.error?.message ?? `Request failed with status ${response.status}.`,
      envelope?.error?.details ?? undefined,
      payload,
    );
  }

  return payload as T;
}
