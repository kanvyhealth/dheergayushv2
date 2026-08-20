'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import type { UpdateProfileRequest, User } from '@dheergayush/client-ts';

import { type ActionResult, attemptAction } from '@/lib/action-result';
import { SessionExpiredError, withFreshSession } from '@/lib/session';

export async function updateProfileAction(
  patch: UpdateProfileRequest,
): Promise<ActionResult<User>> {
  let result: ActionResult<User>;

  try {
    result = await attemptAction(() =>
      withFreshSession((api) => api.updateMyProfile({ body: patch })),
    );
  } catch (error) {
    // `withFreshSession` already refreshed once and was rejected again. That is not a
    // stale token, so there is nothing left to retry.
    if (error instanceof SessionExpiredError) redirect('/login?next=/profile');
    throw error;
  }

  // The page is server-rendered from `/auth/me`; without this the router cache serves
  // the pre-edit name until something else happens to invalidate it.
  if (result.ok) revalidatePath('/profile');
  return result;
}

export async function skipProfileOnboardingAction(): Promise<ActionResult<User>> {
  let result: ActionResult<User>;

  try {
    result = await attemptAction(() =>
      withFreshSession((api) => api.completeProfileOnboarding()),
    );
  } catch (error) {
    if (error instanceof SessionExpiredError) redirect('/login?next=/profile');
    throw error;
  }

  if (result.ok) revalidatePath('/profile');
  return result;
}
