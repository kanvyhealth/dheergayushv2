'use server';

import type { RegisterDoctorRequest, User } from '@dheergayush/client-ts';

import { type ActionResult, attemptAction, failure } from '@/lib/action-result';
import { anonymousApi, writeSession } from '@/lib/session';

export async function registerAction(
  email: string,
  password: string,
  consent: boolean,
): Promise<ActionResult<User>> {
  const normalised = email.trim().toLowerCase();
  if (!normalised || !password) {
    return failure('VALIDATION_FAILED', 'Enter your email and password.');
  }
  if (!consent) {
    return failure('VALIDATION_FAILED', 'Consent is required.');
  }

  const result = await attemptAction(() =>
    anonymousApi().registerWithPassword({
      body: { email: normalised, password, consent },
    }),
  );

  if (!result.ok) return result;

  await writeSession(result.data);
  return { ok: true, data: result.data.user };
}

export async function registerDoctorAction(
  body: RegisterDoctorRequest,
): Promise<ActionResult<{ verificationStatus: string }>> {
  if (!body.consent) {
    return failure('VALIDATION_FAILED', 'Consent is required.');
  }

  const result = await attemptAction(() => anonymousApi().registerDoctor({ body }));
  if (!result.ok) return result;

  return { ok: true, data: { verificationStatus: result.data.verificationStatus } };
}
