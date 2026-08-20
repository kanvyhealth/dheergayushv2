# Phase 6 — Video & reliable ringing

**Goal:** the doctor always knows a patient is calling, and both sides land in the same
Agora room. Socket-only ringing is almost certainly why doctors miss calls in v1 — a
backgrounded Flutter app holds no socket.

## Prerequisites
Phase 5 complete and reviewed. **Agora App ID + certificate, FCM server key, and the v1
Flutter UID function to port.** Stop and ask if you don't have all three.

## Tasks

1. Agora RTC token service. `POST /v1/consultations/:id/join` returns
   `{ token, channel, uid, appId }`, rejecting unless status ∈ `{accepted, in_call}`.
2. **Port the v1 Flutter UID algorithm exactly** and validate against
   `uid-vectors.json` from phase 2. A mismatch means the two participants silently join
   different rooms and nobody sees anyone — the worst possible failure mode because it
   looks like a network problem.
3. Dual-channel ringing. On `ringing`, the server fans out **in parallel**:
   - `consultation:ring` over Socket.io to every connected doctor socket
   - a **high-priority FCM data message** to every registered doctor device token
4. The FCM payload must be a data message, not a notification — Flutter renders it via
   CallKit (iOS) / ConnectionService (Android) as a full-screen incoming call, not a banner.
5. Accept remains `POST /v1/consultations/:id/accept`. **The socket event is only a hint
   that a ring happened.** The DB transition is the accept.
6. Server→client events: `consultation:accepted`, `rejected`, `timeout`, `cancelled`,
   `participant_joined`, `participant_left`, `completed`.
7. Patient waiting screen polls `GET /v1/consultations/:id` every 3s as a socket-loss
   fallback. Every screen in this phase must work correctly with all sockets dropped.
8. Video UI (`client`): mic and camera toggle, swap self/main view, autoplay unblock for
   browser audio policy, connection quality indicator, elapsed timer.
9. `POST /v1/consultations/:id/heartbeat` during the call; updates participant timestamps.
10. Disconnect grace window with rejoin — a 20s network drop must not end the consultation.
11. End-call flow: `complete` with a confirmation step, then the post-call summary.
12. `POST /v1/doctors/me/end-active-calls` to force-end stuck calls when going offline.
13. `POST /v1/consultations/:id/report-failure` with reasons `token_error`, `join_failed`,
    `no_peer`, moving to `failed` and queueing refund evaluation.
14. Doctor-side incoming call UX: ringtone, browser notification, and the spoken alert
    from v1 ("A patient is waiting for you on Dheergayush").
15. Failure copy points to support@dheergayush.net / +91 7842736777.

## Verification

```bash
pnpm test --filter=api   # UID vectors must match in both TS and Dart
```

Playwright `e2e/phase-06.spec.ts`, using two browser contexts:
- patient books and pays; assert the doctor context receives `consultation:ring` under 2s
- doctor accepts; assert **both** contexts compute the same channel name and the same UID
- assert both join and each sees a remote stream
- toggle mic and camera; assert the peer observes the change
- **drop the patient's socket entirely, then assert the waiting screen still advances via
  polling** — sockets make it fast, not correct
- simulate a 20s network drop mid-call; assert rejoin without the consultation ending
- force a token error; assert `failed` status and exactly one refund
- doctor goes offline with an active call; assert end-active-calls cleans it up

Manual, and non-negotiable: **ring a real Flutter build with the app fully backgrounded and
the screen locked.** Assert the full-screen call UI appears. Playwright cannot test this and
it is the single most important behaviour in the phase.

## Human checkpoint
**Stop and review.** Confirm the backgrounded-app ring works on a real device on both iOS
and Android before continuing. If it doesn't, no later phase matters.

## Done when
UID derivation matches across languages, both parties reliably land in the same room, the
waiting screen survives total socket loss, and a locked backgrounded phone rings.
