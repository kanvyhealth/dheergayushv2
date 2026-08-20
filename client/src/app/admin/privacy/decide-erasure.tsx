'use client';

import * as React from 'react';

import { RowAction } from '../row-action';
import { actionDeletionRequestAction } from '../admin-actions';

/**
 * Complete or refuse an erasure request.
 *
 * The note is **required for both**, which is stricter than the API — the API only
 * demands one on a rejection, because the patient is shown it. A completion needs one
 * for a different reason: it is irreversible, and the audit row records that it
 * happened but not why anybody was satisfied it should.
 */
export function DecideErasure({ requestId }: { requestId: string }): React.ReactElement {
  return (
    <RowAction
      label="Decide"
      pendingLabel="Working…"
      tone="danger"
      testId={`erasure-${requestId}`}
      choices={[
        // Reject first, so the irreversible option is never the default selection.
        { value: 'reject', label: 'Reject' },
        { value: 'complete', label: 'Erase the account' },
      ]}
      note={{ placeholder: 'Reason (required)', required: true }}
      run={({ choice, note }) =>
        actionDeletionRequestAction(requestId, choice as 'complete' | 'reject', note)
      }
    />
  );
}
