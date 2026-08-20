import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type Redis from 'ioredis';

import { AppException, ErrorCode } from './errors';
import { REDIS_CLIENT } from '../redis/redis.module';

export interface RateLimit {
  /** Requests allowed per window, per client. */
  limit: number;
  windowSeconds: number;
}

export const RATE_LIMIT_KEY = 'dg:rateLimit';

/** Overrides the default for one route or controller. */
export const Throttle = (limit: RateLimit): MethodDecorator & ClassDecorator =>
  SetMetadata(RATE_LIMIT_KEY, limit);

/** Opts a route out entirely — the webhooks, which are signed and retried. */
export const NoThrottle = (): MethodDecorator & ClassDecorator =>
  SetMetadata(RATE_LIMIT_KEY, null);

/**
 * A generous default. This is abuse protection, not quota enforcement.
 *
 * The catalogue is server-rendered, so one page view is several API calls, and a
 * shared office NAT presents as one address. A limit tight enough to be interesting
 * to an attacker would break a waiting room full of patients on the same wifi — and
 * the endpoints worth protecting individually already are: OTP has its own per-phone
 * counter from phase 3, and checkout has its own lock from phase 8.
 */
const DEFAULT_LIMIT: RateLimit = { limit: 300, windowSeconds: 60 };

/**
 * Fixed-window rate limiting, in Redis so it holds across instances (task 10).
 *
 * **Per user when there is one, per IP otherwise.** Keying only on IP would let one
 * signed-in account hammer the API from a phone network whose address changes, and
 * would punish an entire office for one person. Keying only on user would leave every
 * unauthenticated route — the catalogue, the doctor list, sign-in — unprotected.
 *
 * A fixed window rather than a sliding one, deliberately: a sliding window costs a
 * sorted set and a trim per request, and the failure it prevents — twice the limit
 * across a window boundary — does not matter at a threshold set for abuse rather than
 * for billing.
 *
 * **Redis being down does not close the door.** A rate limiter that fails closed turns
 * a cache outage into a total outage; the counter is best-effort and the log says when
 * it is not working.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;

    const configured = this.reflector.getAllAndOverride<RateLimit | null | undefined>(
      RATE_LIMIT_KEY,
      [context.getHandler(), context.getClass()],
    );

    // `null` is an explicit opt-out; `undefined` means nobody said, so use the default.
    if (configured === null) return true;

    const rule = configured ?? DEFAULT_LIMIT;
    const request = context.switchToHttp().getRequest<Request & { user?: { _id?: unknown } }>();

    const key = `ratelimit:${identify(request)}:${Math.floor(Date.now() / (rule.windowSeconds * 1000))}`;

    let count: number;

    try {
      count = await this.redis.incr(key);
      // Only on the first hit of a window, so the TTL is not pushed forward by every
      // request — which would turn a fixed window into a lockout that never expires.
      if (count === 1) await this.redis.expire(key, rule.windowSeconds);
    } catch {
      // Fail open. See the class note.
      return true;
    }

    if (count > rule.limit) {
      throw new AppException(
        ErrorCode.RATE_LIMITED,
        'Too many requests. Please wait a moment and try again.',
        429,
        { retryAfterSeconds: rule.windowSeconds },
      );
    }

    return true;
  }
}

/**
 * Who is being limited.
 *
 * The authenticated user id when the guard chain has already resolved one, otherwise
 * the address. `x-forwarded-for`'s **first** entry is the client; later entries are
 * proxies, and taking the last would key every request behind a load balancer to the
 * same bucket.
 */
function identify(request: Request & { user?: { _id?: unknown } }): string {
  const userId = request.user?._id;
  if (userId) return `u:${String(userId)}`;

  const forwarded = request.headers['x-forwarded-for'];
  const first = Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0];

  return `ip:${(first ?? request.ip ?? 'unknown').trim()}`;
}
