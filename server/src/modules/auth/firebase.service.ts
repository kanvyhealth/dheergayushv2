import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { App, cert, deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

import { AppException, ErrorCode } from '../../common/errors';
import type { Env } from '../../config/env.schema';

export interface VerifiedFirebaseUser {
  firebaseUid: string;
  /** E.164. Firebase guarantees this for a phone sign-in. */
  phone: string;
}

/**
 * Verifies Firebase ID tokens. This is the only place Firebase is trusted, and the
 * only thing Firebase is used for — it never touches MongoDB (spec Section 3).
 *
 * Two modes, chosen by configuration rather than by a code path:
 *
 *   - A service account (`FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY`) verifies
 *     the token's signature against Google's public keys. This is production.
 *   - `FIREBASE_AUTH_EMULATOR_HOST` points firebase-admin at a local emulator, which
 *     needs no credentials at all. This is local development and CI.
 *
 * The emulator does **not** check signatures, so any token it is handed is accepted.
 * That is fine for a test and catastrophic in production, which is why the env schema
 * refuses to boot a production process with the emulator host set.
 */
@Injectable()
export class FirebaseService implements OnModuleInit {
  private app?: App;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(FirebaseService.name);
  }

  onModuleInit(): void {
    const projectId = this.config.get('FIREBASE_PROJECT_ID', { infer: true });
    const clientEmail = this.config.get('FIREBASE_CLIENT_EMAIL', { infer: true });
    const privateKey = this.config.get('FIREBASE_PRIVATE_KEY', { infer: true });
    const emulatorHost = this.config.get('FIREBASE_AUTH_EMULATOR_HOST', { infer: true });

    if (!projectId) {
      // The env schema already guarantees this; the check is here so the failure is
      // a clear message rather than a firebase-admin stack trace.
      throw new Error('FIREBASE_PROJECT_ID is required to verify sign-ins.');
    }

    if (emulatorHost) {
      // firebase-admin reads this from the environment, not from its options.
      process.env['FIREBASE_AUTH_EMULATOR_HOST'] = emulatorHost;
      this.app = initializeApp({ projectId }, 'dheergayush-auth');
      this.logger.warn(
        { emulatorHost },
        'Firebase Auth emulator in use — token signatures are NOT verified. ' +
          'Development and CI only.',
      );
      return;
    }

    this.app = initializeApp(
      {
        projectId,
        credential:
          clientEmail && privateKey
            ? cert({ projectId, clientEmail, privateKey })
            : undefined,
      },
      'dheergayush-auth',
    );
  }

  async onModuleDestroy(): Promise<void> {
    if (this.app) await deleteApp(this.app);
  }

  /**
   * @throws AppException UNAUTHORIZED — for an expired, forged, or malformed token,
   * and for a token with no phone number on it. The message is deliberately the same
   * in every case: telling a caller *which* check failed helps an attacker more than
   * it helps a user.
   */
  async verifyIdToken(idToken: string): Promise<VerifiedFirebaseUser> {
    if (!this.app) throw new Error('FirebaseService used before initialisation.');

    let decoded: Awaited<ReturnType<ReturnType<typeof getAuth>['verifyIdToken']>>;

    try {
      // `true` checks the token has not been revoked, which is what makes a
      // server-side Firebase session revocation take effect here too.
      decoded = await getAuth(this.app).verifyIdToken(idToken, true);
    } catch (error) {
      // The token itself is never logged: it is a bearer credential for the
      // lifetime of its expiry.
      this.logger.warn(
        { reason: error instanceof Error ? error.message : 'unknown' },
        'Firebase ID token rejected',
      );
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Sign-in could not be verified. Request a new code and try again.',
        401,
      );
    }

    const phone = decoded.phone_number;

    if (!phone) {
      // Every sign-in route we offer is phone OTP. A token without one came from a
      // provider we do not support, and the rest of the system assumes a phone.
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Sign-in could not be verified. Request a new code and try again.',
        401,
      );
    }

    return { firebaseUid: decoded.uid, phone };
  }
}
