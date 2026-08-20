import { Module } from '@nestjs/common';
import { ConfigModule as NestConfigModule } from '@nestjs/config';
import { join } from 'node:path';

import { validateEnv } from './env.schema';

/**
 * Env lives in a single `.env` at the repo root so web and API cannot drift.
 * `server/.env` is honoured too, for the occasional API-only override.
 */
@Module({
  imports: [
    NestConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: [join(process.cwd(), '.env'), join(process.cwd(), '../.env')],
      validate: validateEnv,
    }),
  ],
})
export class ConfigModule {}
