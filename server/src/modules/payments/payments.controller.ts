import { Controller, Headers, HttpCode, Post, Req } from '@nestjs/common';
import {
  createPaymentOrderRequestSchema,
  simulateSandboxPaymentCaptureRequestSchema,
  verifyPaymentRequestSchema,
} from '@dheergayush/contracts/schemas';
import type {
  Acknowledgement,
  CreatePaymentOrderRequest,
  PaymentOrderResponse,
  SimulateSandboxPaymentCaptureRequest,
  VerifyPaymentRequest,
  VerifyPaymentResponse,
} from '@dheergayush/contracts';
import type { Types } from 'mongoose';
import type { Request } from 'express';

import { NoThrottle } from '../../common/rate-limit.guard';
import { ZodBody } from '../../common/zod.decorators';
import { CurrentUserId, Public } from '../auth/auth.decorators';
import { PaymentsService } from './payments.service';

/** The raw body, preserved by the `verify` hook in `main.ts`. */
interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

@Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('payments/order')
  @HttpCode(201)
  createOrder(
    @CurrentUserId() userId: Types.ObjectId,
    @ZodBody(createPaymentOrderRequestSchema) body: CreatePaymentOrderRequest,
  ): Promise<PaymentOrderResponse> {
    // `body.purpose` is `'consultation'` and nothing else — the contract's
    // `ConsultationPaymentPurpose` has one member, so Zod rejects anything else before
    // this line runs. It is still required in the body: dropping it would silently
    // change the request shape for a caller that has been sending it since phase 5.
    return this.payments.createOrder(userId, body.refId);
  }

  /**
   * Local sandbox only. Confirms payment the way a webhook would, without exposing a
   * forgeable endpoint in live mode.
   */
  @Post('payments/sandbox/capture')
  @HttpCode(200)
  async simulateSandboxCapture(
    @CurrentUserId() userId: Types.ObjectId,
    @ZodBody(simulateSandboxPaymentCaptureRequestSchema)
    body: SimulateSandboxPaymentCaptureRequest,
  ): Promise<Acknowledgement> {
    await this.payments.simulateSandboxCapture(userId, body.razorpayOrderId);
    return { ok: true };
  }

  /**
   * The client's post-checkout callback. **Updates UI state only** (CLAUDE.md rule 4).
   *
   * It reports what the database says and whether Razorpay's client signature checks
   * out. It marks nothing paid — that is the webhook's job and only the webhook's.
   */
  @Post('payments/verify')
  @HttpCode(200)
  verify(
    @CurrentUserId() userId: Types.ObjectId,
    @ZodBody(verifyPaymentRequestSchema) body: VerifyPaymentRequest,
  ): Promise<VerifyPaymentResponse> {
    return this.payments.verify(userId, body);
  }

  /**
   * The Razorpay webhook — **the only code path that captures a payment**.
   *
   * `@Public()` because Razorpay has no session; the HMAC over the raw body is the
   * authentication, and it is stronger than a bearer token would be here.
   *
   * The raw `Buffer` rather than the parsed body: a signature over a re-serialised
   * object depends on key ordering surviving a round trip through `JSON.parse`, which
   * is a check that passes in tests and fails in production.
   *
   * Answers 200 for anything it accepted, including a replay. Razorpay retries until it
   * gets a 2xx, so a non-2xx for "I already handled this" produces retries forever.
   */
  @Public()
  /*
    Exempt from the rate limiter. Razorpay's retries are bursty by design and a 429
    makes it retry harder; the signature check is the gate that matters here, and an
    unsigned flood is rejected before it reaches the database.
  */
  @NoThrottle()
  @Post('webhooks/razorpay')
  @HttpCode(200)
  async webhook(
    @Req() request: RawBodyRequest,
    @Headers('x-razorpay-signature') signature: string | undefined,
  ): Promise<Acknowledgement> {
    const rawBody = request.rawBody ?? Buffer.from(JSON.stringify(request.body ?? {}), 'utf8');
    await this.payments.handleWebhook(rawBody, signature);
    return { ok: true };
  }
}
