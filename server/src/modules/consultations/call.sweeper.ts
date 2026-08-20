import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';

import { ConsultationsService } from './consultations.service';

/**
 * How often to look for calls both sides have abandoned.
 *
 * Much slower than the ring sweeper. A ring has 45 seconds to live and a patient is
 * watching a spinner; a stuck call has already been given a 90-second grace window, and
 * ten seconds of overshoot on top of that changes nothing for anybody.
 */
const SWEEP_INTERVAL_MS = 10_000;

/**
 * Closes calls that both participants have gone silent in (phase 6, task 10).
 *
 * Separate from `TimeoutSweeper` rather than folded into it, because the two answer
 * different questions on different clocks — "did the doctor pick up" and "is this call
 * still happening" — and combining them would put a 45-second deadline and a 90-second
 * grace window in one loop where a change to either quietly moves the other.
 *
 * Both are sweepers rather than timers for the same reason: a `setTimeout` lives in one
 * process's memory and dies with a deploy, which is exactly when calls get stranded.
 */
@Injectable()
export class CallSweeper implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly consultations: ConsultationsService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(CallSweeper.name);
  }

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.consultations
        .sweepStuckCalls()
        .then((count) => {
          if (count > 0) this.logger.info({ count }, 'ended calls nobody was in');
        })
        .catch((error: unknown) => {
          // A failed sweep must not kill the interval. Every subsequent stuck call
          // would then sit in `in_call` forever with the money still taken.
          this.logger.error({ err: error }, 'stuck-call sweep failed');
        });
    }, SWEEP_INTERVAL_MS);

    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
