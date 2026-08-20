import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';

import { Public } from '../modules/auth/auth.decorators';
import { HealthService, type HealthReport } from './health.service';

@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /**
   * `GET /v1/health` — the deploy smoke test and the uptime probe.
   *
   * 200 when healthy, 503 when a dependency is down. The body is the same shape
   * either way so a caller can read `mongo` / `redis` without special-casing.
   * Unauthenticated by design: it exposes no data beyond up/down and a version,
   * and an uptime probe that needs a token is a probe that stops working first.
   */
  @Public()
  @Get()
  async check(@Res({ passthrough: true }) res: Response): Promise<HealthReport> {
    const report = await this.health.check();
    res.status(report.status === 'ok' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return report;
  }
}
