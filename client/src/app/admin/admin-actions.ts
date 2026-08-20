'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

import type {
  Consultation,
  DeletionRequest,
  Order,
  OrderStatus,
  Product,
  Review,
  ReviewStatus,
  Settings,
  SettingsInput,
} from '@dheergayush/client-ts';

import { type ActionResult, attemptAction } from '@/lib/action-result';
import { SessionExpiredError, withFreshSession } from '@/lib/session';

/**
 * The admin screens' write path.
 *
 * Server actions, for the same reason as everywhere else in this app: the access token
 * is in an httpOnly cookie the browser cannot read. Nothing here re-checks the role —
 * `@Roles('admin')` on the API is the control, and a check here would be a second copy
 * of the rule that could drift from it.
 *
 * Every action revalidates the page it affects, so the list a person is looking at
 * reflects what they just did. Without it the row still shows `pending` after an
 * approval, which reads as a failed save.
 */
async function run<T>(call: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return await attemptAction(call);
  } catch (error) {
    if (error instanceof SessionExpiredError) redirect('/login');
    throw error;
  }
}

// ── consultations ────────────────────────────────────────────────────────────

export async function forceEndConsultationAction(
  consultationId: string,
  note: string,
): Promise<ActionResult<Consultation>> {
  const result = await run(() =>
    withFreshSession((api) =>
      api.adminForceEndConsultation({ consultationId, body: note ? { note } : {} }),
    ),
  );

  revalidatePath('/admin/consultations');
  return result;
}

// ── products and inventory ───────────────────────────────────────────────────

export async function adjustStockAction(
  productId: string,
  delta: number,
  note: string,
): Promise<ActionResult<Product>> {
  const result = await run(() =>
    withFreshSession((api) => api.adminAdjustStock({ productId, body: { delta, note } })),
  );

  revalidatePath('/admin/products');
  return result;
}

export async function delistProductAction(productId: string): Promise<ActionResult<unknown>> {
  const result = await run(() =>
    withFreshSession((api) => api.adminDeleteProduct({ productId })),
  );

  revalidatePath('/admin/products');
  return result;
}

// ── orders ───────────────────────────────────────────────────────────────────

export async function updateOrderStatusAction(
  orderId: string,
  status: OrderStatus,
  note: string,
): Promise<ActionResult<Order>> {
  const result = await run(() =>
    withFreshSession((api) =>
      api.adminUpdateOrderStatus({ orderId, body: { status, ...(note ? { note } : {}) } }),
    ),
  );

  revalidatePath('/admin/orders');
  return result;
}

export async function dispatchOrderAction(orderId: string): Promise<ActionResult<unknown>> {
  const result = await run(() =>
    withFreshSession((api) => api.adminDispatchOrder({ orderId })),
  );

  revalidatePath('/admin/orders');
  return result;
}

// ── reviews ──────────────────────────────────────────────────────────────────

export async function moderateReviewAction(
  reviewId: string,
  status: ReviewStatus,
  note: string,
): Promise<ActionResult<Review>> {
  const result = await run(() =>
    withFreshSession((api) =>
      api.adminModerateReview({ reviewId, body: { status, ...(note ? { note } : {}) } }),
    ),
  );

  revalidatePath('/admin/reviews');
  // The doctor's rating is recomputed by the approval, so the public page is stale too.
  revalidatePath('/doctors', 'layout');
  return result;
}

// ── doctors ──────────────────────────────────────────────────────────────────

export async function setDoctorVerificationAction(
  doctorId: string,
  verificationStatus: 'verified' | 'rejected' | 'pending',
  note: string,
  registration?: { registrationNumber?: string; registrationCouncil?: string },
): Promise<ActionResult<unknown>> {
  const result = await run(() =>
    withFreshSession((api) =>
      api.adminUpdateDoctor({
        doctorId,
        body: {
          verificationStatus,
          ...(note ? { note } : {}),
          ...(registration?.registrationNumber
            ? { registrationNumber: registration.registrationNumber }
            : {}),
          ...(registration?.registrationCouncil
            ? { registrationCouncil: registration.registrationCouncil }
            : {}),
        },
      }),
    ),
  );

  revalidatePath('/admin/doctors');
  revalidatePath(`/admin/doctors/${doctorId}`);
  return result;
}

/**
 * Approving or rejecting a requested profile change.
 *
 * These replace the fee-only pair that used to live here. A fee is now one kind of
 * profile change, so a specialisation, a registration number and a price all move
 * through the same review — and the approved profile a patient sees is untouched until
 * one of these runs.
 */
export async function approveProfileChangeAction(
  changeId: string,
  note?: string,
): Promise<ActionResult<unknown>> {
  const result = await run(() =>
    withFreshSession((api) =>
      api.adminApproveProfileChange({ changeId, body: note ? { note } : {} }),
    ),
  );

  revalidatePath('/admin/profile-changes');
  revalidatePath('/admin/doctors');
  return result;
}

export async function rejectProfileChangeAction(
  changeId: string,
  note: string,
): Promise<ActionResult<unknown>> {
  const result = await run(() =>
    withFreshSession((api) =>
      api.adminRejectProfileChange({ changeId, body: note ? { note } : {} }),
    ),
  );

  revalidatePath('/admin/profile-changes');
  revalidatePath('/admin/doctors');
  return result;
}

/** Suspending an account is separate from rejecting a registration. */
export async function setDoctorAccountStatusAction(
  doctorId: string,
  userStatus: 'active' | 'suspended',
  note: string,
): Promise<ActionResult<unknown>> {
  const result = await run(() =>
    withFreshSession((api) =>
      api.adminUpdateDoctor({ doctorId, body: { userStatus, ...(note ? { note } : {}) } }),
    ),
  );

  revalidatePath('/admin/doctors');
  return result;
}

// ── settings ─────────────────────────────────────────────────────────────────

export async function updateSettingsAction(
  input: SettingsInput,
): Promise<ActionResult<Settings>> {
  const result = await run(() => withFreshSession((api) => api.updateAdminSettings({ body: input })));

  revalidatePath('/admin/settings');
  // The threshold and the delivery fee are read by the checkout quote and the footer.
  revalidatePath('/', 'layout');
  return result;
}

// ── erasure requests ─────────────────────────────────────────────────────────

export async function actionDeletionRequestAction(
  requestId: string,
  action: 'complete' | 'reject',
  rejectionReason: string,
): Promise<ActionResult<DeletionRequest>> {
  const result = await run(() =>
    withFreshSession((api) =>
      api.actionDeletionRequest({
        requestId,
        body: { action, ...(rejectionReason ? { rejectionReason } : {}) },
      }),
    ),
  );

  revalidatePath('/admin/deletion-requests');
  return result;
}
