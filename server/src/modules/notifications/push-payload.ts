import type { MulticastMessage } from 'firebase-admin/messaging';

/**
 * The FCM message shapes this product sends.
 *
 * Separated from the sender so the payload can be asserted without a Firebase app,
 * because the payload is where task 4 actually lives: **a ring must be a data message,
 * never a notification message.** A `notification` key makes FCM render a banner itself
 * and hand the app nothing to act on until the user taps it — which is precisely the v1
 * behaviour that made doctors miss calls. A data-only message wakes the app and lets it
 * put a full-screen incoming call on the lock screen.
 *
 * ⚠ **This is sufficient on Android and not on iOS.** Android delivers a high-priority
 * data message to a backgrounded or killed app and `ConnectionService` renders the call
 * UI. iOS throttles `content-available` background pushes, will not deliver them to a
 * force-quit app at all, and **CallKit cannot legally be presented from one** — Apple
 * requires a PushKit VoIP push, which is a direct APNs channel with a VoIP certificate
 * that FCM does not expose. The iOS half of the phase-6 manual check cannot pass with
 * FCM alone. Recorded in build/PROGRESS.md; the fix is an APNs VoIP sender beside this
 * one, not a change here.
 */

export const PUSH_TYPE = {
  CONSULTATION_RING: 'consultation_ring',
} as const;

export interface RingPayload {
  consultationId: string;
  patientName: string;
  /** Paise, integer (rule 5). Stringified for FCM, which carries strings only. */
  fee: number;
  expiresAt: Date;
}

/**
 * The incoming-call push.
 *
 * What it deliberately does **not** carry: symptoms. A ring is rendered on a lock
 * screen, and "Persistent acidity for three weeks" on a lock screen is a disclosure of
 * health data to whoever is standing nearby. The doctor sees the symptoms after they
 * accept, over an authenticated channel. Same reasoning as rule 8, applied to a
 * different output.
 */
export function ringMessage(tokens: string[], payload: RingPayload): MulticastMessage {
  const expiresAtSeconds = Math.floor(payload.expiresAt.getTime() / 1000);
  const ttlMs = Math.max(0, payload.expiresAt.getTime() - Date.now());

  return {
    tokens,

    // No `notification` key. See the note above — this is the whole point.
    data: {
      type: PUSH_TYPE.CONSULTATION_RING,
      consultationId: payload.consultationId,
      patientName: payload.patientName,
      fee: String(payload.fee),
      expiresAt: payload.expiresAt.toISOString(),
    },

    android: {
      // Wakes a dozing device. Normal priority is batched by Doze and a ring that
      // arrives four minutes late is worse than one that never arrives, because the
      // doctor calls back a patient who has given up.
      priority: 'high',
      // A ring is worthless after the consultation times out. Without a TTL, FCM
      // stores it for four weeks and delivers it when the handset next comes online.
      ttl: ttlMs,
      directBootOk: true,
    },

    apns: {
      headers: {
        'apns-priority': '10',
        'apns-push-type': 'background',
        'apns-expiration': String(expiresAtSeconds),
      },
      payload: {
        aps: {
          // Data-only. `content-available` is what lets the app run on receipt at all.
          contentAvailable: true,
        },
      },
    },
  };
}
