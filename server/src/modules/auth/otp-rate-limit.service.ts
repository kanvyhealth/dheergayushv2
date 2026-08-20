import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import type Redis from 'ioredis';

import { AppException, ErrorCode } from '../../common/errors';
import type { Env } from '../../config/env.schema';
import { REDIS_CLIENT } from '../../redis/redis.module';

export interface RateLimitState {
  remainingAttempts: number;
  windowSeconds: number;
}

/**
 * Per-phone OTP rate limiting, backed by Redis (docs/data-model.md, `otp:attempts:`).
 *
 * Firebase sends the SMS, so this cannot sit on the send itself. It sits in front of
 * it: the client calls `/auth/otp/start` and only proceeds to Firebase on a 200. A
 * client that skips the call still gets counted, because a failed `/auth/session`
 * exchange charges the same window.
 *
 * Two reasons this matters beyond spam: every SMS costs money, and an unthrottled OTP
 * endpoint is an enumeration oracle for which phone numbers have accounts.
 */
@Injectable()
export class OtpRateLimitService {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * The phone number is hashed before it becomes a Redis key.
   *
   * Redis keys turn up in `SCAN` output, slow-query logs and monitoring dashboards,
   * none of which are places a patient's phone number belongs (CLAUDE.md rule 8).
   * A hash still gives a stable per-phone bucket.
   */
  private key(phone: string): string {
    return `otp:attempts:${createHash('sha256').update(phone).digest('hex').slice(0, 32)}`;
  }

  private limits(): { max: number; windowSeconds: number } {
    return {
      max: this.config.get('OTP_MAX_ATTEMPTS', { infer: true }),
      windowSeconds: this.config.get('OTP_WINDOW_SECONDS', { infer: true }),
    };
  }

  /**
   * Counts one attempt against the window.
   *
   * @throws AppException RATE_LIMITED once the window is spent, with
   * `details.retryAfterSeconds` so the client can show a real countdown rather than
   * "try again later".
   */
  async consume(phone: string): Promise<RateLimitState> {
    const { max, windowSeconds } = this.limits();
    const key = this.key(phone);

    // INCR then EXPIRE-if-new: the TTL is set only on the first attempt, so the
    // window is fixed from the first request rather than sliding forward with every
    // retry — otherwise a caller retrying every 60s would never be limited.
    const attempts = await this.redis.incr(key);
    if (attempts === 1) await this.redis.expire(key, windowSeconds);

    if (attempts > max) {
      const ttl = await this.redis.ttl(key);

      throw new AppException(
        ErrorCode.RATE_LIMITED,
        'Too many verification codes requested. Please wait before trying again.',
        429,
        { retryAfterSeconds: ttl > 0 ? ttl : windowSeconds },
      );
    }

    return { remainingAttempts: Math.max(0, max - attempts), windowSeconds };
  }

  /** Called on a successful sign-in — a user who got in is not attacking us. */
  async clear(phone: string): Promise<void> {
    await this.redis.del(this.key(phone));
  }
}
