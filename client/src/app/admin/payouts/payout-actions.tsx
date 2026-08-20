'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import type { PayoutMethod, PayoutStatus } from '@dheergayush/client-ts';

import { createPayoutAction, updatePayoutAction } from '../management-actions';

/** How far back a new batch reaches by default. */
const DEFAULT_WINDOW_DAYS = 60;

/**
 * Creating a payout batch.
 *
 * The window is a date range rather than a list of consultations, because the client
 * must not choose the lines: the server picks every unpaid, completed, unrefunded
 * consultation in the range, and a unique index stops two admins claiming the same one.
 * A UI that let somebody tick individual consultations would be a UI that could pay a
 * practitioner twice for the same call.
 */
export function CreatePayout({
  doctorId,
  doctorName,
}: {
  doctorId: string;
  doctorName: string;
}): React.ReactElement {
  const router = useRouter();

  const [open, setOpen] = React.useState(false);
  const [from, setFrom] = React.useState(defaultFrom());
  const [to, setTo] = React.useState(today());
  const [notes, setNotes] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function submit(): Promise<void> {
    setBusy(true);
    setError(null);

    try {
      const result = await createPayoutAction(
        doctorId,
        istStartOfDay(from),
        // Inclusive of the chosen day: an admin picking "to 31 March" means the whole
        // of the 31st, not midnight at its start.
        istEndOfDay(to),
        notes.trim() || undefined,
      );

      if (!result.ok) {
        setError(
          result.code === 'CONFLICT'
            ? 'There is nothing unpaid in that period, or another admin just batched it.'
            : 'We could not create that payout. Please try again.',
        );
        return;
      }

      setOpen(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid={`create-payout-${doctorId}`}
        className="inline-flex min-h-touch items-center whitespace-nowrap rounded-full border border-dg-saffron-600 bg-dg-saffron-600 px-4 text-sm font-medium text-white"
      >
        Create payout
      </button>
    );
  }

  return (
    <div className="space-y-2 rounded-lg border border-dg-saffron-200 bg-dg-clay-50 p-3">
      <p className="text-xs font-medium text-dg-ink-900">Payout for {doctorName}</p>

      <div className="flex flex-wrap gap-2">
        <label className="flex flex-col gap-1 text-[10px] uppercase tracking-[0.1em] text-dg-text-muted">
          From
          <input
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            data-testid="payout-from"
            className="h-9 rounded border border-dg-border-subtle bg-white px-2 text-sm text-dg-text"
          />
        </label>
        <label className="flex flex-col gap-1 text-[10px] uppercase tracking-[0.1em] text-dg-text-muted">
          To
          <input
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            data-testid="payout-to"
            className="h-9 rounded border border-dg-border-subtle bg-white px-2 text-sm text-dg-text"
          />
        </label>
      </div>

      <input
        type="text"
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        placeholder="Note (optional)"
        data-testid="payout-notes"
        className="h-9 w-full rounded border border-dg-border-subtle bg-white px-2 text-sm text-dg-text"
      />

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => void submit()}
          disabled={busy}
          data-testid="payout-confirm"
          className="inline-flex min-h-touch items-center rounded-full bg-dg-saffron-600 px-4 text-sm font-medium text-white disabled:opacity-60"
        >
          {busy ? 'Creating…' : 'Create'}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="inline-flex min-h-touch items-center rounded-full border border-dg-border-subtle px-4 text-sm text-dg-text-muted"
        >
          Cancel
        </button>
      </div>

      {error ? (
        <p role="alert" className="text-xs text-dg-danger" data-testid="payout-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Moving a batch along, and recording how the money was sent.
 *
 * `paid` asks for a method and a reference. Neither is enforced — a cash payment in a
 * clinic has no UTR — but the fields are there because the question somebody asks six
 * months later is "which transfer was that", and a payout with no reference cannot
 * answer it.
 */
export function PayoutDecision({ payoutId }: { payoutId: string }): React.ReactElement {
  const router = useRouter();

  const [status, setStatus] = React.useState<PayoutStatus | ''>('');
  const [method, setMethod] = React.useState<PayoutMethod | ''>('');
  const [reference, setReference] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function submit(): Promise<void> {
    if (!status) return;

    setBusy(true);
    setError(null);

    try {
      const result = await updatePayoutAction(payoutId, {
        status,
        ...(method ? { method } : {}),
        ...(reference.trim() ? { reference: reference.trim() } : {}),
      });

      if (!result.ok) {
        setError(
          result.code === 'INVALID_TRANSITION'
            ? 'A paid or cancelled payout cannot be changed.'
            : 'We could not update that payout.',
        );
        return;
      }

      setStatus('');
      setReference('');
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1.5">
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value as PayoutStatus | '')}
          data-testid={`payout-status-select-${payoutId}`}
          aria-label="New status"
          className="h-9 rounded border border-dg-border-subtle bg-white px-2 text-sm text-dg-text"
        >
          <option value="">Change to…</option>
          <option value="processing">Processing</option>
          <option value="paid">Paid</option>
          <option value="cancelled">Cancelled</option>
        </select>

        {status === 'paid' ? (
          <select
            value={method}
            onChange={(event) => setMethod(event.target.value as PayoutMethod | '')}
            data-testid={`payout-method-${payoutId}`}
            aria-label="Payment method"
            className="h-9 rounded border border-dg-border-subtle bg-white px-2 text-sm text-dg-text"
          >
            <option value="">Method…</option>
            <option value="bank_transfer">Bank transfer</option>
            <option value="upi">UPI</option>
            <option value="cheque">Cheque</option>
            <option value="cash">Cash</option>
            <option value="other">Other</option>
          </select>
        ) : null}

        <button
          type="button"
          onClick={() => void submit()}
          disabled={busy || !status}
          data-testid={`payout-apply-${payoutId}`}
          className="inline-flex min-h-touch items-center rounded-full bg-dg-saffron-600 px-4 text-sm font-medium text-white disabled:opacity-50"
        >
          {busy ? 'Saving…' : 'Apply'}
        </button>
      </div>

      {status === 'paid' ? (
        <input
          type="text"
          value={reference}
          onChange={(event) => setReference(event.target.value)}
          placeholder="UTR or reference"
          data-testid={`payout-reference-${payoutId}`}
          className="h-9 w-full rounded border border-dg-border-subtle bg-white px-2 text-sm text-dg-text"
        />
      ) : null}

      {error ? (
        <p role="alert" className="text-xs text-dg-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/*
  Payout windows are Asia/Kolkata calendar days, like every other date boundary in the
  platform.

  These used to go through `toISOString()`, which is UTC. Two consequences, both wrong
  for a record a company reconciles month by month: an admin working before 05:30 IST saw
  yesterday's date offered as "today", and a batch declared "up to 31 March" actually ran
  to 05:29 on 1 April IST — sweeping the next month's early-morning consultations into
  the previous month's payout. IST has no daylight saving, so a fixed offset is exact.
*/
const IST_OFFSET = '+05:30';

/** `YYYY-MM-DD` for the given instant in Asia/Kolkata. */
function istDate(at: Date): string {
  // `en-CA` formats as YYYY-MM-DD, which is what a date input wants.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
}

function istStartOfDay(day: string): string {
  return new Date(`${day}T00:00:00.000${IST_OFFSET}`).toISOString();
}

function istEndOfDay(day: string): string {
  return new Date(`${day}T23:59:59.999${IST_OFFSET}`).toISOString();
}

function today(): string {
  return istDate(new Date());
}

function defaultFrom(): string {
  return istDate(new Date(Date.now() - DEFAULT_WINDOW_DAYS * 86_400_000));
}
