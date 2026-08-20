# Phase 2 — Contracts & design tokens

**Goal:** the OpenAPI spec becomes the source of truth, and both clients are generated
from it. Do this before any feature code — once controllers exist, hand-written API calls
creep in and the single-contract rule is dead.

## Prerequisites
Phase 1 complete and verified.

## Tasks

1. `packages/contracts/openapi.yaml` — author the full surface from `docs/api-contract.md`.
   Paths may return `501 Not Implemented` for now; the *shapes* are what matter.
2. Shared enums as OpenAPI components, generated into both languages, never hand-typed:
   `ConsultationStatus`, `OrderStatus`, `PaymentStatus`, `UserRole`, `ProductCategory`.
3. Shared constants module exporting to TS and Dart:
   ```
   roomId(id) → `room_cons_${id}`
   agoraChannel(id) → same
   agoraUid(userId) → SHA-256 → first 4 bytes → uint32 → clamp 1..2^31-1
   CONSULTATION_TIMEOUT_MS=45000  PRESENCE_GRACE_MS=45000
   HEARTBEAT_INTERVAL_MS=15000    FOLLOW_UP_PLAN_DAYS=15
   ```
4. `uid-vectors.json` — 20 userId→uid pairs. Both the TS and Dart test suites read this
   same file, so a divergence in either language fails CI.
5. Zod schemas derived from the OpenAPI components, used for NestJS DTO validation. One
   definition, not two.
6. `pnpm generate:clients` → `packages/client-ts` and `packages/client-dart`.
7. CI step: regenerate clients and **fail if `git diff` is non-empty**. This is the
   mechanism that prevents web/app drift. Without it the rest is decoration.
8. `packages/tokens` — `tokens.json` as the source, building to CSS custom properties for
   web and a Dart `ThemeData` extension. Palette from spec Section 7: saffron `#F26727`,
   saffron-deep `#C4491A`, tulsi `#1F6B45`, copper `#8C4A26`, manuscript `#FBF6EC`,
   ink `#1F1A16`, clay `#E5D9C7`, alert `#B3261E`. Generate 50–900 scales.
9. Type: Fraunces (display, never below 20px) + Inter (body and all UI chrome). Wire Noto
   Serif Devanagari and Noto Sans Malayalam now even though v1 is English-only.
10. `next-intl` configured with English messages. Every user-facing string goes in message
    files from this phase on — no literals in components.
11. `packages/ui` primitives on the tokens: Button, Input, Select, Card, Badge, Dialog,
    Toast, Table, Spinner. WCAG AA contrast, visible focus rings, 44px touch targets.

## Verification

```bash
pnpm generate:clients && git diff --exit-code   # must be clean
pnpm test --filter=contracts                     # uid vectors, TS side
pnpm typecheck
```

Playwright `e2e/phase-02.spec.ts`:
- renders a component gallery route and asserts computed `--dg-saffron` is `#F26727`
- asserts Fraunces and Inter actually load (no fallback metrics)
- runs an axe accessibility scan on the gallery with zero violations
- tabs through the gallery and asserts focus is visible on every interactive element

Dart side: run the generated package's test suite against `uid-vectors.json` and confirm
it matches the TS output exactly.

## Human checkpoint
None, but **look at the component gallery yourself** before continuing. Every screen in
the product inherits from these primitives, so a bad decision here is expensive to undo.

## Done when
Clients generate reproducibly, CI fails on stale clients, UID vectors match across both
languages, and the gallery passes axe with zero violations.
