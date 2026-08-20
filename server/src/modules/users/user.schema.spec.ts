import { describe, expect, it } from 'vitest';

import { normaliseDefaultAddress } from './user.schema';

/**
 * The "exactly one default address" invariant.
 *
 * Phase 3's verification asks for it directly ("add two addresses, set the second as
 * default, assert exactly one default exists"), and it is the rule an address book is
 * most likely to break — every write path can plausibly leave zero or two.
 */
function book(...flags: boolean[]): { isDefault: boolean }[] {
  return flags.map((isDefault) => ({ isDefault }));
}

function defaults(addresses: { isDefault: boolean }[]): number {
  return addresses.filter((address) => address.isDefault).length;
}

describe('normaliseDefaultAddress', () => {
  it('leaves an empty book alone', () => {
    const addresses = book();
    normaliseDefaultAddress(addresses);
    expect(addresses).toHaveLength(0);
  });

  it('promotes the first address when nothing is flagged', () => {
    const addresses = book(false, false, false);
    normaliseDefaultAddress(addresses);

    expect(defaults(addresses)).toBe(1);
    expect(addresses[0]!.isDefault).toBe(true);
  });

  it('keeps a single flagged address wherever it sits', () => {
    const addresses = book(false, true, false);
    normaliseDefaultAddress(addresses);

    expect(defaults(addresses)).toBe(1);
    expect(addresses[1]!.isDefault).toBe(true);
  });

  it('resolves two defaults in favour of the last one', () => {
    // This is the shape the service produces when a caller sets `isDefault` on a
    // second address: two are briefly flagged and the invariant has to pick.
    const addresses = book(true, false, true);
    normaliseDefaultAddress(addresses);

    expect(defaults(addresses)).toBe(1);
    expect(addresses[2]!.isDefault).toBe(true);
  });

  it('resolves an all-flagged book to exactly one', () => {
    const addresses = book(true, true, true, true);
    normaliseDefaultAddress(addresses);

    expect(defaults(addresses)).toBe(1);
    expect(addresses[3]!.isDefault).toBe(true);
  });

  it('promotes a survivor after the default is deleted', () => {
    // What `deleteAddress` relies on: it splices the default out and saves, and the
    // book must not be left with addresses and no default.
    const addresses = book(true, false, false);
    addresses.splice(0, 1);

    normaliseDefaultAddress(addresses);

    expect(defaults(addresses)).toBe(1);
    expect(addresses[0]!.isDefault).toBe(true);
  });

  it('is idempotent', () => {
    const addresses = book(false, true, true);
    normaliseDefaultAddress(addresses);
    const first = addresses.map((address) => address.isDefault);

    normaliseDefaultAddress(addresses);
    expect(addresses.map((address) => address.isDefault)).toEqual(first);
  });
});
