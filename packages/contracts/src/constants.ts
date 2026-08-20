/**
 * Shared constants and derived identifiers.
 *
 * These are the values both clients must agree on exactly. They are exported to
 * TypeScript from here and emitted to Dart by `pnpm generate:clients`
 * (`packages/client-dart/lib/src/constants.dart`) — never re-implemented by hand in
 * either app (docs/api-contract.md, "Shared constants").
 *
 * The numeric values are read from `openapi.yaml` under `x-shared-constants` by the
 * generator, so the YAML, this file and the Dart port cannot drift apart silently:
 * `constants.spec.ts` asserts that the values here match the YAML.
 */
import { sha256 } from './sha256';

/**
 * How long a doctor has to accept before the timeout job fires (spec 6.1 step 1).
 * `accept` after this returns 409 ALREADY_TIMED_OUT.
 */
export const CONSULTATION_TIMEOUT_MS = 45_000;

/** A doctor whose last heartbeat is older than this is treated as offline. */
export const PRESENCE_GRACE_MS = 45_000;

/** How often a connected doctor emits `presence:heartbeat`. */
export const HEARTBEAT_INTERVAL_MS = 15_000;

/** Follow-up plan validity, counted from the source consultation's `endedAt`. */
export const FOLLOW_UP_PLAN_DAYS = 15;

/** Free calls granted by a follow-up plan. */
export const FOLLOW_UP_FREE_CALLS = 3;

/**
 * Socket-loss fallback poll interval for the patient's waiting screen (spec 6.1
 * step 6). Sockets make the screen fast; polling makes it correct.
 */
export const CONSULTATION_POLL_INTERVAL_MS = 3_000;

/**
 * How often a participant in a live call posts `/consultations/{id}/heartbeat`.
 *
 * Deliberately not the same constant as the doctor's presence heartbeat. Presence
 * answers "is this practitioner at their desk" and is cheap to get wrong for a few
 * seconds; this answers "is this call still happening", and both sides of it are
 * paying attention to a screen right now.
 */
export const CALL_HEARTBEAT_INTERVAL_MS = 10_000;

/**
 * How long **both** sides of an `in_call` consultation may be silent before it is
 * treated as stuck.
 *
 * Nine missed beats. A 20-second network drop must not end a consultation (spec 6.1)
 * — the patient has paid, the doctor has given up their slot, and a tunnel is not a
 * failure. The cost of being generous here is a stuck call sitting in `in_call` for
 * ninety seconds; the cost of being tight is ending a real consultation over a lift.
 */
export const CALL_GRACE_MS = 90_000;

/**
 * Agora RTC token lifetime.
 *
 * Longer than any consultation should run, so a token does not expire mid-call and
 * evict a participant; short enough that one captured from a log or a crash report is
 * not a standing invitation to the channel.
 */
export const AGORA_TOKEN_TTL_SECONDS = 3_600;

/** @see roomId */
export const ROOM_ID_PREFIX = 'room_cons_';

/** Agora rejects 0 — it means "assign me a UID" — so the usable range starts at 1. */
export const AGORA_UID_MIN = 1;

/** Agora UIDs are a 32-bit unsigned value, but Dart/Java ints are signed. */
export const AGORA_UID_MAX = 2_147_483_647;

/**
 * The Socket.io room and the Agora channel for a consultation.
 *
 * One function, two names, because they are the same string by design — a call is a
 * room and a room is a channel. If they ever diverge, the two participants land in
 * different places and each sees an empty call.
 */
export function roomId(consultationId: string): string {
  return `${ROOM_ID_PREFIX}${consultationId}`;
}

/** Identical to {@link roomId}. Kept as a separate name because call sites read better. */
export function agoraChannel(consultationId: string): string {
  return roomId(consultationId);
}

/**
 * Derives a stable Agora UID from a user id.
 *
 * SHA-256 the id, take the first 4 bytes as a big-endian uint32, and map it into
 * Agora's usable range 1..2^31-1.
 *
 * The mapping is a modulo, not a saturating clamp. `Math.min(value, 2**31-1)` would
 * satisfy a literal reading of "clamp to 1..2^31-1", but it would also collapse
 * roughly half of all users onto the single UID 2147483647 — and two participants
 * sharing a UID in one channel means Agora evicts one of them. A modulo keeps the
 * hash's distribution, which is the whole point of hashing the id.
 *
 * ⚠ The v1 Flutter implementation is the reference and has not been supplied yet
 * (build/RUNBOOK.md lists it as a phase 6 input). If it differs from this, change
 * this function, regenerate `uid-vectors.json`, and re-run both test suites —
 * a mismatch between the two languages is silent at runtime and looks exactly like
 * "the other person never joined".
 */
export function agoraUid(userId: string): number {
  const digest = sha256(new TextEncoder().encode(userId));

  const value =
    ((digest[0] as number) << 24) |
    ((digest[1] as number) << 16) |
    ((digest[2] as number) << 8) |
    (digest[3] as number);

  // `>>> 0` reinterprets the sign bit: JavaScript's `<<` produces a signed int32.
  const unsigned = value >>> 0;

  return (unsigned % AGORA_UID_MAX) + AGORA_UID_MIN;
}

/**
 * Room names used by the server for targeted emits.
 *
 * `SOCKET_NAMESPACE` and the event names themselves are generated from the spec —
 * see `generated/models.ts`. Note what is absent from `CLIENT_EVENTS` there: nothing
 * that mutates state. Accepting a consultation is a REST call; sockets are transport,
 * never truth (spec P3, CLAUDE.md rule 3).
 */
export const socketRooms = {
  user: (userId: string): string => `user:${userId}`,
  doctor: (doctorId: string): string => `doctor:${doctorId}`,
  consultation: (consultationId: string): string => `consultation:${consultationId}`,
} as const;
