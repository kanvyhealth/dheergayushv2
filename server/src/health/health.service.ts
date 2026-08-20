import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection } from '@nestjs/mongoose';
import type Redis from 'ioredis';
import type { Connection } from 'mongoose';

import type { Env } from '../config/env.schema';
import { REDIS_CLIENT } from '../redis/redis.module';

export type DependencyStatus = 'connected' | 'disconnected';

export interface HealthReport {
  /** `ok` only when every dependency answered. */
  status: 'ok' | 'degraded';
  mongo: DependencyStatus;
  redis: DependencyStatus;
  version: string;
}

/** A hung dependency must not hang the probe — the orchestrator has its own timeout. */
const PROBE_TIMEOUT_MS = 2_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`health probe timed out after ${ms}ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

@Injectable()
export class HealthService {
  constructor(
    @InjectConnection() private readonly mongo: Connection,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async check(): Promise<HealthReport> {
    // Probe both in parallel — a health endpoint that takes the sum of its
    // dependencies' latencies is the first thing to time out under load.
    const [mongo, redis] = await Promise.all([this.checkMongo(), this.checkRedis()]);

    return {
      status: mongo === 'connected' && redis === 'connected' ? 'ok' : 'degraded',
      mongo,
      redis,
      version: this.config.get('APP_VERSION', { infer: true }),
    };
  }

  /**
   * A real round trip, not `readyState`. readyState reports what the driver last
   * believed; `ping` reports what the server actually does right now.
   */
  private async checkMongo(): Promise<DependencyStatus> {
    try {
      const db = this.mongo.db;
      if (!db) return 'disconnected';
      await withTimeout(db.admin().ping(), PROBE_TIMEOUT_MS);
      return 'connected';
    } catch {
      return 'disconnected';
    }
  }

  private async checkRedis(): Promise<DependencyStatus> {
    try {
      const pong = await withTimeout(this.redis.ping(), PROBE_TIMEOUT_MS);
      return pong === 'PONG' ? 'connected' : 'disconnected';
    } catch {
      return 'disconnected';
    }
  }
}
