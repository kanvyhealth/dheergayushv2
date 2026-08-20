/**
 * @dheergayush/contracts — THE source of truth for the cross-platform contract.
 *
 * `openapi.yaml` is hand-authored and reviewed like code. Everything under
 * `src/generated/` is a build artifact of `pnpm generate:clients`, as are
 * `packages/client-ts` and `packages/client-dart` (CLAUDE.md rule 7). CI regenerates
 * and fails on a non-empty diff, so the spec cannot fall behind the clients.
 *
 * This entry point is dependency-free and safe to bundle for a browser. The Zod
 * schemas live behind `@dheergayush/contracts/schemas` instead — only the API
 * validates DTOs, and there is no reason to ship Zod to a phone.
 */

/** Models, enums and socket event names, generated from `openapi.yaml`. */
export * from './generated';

/** Shared constants and derived identifiers — roomId, agoraChannel, agoraUid. */
export * from './constants';

/** The literal values of `x-shared-constants`, for asserting against the spec. */
export { SHARED_CONSTANTS } from './generated/shared-constants';

export { sha256, sha256Hex } from './sha256';
