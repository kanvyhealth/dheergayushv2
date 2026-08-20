'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';

import { approveProfileChangeAction, rejectProfileChangeAction } from '../admin-actions';

/**
 * Approve, or reject with a reason.
 *
 * Two buttons rather than a dropdown, because they are not two values of one setting —
 * approving writes the requested values onto a live profile that patients are looking
 * at, and rejecting leaves it untouched. A select box makes those look interchangeable.
 *
 * The note is optional on both but prompted on rejection: a practitioner told only
 * "rejected" has nothing to act on, and the resubmission that follows will be identical.
 */
export function ChangeDecision({ changeId }: { changeId: string }): React.ReactElement {
  const router = useRouter();

  const [note, setNote] = React.useState('');
  const [busy, setBusy] = React.useState<'approve' | 'reject' | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function decide(decision: 'approve' | 'reject'): Promise<void> {
    setBusy(decision);
    setError(null);

    try {
      const result =
        decision === 'approve'
          ? await approveProfileChangeAction(changeId, note.trim() || undefined)
          : await rejectProfileChangeAction(changeId, note.trim());

      if (!result.ok) {
        setError(
          result.code === 'CONFLICT'
            ? 'That change has already been reviewed by somebody else.'
            : 'We could not record that decision. Please try again.',
        );
        return;
      }

      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-2">
      <label htmlFor={`note-${changeId}`} className="sr-only">
        Reviewer note
      </label>
      <input
        id={`note-${changeId}`}
        type="text"
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder="Note — required in practice for a rejection, so the practitioner knows what to fix"
        data-testid={`change-note-${changeId}`}
        className="h-10 w-full rounded-lg border border-dg-border-subtle bg-white px-3 text-sm text-dg-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-dg-border-focus"
      />

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void decide('approve')}
          disabled={busy !== null}
          data-testid={`approve-change-${changeId}`}
          className="inline-flex min-h-touch items-center rounded-full bg-dg-tulsi-600 px-5 text-sm font-medium text-white disabled:opacity-60"
        >
          {busy === 'approve' ? 'Applying…' : 'Approve and publish'}
        </button>
        <button
          type="button"
          onClick={() => void decide('reject')}
          disabled={busy !== null}
          data-testid={`reject-change-${changeId}`}
          className="inline-flex min-h-touch items-center rounded-full border border-dg-danger px-5 text-sm font-medium text-dg-danger disabled:opacity-60"
        >
          {busy === 'reject' ? 'Rejecting…' : 'Reject'}
        </button>
      </div>

      {error ? (
        <p role="alert" className="text-xs text-dg-danger" data-testid="change-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
