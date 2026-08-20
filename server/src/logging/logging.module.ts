import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { LoggerModule } from 'nestjs-pino';

import type { Env } from '../config/env.schema';
import { REDACTION_PLACEHOLDER, redactDeep } from './redact';

@Module({
  imports: [
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const isProd = config.get('NODE_ENV', { infer: true }) === 'production';

        return {
          pinoHttp: {
            level: config.get('LOG_LEVEL', { infer: true }),

            // Pretty output locally; newline-delimited JSON everywhere a log shipper reads.
            transport: isProd
              ? undefined
              : {
                  target: 'pino-pretty',
                  options: { singleLine: true, translateTime: 'SYS:HH:MM:ss.l' },
                },

            genReqId: (req, res) => {
              const existing = req.headers['x-request-id'];
              const id = typeof existing === 'string' && existing ? existing : randomUUID();
              res.setHeader('x-request-id', id);
              return id;
            },

            /**
             * Every log call is deep-redacted here (see redact.ts). This is the single
             * choke point CLAUDE.md rule 8 asks for — call sites do not opt in.
             */
            hooks: {
              logMethod(args, method) {
                const [first, ...rest] = args;

                // Only the merging object (the first argument, when it is an object)
                // can carry structured PII. A bare message string is passed through.
                if (typeof first === 'object' && first !== null) {
                  // `req` and `res` are Node's IncomingMessage/ServerResponse. Deep-copying
                  // them would drop everything that lives on the prototype — statusCode
                  // among it — so they are handed to pino's serializers intact and
                  // covered by the `serializers` and `redact.paths` config below instead.
                  const { req, res, ...rest0 } = first as Record<string, unknown>;

                  const redacted = [
                    {
                      ...(redactDeep(rest0) as Record<string, unknown>),
                      ...(req === undefined ? {} : { req }),
                      ...(res === undefined ? {} : { res }),
                    },
                    ...rest,
                  ] as unknown as typeof args;

                  return method.apply(this, redacted);
                }

                return method.apply(this, args);
              },
            },

            // Second layer: pino's own path redaction over the http serializer output,
            // which is assembled after the hook above runs.
            redact: {
              paths: [
                'req.headers.authorization',
                'req.headers.cookie',
                'req.headers["x-razorpay-signature"]',
                'res.headers["set-cookie"]',
              ],
              censor: REDACTION_PLACEHOLDER,
            },

            serializers: {
              req(req: { id: unknown; method: string; url: string }) {
                // Query strings can carry a phone number. Log the path only.
                const path = typeof req.url === 'string' ? req.url.split('?')[0] : req.url;
                return { id: req.id, method: req.method, path };
              },
              res(res: { statusCode: number }) {
                return { statusCode: res.statusCode };
              },
            },

            customProps: () => ({ service: 'api' }),

            // The health probe would otherwise dominate the log volume.
            autoLogging: {
              ignore: (req) => req.url === '/v1/health',
            },
          },
        };
      },
    }),
  ],
})
export class LoggingModule {}
