import { Global, Module } from '@nestjs/common';

import { RealtimeService } from './realtime.service';

/**
 * `RealtimeService` on its own, global and dependency-free.
 *
 * Split from `RealtimeModule` (which holds the gateway) so that a feature module can
 * broadcast without importing the gateway, and the gateway can inject feature services
 * without a module cycle. The gateway needs `PresenceService`; `PresenceService` needs
 * to broadcast. One of those edges has to be broken, and this is the cheap end.
 */
@Global()
@Module({
  providers: [RealtimeService],
  exports: [RealtimeService],
})
export class RealtimeCoreModule {}
