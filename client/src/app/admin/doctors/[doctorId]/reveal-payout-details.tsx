'use client';

import * as React from 'react';
import { Eye, ShieldAlert } from 'lucide-react';
import type { PayoutDetailsFull } from '@dheergayush/client-ts';

import { revealPayoutDetailsAction } from '../../management-actions';

/**
 * Decrypting a practitioner's bank details.
 *
 * A deliberate act behind a button, not data included in the page — because the API
 * writes `doctor.payout_details.viewed` to the audit log before it answers. Rendering
 * the plaintext with the rest of the screen would mean every glance at a registration
 * logged as a look at somebody's bank account, and an audit trail where everything is
 * flagged tells you nothing.
 *
 * The warning above the button is not decoration: the person clicking should know the
 * click is recorded against their name.
 */
export function RevealPayoutDetails({ doctorId }: { doctorId: string }): React.ReactElement {
  const [details, setDetails] = React.useState<PayoutDetailsFull | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function reveal(): Promise<void> {
    setBusy(true);
    setError(null);

    try {
      const result = await revealPayoutDetailsAction(doctorId);

      if (!result.ok) {
        setError('We could not read those details.');
        return;
      }

      setDetails(result.data);
    } finally {
      setBusy(false);
    }
  }

  if (details) {
    return (
      <div className="space-y-2" data-testid="payout-details-revealed">
        <dl className="grid gap-2 text-sm">
          {details.method === 'upi' ? (
            <Row label="UPI ID" value={details.upiId} />
          ) : (
            <>
              <Row label="Account holder" value={details.accountHolderName} />
              <Row label="Account number" value={details.accountNumber} />
              <Row label="IFSC" value={details.ifsc} />
              <Row label="Bank" value={details.bankName} />
            </>
          )}
        </dl>
        <p className="text-xs text-dg-text-muted">
          This view has been recorded in the audit log.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <p className="flex items-start gap-2 text-xs leading-relaxed text-dg-text-muted">
        <ShieldAlert
          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-dg-saffron-600"
          aria-hidden="true"
          strokeWidth={1.5}
        />
        Showing full payout details is recorded in the audit log against your account.
      </p>
      <button
        type="button"
        onClick={() => void reveal()}
        disabled={busy}
        data-testid="reveal-payout-details"
        className="inline-flex min-h-touch items-center gap-1.5 rounded-full border border-dg-border-strong px-4 text-sm text-dg-text disabled:opacity-60"
      >
        <Eye className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
        {busy ? 'Reading…' : 'Show full details'}
      </button>
      {error ? (
        <p role="alert" className="text-xs text-dg-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string | null | undefined }): React.ReactElement {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-dg-text-muted">{label}</dt>
      <dd className="font-mono text-dg-ink-900">{value ?? '—'}</dd>
    </div>
  );
}
