'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import type { Address, AddressInput } from '@dheergayush/client-ts';

import { type ActionResult, attemptAction } from '@/lib/action-result';
import { SessionExpiredError, withFreshSession } from '@/lib/session';

async function run<T>(call: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return await attemptAction(call);
  } catch (error) {
    if (error instanceof SessionExpiredError) redirect('/login?next=/profile');
    throw error;
  }
}

function revalidateAddresses(): void {
  revalidatePath('/profile');
  revalidatePath('/addresses');
}

export async function createAddressAction(
  input: AddressInput,
): Promise<ActionResult<Address>> {
  const result = await run(() =>
    withFreshSession((api) => api.createMyAddress({ body: input })),
  );
  if (result.ok) revalidateAddresses();
  return result;
}

export async function updateAddressAction(
  addressId: string,
  input: AddressInput,
): Promise<ActionResult<Address>> {
  const result = await run(() =>
    withFreshSession((api) => api.updateMyAddress({ addressId, body: input })),
  );
  if (result.ok) revalidateAddresses();
  return result;
}

/**
 * Promotes one address to default.
 *
 * The full address is resent rather than a `{ isDefault: true }` patch, because
 * `PATCH /me/addresses/{id}` takes an `AddressInput` — a complete replacement. The
 * "exactly one default" invariant is settled by the API's schema hook, not here; a
 * client that computed it would be a second home for the rule (CLAUDE.md rule 1).
 */
export async function setDefaultAddressAction(
  address: Address,
): Promise<ActionResult<Address>> {
  return updateAddressAction(address.id, {
    label: address.label,
    line1: address.line1,
    line2: address.line2 ?? null,
    city: address.city,
    state: address.state,
    pincode: address.pincode,
    isDefault: true,
  });
}

export async function deleteAddressAction(
  addressId: string,
): Promise<ActionResult<{ ok: boolean }>> {
  const result = await run(() => withFreshSession((api) => api.deleteMyAddress({ addressId })));
  if (result.ok) revalidateAddresses();
  return result;
}
