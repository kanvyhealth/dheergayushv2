import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { PinoLogger } from 'nestjs-pino';

import { AppException, ErrorCode } from '../../common/errors';
import { hasRazorpayConfig, type Env } from '../../config/env.schema';

export interface GatewayOrder {
  id: string;
  amount: number;
  currency: string;
  /** The publishable key the browser SDK needs. Never the secret. */
  keyId: string;
}

export interface GatewayRefund {
  id: string;
  amount: number;
  status: 'pending' | 'processed' | 'failed';
}

/**
 * Razorpay, over its REST API.
 *
 * No SDK dependency: order creation is one POST with basic auth and webhook
 * verification is one HMAC. A package would add a transitive tree, its own retry
 * behaviour and its own opinions about errors, in exchange for two functions we can read.
 *
 * ## The sandbox
 *
 * With no credentials the same code path runs against a **local sandbox**: order ids are
 * minted here and webhooks are signed with a secret derived from `JWT_SECRET`. That is
 * what makes the whole money path — the state machine, webhook idempotency, the refund
 * unique index, the follow-up counter — exercisable end to end with no Razorpay account,
 * exactly as the Firebase Auth emulator does for sign-in.
 *
 * What it does **not** do is test Razorpay. It tests our handling of what Razorpay sends.
 * The env schema refuses to boot a production process without real keys, because in
 * production a self-signed webhook means anyone who can reach the endpoint can mint a
 * captured payment.
 */
@Injectable()
export class RazorpayService {
  private readonly live: boolean;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RazorpayService.name);
    this.live = hasRazorpayConfig({
      RAZORPAY_KEY_ID: this.config.get('RAZORPAY_KEY_ID', { infer: true }),
      RAZORPAY_KEY_SECRET: this.config.get('RAZORPAY_KEY_SECRET', { infer: true }),
      RAZORPAY_WEBHOOK_SECRET: this.config.get('RAZORPAY_WEBHOOK_SECRET', { infer: true }),
    } as Env);

    if (!this.live) {
      this.logger.warn(
        'Razorpay is not configured — running the local payment sandbox. ' +
          'No real money moves. Production refuses to start in this mode.',
      );
    }
  }

  /** Whether a real gateway is behind this. The client needs to know; so do tests. */
  get isLive(): boolean {
    return this.live;
  }

  get publishableKey(): string {
    return this.live
      ? this.config.get('RAZORPAY_KEY_ID', { infer: true })
      : 'rzp_sandbox_local';
  }

  /**
   * The secret webhooks are signed with.
   *
   * In sandbox mode it is derived from `JWT_SECRET` rather than being a constant, so a
   * developer machine and CI do not share a signing key with anything, and so the
   * derived value never appears in a config file where it could be mistaken for a real
   * Razorpay secret.
   */
  webhookSecret(): string {
    if (this.live) return this.config.get('RAZORPAY_WEBHOOK_SECRET', { infer: true });

    return createHmac('sha256', this.config.get('JWT_SECRET', { infer: true }))
      .update('razorpay-sandbox-webhook')
      .digest('hex');
  }

  /**
   * Creates an order for the client SDK to open a checkout against.
   *
   * `receipt` is our own id, echoed back on the webhook, which is what lets a capture be
   * matched to a payment row even if the order id lookup somehow fails.
   */
  async createOrder(input: {
    amountPaise: number;
    receipt: string;
    notes?: Record<string, string>;
  }): Promise<GatewayOrder> {
    if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
      // Paise, integer (rule 5). Razorpay would reject a float too, but failing here
      // means the error names our bug rather than theirs.
      throw new AppException(
        ErrorCode.VALIDATION_FAILED,
        'An order amount must be a positive whole number of paise.',
        422,
      );
    }

    if (!this.live) {
      return {
        id: `order_sandbox_${randomBytes(9).toString('hex')}`,
        amount: input.amountPaise,
        currency: 'INR',
        keyId: this.publishableKey,
      };
    }

    const response = await this.call('POST', '/v1/orders', {
      amount: input.amountPaise,
      currency: 'INR',
      receipt: input.receipt,
      notes: input.notes ?? {},
    });

    const order = response as { id: string; amount: number; currency: string };
    return {
      id: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: this.publishableKey,
    };
  }

  async createRefund(input: {
    razorpayPaymentId: string;
    amountPaise: number;
    notes?: Record<string, string>;
  }): Promise<GatewayRefund> {
    if (!this.live) {
      return {
        id: `rfnd_sandbox_${randomBytes(9).toString('hex')}`,
        amount: input.amountPaise,
        // The sandbox settles immediately. A real gateway answers `pending` and
        // confirms later with a `refund.processed` webhook, which the handler covers.
        status: 'processed',
      };
    }

    const response = await this.call(
      'POST',
      `/v1/payments/${encodeURIComponent(input.razorpayPaymentId)}/refund`,
      { amount: input.amountPaise, notes: input.notes ?? {} },
    );

    const refund = response as { id: string; amount: number; status: string };
    return {
      id: refund.id,
      amount: refund.amount,
      status: refund.status === 'processed' ? 'processed' : 'pending',
    };
  }

  /**
   * Verifies a webhook signature.
   *
   * Over the **raw body bytes**, not a re-serialised object: `JSON.stringify` of a
   * parsed payload reorders nothing in V8 today but is not guaranteed to, and a
   * signature check that depends on key ordering is a signature check that fails in
   * production and passes in tests.
   *
   * `timingSafeEqual`, not `===`. A string comparison that returns early leaks how many
   * leading bytes were right, and a webhook endpoint is unauthenticated and callable at
   * whatever rate an attacker likes.
   */
  verifyWebhookSignature(rawBody: Buffer | string, signature: string | undefined): boolean {
    if (!signature) return false;

    const expected = createHmac('sha256', this.webhookSecret()).update(rawBody).digest('hex');

    const provided = Buffer.from(signature, 'utf8');
    const computed = Buffer.from(expected, 'utf8');

    if (provided.length !== computed.length) return false;
    return timingSafeEqual(provided, computed);
  }

  /** Signs a payload the way Razorpay would. Used by the sandbox and by the tests. */
  signWebhook(rawBody: Buffer | string): string {
    return createHmac('sha256', this.webhookSecret()).update(rawBody).digest('hex');
  }

  /** The hash recorded against a delivery, so a replay is recognisable as one. */
  static payloadHash(rawBody: Buffer | string): string {
    return createHash('sha256').update(rawBody).digest('hex');
  }

  private async call(method: string, path: string, body: unknown): Promise<unknown> {
    const keyId = this.config.get('RAZORPAY_KEY_ID', { infer: true });
    const keySecret = this.config.get('RAZORPAY_KEY_SECRET', { infer: true });

    let response: Response;
    try {
      response = await fetch(`https://api.razorpay.com${path}`, {
        method,
        headers: {
          Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      });
    } catch (error) {
      this.logger.error({ err: error, path }, 'razorpay request failed');
      throw new AppException(
        ErrorCode.DEPENDENCY_UNAVAILABLE,
        'The payment provider is unreachable. Please try again.',
        503,
      );
    }

    const payload: unknown = await response.json().catch(() => undefined);

    if (!response.ok) {
      // Razorpay's own description, not the whole body: it can echo the payer's
      // contact details, and this goes to a log (rule 8).
      const description =
        (payload as { error?: { description?: string } })?.error?.description ??
        `status ${response.status}`;

      this.logger.error({ path, status: response.status, description }, 'razorpay rejected');
      throw new AppException(
        ErrorCode.DEPENDENCY_UNAVAILABLE,
        'The payment provider rejected that request.',
        503,
      );
    }

    return payload;
  }
}
