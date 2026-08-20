import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import type { Types } from 'mongoose';

import type { Env } from '../../config/env.schema';
import { PushService } from './push.service';
import type { Channel } from './notification.schema';
import type { NotificationType } from './notification-types';

export interface OutgoingMessage {
  userId: Types.ObjectId;
  type: NotificationType;
  title: string;
  body: string;
  data: Record<string, unknown>;
  /** Resolved from the user record by the caller, so a channel does no lookups. */
  recipient: { phone: string; email: string | null; name: string };
}

/**
 * One transport.
 *
 * **Every implementation resolves.** A channel that throws would take down the thing
 * that triggered it — an order confirmation email failing must not roll back a
 * confirmed order — so failures are logged and reported, never raised. `NotifyResult`
 * is what the caller records.
 */
export interface NotificationChannel {
  readonly name: Channel;
  /** True when this transport can actually reach anybody in this environment. */
  readonly available: boolean;
  send(message: OutgoingMessage): Promise<{ sent: boolean; reason?: string }>;
}

/**
 * The in-app channel.
 *
 * A no-op transport, and deliberately so: the `notifications` row **is** the in-app
 * notification, and it is written by `NotificationsService` before any channel runs.
 * This exists so `inapp` is a first-class member of the same list as the others rather
 * than a special case in the dispatch loop — which is what keeps the loop three lines
 * long.
 */
@Injectable()
export class InAppChannel implements NotificationChannel {
  readonly name = 'inapp' as const;
  readonly available = true;

  async send(): Promise<{ sent: boolean }> {
    return { sent: true };
  }
}

/** FCM, via the phase-6 push service. Records its own delivery log. */
@Injectable()
export class PushChannel implements NotificationChannel {
  readonly name = 'push' as const;

  constructor(private readonly push: PushService) {}

  get available(): boolean {
    return this.push.enabled;
  }

  async send(message: OutgoingMessage): Promise<{ sent: boolean; reason?: string }> {
    const outcome = await this.push.notify(message.userId, {
      type: message.type,
      title: message.title,
      body: message.body,
      data: message.data,
    });

    return outcome.outcome === 'sent'
      ? { sent: true }
      : { sent: false, reason: outcome.outcome };
  }
}

/**
 * SMS.
 *
 * **Unimplemented on purpose, and loud about it.** Indian DLT rules require every
 * template to be pre-registered against a sender ID, and an unregistered message is
 * dropped *silently* by the carrier — so a plausible-looking implementation against an
 * unregistered template would look like it worked and reach nobody. That is worse than
 * no implementation, because nothing would ever surface it.
 *
 * The interface is here and the two SMS-worthy types are chosen. What is missing is a
 * provider, a sender ID and registered templates — phase 9's human checkpoint.
 */
@Injectable()
export class SmsChannel implements NotificationChannel {
  readonly name = 'sms' as const;
  readonly available = false;

  constructor(private readonly logger: PinoLogger) {
    this.logger.setContext(SmsChannel.name);
  }

  async send(message: OutgoingMessage): Promise<{ sent: boolean; reason: string }> {
    // The phone is never logged (rule 8) — the type and the user id are enough to
    // reconstruct what would have gone out.
    this.logger.debug(
      { type: message.type, userId: message.userId.toString() },
      'SMS not configured — no message sent',
    );

    return { sent: false, reason: 'not_configured' };
  }
}

/**
 * Email.
 *
 * Same shape as SMS: the interface and the templates exist, the transport does not.
 * There is no SMTP or provider credential, and inventing one that silently drops mail
 * would be the same mistake in a different channel.
 *
 * `renderEmail` is real, though, so the templates are reviewable and testable now
 * rather than being written the day the credentials arrive.
 */
@Injectable()
export class EmailChannel implements NotificationChannel {
  readonly name = 'email' as const;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(EmailChannel.name);
  }

  get available(): boolean {
    return Boolean(this.config.get('SMTP_URL', { infer: true }));
  }

  async send(message: OutgoingMessage): Promise<{ sent: boolean; reason: string }> {
    if (!message.recipient.email) {
      // Normal: email is optional on a profile, and phone is the identity here.
      return { sent: false, reason: 'no_address' };
    }

    this.logger.debug(
      { type: message.type, userId: message.userId.toString() },
      'email transport not configured — no message sent',
    );

    return { sent: false, reason: 'not_configured' };
  }
}

/**
 * The email body, in both parts.
 *
 * **A plain-text alternative for every template** (task 13). Not a nicety: a
 * pharmacy's order confirmation reaching a client that renders no HTML as a blank
 * message is a support call, and some corporate filters score HTML-only mail as spam.
 *
 * Kept deliberately plain. The tokens give it the brand's colours where HTML is
 * rendered at all, and nothing here depends on CSS that an email client may drop.
 */
export function renderEmail(
  message: Pick<OutgoingMessage, 'title' | 'body' | 'recipient'>,
  support: { email: string; phone: string },
): { subject: string; text: string; html: string } {
  const text = [
    `Hello ${message.recipient.name},`,
    '',
    message.body,
    '',
    `Questions: ${support.email} or ${support.phone}`,
    '',
    'Dheergayush',
    'DHEERGAYUSH INDIA PRIVATE LIMITED',
  ].join('\n');

  const html = [
    '<div style="font-family:Georgia,serif;color:#1f1a16;max-width:34rem">',
    `<h1 style="font-size:20px;margin:0 0 12px">${escapeHtml(message.title)}</h1>`,
    `<p style="margin:0 0 8px">Hello ${escapeHtml(message.recipient.name)},</p>`,
    `<p style="margin:0 0 16px">${escapeHtml(message.body)}</p>`,
    '<hr style="border:none;border-top:2px solid #8c4a26;margin:16px 0">',
    `<p style="font-size:13px;color:#3d3d3d;margin:0">Questions: ${escapeHtml(support.email)} · ${escapeHtml(support.phone)}</p>`,
    '<p style="font-size:12px;color:#3d3d3d;margin:8px 0 0">DHEERGAYUSH INDIA PRIVATE LIMITED</p>',
    '</div>',
  ].join('');

  return { subject: message.title, text, html };
}

/** Escaped because a title or body can carry a doctor's name, which is user data. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
