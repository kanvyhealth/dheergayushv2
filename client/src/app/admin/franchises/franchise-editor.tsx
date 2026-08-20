'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import type { Franchise, FranchiseInput } from '@dheergayush/client-ts';

import { createFranchiseAction, updateFranchiseAction } from '../management-actions';

/**
 * Create and edit, in one component.
 *
 * The two forms are the same fields with a different verb, so writing them separately
 * would have meant two places to add a field to and one of them being forgotten.
 * Activate/deactivate is the `status` select inside it rather than its own button — a
 * franchise closing is an edit to a directory record, not a state machine with
 * transitions worth guarding the way an order or a payout is.
 */
export function FranchiseEditor({
  mode,
  franchise,
}: {
  mode: 'create' | 'edit';
  franchise?: Franchise;
}): React.ReactElement {
  const router = useRouter();

  const [open, setOpen] = React.useState(mode === 'create');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);

  const [form, setForm] = React.useState<FranchiseInput>({
    name: franchise?.name ?? '',
    code: franchise?.code ?? '',
    state: franchise?.state ?? '',
    district: franchise?.district ?? '',
    city: franchise?.city ?? '',
    addressLine1: franchise?.addressLine1 ?? '',
    addressLine2: franchise?.addressLine2 ?? '',
    pincode: franchise?.pincode ?? '',
    contactPerson: franchise?.contactPerson ?? '',
    contactPhone: franchise?.contactPhone ?? '',
    contactEmail: franchise?.contactEmail ?? '',
    registrationNumber: franchise?.registrationNumber ?? '',
    notes: franchise?.notes ?? '',
    status: franchise?.status ?? 'active',
  });

  function field<K extends keyof FranchiseInput>(key: K) {
    return (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      setForm((current) => ({ ...current, [key]: event.target.value }));
      setSaved(false);
    };
  }

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);

    // Empty strings are dropped rather than sent: the API treats "" and absent the same
    // way, but sending a blank code would make the unique-code check compare blanks.
    const payload = Object.fromEntries(
      Object.entries(form).filter(([, value]) => value !== '' && value !== undefined),
    ) as FranchiseInput;

    try {
      const result =
        mode === 'create'
          ? await createFranchiseAction(payload)
          : await updateFranchiseAction(franchise?.id as string, payload);

      if (!result.ok) {
        setError(
          result.code === 'CONFLICT'
            ? 'A franchise with that code already exists.'
            : 'We could not save that franchise. Check the required fields and try again.',
        );
        return;
      }

      setSaved(true);
      if (mode === 'create') {
        setForm((current) => ({ ...current, name: '', code: '', contactPerson: '', contactPhone: '' }));
      } else {
        setOpen(false);
      }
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
        data-testid={`edit-franchise-${franchise?.id}`}
        className="inline-flex min-h-touch items-center whitespace-nowrap rounded-full border border-dg-border-strong px-4 text-sm text-dg-text"
      >
        Edit
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Name" required value={form.name} onChange={field('name')} testId="franchise-name" />
        <Field label="Code" value={form.code ?? ''} onChange={field('code')} testId="franchise-code" />
        <Field label="State" required value={form.state} onChange={field('state')} testId="franchise-state" />
        <Field
          label="District"
          required
          value={form.district}
          onChange={field('district')}
          testId="franchise-district"
        />
        <Field label="City" value={form.city ?? ''} onChange={field('city')} />
        <Field label="Pincode" value={form.pincode ?? ''} onChange={field('pincode')} />
        <Field label="Address line 1" value={form.addressLine1 ?? ''} onChange={field('addressLine1')} />
        <Field label="Address line 2" value={form.addressLine2 ?? ''} onChange={field('addressLine2')} />
        <Field
          label="Contact person"
          value={form.contactPerson ?? ''}
          onChange={field('contactPerson')}
          testId="franchise-contact"
        />
        <Field label="Contact phone" value={form.contactPhone ?? ''} onChange={field('contactPhone')} />
        <Field label="Contact email" value={form.contactEmail ?? ''} onChange={field('contactEmail')} />
        <Field
          label="Registration number"
          value={form.registrationNumber ?? ''}
          onChange={field('registrationNumber')}
        />

        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-dg-text-muted">
            Status
          </span>
          <select
            value={form.status ?? 'active'}
            onChange={field('status')}
            data-testid="franchise-status"
            className="h-10 rounded-lg border border-dg-border-subtle bg-white px-2 text-sm text-dg-text"
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </label>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-dg-text-muted">
          Notes
        </span>
        <textarea
          rows={2}
          value={form.notes ?? ''}
          onChange={field('notes')}
          className="rounded-lg border border-dg-border-subtle bg-white px-3 py-2 text-sm text-dg-text"
        />
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={busy}
          data-testid={mode === 'create' ? 'franchise-create-submit' : `franchise-save-${franchise?.id}`}
          className="landing-solid-btn min-h-touch px-6 disabled:opacity-60"
        >
          {busy ? 'Saving…' : mode === 'create' ? 'Add franchise' : 'Save changes'}
        </button>

        {mode === 'edit' ? (
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="landing-outline-btn min-h-touch px-5"
          >
            Cancel
          </button>
        ) : null}

        {error ? (
          <p role="alert" className="text-sm text-dg-danger" data-testid="franchise-error">
            {error}
          </p>
        ) : null}
        {saved ? (
          <p role="status" className="text-sm text-dg-success" data-testid="franchise-saved">
            Saved.
          </p>
        ) : null}
      </div>
    </form>
  );
}

function Field({
  label,
  value,
  onChange,
  required,
  testId,
}: {
  label: string;
  value: string;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  required?: boolean;
  testId?: string;
}): React.ReactElement {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-dg-text-muted">
        {label}
        {required ? <span className="text-dg-danger"> *</span> : null}
      </span>
      <input
        type="text"
        value={value}
        onChange={onChange}
        {...(testId ? { 'data-testid': testId } : {})}
        className="h-10 rounded-lg border border-dg-border-subtle bg-white px-3 text-sm text-dg-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-dg-border-focus"
      />
    </label>
  );
}
