import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import type { INestApplicationContext } from '@nestjs/common';
import type Redis from 'ioredis';
import type { Server, ServerOptions } from 'socket.io';

import { REDIS_CLIENT } from '../../redis/redis.module';

/**
 * Socket.io with a Redis backplane.
 *
 * Without it, `server.emit(...)` reaches only the sockets connected to the instance
 * that ran the code. That is invisible on one machine and breaks the moment there are
 * two: a doctor's heartbeat lands on instance A, the patient watching the doctor list
 * is on instance B, and the presence update never arrives. The bug then presents as
 * "presence is sometimes slow", which is close to unfindable.
 *
 * The pub/sub connections are **duplicates** of the shared client, not the client
 * itself. A connection in subscriber mode refuses ordinary commands, so sharing it
 * would break the OTP rate limiter and every other Redis user in the process.
 */
export class RedisIoAdapter extends IoAdapter {
  private adapterFactory: ReturnType<typeof createAdapter> | null = null;

  constructor(private readonly app: INestApplicationContext) {
    super(app);
  }

  async connect(): Promise<void> {
    const client = this.app.get<Redis>(REDIS_CLIENT);

    const pubClient = client.duplicate();
    const subClient = client.duplicate();

    // ioredis emits 'error' on every failed reconnect; with no listener Node treats it
    // as an unhandled 'error' event and kills the process.
    pubClient.on('error', () => {});
    subClient.on('error', () => {});

    this.adapterFactory = createAdapter(pubClient, subClient);
  }

  override createIOServer(port: number, options?: ServerOptions): Server {
    const server = super.createIOServer(port, options) as Server;

    // Redis being down must not stop the API from serving HTTP. Sockets degrade to
    // single-instance broadcast, which is exactly what the in-memory adapter does, and
    // /v1/health already reports Redis as disconnected.
    if (this.adapterFactory) server.adapter(this.adapterFactory);

    return server;
  }
}
