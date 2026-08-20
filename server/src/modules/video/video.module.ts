import { Module } from '@nestjs/common';

import { VideoService } from './video.service';

/**
 * Agora RTC credentials.
 *
 * Deliberately tiny and deliberately separate from `ConsultationsModule`. Minting a
 * token is a pure function of (app id, certificate, channel, uid, clock) — it reads no
 * database, holds no state, and knows nothing about consultations. Keeping it apart is
 * what lets `POST /consultations/{id}/join` stay the state transition it has always
 * been, with the token bolted on at the edge rather than woven through the service.
 */
@Module({
  providers: [VideoService],
  exports: [VideoService],
})
export class VideoModule {}
