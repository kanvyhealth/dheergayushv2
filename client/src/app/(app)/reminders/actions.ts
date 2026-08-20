'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import type {
  CreateMedicineReminderRequest,
  DoseLog,
  DoseLogAction,
  MedicineReminder,
  MedicineReminderInput,
} from '@dheergayush/client-ts';

import { type ActionResult, attemptAction } from '@/lib/action-result';
import { SessionExpiredError, withFreshSession } from '@/lib/session';

/**
 * Every write on this screen.
 *
 * Server actions rather than browser fetches, for the same reason as the cart and the
 * address book: the access token lives in an httpOnly cookie the browser cannot read, and
 * `withFreshSession` is the only thing allowed to rotate it. The client never talks to
 * the API directly.
 */
async function run<T>(call: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return await attemptAction(call);
  } catch (error) {
    if (error instanceof SessionExpiredError) redirect('/login?next=/reminders');
    throw error;
  }
}

export async function createReminderAction(
  input: CreateMedicineReminderRequest,
): Promise<ActionResult<MedicineReminder>> {
  const result = await run(() =>
    withFreshSession((api) => api.createMedicineReminder({ body: input })),
  );
  if (result.ok) revalidatePath('/reminders');
  return result;
}

export async function updateReminderAction(
  reminderId: string,
  input: MedicineReminderInput,
): Promise<ActionResult<MedicineReminder>> {
  const result = await run(() =>
    withFreshSession((api) => api.updateMedicineReminder({ reminderId, body: input })),
  );
  if (result.ok) revalidatePath('/reminders');
  return result;
}

export async function pauseReminderAction(
  reminderId: string,
): Promise<ActionResult<MedicineReminder>> {
  const result = await run(() =>
    withFreshSession((api) => api.pauseMedicineReminder({ reminderId })),
  );
  if (result.ok) revalidatePath('/reminders');
  return result;
}

export async function resumeReminderAction(
  reminderId: string,
): Promise<ActionResult<MedicineReminder>> {
  const result = await run(() =>
    withFreshSession((api) => api.resumeMedicineReminder({ reminderId })),
  );
  if (result.ok) revalidatePath('/reminders');
  return result;
}

/**
 * Ends a reminder for good.
 *
 * There is no delete — dose history is anchored to the reminder that produced it, and
 * removing one would silently rewrite an adherence figure the patient has already seen.
 */
export async function stopReminderAction(
  reminderId: string,
): Promise<ActionResult<MedicineReminder>> {
  const result = await run(() =>
    withFreshSession((api) => api.stopMedicineReminder({ reminderId })),
  );
  if (result.ok) revalidatePath('/reminders');
  return result;
}

export async function logDoseAction(
  doseId: string,
  action: DoseLogAction,
): Promise<ActionResult<DoseLog>> {
  const result = await run(() =>
    withFreshSession((api) => api.logDose({ doseId, body: { action } })),
  );
  if (result.ok) revalidatePath('/reminders');
  return result;
}
