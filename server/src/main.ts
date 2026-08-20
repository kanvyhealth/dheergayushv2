import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import { Logger, PinoLogger } from 'nestjs-pino';
import 'reflect-metadata';

import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import { corsOrigins, type Env } from './config/env.schema';
import { RedisIoAdapter } from './modules/realtime/redis-io.adapter';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    // Suppress Nest's own console logger; nestjs-pino takes over below so that
    // nothing bypasses the redactor.
    bufferLogs: true,
  });

  app.useLogger(app.get(Logger));

  /*
   * Keep the raw request bytes.
   *
   * The Razorpay webhook is HMAC-signed over exactly what was sent. Verifying against a
   * re-serialised `JSON.stringify(req.body)` would depend on property order surviving a
   * round trip through the parser — which it does in V8 today and is not guaranteed to,
   * making it the kind of check that passes in tests and fails in production.
   *
   * `verify` runs for every request, so the cost is one property assignment; the
   * alternative (a raw-body parser scoped to one route) has to be kept in sync with the
   * route path, and a rename would silently disable signature verification.
   */
  const keepRawBody = (request: { rawBody?: Buffer }, _res: unknown, buffer: Buffer): void => {
    if (buffer.length > 0) request.rawBody = Buffer.from(buffer);
  };

  /*
    Request size caps (phase 10, task 11).

    256 kB, down from 1 MB. **Nothing legitimate posts a large body**: files go
    browser-to-storage through a signed URL and never through the API, so the largest
    real request here is a prescription with a dozen medicines. A cap set to the shape
    of the traffic is a cap that costs an attacker something.
  */
  app.use(json({ verify: keepRawBody as never, limit: '256kb' }));
  app.use(urlencoded({ extended: true, limit: '256kb' }));

  /*
    Security headers (task 11).

    `contentSecurityPolicy` is off: this process serves JSON and never HTML, so a CSP
    here protects nothing and its default `form-action`/`frame-ancestors` directives
    would be misleading in a header nobody renders. The web app sets its own.

    `crossOriginResourcePolicy` is relaxed to `cross-origin` because the browser at
    :3000 reads this API at :4000, and the default `same-origin` would block it —
    CORS is the control that matters here and it is configured below.
  */
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      // The API is HTTPS behind a proxy in production; the header is harmless locally
      // and is what tells a browser never to try plaintext again.
      hsts: { maxAge: 15_552_000, includeSubDomains: true },
    }),
  );

  /*
    Trust the first proxy hop.

    Render and Vercel both terminate TLS and forward `x-forwarded-for`. Without this
    `request.ip` is the load balancer for every request, which would put the whole
    world in one rate-limit bucket. Exactly one hop is trusted — trusting all of them
    lets a client spoof the header and pick its own bucket.
  */
  app.set('trust proxy', 1);

  const config = app.get(ConfigService<Env, true>);

  // Every route is `/v1/...`. The version is in the path, not a header, because the
  // Flutter client pins a base URL (docs/api-contract.md).
  app.setGlobalPrefix('v1');

  app.useGlobalFilters(new AllExceptionsFilter(await app.resolve(PinoLogger)));

  // No global ValidationPipe here on purpose. Nest's default pipe is class-validator
  // based, which would mean a second declaration of every request shape alongside the
  // one already in `packages/contracts/openapi.yaml`. Controllers validate with
  // `@ZodBody(schema)` from `common/zod.decorators.ts` instead, using the schemas
  // generated from the spec. The pipe is per-route because the schema is per-route —
  // a global pipe has nothing to validate against.

  app.enableCors({
    origin: corsOrigins(config.get('CORS_ORIGINS', { infer: true })),
    credentials: true,
  });

  // The Socket.io backplane. Without it a broadcast reaches only the sockets attached
  // to this instance, which is invisible on one machine and wrong on two.
  const socketAdapter = new RedisIoAdapter(app);
  await socketAdapter.connect();
  app.useWebSocketAdapter(socketAdapter);

  // Lets RedisModule.onApplicationShutdown and Mongoose close cleanly on SIGTERM,
  // which is how Render stops a container.
  app.enableShutdownHooks();

  const port = config.get('PORT', { infer: true });
  await app.listen(port, '0.0.0.0');
}

bootstrap().catch((error: unknown) => {
  // The logger may not exist yet — a config failure happens before it is constructed.
  // Write plainly to stderr and exit non-zero so the orchestrator restarts or halts,
  // rather than leaving a half-booted process listening on a port.
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exit(1);
});
