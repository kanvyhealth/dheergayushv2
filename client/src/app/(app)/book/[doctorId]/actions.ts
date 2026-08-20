'use server';

import { redirect } from 'next/navigation';

import type {
  Consultation,
  CreateConsultationRequest,
  EligibilityResponse,
  PaymentOrderResponse,
} from '@dheergayush/client-ts';

import { type ActionResult, attemptAction } from '@/lib/action-result';
import { SessionExpiredError, withFreshSession } from '@/lib/session';

async function run<T>(call: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return await attemptAction(call);
  } catch (error) {
    if (error instanceof SessionExpiredError) redirect('/login');
    throw error;
  }
}

/** Asked before payment is offered, so a patient with free calls is never charged. */
export async function eligibilityAction(
  doctorId: string,
): Promise<ActionResult<EligibilityResponse>> {
  return run(() =>
    withFreshSession((api) => api.checkConsultationEligibility({ body: { doctorId } })),
  );
}

export async function bookAction(
  body: CreateConsultationRequest,
): Promise<ActionResult<Consultation>> {
  return run(() => withFreshSession((api) => api.createConsultation({ body })));
}

/**
 * Opens a Razorpay order for a consultation that is awaiting payment.
 *
 * The amount is decided by the API from the consultation's snapshot — this action sends
 * no figure at all. A client that could name its own price would be able to pay ₹1 for
 * a ₹499 consultation.
 */
export async function paymentOrderAction(
  consultationId: string,
): Promise<ActionResult<PaymentOrderResponse>> {
  return run(() =>
    withFreshSession((api) =>
      api.createPaymentOrder({ body: { purpose: 'consultation', refId: consultationId } }),
    ),
  );
}

export async function verifyPaymentAction(body: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): Promise<ActionResult<import('@dheergayush/client-ts').VerifyPaymentResponse>> {
  return run(() => withFreshSession((api) => api.verifyPayment({ body })));
}

/** Sandbox only — confirms payment without manually posting a webhook. */
export async function simulateSandboxPaymentAction(
  razorpayOrderId: string,
): Promise<ActionResult<import('@dheergayush/client-ts').Acknowledgement>> {
  return run(() =>
    withFreshSession((api) => api.simulateSandboxPaymentCapture({ body: { razorpayOrderId } })),
  );
}
