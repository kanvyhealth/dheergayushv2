'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

import type {
  DoctorPayout,
  Franchise,
  FranchiseInput,
  LandingBanner,
  LandingBannerInput,
  LandingSection,
  LandingSectionInput,
  PayoutDetailsFull,
  PayoutMethod,
  PayoutStatus,
} from '@dheergayush/client-ts';

import { type ActionResult, attemptAction } from '@/lib/action-result';
import { SessionExpiredError, withFreshSession } from '@/lib/session';

/**
 * Payouts, franchises and the landing CMS.
 *
 * A second actions file rather than more of `admin-actions.ts`, which had grown to
 * cover consultations, orders, products, reviews, erasure and settings. Nothing here
 * re-checks the role: `@Roles('admin')` on the API is the control, and a copy of the
 * rule in a server action is a copy that can drift from it.
 */
async function run<T>(call: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return await attemptAction(call);
  } catch (error) {
    if (error instanceof SessionExpiredError) redirect('/login');
    throw error;
  }
}

// ------------------------------------------------------------------ payouts --

/**
 * Gathers a practitioner's unpaid earnings into a batch.
 *
 * The server decides *which* consultations are included — this only names a
 * practitioner and a window. A client that could choose the lines would be a client
 * that could pay somebody twice for one consultation, and the guard against that is a
 * unique index the server owns.
 */
export async function createPayoutAction(
  doctorId: string,
  from: string,
  to: string,
  notes?: string,
): Promise<ActionResult<DoctorPayout>> {
  const result = await run(() =>
    withFreshSession((api) =>
      api.adminCreatePayout({ body: { doctorId, from, to, ...(notes ? { notes } : {}) } }),
    ),
  );

  revalidatePath('/admin/payouts');
  return result;
}

export async function updatePayoutAction(
  payoutId: string,
  patch: { status?: PayoutStatus; method?: PayoutMethod; reference?: string; notes?: string },
): Promise<ActionResult<DoctorPayout>> {
  const result = await run(() =>
    withFreshSession((api) => api.adminUpdatePayout({ payoutId, body: patch })),
  );

  revalidatePath('/admin/payouts');
  return result;
}

/**
 * Decrypts a practitioner's payout details.
 *
 * The API writes `doctor.payout_details.viewed` to the audit log before it answers, so
 * calling this leaves a trace whether or not the person reading it meant to. That is
 * why it is an action taken on purpose rather than data included in the page.
 */
export async function revealPayoutDetailsAction(
  doctorId: string,
): Promise<ActionResult<PayoutDetailsFull>> {
  return run(() => withFreshSession((api) => api.adminGetDoctorPayoutDetails({ doctorId })));
}

// --------------------------------------------------------------- franchises --

export async function createFranchiseAction(
  input: FranchiseInput,
): Promise<ActionResult<Franchise>> {
  const result = await run(() =>
    withFreshSession((api) => api.adminCreateFranchise({ body: input })),
  );

  revalidatePath('/admin/franchises');
  return result;
}

export async function updateFranchiseAction(
  franchiseId: string,
  input: FranchiseInput,
): Promise<ActionResult<Franchise>> {
  const result = await run(() =>
    withFreshSession((api) => api.adminUpdateFranchise({ franchiseId, body: input })),
  );

  revalidatePath('/admin/franchises');
  return result;
}

// ------------------------------------------------------------------ banners --

export async function createBannerAction(
  input: LandingBannerInput,
): Promise<ActionResult<LandingBanner>> {
  const result = await run(() =>
    withFreshSession((api) => api.adminCreateBanner({ body: input })),
  );

  revalidatePath('/admin/banners');
  // The landing page reads live banners, so a new campaign has to reach it.
  revalidatePath('/');
  return result;
}

export async function updateBannerAction(
  bannerId: string,
  input: LandingBannerInput,
): Promise<ActionResult<LandingBanner>> {
  const result = await run(() =>
    withFreshSession((api) => api.adminUpdateBanner({ bannerId, body: input })),
  );

  revalidatePath('/admin/banners');
  revalidatePath('/');
  return result;
}

export async function deleteBannerAction(bannerId: string): Promise<ActionResult<unknown>> {
  const result = await run(() => withFreshSession((api) => api.adminDeleteBanner({ bannerId })));

  revalidatePath('/admin/banners');
  revalidatePath('/');
  return result;
}

// ----------------------------------------------------------- landing sections --

export async function updateLandingSectionAction(
  sectionKey: string,
  input: LandingSectionInput,
): Promise<ActionResult<LandingSection>> {
  const result = await run(() =>
    withFreshSession((api) =>
      api.adminUpdateLandingSection({
        sectionKey: sectionKey as Parameters<
          typeof api.adminUpdateLandingSection
        >[0]['sectionKey'],
        body: input,
      }),
    ),
  );

  revalidatePath('/admin/landing');
  revalidatePath('/');
  return result;
}
