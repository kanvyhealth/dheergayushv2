'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import type {
  Consultation,
  ConsultationList,
  CountResponse,
  DoctorAvailability,
  DoctorAvailabilityInput,
  DoctorPresence,
  DoctorProfile,
  DoctorProfileChange,
  DoctorProfileChangeFields,
  DoctorProfileChangeList,
  PresenceStatus,
  UpdateDoctorProfileRequest,
} from '@dheergayush/client-ts';

import { type ActionResult, attemptAction } from '@/lib/action-result';
import { SessionExpiredError, withFreshSession } from '@/lib/session';

async function run<T>(call: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return await attemptAction(call);
  } catch (error) {
    if (error instanceof SessionExpiredError) redirect('/login?next=/doctor');
    throw error;
  }
}

/**
 * The manual status toggle.
 *
 * A REST call, not a socket message. The socket carries the heartbeat — "this
 * connection is alive" — and nothing a doctor decides (CLAUDE.md rule 3). A doctor
 * setting themselves Busy is a decision, so it goes through the API and the API is
 * what broadcasts the result.
 */
export async function setPresenceAction(
  manualOverride: PresenceStatus | null,
): Promise<ActionResult<DoctorPresence>> {
  const result = await run(() =>
    withFreshSession((api) =>
      // Omitted, not null: an absent `manualOverride` is what the contract defines as
      // "clear it and follow my published hours".
      api.setMyPresence({ body: manualOverride ? { manualOverride } : {} }),
    ),
  );

  if (result.ok) revalidatePath('/doctor');
  return result;
}

/**
 * The practice profile — the half that applies immediately.
 *
 * Bio, languages, accepting-patients. A fee or a specialisation cannot be sent here at
 * all: the request type has no field for them and the API's Zod schema strips anything
 * it does not declare, so there is no silent path from this action to a reviewable
 * value. Those go through `submitProfileChangeAction` below.
 */
export async function updateDoctorProfileAction(
  patch: UpdateDoctorProfileRequest,
): Promise<ActionResult<DoctorProfile>> {
  const result = await run(() =>
    withFreshSession((api) => api.updateMyDoctorProfile({ body: patch })),
  );

  if (result.ok) {
    revalidatePath('/doctor/profile');
    revalidatePath('/doctor');
  }
  return result;
}

/**
 * Requests a change to reviewable information.
 *
 * Returns a **pending** record. Nothing a patient sees has moved — the fee they would
 * be charged, the specialisations they searched on, the registration number on the
 * profile all stay as they were until an admin approves. The form says so plainly,
 * because a practitioner who believes they have raised their fee and has not is a
 * support conversation and, eventually, a refund.
 */
export async function submitProfileChangeAction(
  requested: DoctorProfileChangeFields,
): Promise<ActionResult<DoctorProfileChange>> {
  const result = await run(() =>
    withFreshSession((api) => api.submitProfileChange({ body: requested })),
  );

  if (result.ok) {
    revalidatePath('/doctor/profile');
    revalidatePath('/doctor');
  }
  return result;
}

/** The practitioner's own change history, including rejections and their reasons. */
export async function listMyProfileChangesAction(): Promise<
  ActionResult<DoctorProfileChangeList>
> {
  return run(() => withFreshSession((api) => api.listMyProfileChanges({})));
}

/**
 * The ring queue, re-read.
 *
 * This is the declared REST equivalent of `consultation:ring`, and the reason the
 * dashboard works with every socket dropped: sockets make the ring instant, this makes
 * it certain (spec P3).
 */
export async function refreshRingingAction(): Promise<ActionResult<ConsultationList>> {
  return run(() => withFreshSession((api) => api.listRingingConsultations()));
}

/**
 * Accepting a call.
 *
 * **The socket event was only a hint; this is the accept.** The database transition is
 * what makes it true, and it is idempotent — a retried tap on a flaky train returns the
 * same consultation rather than a 409 that reads as "it did not work".
 */
export async function acceptRingAction(
  consultationId: string,
): Promise<ActionResult<Consultation>> {
  const result = await run(() =>
    withFreshSession((api) => api.acceptConsultation({ consultationId })),
  );

  if (result.ok) revalidatePath('/doctor');
  return result;
}

export async function rejectRingAction(
  consultationId: string,
): Promise<ActionResult<Consultation>> {
  const result = await run(() =>
    withFreshSession((api) => api.rejectConsultation({ consultationId, body: {} })),
  );

  if (result.ok) revalidatePath('/doctor');
  return result;
}

/**
 * Closes out whatever this doctor left hanging (task 12).
 *
 * Called when a doctor goes offline deliberately. A call both sides joined is
 * completed; one only the doctor ever reached is failed and refunded — the API decides
 * which, because that is a money decision and it does not belong in a browser.
 */
export async function endActiveCallsAction(): Promise<ActionResult<CountResponse>> {
  const result = await run(() => withFreshSession((api) => api.endActiveCalls()));

  if (result.ok) revalidatePath('/doctor');
  return result;
}

export async function setAvailabilityAction(
  input: DoctorAvailabilityInput,
): Promise<ActionResult<DoctorAvailability>> {
  const result = await run(() =>
    withFreshSession((api) => api.saveMyAvailability({ body: input })),
  );

  if (result.ok) {
    revalidatePath('/doctor/availability');
    revalidatePath('/doctor');
  }
  return result;
}
