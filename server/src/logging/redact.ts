/**
 * PII redaction for logs.
 *
 * Spec Section 8 and CLAUDE.md rule 8: phone numbers, addresses, symptoms, and
 * diagnoses are never logged, and redaction happens AT THE LOGGER, not at call sites.
 * Redacting at call sites means every future `logger.info({ user })` is a potential
 * breach and code review is the only defence.
 *
 * pino's built-in `redact.paths` only matches known paths, so an object logged at an
 * unanticipated shape slips through. We deep-walk instead — every log call, any depth.
 */

export const REDACTION_PLACEHOLDER = '[redacted]';

/**
 * Keys whose values never reach a log sink. Matched case-insensitively.
 *
 * The first block is mandated by CLAUDE.md rule 8. The rest are credentials and the
 * remaining DPDP-sensitive fields — cheap to add now, expensive to retrofit.
 */
export const REDACTED_KEYS: ReadonlySet<string> = new Set([
  // CLAUDE.md rule 8
  'phone',
  'address',
  'symptoms',
  'diagnosis',
  'authorization',

  // address book components — redacting `address` alone misses these
  'addresses',
  'line1',
  'line2',
  'pincode',

  // remaining clinical free text
  'chiefcomplaint',
  'findings',
  'prakriti',
  'dietadvice',

  /*
    Added by the phase-10 PII audit, from modules built after this list was written.

    Every one of these was reachable by a plausible `logger.info({ ... })` in phases
    6–9 and none was covered. `patientName` in particular travels on the ring payload,
    which is the object most likely to be logged while debugging a missed call.
  */
  'patientname',
  'notes',
  'instructions',
  'advice',
  'anupana',
  'email',
  'dateofbirth',
  // A registration token is a capability: whoever holds it can ring that handset.
  'devicetoken',
  'fcmtoken',
  // An airway bill identifies a parcel and, through the courier, an address.
  'awb',

  /*
    Practitioner payout details (phase 12).

    The only data on this platform that can be turned directly into money by whoever
    reads it. It is encrypted at rest, but a log line is written from the *decrypted*
    object — the admin reveal endpoint holds plaintext in memory by design, and one
    `logger.debug({ details })` while working on it would write a bank account to a
    sink nobody encrypts.

    `last4` is deliberately absent: it is the masked form, it is what the UI shows, and
    redacting it would make a payout support ticket unreadable for no gain.
  */
  'upiid',
  'accountnumber',
  'accountholdername',
  'ifsc',
  'bankname',
  'payoutdetails',

  // credentials and tokens
  'password',
  'cookie',
  'set-cookie',
  'token',
  'accesstoken',
  'refreshtoken',
  'firebaseidtoken',
  'otp',
  'jwt_secret',
  'jwt_refresh_secret',
  'razorpaysignature',
  'razorpay_key_secret',
  'razorpay_webhook_secret',
  'x-razorpay-signature',
]);

const MAX_DEPTH = 8;

function isPlainish(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !(value instanceof Date);
}

/**
 * Returns a redacted deep copy. Never mutates the caller's object — a logger that
 * corrupts the data it was handed is worse than one that leaks.
 */
export function redactDeep(value: unknown, depth = 0, seen = new WeakSet<object>()): unknown {
  if (!isPlainish(value)) return value;
  if (depth >= MAX_DEPTH) return '[depth-limit]';
  if (seen.has(value)) return '[circular]';
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => redactDeep(item, depth + 1, seen));
  }

  // Errors carry a message and stack worth keeping, but may also carry attached context.
  if (value instanceof Error) {
    return {
      type: value.name,
      message: value.message,
      stack: value.stack,
    };
  }

  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (REDACTED_KEYS.has(key.toLowerCase())) {
      out[key] = REDACTION_PLACEHOLDER;
    } else {
      out[key] = redactDeep(child, depth + 1, seen);
    }
  }
  return out;
}
