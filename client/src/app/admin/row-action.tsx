'use client';

import * as React from 'react';
import { Button, Input, Select } from '@dheergayush/ui';

import type { ActionResult } from '@/lib/action-result';

/**
 * One row's worth of admin controls: an optional note, an optional choice, a button.
 *
 * Shared because every admin action on these screens has the same three problems, and
 * solving them once is the difference between an operator trusting the screen and not:
 *
 * 1. **The result is shown inline, next to the row it belongs to.** A toast at the top
 *    of a fifty-row table tells you something happened, not what.
 * 2. **The button is disabled while in flight, and says so.** Force-ending a call twice
 *    because the first click looked like it did nothing is the exact shape of an
 *    operator error on a screen like this.
 * 3. **A failure shows the API's own message.** These are operational errors — "that
 *    would take stock below zero", "the state machine refused" — and the API's wording
 *    is more specific than anything a generic handler could say.
 */
export interface RowActionProps<T> {
  label: string;
  /** Present continuous, shown while the action is in flight. */
  pendingLabel?: string;
  testId: string;
  /** A free-text note sent with the action. Some routes require one. */
  note?: { placeholder: string; required?: boolean };
  /** A choice sent with the action — an order status, an approve/reject. */
  choices?: { value: string; label: string }[];
  /** A signed number, for stock adjustments. */
  numeric?: { placeholder: string };
  /**
   * How loud the button is.
   *
   * **Match this to how often the action is used, not to how dramatic it sounds.**
   * The first draft gave every destructive action a solid red button, which put three
   * of them down the inventory page shouting over the "Apply" that an operator presses
   * fifty times a day. `quiet` is for the rare destructive action: unmistakably
   * destructive in wording and colour, but not the loudest thing on the screen.
   */
  tone?: 'primary' | 'secondary' | 'danger' | 'quiet';
  run: (input: { note: string; choice: string; amount: number }) => Promise<ActionResult<T>>;
}

export function RowAction<T>({
  label,
  pendingLabel,
  testId,
  note,
  choices,
  numeric,
  tone = 'primary',
  run,
}: RowActionProps<T>): React.ReactElement {
  const [noteValue, setNoteValue] = React.useState('');
  const [choice, setChoice] = React.useState(choices?.[0]?.value ?? '');
  const [amount, setAmount] = React.useState('');
  const [pending, setPending] = React.useState(false);
  const [result, setResult] = React.useState<{ ok: boolean; message: string } | null>(null);

  const noteMissing = Boolean(note?.required) && noteValue.trim() === '';
  const amountMissing = Boolean(numeric) && amount.trim() === '';

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (pending || noteMissing || amountMissing) return;

    setPending(true);
    setResult(null);

    try {
      const outcome = await run({
        note: noteValue.trim(),
        choice,
        amount: Number(amount),
      });

      setResult(
        outcome.ok ? { ok: true, message: 'Done.' } : { ok: false, message: outcome.message },
      );

      if (outcome.ok) {
        setNoteValue('');
        setAmount('');
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
      {choices ? (
        <Select
          label={label}
          labelHidden
          value={choice}
          onChange={(event) => setChoice(event.target.value)}
          data-testid={`${testId}-choice`}
          className="w-36"
        >
          {choices.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      ) : null}

      {numeric ? (
        <Input
          label="Adjustment"
          labelHidden
          type="number"
          inputMode="numeric"
          value={amount}
          placeholder={numeric.placeholder}
          onChange={(event) => setAmount(event.target.value)}
          data-testid={`${testId}-amount`}
          className="w-24"
        />
      ) : null}

      {note ? (
        <Input
          label="Note"
          labelHidden
          value={noteValue}
          placeholder={note.placeholder}
          onChange={(event) => setNoteValue(event.target.value)}
          data-testid={`${testId}-note`}
          className="w-44"
        />
      ) : null}

      <Button
        type="submit"
        size="sm"
        variant={tone === 'quiet' ? 'dangerGhost' : tone}
        disabled={pending || noteMissing || amountMissing}
        data-testid={testId}
      >
        {pending ? (pendingLabel ?? 'Working…') : label}
      </Button>

      {result ? (
        <p
          // A live region, so the outcome is announced rather than only drawn. An
          // operator working a queue by keyboard never looks at the row they just
          // submitted.
          role="status"
          className={
            result.ok
              ? 'w-full text-sm text-dg-text-muted'
              : 'w-full text-sm text-dg-danger'
          }
          data-testid={`${testId}-result`}
        >
          {result.message}
        </p>
      ) : null}
    </form>
  );
}
