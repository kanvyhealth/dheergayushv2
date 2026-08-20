import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { ConsultationsModule } from '../consultations/consultations.module';
import { DoctorsModule } from '../doctors/doctors.module';
import { RealtimeGateway } from './realtime.gateway';

/**
 * The gateway only. `RealtimeService` lives in `RealtimeCoreModule`, which is global —
 * see the comment there for why the split exists.
 *
 * `ConsultationsModule` is imported one way only: the gateway asks it whether a socket
 * may watch a consultation. Nothing in consultations imports the gateway — it
 * broadcasts through the global `RealtimeService`, which is the whole reason that split
 * exists.
 */
@Module({
  imports: [AuthModule, DoctorsModule, ConsultationsModule],
  providers: [RealtimeGateway],
})
export class RealtimeModule {}
