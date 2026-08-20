import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

import type { Env } from '../config/env.schema';

export const REDIS_CLIENT = Symbol('REDIS_CLIENT');

/**
 * One shared ioredis client. Later phases add the Socket.io adapter, doctor presence
 * heartbeats (`presence:doctor:{id}`, TTL 45s), OTP rate limits, and the checkout
 * stock lock on top of it (docs/data-model.md, "Redis keys").
 *
 * ioredis connects in the background and retries on its own, so Redis being down
 * delays nothing at boot — it surfaces as `redis: "disconnected"` on /v1/health,
 * which is the whole point of having a health endpoint.
 */
@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const client = new Redis(config.get('REDIS_URL', { infer: true }), {
          maxRetriesPerRequest: 2,
          // Cap the backoff so a long outage still recovers promptly once Redis returns.
          retryStrategy: (times) => Math.min(times * 200, 5_000),
        });

        // ioredis emits 'error' on every failed reconnect. With no listener attached,
        // Node treats it as an unhandled 'error' event and kills the process.
        client.on('error', () => {
          /* surfaced via /v1/health; logging every retry would flood the sink */
        });

        return client;
      },
    },
  ],
  exports: [REDIS_CLIENT],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async onApplicationShutdown(): Promise<void> {
    // `quit` waits for in-flight commands; `disconnect` would drop them.
    await this.redis.quit().catch(() => this.redis.disconnect());
  }
}
