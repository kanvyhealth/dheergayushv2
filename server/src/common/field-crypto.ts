import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

/**
 * Authenticated field-level encryption for the few values that are worth money to
 * whoever reads a database dump.
 *
 * Only `doctorPayoutDetails` uses this today. It is deliberately not a general-purpose
 * "encrypt anything" helper: a field behind this cipher cannot be queried, indexed,
 * sorted or partially matched, so reaching for it where it is not needed makes data
 * harder to work with for no gain. Health data is protected by authorisation and short
 * signed URLs, which is the right control for something that has to be read constantly.
 * A bank account is read by one admin, twice a year.
 *
 * **AES-256-GCM**, so a tampered ciphertext fails to open rather than decrypting to
 * rubbish that gets pasted into a bank transfer form.
 *
 * ## The sealed format
 *
 * ```
 * v1.<iv base64url>.<tag base64url>.<ciphertext base64url>
 * ```
 *
 * Versioned so a key rotation or an algorithm change can be told apart from a corrupt
 * value. Base64url rather than base64 because these strings travel through JSON, logs
 * and occasionally a URL, and `+/=` survive none of those reliably.
 *
 * ## Why there is an AAD
 *
 * Every seal is bound to a context string — `doctorPayoutDetails:{doctorId}:{field}`.
 * Without it, a ciphertext is portable: somebody with write access to the database
 * could copy one practitioner's encrypted account number into another's row, and the
 * value would decrypt perfectly. The transfer would then go to the wrong person, with
 * every audit row saying it went to the right one. Binding the context makes that
 * substitution fail to open, which is the difference between confidentiality and
 * integrity — and it is integrity that matters when the plaintext is a destination for
 * money.
 */

const VERSION = 'v1';
const ALGORITHM = 'aes-256-gcm';

/** 96 bits. The size GCM is specified for; anything else forces an extra hash step. */
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BYTES = 32;

export class FieldCryptoError extends Error {}

export class FieldCipher {
  private constructor(private readonly key: Buffer) {}

  /** From the configured 64-hex-character key. */
  static fromHex(hex: string): FieldCipher {
    if (!/^[0-9a-f]{64}$/.test(hex)) {
      throw new FieldCryptoError(
        'A payout encryption key must be 64 lowercase hex characters (32 bytes).',
      );
    }
    return new FieldCipher(Buffer.from(hex, 'hex'));
  }

  /**
   * The development fallback, derived from another secret.
   *
   * Mirrors what the Agora token builder does without a real certificate: the whole
   * code path stays exercisable on a laptop and in CI with nothing to distribute, and
   * `env.schema.ts` refuses to boot production without a real key. The domain string
   * makes this key distinct from any other use of `JWT_SECRET`, so the two cannot
   * collide even in development.
   */
  static derivedFrom(secret: string): FieldCipher {
    const key = createHash('sha256')
      .update(`dheergayush:payout-field-encryption:${secret}`)
      .digest();

    return new FieldCipher(key);
  }

  /**
   * Encrypts one field value, bound to `context`.
   *
   * `null` and the empty string seal to `null` rather than to a ciphertext: an absent
   * UPI id is absent, and sealing "" would produce a value that looks like data in
   * every listing and decrypts to nothing.
   */
  seal(plaintext: string | null | undefined, context: string): string | null {
    if (plaintext === null || plaintext === undefined || plaintext === '') return null;

    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    cipher.setAAD(Buffer.from(context, 'utf8'));

    const ciphertext = Buffer.concat([
      cipher.update(Buffer.from(plaintext, 'utf8')),
      cipher.final(),
    ]);

    return [
      VERSION,
      iv.toString('base64url'),
      cipher.getAuthTag().toString('base64url'),
      ciphertext.toString('base64url'),
    ].join('.');
  }

  /**
   * Decrypts one field value.
   *
   * Throws on any failure — wrong key, wrong context, truncated value, altered byte.
   * There is no "return what we could recover": a partially recovered bank account is
   * a wrong bank account, and a caller that receives one has no way to tell.
   */
  open(sealed: string | null | undefined, context: string): string | null {
    if (sealed === null || sealed === undefined || sealed === '') return null;

    const parts = sealed.split('.');
    if (parts.length !== 4 || parts[0] !== VERSION) {
      throw new FieldCryptoError('That value is not a sealed field this version can open.');
    }

    const [, ivPart, tagPart, ciphertextPart] = parts as [string, string, string, string];

    const iv = Buffer.from(ivPart, 'base64url');
    const tag = Buffer.from(tagPart, 'base64url');

    if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) {
      throw new FieldCryptoError('That sealed field is malformed.');
    }

    try {
      const decipher = createDecipheriv(ALGORITHM, this.key, iv);
      decipher.setAAD(Buffer.from(context, 'utf8'));
      decipher.setAuthTag(tag);

      return Buffer.concat([
        decipher.update(Buffer.from(ciphertextPart, 'base64url')),
        decipher.final(),
      ]).toString('utf8');
    } catch {
      // The message says nothing about which check failed. A caller cannot act on the
      // difference between a wrong key and a wrong context, and an attacker probing
      // the endpoint could.
      throw new FieldCryptoError('That sealed field could not be opened.');
    }
  }

  /**
   * Is this the key a value was sealed with?
   *
   * For a startup self-check after a key rotation, so a deployment that can no longer
   * read its own payout details is discovered by an operator running a check rather
   * than by a practitioner not being paid.
   */
  canOpen(sealed: string, context: string): boolean {
    try {
      this.open(sealed, context);
      return true;
    } catch {
      return false;
    }
  }

  /** Constant-time key comparison, for tests and rotation tooling. */
  hasSameKeyAs(other: FieldCipher): boolean {
    return (
      this.key.length === other.key.length && timingSafeEqual(this.key, other.key)
    );
  }

  static get keyBytes(): number {
    return KEY_BYTES;
  }
}

/**
 * The context string a sealed field is bound to.
 *
 * One function so the seal side and the open side cannot disagree — they are the same
 * call, and a typo in either would otherwise surface as "could not be opened" long
 * after the value was written.
 */
export function payoutFieldContext(doctorId: string, field: string): string {
  return `doctorPayoutDetails:${doctorId}:${field}`;
}

/**
 * The last four characters of an account number or UPI id, for display.
 *
 * Kept in plaintext beside the sealed value so an admin list can show "•••• 4471"
 * without decrypting a whole page of rows — and so the audited reveal stays a
 * deliberate act rather than something every listing does by accident.
 */
export function last4Of(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length < 4) return null;
  return trimmed.slice(-4);
}
