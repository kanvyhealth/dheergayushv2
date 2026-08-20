/* eslint-disable */
/**
 * GENERATED FILE — DO NOT EDIT.
 *
 * Produced by `pnpm generate:clients` from packages/contracts/openapi.yaml (x-shared-constants).
 * Edit the spec and regenerate. CI regenerates and fails if this file changes,
 * which is what stops the web app and the Flutter app drifting apart (spec 6.2).
 */

export const SHARED_CONSTANTS = {
  CONSULTATION_TIMEOUT_MS: 45000,
  PRESENCE_GRACE_MS: 45000,
  HEARTBEAT_INTERVAL_MS: 15000,
  FOLLOW_UP_PLAN_DAYS: 15,
  ROOM_ID_PREFIX: "room_cons_",
  AGORA_UID_MIN: 1,
  AGORA_UID_MAX: 2147483647,
  FOLLOW_UP_FREE_CALLS: 3,
  CONSULTATION_POLL_INTERVAL_MS: 3000,
  CALL_HEARTBEAT_INTERVAL_MS: 10000,
  CALL_GRACE_MS: 90000,
  AGORA_TOKEN_TTL_SECONDS: 3600,
} as const;
