'use client';

import * as React from 'react';

import { RowAction } from '../row-action';
import { forceEndConsultationAction } from '../admin-actions';

/**
 * Ends a call that will not end itself.
 *
 * The note is **required**. This is the one admin action that takes money back and
 * closes a consultation somebody paid for, and six months later the only way to
 * reconstruct why is the sentence typed here — the status alone says `failed`, which is
 * what a genuine network failure also says.
 */
export function ForceEnd({ consultationId }: { consultationId: string }): React.ReactElement {
  return (
    <RowAction
      label="Force end"
      pendingLabel="Ending…"
      tone="danger"
      testId={`force-end-${consultationId}`}
      note={{ placeholder: 'Why (required)', required: true }}
      run={({ note }) => forceEndConsultationAction(consultationId, note)}
    />
  );
}
