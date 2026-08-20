import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';

import { ConsultationsService } from './consultations.service';

/** How often the sweeper looks. A ring times out at 45s; checking every 5s bounds the
 *  overshoot to a value a patient does not notice. */
const SWEEP_INTERVAL_MS = 5_000;

/**
 * Times out rings nobody answered (task 14).
 *
 * A sweeper rather than a `setTimeout` per consultation, for a specific reason: a timer
 * lives in one process's memory and dies with it. A deploy during a ring — which is to
 * say, any deploy — would silently strand every consultation that was ringing at the
 * time, leaving a patient's money taken and a ring that never resolves. The sweeper
 * reconstructs the work from the database on every tick, so a restart costs at most one
 * interval.
 *
 * Running in every instance is harmless: the transition is conditional on the current
 * status, so N instances produce exactly one timeout between them.
 */
@Injectable()
export class TimeoutSweeper implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly consultations: ConsultationsService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(TimeoutSweeper.name);
  }

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.consultations
        .sweepTimeouts()
        .then((count) => {
          if (count > 0) this.logger.info({ count }, 'timed out unanswered rings');
        })
        .catch((error: unknown) => {
          // A failed sweep must not kill the interval, or every subsequent ring hangs
          // forever and the money stays taken.
          this.logger.error({ err: error }, 'timeout sweep failed');
        });
    }, SWEEP_INTERVAL_MS);

    // A background sweep is not a reason to refuse to shut down.
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
