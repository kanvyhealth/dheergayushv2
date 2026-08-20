import type { Channel } from './notification.schema';

/**
 * What the platform can tell somebody, and how.
 *
 * **The catalogue is data, not a switch statement.** Adding a v2 message type —
 * a medicine reminder, a health tip — is a new entry here plus a template, and no new
 * infrastructure. That is the phase's stated goal and the reason the channel
 * abstraction comes before any of the messages.
 */

export const NOTIFICATION_TYPES = [
  'consultation_ring',
  'consultation_accepted',
  'appointment_reminder',
  'prescription_issued',
  'order_confirmed',
  'order_shipped',
  'order_out_for_delivery',
  'order_delivered',
  'refund_processed',
  'medicine_reminder',
  'doctor_registration_pending',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface NotificationDefinition {
  /**
   * **Transactional messages cannot be switched off** (task 4).
   *
   * The test is not "is it important" but "does the patient need it to complete or
   * understand something they already agreed to". A refund they are owed, a ring they
   * are paying for, a parcel arriving at their door — silencing any of those turns a
   * preference into a support ticket. A health tip is the other kind, and there are
   * none of those yet.
   */
  transactional: boolean;

  /** Where it goes when the patient has expressed no preference. */
  defaultChannels: Channel[];
}

/**
 * SMS is deliberately scarce (task 14).
 *
 * It is metered, it is the one channel with a per-message cost, and under Indian DLT
 * rules every template must be pre-registered — an unregistered message is dropped
 * silently by the carrier, which is worse than not sending it. Two types have it: the
 * order confirmation, and the one that asks somebody to be at home.
 */
export const NOTIFICATION_CATALOGUE: Record<NotificationType, NotificationDefinition> = {
  // The consultation ring already has its own high-priority push path (phase 6). The
  // in-app row exists so the notification centre can show it afterwards.
  consultation_ring: { transactional: true, defaultChannels: ['inapp', 'push'] },
  consultation_accepted: { transactional: true, defaultChannels: ['inapp', 'push'] },

  appointment_reminder: { transactional: true, defaultChannels: ['inapp', 'push'] },

  prescription_issued: { transactional: true, defaultChannels: ['inapp', 'push', 'email'] },

  order_confirmed: { transactional: true, defaultChannels: ['inapp', 'push', 'email', 'sms'] },
  order_shipped: { transactional: true, defaultChannels: ['inapp', 'push'] },
  order_out_for_delivery: { transactional: true, defaultChannels: ['inapp', 'push', 'sms'] },
  order_delivered: { transactional: true, defaultChannels: ['inapp', 'push'] },

  refund_processed: { transactional: true, defaultChannels: ['inapp', 'push', 'email'] },

  /*
    The first `transactional: false` type on the platform, and the reason the flag exists.

    A patient must be able to silence their own alarm clock without opening a support
    ticket — four doses a day is a hundred and twenty pushes a month from one reminder.
    `inapp` is never dropped by the preference filter, so silencing it removes the buzz
    and keeps the record: the dose is still in the notification centre and still on the
    "due today" screen.

    No SMS and no email. SMS is metered and needs a pre-registered DLT template, and a
    daily email is a mailing list nobody asked to join.
  */
  medicine_reminder: { transactional: false, defaultChannels: ['inapp', 'push'] },
  doctor_registration_pending: { transactional: true, defaultChannels: ['inapp', 'push'] },
};

/**
 * Renders the title and body.
 *
 * **Ids and names only — never an address, a phone number, or a symptom.** These
 * strings reach a lock screen, an SMS gateway and an email relay, and none of them is
 * a private place. Rule 8's reasoning applied to a different set of outputs, and
 * `e2e/phase-09.spec.ts` asserts it against a real notification.
 *
 * Rendered at **send** time and stored, rather than rendered at read time from `data`.
 * A notification is a record of what somebody was told; re-rendering it later against
 * today's templates would quietly rewrite history the way an un-snapshotted
 * prescription would.
 */
export function renderNotification(
  type: NotificationType,
  data: Record<string, unknown>,
): { title: string; body: string } {
  const orderNumber = String(data['orderNumber'] ?? '');
  const doctorName = String(data['doctorName'] ?? 'your practitioner');

  switch (type) {
    case 'consultation_ring':
      return {
        title: 'A patient is calling',
        body: 'A patient is waiting for you on Dheergayush.',
      };

    case 'consultation_accepted':
      return {
        title: 'Your consultation is starting',
        body: `${doctorName} has accepted your consultation.`,
      };

    case 'appointment_reminder':
      return {
        title: 'Consultation reminder',
        body:
          data['window'] === '1h'
            ? `Your consultation with ${doctorName} is in about an hour.`
            : `Your consultation with ${doctorName} is tomorrow.`,
      };

    case 'prescription_issued':
      return {
        title: 'Your prescription is ready',
        body: `${doctorName} has issued your prescription. You can open it in your records.`,
      };

    case 'order_confirmed':
      return {
        title: 'Order confirmed',
        body: `We have your order ${orderNumber} and are preparing it.`,
      };

    case 'order_shipped':
      return {
        title: 'Order on its way',
        body: `Order ${orderNumber} has been dispatched.`,
      };

    case 'order_out_for_delivery':
      // The one that asks somebody to be somewhere, which is why it earns an SMS.
      return {
        title: 'Arriving today',
        body: `Order ${orderNumber} is out for delivery.`,
      };

    case 'order_delivered':
      return {
        title: 'Order delivered',
        body: `Order ${orderNumber} has been delivered.`,
      };

    case 'refund_processed':
      return {
        title: 'Refund on its way',
        body:
          typeof data['amount'] === 'number'
            ? `A refund of ₹${Math.round((data['amount'] as number) / 100)} is on its way back to you.`
            : 'Your refund is on its way back to you.',
      };

    /*
      The medicine name is in the body, deliberately.

      It is worth being clear-eyed about what that means: a name on a lock screen is a
      diagnosis by another route — "Arogyavardhini" implies a liver condition to anybody
      who recognises it. The alternative, a generic "time for your 09:00 dose", is
      useless to the patient on four medicines who is the person this feature exists for,
      and that patient is the majority of its users.

      The exposure is bounded by the catalogue above rather than by this string: this type
      goes to `inapp` and `push` only, so the name never reaches an SMS gateway or an
      email relay. It does land in the stored notification row, which is why
      docs/data-retention.md names it.
    */
    case 'medicine_reminder': {
      const medicineName = String(data['medicineName'] ?? 'medicine');
      return {
        title: 'Medicine reminder',
        body: `Time for your ${medicineName}.`,
      };
    }

    case 'doctor_registration_pending':
      return {
        title: 'New practitioner to verify',
        body: `${doctorName} has applied. Review their AYUSH registration.`,
      };
  }
}
