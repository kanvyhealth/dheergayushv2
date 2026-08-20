import { describe, expect, it, beforeEach } from 'vitest';
import { Types } from 'mongoose';

import { AppException } from '../../common/errors';
import { UsersService } from './users.service';
import { normaliseDefaultAddress } from './user.schema';

/**
 * The address book, at the service level.
 *
 * `user.schema.spec.ts` proves the invariant itself; this proves the service's write
 * paths actually go through it. The fake model does what Mongo does — assigns an `_id`
 * on push and runs the pre-save hook on save — so an "exactly one default" assertion
 * here means the same thing it would against a real database.
 */

interface FakeAddress {
  _id: Types.ObjectId;
  label: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
}

function makeUser(): { doc: Record<string, unknown>; addresses: FakeAddress[] } {
  const addresses: FakeAddress[] = [];

  // Mongoose's DocumentArray assigns an `_id` to every pushed subdocument; the mapper
  // reads it, so a plain array would produce `undefined` ids and hide real bugs.
  const original = addresses.push.bind(addresses);
  addresses.push = (...items: Partial<FakeAddress>[]): number =>
    original(...items.map((item) => ({ _id: new Types.ObjectId(), ...item }) as FakeAddress));

  const doc = {
    _id: new Types.ObjectId(),
    _deleted: false,
    addresses,
    email: null as string | null,
    name: 'Asha',
    save: async (): Promise<void> => {
      normaliseDefaultAddress(addresses);
    },
  };

  return { doc, addresses };
}

function service(doc: unknown): UsersService {
  const users = { findById: async (): Promise<unknown> => doc };
  const deviceTokens = { updateOne: async (): Promise<void> => {}, deleteOne: async (): Promise<void> => {} };
  return new UsersService(users as never, deviceTokens as never);
}

const HOME = {
  label: 'Home',
  line1: '12 Temple Road',
  city: 'Kochi',
  state: 'Kerala',
  pincode: '682001',
};

const WORK = {
  label: 'Work',
  line1: '4 Marine Drive',
  city: 'Kochi',
  state: 'Kerala',
  pincode: '682031',
};

describe('UsersService — addresses', () => {
  let doc: Record<string, unknown>;
  let addresses: FakeAddress[];
  let users: UsersService;
  const userId = new Types.ObjectId();

  beforeEach(() => {
    ({ doc, addresses } = makeUser());
    users = service(doc);
  });

  const defaults = (): number => addresses.filter((address) => address.isDefault).length;

  it('makes the first address the default without being asked', () => {
    return users.addAddress(userId, HOME).then((created) => {
      expect(created.isDefault).toBe(true);
      expect(defaults()).toBe(1);
    });
  });

  it('does not promote a second address on its own', async () => {
    await users.addAddress(userId, HOME);
    const work = await users.addAddress(userId, WORK);

    expect(work.isDefault).toBe(false);
    expect(defaults()).toBe(1);
    expect(addresses[0]!.isDefault).toBe(true);
  });

  it('moves the default when a new address asks to be one', async () => {
    await users.addAddress(userId, HOME);
    await users.addAddress(userId, { ...WORK, isDefault: true });

    expect(defaults()).toBe(1);
    expect(addresses[1]!.isDefault).toBe(true);
  });

  it('moves the default on update — the phase-3 verification case', async () => {
    await users.addAddress(userId, HOME);
    const work = await users.addAddress(userId, WORK);

    await users.updateAddress(userId, work.id, { ...WORK, isDefault: true });

    expect(defaults()).toBe(1);
    expect(addresses[1]!.isDefault).toBe(true);
  });

  it('promotes a survivor when the default is deleted', async () => {
    const home = await users.addAddress(userId, HOME);
    await users.addAddress(userId, WORK);

    await users.deleteAddress(userId, home.id);

    expect(addresses).toHaveLength(1);
    expect(defaults()).toBe(1);
  });

  it('leaves no default behind when the last address goes', async () => {
    const home = await users.addAddress(userId, HOME);
    await users.deleteAddress(userId, home.id);

    expect(addresses).toHaveLength(0);
    expect(defaults()).toBe(0);
  });

  it('never leaves zero or two defaults across a long sequence of edits', async () => {
    const home = await users.addAddress(userId, HOME);
    const work = await users.addAddress(userId, WORK);
    const clinic = await users.addAddress(userId, { ...HOME, label: 'Clinic' });

    for (const step of [
      () => users.updateAddress(userId, work.id, { ...WORK, isDefault: true }),
      () => users.updateAddress(userId, clinic.id, { ...HOME, label: 'Clinic', isDefault: true }),
      () => users.deleteAddress(userId, clinic.id),
      () => users.updateAddress(userId, home.id, { ...HOME, isDefault: true }),
      () => users.deleteAddress(userId, home.id),
    ]) {
      await step();
      expect(defaults()).toBe(addresses.length === 0 ? 0 : 1);
    }
  });

  it('rejects an address id that is not in this user’s book', async () => {
    await users.addAddress(userId, HOME);

    await expect(
      users.updateAddress(userId, new Types.ObjectId().toString(), WORK),
    ).rejects.toBeInstanceOf(AppException);
    await expect(
      users.deleteAddress(userId, new Types.ObjectId().toString()),
    ).rejects.toBeInstanceOf(AppException);
  });

  it('treats a soft-deleted user as absent', async () => {
    doc['_deleted'] = true;
    await expect(users.addAddress(userId, HOME)).rejects.toBeInstanceOf(AppException);
  });
});
