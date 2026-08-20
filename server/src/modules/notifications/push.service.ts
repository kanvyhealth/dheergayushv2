import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { PinoLogger } from 'nestjs-pino';
import { App, cert, deleteApp, initializeApp } from 'firebase-admin/app';
import { getMessaging, type MulticastMessage } from 'firebase-admin/messaging';

import { hasFcmConfig, type Env } from '../../config/env.schema';
import { UsersService } from '../users/users.service';
import { PushDelivery, type PushOutcome } from './push-delivery.schema';
import { ringMessage, type RingPayload } from './push-payload';

export interface FanOutResult {
  /** Devices the message was addressed to. Zero is a normal answer, not a failure. */
  devices: number;
  delivered: number;
  outcome: PushOutcome;
}

/**
 * Sends the pushes that ring a phone the socket cannot reach.
 *
 * The reason this module exists at all: **a backgrounded Flutter app holds no socket.**
 * Socket-only ringing is the most likely explanation for v1's missed calls, and no
 * amount of reconnection logic fixes it, because the process is not running.
 *
 * Two modes, chosen by configuration:
 *
 *   - A Firebase service account (the same one auth uses — there is no separate FCM
 *     credential in the HTTP v1 API) sends for real through firebase-admin.
 *   - Without one, every attempt is still resolved to real device tokens and recorded
 *     in `pushDeliveries` with the exact payload, and nothing leaves the process.
 *
 * There is no emulator for FCM, so the second mode is not a fake counterparty in the
 * sense the Firebase Auth emulator or the Razorpay sandbox are — it proves the fan-out
 * and the payload, and nothing about delivery.
 *
 * **A push failure never fails the thing that triggered it.** Every public method here
 * resolves. A ring whose socket half succeeded is a ring; turning a dead FCM into a
 * failed payment webhook would take money and give nothing back.
 */
@Injectable()
export class PushService implements OnModuleInit, OnModuleDestroy {
  private app: App | null = null;

  /** True when a message can actually reach a handset. */
  readonly enabled: boolean;

  constructor(
    @InjectModel(PushDelivery.name)
    private readonly deliveries: Model<PushDelivery>,
    private readonly users: UsersService,
    private readonly config: ConfigService<Env, true>,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PushService.name);
    this.enabled = this.canSend();
  }

  onModuleInit(): void {
    if (!this.canSend()) {
      this.logger.warn(
        'FCM is not configured — consultation rings will reach connected sockets only. ' +
          'A backgrounded app will not ring. Attempts are recorded in `pushDeliveries`.',
      );
      return;
    }

    this.app = initializeApp(
      {
        projectId: this.config.get('FIREBASE_PROJECT_ID', { infer: true }),
        credential: cert({
          projectId: this.config.get('FIREBASE_PROJECT_ID', { infer: true }) as string,
          clientEmail: this.config.get('FIREBASE_CLIENT_EMAIL', { infer: true }) as string,
          privateKey: this.config.get('FIREBASE_PRIVATE_KEY', { infer: true }) as string,
        }),
      },
      // A separate app from the auth one. The auth app may be pointed at the emulator,
      // and messaging through an emulator-bound app would fail in a way that looks
      // like a credential problem.
      'dheergayush-push',
    );
  }

  async onModuleDestroy(): Promise<void> {
    if (this.app) await deleteApp(this.app);
    this.app = null;
  }

  /** Rings every device this user has registered. */
  async ring(userId: Types.ObjectId, payload: RingPayload): Promise<FanOutResult> {
    const devices = await this.users.deviceTokensFor(userId);

    if (devices.length === 0) {
      // Normal for a web-only user. Recorded so "the doctor never got a push" can be
      // distinguished from "the doctor has no app installed" without guessing.
      await this.record(userId, payload, [], 'no_devices', null);
      return { devices: 0, delivered: 0, outcome: 'no_devices' };
    }

    const message = ringMessage(
      devices.map((device) => device.token),
      payload,
    );

    if (!this.app) {
      await this.record(userId, payload, devices, 'not_configured', null);
      return { devices: devices.length, delivered: 0, outcome: 'not_configured' };
    }

    try {
      const response = await getMessaging(this.app).sendEachForMulticast(message);

      await this.pruneDeadTokens(response, devices);
      await this.record(userId, payload, devices, 'sent', null);

      return {
        devices: devices.length,
        delivered: response.successCount,
        outcome: 'sent',
      };
    } catch (error) {
      // Swallowed on purpose. The socket half of the fan-out has already run and the
      // ring is real; the caller must not be told the consultation failed.
      const code = errorCode(error);
      this.logger.error({ err: error, userId: userId.toString() }, 'FCM fan-out failed');
      await this.record(userId, payload, devices, 'failed', code);

      return { devices: devices.length, delivered: 0, outcome: 'failed' };
    }
  }

  /**
   * A general push, for everything that is not a ring.
   *
   * Distinct from `ring()` on purpose. A ring is a **data-only, high-priority** message
   * whose whole job is to wake a killed app and put a full-screen call on the lock
   * screen; an order-shipped notice is an ordinary notification that should render as a
   * banner and can wait for the next maintenance window. Sending everything at ring
   * priority would burn battery and, on Android, eventually get the app's high-priority
   * quota throttled — at which point the ring stops working, which is the one thing
   * that must not.
   */
  async notify(
    userId: Types.ObjectId,
    message: { type: string; title: string; body: string; data: Record<string, unknown> },
  ): Promise<FanOutResult> {
    const devices = await this.users.deviceTokensFor(userId);

    if (devices.length === 0) {
      return { devices: 0, delivered: 0, outcome: 'no_devices' };
    }

    if (!this.app) {
      return { devices: devices.length, delivered: 0, outcome: 'not_configured' };
    }

    try {
      const response = await getMessaging(this.app).sendEachForMulticast({
        tokens: devices.map((device) => device.token),
        // A `notification` block here, unlike a ring: this one *should* be rendered
        // by the OS as a banner without the app running.
        notification: { title: message.title, body: message.body },
        // Strings only, and ids only — never an address or a symptom.
        data: Object.fromEntries(
          Object.entries({ type: message.type, ...message.data }).map(([key, value]) => [
            key,
            String(value),
          ]),
        ),
        android: { priority: 'normal' },
        apns: { headers: { 'apns-priority': '5' } },
      });

      await this.pruneDeadTokens(response, devices);

      return { devices: devices.length, delivered: response.successCount, outcome: 'sent' };
    } catch (error) {
      this.logger.error({ err: error, type: message.type }, 'FCM notify failed');
      return { devices: devices.length, delivered: 0, outcome: 'failed' };
    }
  }

  /**
   * Drops registration tokens FCM says are dead.
   *
   * Without this, a doctor who reinstalls the app accumulates tokens forever and every
   * ring pays for a round trip per abandoned install. `messaging/registration-token-
   * not-registered` is FCM's way of saying the app is gone from that device.
   */
  private async pruneDeadTokens(
    response: Awaited<ReturnType<ReturnType<typeof getMessaging>['sendEachForMulticast']>>,
    devices: { token: string }[],
  ): Promise<void> {
    const dead = response.responses
      .map((result, index) => ({ result, token: devices[index]?.token }))
      .filter(
        ({ result }) =>
          result.error?.code === 'messaging/registration-token-not-registered' ||
          result.error?.code === 'messaging/invalid-registration-token',
      )
      .map(({ token }) => token)
      .filter((token): token is string => Boolean(token));

    for (const token of dead) {
      await this.users.releaseDeviceToken(token);
    }

    if (dead.length > 0) {
      this.logger.info({ count: dead.length }, 'dropped device tokens FCM rejected');
    }
  }

  /** One row per device, so a support question has an answer per handset. */
  private async record(
    userId: Types.ObjectId,
    payload: RingPayload,
    devices: { token: string; platform: 'ios' | 'android' | 'web' }[],
    outcome: PushOutcome,
    error: string | null,
  ): Promise<void> {
    const message = ringMessage(
      devices.map((device) => device.token),
      payload,
    );

    const rows = devices.length > 0 ? devices : [{ token: '', platform: 'web' as const }];

    try {
      await this.deliveries.insertMany(
        rows.map((device) => ({
          userId,
          type: message.data?.['type'] ?? 'unknown',
          entityId: new Types.ObjectId(payload.consultationId),
          platform: device.platform,
          tokenFingerprint: fingerprint(device.token),
          outcome,
          data: message.data ?? {},
          error,
        })),
      );
    } catch (writeError) {
      // A delivery log that cannot be written must not stop a call from ringing.
      this.logger.error({ err: writeError }, 'could not record push delivery');
    }
  }

  private canSend(): boolean {
    return hasFcmConfig({
      FCM_ENABLED: this.config.get('FCM_ENABLED', { infer: true }),
      FIREBASE_PROJECT_ID: this.config.get('FIREBASE_PROJECT_ID', { infer: true }),
      FIREBASE_CLIENT_EMAIL: this.config.get('FIREBASE_CLIENT_EMAIL', { infer: true }),
      FIREBASE_PRIVATE_KEY: this.config.get('FIREBASE_PRIVATE_KEY', { infer: true }),
    } as Env);
  }
}

/** Enough to correlate, not enough to send. A full token can ring the handset. */
function fingerprint(token: string): string {
  return token ? `${token.slice(0, 6)}…${token.slice(-4)}` : '(none)';
}

function errorCode(error: unknown): string {
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : 'unknown';
}

export type { MulticastMessage };
