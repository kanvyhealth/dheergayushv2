# Phase 3 — Auth & users (the vertical slice)

**Goal:** one feature proven end to end across Firebase, the API, the generated clients,
web, and Flutter. Everything after this is repetition of a pattern that already works.

## Prerequisites
Phase 2 complete. **Firebase project created with phone auth enabled, service account JSON
in hand.** Stop and ask if you don't have it.

## Tasks

1. `users` collection per `docs/data-model.md`. Indexes on `firebaseUid`, `phone`, `email`
   (sparse).
2. `POST /v1/auth/session` — verify the Firebase ID token server-side, upsert the user,
   return `{ accessToken, refreshToken, user }`. Access token 15m, refresh 30d, rotating.
3. `POST /v1/auth/refresh`, `POST /v1/auth/logout` with refresh-token revocation.
4. `GET /v1/auth/me`.
5. Role guards for `patient` / `doctor` / `admin`. Doctor and admin sessions additionally
   require `verification.status === 'verified'`.
6. Redis OTP rate limiting: 5 attempts per phone per 15 minutes, returning a clear
   `RATE_LIMITED` code with a retry hint.
7. `consentedAt` captured at signup with visible DPDP consent copy. Not a pre-ticked box.
8. Profile endpoints: `GET/PATCH /v1/me/profile`.
9. Address book: `GET/POST/PATCH/DELETE /v1/me/addresses[/:id]`, with default-address
   handling that cannot leave zero or two defaults.
10. `POST /v1/me/device-tokens` for FCM registration.
11. Web: phone entry → OTP → profile screens, using **only** the generated client.
12. Auth middleware, protected route groups, and token refresh on 401 with a single retry.
13. R2 signed-upload endpoint (`POST /v1/uploads/sign`) with MIME and size allowlists —
   needed by later phases, easier to build now.
14. `pnpm seed` — 3 doctors, 1 admin, 1 patient, 30 products, 1 completed consultation.
    Every later phase depends on this having realistic data.

## Verification

```bash
pnpm seed && pnpm test --filter=api
```

Playwright `e2e/phase-03.spec.ts`, using Firebase auth emulator test numbers:
- sign in with a test phone + OTP, assert redirect to the profile page with the name shown
- reload the page and assert the session persists
- edit the profile, reload, assert the change persisted
- add two addresses, set the second as default, assert exactly one default exists
- request OTP six times, assert the sixth returns `RATE_LIMITED`
- call a protected endpoint with an expired token, assert automatic refresh and success
- call an admin endpoint as a patient, assert 403 with a stable error code
- sign out, assert the protected route redirects to login

Also assert manually: a phone number never appears in the API logs.

## Human checkpoint
**Stop after this phase and review the diff yourself.** Auth is the one thing that is
painful to fix after other features are built on top of it. Confirm token lifetimes,
guard placement, and that nothing writes to Mongo from the browser.

## Done when
Playwright phase-03 passes, the same login flow works from a minimal Flutter harness using
the generated Dart client, and log output contains no PII.
