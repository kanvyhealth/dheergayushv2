'use client';

import * as React from 'react';
import type { ReviewStatus } from '@dheergayush/client-ts';

import { RowAction } from '../row-action';
import { moderateReviewAction } from '../admin-actions';

/**
 * Approve or reject one review.
 *
 * The note is optional and **internal** — the patient never sees it, and neither does
 * the doctor. It exists so the next moderator can tell "rejected, names another patient"
 * from "rejected, abusive", which are the same status and very different precedents.
 */
export function Moderate({ reviewId }: { reviewId: string }): React.ReactElement {
  return (
    <RowAction
      label="Save"
      pendingLabel="Saving…"
      testId={`moderate-${reviewId}`}
      choices={[
        { value: 'approved', label: 'Approve' },
        { value: 'rejected', label: 'Reject' },
      ]}
      note={{ placeholder: 'Internal note' }}
      run={({ choice, note }) => moderateReviewAction(reviewId, choice as ReviewStatus, note)}
    />
  );
}
