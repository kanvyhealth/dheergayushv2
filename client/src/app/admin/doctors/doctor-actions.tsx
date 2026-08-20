'use client';

import * as React from 'react';
import { Input } from '@dheergayush/ui';

import {
  approveProfileChangeAction,
  rejectProfileChangeAction,
  setDoctorAccountStatusAction,
  setDoctorVerificationAction,
} from '../admin-actions';
import { RowAction } from '../row-action';

/**
 * Verifying, or refusing, an AYUSH registration.
 *
 * Self-registered applications land with a `pending:…` placeholder number. The admin
 * must record the real AYUSH number (and council) before Verify will succeed.
 */
export function VerificationDecision({
  doctorId,
  registrationNumber,
}: {
  doctorId: string;
  registrationNumber?: string;
}): React.ReactElement {
  const needsAyush = Boolean(registrationNumber?.startsWith('pending:'));
  const [ayushNumber, setAyushNumber] = React.useState('');
  const [council, setCouncil] = React.useState('');

  return (
    <div className="flex flex-col gap-2">
      {needsAyush ? (
        <div className="flex flex-col gap-2 rounded-md border border-dg-border-subtle bg-dg-surface-sunken p-2">
          <Input
            label="AYUSH registration number"
            name="registrationNumber"
            required
            value={ayushNumber}
            data-testid={`verify-registration-${doctorId}`}
            onChange={(event) => setAyushNumber(event.target.value)}
          />
          <Input
            label="Registration council"
            name="registrationCouncil"
            value={council}
            data-testid={`verify-council-${doctorId}`}
            onChange={(event) => setCouncil(event.target.value)}
          />
        </div>
      ) : null}

      <RowAction
        label="Set"
        pendingLabel="Saving…"
        testId={`verify-${doctorId}`}
        choices={[
          { value: 'verified', label: 'Verify' },
          { value: 'rejected', label: 'Reject' },
          { value: 'pending', label: 'Back to pending' },
        ]}
        note={{ placeholder: 'Note' }}
        run={({ choice, note }) => {
          if (choice === 'verified' && needsAyush && !ayushNumber.trim()) {
            return Promise.resolve({
              ok: false as const,
              code: 'VALIDATION_FAILED',
              message: 'Enter the AYUSH registration number before verifying.',
            });
          }

          return setDoctorVerificationAction(
            doctorId,
            choice as 'verified' | 'rejected' | 'pending',
            note,
            choice === 'verified' && needsAyush
              ? {
                  registrationNumber: ayushNumber.trim(),
                  ...(council.trim() ? { registrationCouncil: council.trim() } : {}),
                }
              : undefined,
          );
        }}
      />
    </div>
  );
}

export function ProfileChangeDecision({
  changeId,
}: {
  changeId: string;
}): React.ReactElement {
  return (
    <RowAction
      label="Change"
      pendingLabel="Saving…"
      tone="secondary"
      testId={`profile-change-${changeId}`}
      choices={[
        { value: 'approve', label: 'Approve change' },
        { value: 'reject', label: 'Reject change' },
      ]}
      note={{ placeholder: 'Note' }}
      run={({ choice, note }) =>
        choice === 'approve'
          ? approveProfileChangeAction(changeId, note)
          : rejectProfileChangeAction(changeId, note)
      }
    />
  );
}

export function SuspendAccount({ doctorId }: { doctorId: string }): React.ReactElement {
  return (
    <RowAction
      label="Account"
      pendingLabel="Saving…"
      tone="quiet"
      testId={`suspend-${doctorId}`}
      choices={[
        { value: 'suspended', label: 'Suspend' },
        { value: 'active', label: 'Reinstate' },
      ]}
      note={{ placeholder: 'Note' }}
      run={({ choice, note }) =>
        setDoctorAccountStatusAction(doctorId, choice as 'active' | 'suspended', note)
      }
    />
  );
}
