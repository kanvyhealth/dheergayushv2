import { describe, expect, it, vi } from 'vitest';
import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import type Redis from 'ioredis';

import { AppException } from './errors';
import { RateLimitGuard, type RateLimit } from './rate-limit.guard';

/** An in-memory stand-in for Redis: counts and expiries, nothing else. */
function fakeRedis() {
  const counts = new Map<string, number>();
  const expiries = new Map<string, number>();

  return {
    counts,
    expiries,
    incr: vi.fn(async (key: string) => {
      const next = (counts.get(key) ?? 0) + 1;
      counts.set(key, next);
      return next;
    }),
    expire: vi.fn(async (key: string, seconds: number) => {
      expiries.set(key, seconds);
      return 1;
    }),
  };
}

function guardFor(
  redis: ReturnType<typeof fakeRedis> | { incr: unknown; expire: unknown },
  configured?: RateLimit | null,
) {
  const reflector = {
    getAllAndOverride: vi.fn(() => configured),
  } as unknown as Reflector;

  return new RateLimitGuard(redis as unknown as Redis, reflector);
}

function httpContext(request: Record<string, unknown>): ExecutionContext {
  return {
    getType: () => 'http',
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('the rate limiter', () => {
  it('allows requests up to the limit and refuses the next one', async () => {
    const redis = fakeRedis();
    const guard = guardFor(redis, { limit: 3, windowSeconds: 60 });
    const context = httpContext({ ip: '203.0.113.9', headers: {} });

    for (let i = 0; i < 3; i += 1) {
      await expect(guard.canActivate(context)).resolves.toBe(true);
    }

    await expect(guard.canActivate(context)).rejects.toThrow(AppException);
  });

  it('answers 429 with a retry hint', async () => {
    const guard = guardFor(fakeRedis(), { limit: 1, windowSeconds: 300 });
    const context = httpContext({ ip: '203.0.113.9', headers: {} });

    await guard.canActivate(context);

    await guard.canActivate(context).then(
      () => expect.unreachable('should have been limited'),
      (error: AppException) => {
        expect(error.getStatus()).toBe(429);
        expect(error.getResponse()).toMatchObject({
          code: 'RATE_LIMITED',
          details: { retryAfterSeconds: 300 },
        });
      },
    );
  });

  it('sets the expiry once, on the first request of a window', async () => {
    const redis = fakeRedis();
    const guard = guardFor(redis, { limit: 10, windowSeconds: 60 });
    const context = httpContext({ ip: '203.0.113.9', headers: {} });

    for (let i = 0; i < 5; i += 1) await guard.canActivate(context);

    // Called on every request, the TTL would be pushed forward by the very traffic it
    // is meant to bound, and the window would never close.
    expect(redis.expire).toHaveBeenCalledTimes(1);
  });

  it('buckets two IPs separately', async () => {
    const redis = fakeRedis();
    const guard = guardFor(redis, { limit: 1, windowSeconds: 60 });

    await expect(
      guard.canActivate(httpContext({ ip: '203.0.113.9', headers: {} })),
    ).resolves.toBe(true);
    await expect(
      guard.canActivate(httpContext({ ip: '198.51.100.4', headers: {} })),
    ).resolves.toBe(true);
  });

  it('buckets by user when there is one, not by address', async () => {
    const redis = fakeRedis();
    const guard = guardFor(redis, { limit: 1, windowSeconds: 60 });

    // Same office wifi, two patients. Keying on IP would lock the second one out.
    await expect(
      guard.canActivate(
        httpContext({ ip: '203.0.113.9', headers: {}, user: { _id: 'user-a' } }),
      ),
    ).resolves.toBe(true);

    await expect(
      guard.canActivate(
        httpContext({ ip: '203.0.113.9', headers: {}, user: { _id: 'user-b' } }),
      ),
    ).resolves.toBe(true);
  });

  it('follows one user across a changing address', async () => {
    const redis = fakeRedis();
    const guard = guardFor(redis, { limit: 1, windowSeconds: 60 });

    await guard.canActivate(
      httpContext({ ip: '203.0.113.9', headers: {}, user: { _id: 'user-a' } }),
    );

    // A mobile network hands out a new address; the bucket must not reset with it.
    await expect(
      guard.canActivate(
        httpContext({ ip: '198.51.100.4', headers: {}, user: { _id: 'user-a' } }),
      ),
    ).rejects.toThrow(AppException);
  });

  it('takes the first x-forwarded-for entry, not the proxy', async () => {
    const redis = fakeRedis();
    const guard = guardFor(redis, { limit: 5, windowSeconds: 60 });

    await guard.canActivate(
      httpContext({
        ip: '10.0.0.1',
        headers: { 'x-forwarded-for': '203.0.113.9, 10.0.0.7, 10.0.0.1' },
      }),
    );

    // The last entry is the load balancer; keying on it puts the world in one bucket.
    expect([...redis.counts.keys()][0]).toContain('203.0.113.9');
  });

  it('skips a route marked NoThrottle', async () => {
    const redis = fakeRedis();
    // `null` is what the decorator sets — an explicit opt-out, unlike `undefined`.
    const guard = guardFor(redis, null);

    await expect(
      guard.canActivate(httpContext({ ip: '203.0.113.9', headers: {} })),
    ).resolves.toBe(true);
    expect(redis.incr).not.toHaveBeenCalled();
  });

  it('falls back to the default when no route says otherwise', async () => {
    const redis = fakeRedis();
    const guard = guardFor(redis, undefined);

    await expect(
      guard.canActivate(httpContext({ ip: '203.0.113.9', headers: {} })),
    ).resolves.toBe(true);
    expect(redis.expire).toHaveBeenCalledWith(expect.any(String), 60);
  });

  it('fails open when Redis is down', async () => {
    // A limiter that fails closed converts a cache outage into a total outage —
    // including, on this platform, patients unable to join a consultation they paid for.
    const guard = guardFor(
      {
        incr: vi.fn(async () => {
          throw new Error('ECONNREFUSED');
        }),
        expire: vi.fn(),
      },
      { limit: 1, windowSeconds: 60 },
    );

    const context = httpContext({ ip: '203.0.113.9', headers: {} });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    await expect(guard.canActivate(context)).resolves.toBe(true);
  });

  it('leaves non-HTTP contexts alone', async () => {
    const redis = fakeRedis();
    const guard = guardFor(redis, { limit: 1, windowSeconds: 60 });

    // Socket.io events come through the same guard chain and have no request object.
    const wsContext = { getType: () => 'ws' } as unknown as ExecutionContext;

    await expect(guard.canActivate(wsContext)).resolves.toBe(true);
    expect(redis.incr).not.toHaveBeenCalled();
  });
});
