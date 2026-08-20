'use client';

import * as React from 'react';
import { Button, Card, CardBody, Input } from '@dheergayush/ui';
import type { Settings } from '@dheergayush/client-ts';

import { updateSettingsAction } from '../admin-actions';

/**
 * The settings editor.
 *
 * **Money is entered in rupees and stored in paise.** The conversion happens here, at
 * the boundary, and nowhere else — a field showing 5000 for a ₹50 delivery fee invites
 * somebody to "fix" it to 50 and charge every customer fifty paise. `Math.round` on the
 * way in, because a form accepts "49.99" and the money path takes integers only
 * (CLAUDE.md rule 5).
 *
 * The commission rate works the same way one level up: entered as a percentage, stored
 * as basis points. Same reason — 15 is what somebody means, 1500 is what survives
 * arithmetic without a float.
 */
export function SettingsForm({ settings }: { settings: Settings }): React.ReactElement {
  const [form, setForm] = React.useState({
    supportPhone: settings.supportPhone,
    supportEmail: settings.supportEmail,
    deliveryFee: (settings.deliveryFee / 100).toString(),
    freeDeliveryThreshold: (settings.freeDeliveryThreshold / 100).toString(),
    followUpPlanDays: String(settings.followUpPlanDays),
    followUpFreeCalls: String(settings.followUpFreeCalls),
    consultationTimeoutSeconds: String(settings.consultationTimeoutSeconds),
    platformCommissionPercent: String(settings.platformCommissionBps / 100),
  });

  const [pending, setPending] = React.useState(false);
  const [message, setMessage] = React.useState<{ ok: boolean; text: string } | null>(null);

  function field(key: keyof typeof form) {
    return (event: React.ChangeEvent<HTMLInputElement>) => {
      setForm((current) => ({ ...current, [key]: event.target.value }));
      setMessage(null);
    };
  }

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (pending) return;

    setPending(true);
    setMessage(null);

    const result = await updateSettingsAction({
      supportPhone: form.supportPhone.trim(),
      supportEmail: form.supportEmail.trim(),
      deliveryFee: Math.round(Number(form.deliveryFee) * 100),
      freeDeliveryThreshold: Math.round(Number(form.freeDeliveryThreshold) * 100),
      followUpPlanDays: Number(form.followUpPlanDays),
      followUpFreeCalls: Number(form.followUpFreeCalls),
      consultationTimeoutSeconds: Number(form.consultationTimeoutSeconds),
      platformCommissionBps: Math.round(Number(form.platformCommissionPercent) * 100),
    });

    setPending(false);
    setMessage(
      result.ok ? { ok: true, text: 'Saved.' } : { ok: false, text: result.message },
    );
  }

  return (
    <Card>
      <CardBody>
        <form onSubmit={submit} className="flex flex-col gap-5">
          <Input
            label="Support phone"
            value={form.supportPhone}
            onChange={field('supportPhone')}
            data-testid="settings-support-phone"
          />

          <Input
            label="Support email"
            type="email"
            value={form.supportEmail}
            onChange={field('supportEmail')}
            data-testid="settings-support-email"
          />

          <Input
            label="Delivery fee (₹)"
            description="Charged when the basket is below the free-delivery threshold."
            type="number"
            step="0.01"
            min="0"
            value={form.deliveryFee}
            onChange={field('deliveryFee')}
            data-testid="settings-delivery-fee"
          />

          <Input
            label="Free delivery above (₹)"
            type="number"
            step="0.01"
            min="0"
            value={form.freeDeliveryThreshold}
            onChange={field('freeDeliveryThreshold')}
            data-testid="settings-free-delivery-threshold"
          />

          <Input
            label="Follow-up window (days)"
            description="Plans already issued keep the window they were sold with. This applies to new ones."
            type="number"
            min="1"
            value={form.followUpPlanDays}
            onChange={field('followUpPlanDays')}
            data-testid="settings-followup-days"
          />

          <Input
            label="Free follow-up calls"
            type="number"
            min="0"
            value={form.followUpFreeCalls}
            onChange={field('followUpFreeCalls')}
            data-testid="settings-followup-calls"
          />

          <Input
            label="Ring timeout (seconds)"
            description="How long a doctor has to answer before the consultation times out and refunds."
            type="number"
            min="10"
            value={form.consultationTimeoutSeconds}
            onChange={field('consultationTimeoutSeconds')}
            data-testid="settings-timeout"
          />

          <Input
            label="Platform commission (%)"
            description="Taken from every completed paid consultation. Consultations already completed keep the rate they were settled at — changing this affects new ones only."
            type="number"
            step="0.01"
            min="0"
            max="100"
            value={form.platformCommissionPercent}
            onChange={field('platformCommissionPercent')}
            data-testid="settings-commission"
          />

          <div className="flex items-center gap-4">
            <Button type="submit" disabled={pending} data-testid="settings-save">
              {pending ? 'Saving…' : 'Save settings'}
            </Button>

            {message ? (
              <p
                role="status"
                data-testid="settings-result"
                className={message.ok ? 'text-sm text-dg-text-muted' : 'text-sm text-dg-danger'}
              >
                {message.text}
              </p>
            ) : null}
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
