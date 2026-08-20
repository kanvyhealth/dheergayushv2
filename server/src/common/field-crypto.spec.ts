import { describe, expect, it } from 'vitest';

import {
  FieldCipher,
  FieldCryptoError,
  last4Of,
  payoutFieldContext,
} from './field-crypto';

/**
 * The cipher protecting practitioner payout details.
 *
 * Two properties carry the weight here, and only one of them is confidentiality. The
 * other is that a ciphertext cannot be **moved** — between doctors, or between fields
 * on the same doctor — because the plaintext is a destination for money and a
 * substituted value decrypts perfectly if nothing binds it to its row.
 */

const KEY_A = 'a'.repeat(64);
const KEY_B = 'b'.repeat(64);

const DOCTOR = '507f1f77bcf86cd799439011';
const OTHER_DOCTOR = '507f1f77bcf86cd799439012';

const context = (doctorId = DOCTOR, field = 'accountNumber'): string =>
  payoutFieldContext(doctorId, field);

describe('FieldCipher — round trip', () => {
  it('opens what it sealed', () => {
    const cipher = FieldCipher.fromHex(KEY_A);
    const sealed = cipher.seal('50100412345678', context());

    expect(sealed).not.toBeNull();
    expect(cipher.open(sealed, context())).toBe('50100412345678');
  });

  it('never emits the plaintext inside the sealed value', () => {
    const cipher = FieldCipher.fromHex(KEY_A);
    const sealed = cipher.seal('vaidya@okhdfcbank', context(DOCTOR, 'upiId'));

    expect(sealed).not.toContain('vaidya');
    expect(sealed).not.toContain('okhdfcbank');
  });

  it('produces a different ciphertext every time for the same input', () => {
    // A deterministic ciphertext leaks equality: two doctors sharing a UPI id would be
    // visible in the collection without decrypting anything.
    const cipher = FieldCipher.fromHex(KEY_A);

    const first = cipher.seal('same-value', context());
    const second = cipher.seal('same-value', context());

    expect(first).not.toBe(second);
    expect(cipher.open(first, context())).toBe(cipher.open(second, context()));
  });

  it('carries the version prefix', () => {
    const sealed = FieldCipher.fromHex(KEY_A).seal('x', context());
    expect(sealed?.startsWith('v1.')).toBe(true);
  });

  it('round-trips unicode and long values', () => {
    const cipher = FieldCipher.fromHex(KEY_A);
    const value = `Ānanda Vaidya ${'9'.repeat(200)}`;

    expect(cipher.open(cipher.seal(value, context()), context())).toBe(value);
  });
});

describe('FieldCipher — absence stays absence', () => {
  const cipher = FieldCipher.fromHex(KEY_A);

  it.each([null, undefined, ''])('seals %p to null rather than to a ciphertext', (value) => {
    // An absent UPI id is absent. Sealing "" would produce something that looks like
    // data in every listing and decrypts to nothing.
    expect(cipher.seal(value, context())).toBeNull();
  });

  it.each([null, undefined, ''])('opens %p to null', (value) => {
    expect(cipher.open(value, context())).toBeNull();
  });
});

describe('FieldCipher — the ciphertext cannot be moved', () => {
  const cipher = FieldCipher.fromHex(KEY_A);

  it('refuses a value sealed for a different doctor', () => {
    // The substitution attack: copy doctor A's encrypted account number into doctor
    // B's row. Without the bound context it would decrypt perfectly and the transfer
    // would go to the wrong person, with every audit row saying otherwise.
    const sealed = cipher.seal('50100412345678', context(DOCTOR));

    expect(() => cipher.open(sealed, context(OTHER_DOCTOR))).toThrow(FieldCryptoError);
  });

  it('refuses a value sealed for a different field', () => {
    const sealed = cipher.seal('50100412345678', context(DOCTOR, 'accountNumber'));

    expect(() => cipher.open(sealed, context(DOCTOR, 'ifsc'))).toThrow(FieldCryptoError);
  });

  it('refuses a value sealed with a different key', () => {
    const sealed = FieldCipher.fromHex(KEY_B).seal('50100412345678', context());

    expect(() => cipher.open(sealed, context())).toThrow(FieldCryptoError);
  });
});

describe('FieldCipher — tampering fails to open', () => {
  const cipher = FieldCipher.fromHex(KEY_A);

  it('rejects an altered ciphertext', () => {
    const sealed = cipher.seal('50100412345678', context()) as string;
    const parts = sealed.split('.');
    const body = Buffer.from(parts[3] as string, 'base64url');
    body[0] = (body[0] as number) ^ 0xff;

    const tampered = [parts[0], parts[1], parts[2], body.toString('base64url')].join('.');

    expect(() => cipher.open(tampered, context())).toThrow(FieldCryptoError);
  });

  it('rejects an altered auth tag', () => {
    const sealed = cipher.seal('50100412345678', context()) as string;
    const parts = sealed.split('.');
    const tag = Buffer.from(parts[2] as string, 'base64url');
    tag[0] = (tag[0] as number) ^ 0xff;

    const tampered = [parts[0], parts[1], tag.toString('base64url'), parts[3]].join('.');

    expect(() => cipher.open(tampered, context())).toThrow(FieldCryptoError);
  });

  it.each([
    ['no version', 'aaa.bbb.ccc'],
    ['unknown version', 'v9.aaa.bbb.ccc'],
    ['not sealed at all', '50100412345678'],
    ['short iv', 'v1.AAAA.AAAAAAAAAAAAAAAAAAAAAA.AAAA'],
  ])('rejects a malformed value (%s)', (_label, value) => {
    expect(() => cipher.open(value, context())).toThrow(FieldCryptoError);
  });

  it('says nothing about which check failed', () => {
    // A caller cannot act on the difference between a wrong key and a wrong context,
    // and an attacker probing the endpoint could.
    const wrongKey = FieldCipher.fromHex(KEY_B).seal('x', context()) as string;
    const wrongContext = cipher.seal('x', context(OTHER_DOCTOR)) as string;

    const messages = [wrongKey, wrongContext].map((value) => {
      try {
        cipher.open(value, context());
        return 'opened';
      } catch (error) {
        return (error as Error).message;
      }
    });

    expect(messages[0]).toBe(messages[1]);
  });
});

describe('FieldCipher — key handling', () => {
  it('refuses a key that is not 32 bytes of hex', () => {
    for (const bad of ['', 'abc', 'A'.repeat(64), '0'.repeat(63), '0'.repeat(66)]) {
      expect(() => FieldCipher.fromHex(bad)).toThrow(FieldCryptoError);
    }
  });

  it('derives a stable development key from a secret', () => {
    const first = FieldCipher.derivedFrom('a-development-jwt-secret-value-32ch');
    const second = FieldCipher.derivedFrom('a-development-jwt-secret-value-32ch');

    expect(first.hasSameKeyAs(second)).toBe(true);
    expect(second.open(first.seal('42', context()), context())).toBe('42');
  });

  it('derives a different key from a different secret', () => {
    const first = FieldCipher.derivedFrom('secret-one');
    const second = FieldCipher.derivedFrom('secret-two');

    expect(first.hasSameKeyAs(second)).toBe(false);
    expect(() => second.open(first.seal('42', context()), context())).toThrow(FieldCryptoError);
  });

  it('canOpen reports without throwing', () => {
    const cipher = FieldCipher.fromHex(KEY_A);
    const sealed = cipher.seal('42', context()) as string;

    expect(cipher.canOpen(sealed, context())).toBe(true);
    expect(cipher.canOpen(sealed, context(OTHER_DOCTOR))).toBe(false);
  });
});

describe('last4Of', () => {
  it.each([
    ['50100412345678', '5678'],
    ['vaidya@okhdfcbank', 'bank'],
    ['1234', '1234'],
  ])('%s displays as %s', (value, expected) => {
    expect(last4Of(value)).toBe(expected);
  });

  it('returns null for something too short to mask meaningfully', () => {
    expect(last4Of('12')).toBeNull();
    expect(last4Of('')).toBeNull();
  });
});

describe('payoutFieldContext', () => {
  it('is one function, so seal and open cannot disagree', () => {
    expect(payoutFieldContext(DOCTOR, 'upiId')).toBe(
      `doctorPayoutDetails:${DOCTOR}:upiId`,
    );
    expect(payoutFieldContext(DOCTOR, 'upiId')).not.toBe(
      payoutFieldContext(OTHER_DOCTOR, 'upiId'),
    );
  });
});
