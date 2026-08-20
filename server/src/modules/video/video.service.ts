import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomInt } from 'node:crypto';
import { PinoLogger } from 'nestjs-pino';
import { SHARED_CONSTANTS } from '@dheergayush/contracts';

import type { Env } from '../../config/env.schema';
import { buildRtcToken } from './agora-token';

export interface RtcCredentials {
  appId: string;
  token: string;
  expiresAt: Date;
}

/**
 * Mints the RTC credentials that admit a participant to a consultation's channel.
 *
 * **Sandbox mode is the same trade as the Razorpay sandbox and the Firebase Auth
 * emulator**: with no `AGORA_APP_ID`/`AGORA_APP_CERTIFICATE` the *entire* real code
 * path runs — the same builder, the same signature, the same expiry — against an app id
 * and certificate derived from `JWT_SECRET`. Tokens minted that way are structurally
 * indistinguishable from live ones and are rejected by Agora, which is exactly right:
 * nothing about our half is faked, and the half we cannot run without an account does
 * not silently appear to work.
 *
 * There is one difference from the payments sandbox worth stating plainly. Razorpay's
 * counterparty could be stood up locally, so phase 5 verifies the whole money path end
 * to end. Agora's cannot — a media server is not something to fake — so the live
 * handshake is the one thing in this phase that no test here covers. `build/PROGRESS.md`
 * records it as owed.
 *
 * Production refuses to boot in sandbox mode (see `env.schema.ts`), because a
 * deployment quietly issuing tokens no client can use is a product that looks up and is
 * entirely broken.
 */
@Injectable()
export class VideoService {
  private readonly appId: string;
  private readonly appCertificate: string;

  /** True when the credentials are derived rather than issued by Agora. */
  readonly sandbox: boolean;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(VideoService.name);

    const appId = this.config.get('AGORA_APP_ID', { infer: true });
    const certificate = this.config.get('AGORA_APP_CERTIFICATE', { infer: true });

    this.sandbox = !(appId && certificate);

    if (this.sandbox) {
      const secret = this.config.get('JWT_SECRET', { infer: true });

      this.appId = derive(secret, 'agora-sandbox-app-id');
      this.appCertificate = derive(secret, 'agora-sandbox-app-certificate');

      // Loud, once, at boot. A sandbox that announces itself only in a code comment is
      // a sandbox somebody will ship.
      this.logger.warn(
        { appId: this.appId },
        'AGORA_APP_ID/AGORA_APP_CERTIFICATE are unset — minting sandbox RTC tokens. ' +
          'They are correctly formed and Agora will reject them. No video call can connect.',
      );
    } else {
      this.appId = appId as string;
      this.appCertificate = certificate as string;
    }
  }

  /**
   * A token for one participant in one channel.
   *
   * The uid is passed in rather than derived here: it comes from `agoraUid` in
   * `packages/contracts`, which is the function both languages share. Re-deriving it in
   * the service would put a second implementation of the one value that has to match
   * byte for byte across TypeScript and Dart.
   */
  credentialsFor(channel: string, uid: number, now = new Date()): RtcCredentials {
    const ttlSeconds = SHARED_CONSTANTS.AGORA_TOKEN_TTL_SECONDS;
    const issuedAt = Math.floor(now.getTime() / 1000);

    const token = buildRtcToken({
      appId: this.appId,
      appCertificate: this.appCertificate,
      channel,
      uid,
      ttlSeconds,
      issuedAt,
      // Agora's own builders randomise this. It makes two tokens issued in the same
      // second for the same participant different values, so one leaking from a log
      // does not identify the other.
      salt: randomInt(1, 99_999_999),
    });

    return {
      appId: this.appId,
      token,
      expiresAt: new Date((issuedAt + ttlSeconds) * 1000),
    };
  }
}

/**
 * A deterministic, correctly-shaped app id or certificate for sandbox mode.
 *
 * Derived from `JWT_SECRET` rather than hard-coded so two developers do not share a
 * value, and so nothing in the repository looks like a credential.
 */
function derive(secret: string, label: string): string {
  return createHmac('sha256', secret).update(label).digest('hex').slice(0, 32);
}
