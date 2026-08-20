'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import type { LandingBanner, LandingBannerInput } from '@dheergayush/client-ts';

import { createBannerAction, deleteBannerAction, updateBannerAction } from '../management-actions';
import { BannerImageField } from './banner-image-field';

/**
 * Creating and editing a campaign banner.
 *
 * Dates are entered as local `datetime-local` values and sent as ISO instants. The
 * admin is in India and thinking in Indian time; the API stores instants, and the
 * conversion happens here at the boundary — the same discipline as rupees and paise.
 *
 * Deleting really deletes. Unlike a product or a franchise, a banner references nothing
 * and nothing references it, so keeping expired campaigns as tombstones would only make
 * this list harder to read. An admin who wants to keep one pauses it instead.
 */
export function BannerEditor({
  mode,
  banner,
}: {
  mode: 'create' | 'edit';
  banner?: LandingBanner;
}): React.ReactElement {
  const router = useRouter();

  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);
  const [confirmingDelete, setConfirmingDelete] = React.useState(false);

  const [form, setForm] = React.useState({
    title: banner?.title ?? '',
    subtitle: banner?.subtitle ?? '',
    description: banner?.description ?? '',
    imageObjectKey: banner?.imageObjectKey ?? '',
    imageAlt: banner?.imageAlt ?? '',
    ctaLabel: banner?.ctaLabel ?? '',
    ctaHref: banner?.ctaHref ?? '',
    startsAt: toLocalInput(banner?.startsAt ?? new Date().toISOString()),
    endsAt: banner?.endsAt ? toLocalInput(banner.endsAt) : '',
    isActive: banner?.isActive ?? true,
    priority: String(banner?.priority ?? 0),
  });

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]): void {
    setForm((current) => ({ ...current, [key]: value }));
    setSaved(false);
  }

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();

    if (!form.title.trim()) {
      setError('A banner needs a title.');
      return;
    }

    setBusy(true);
    setError(null);
    setSaved(false);

    const payload: LandingBannerInput = {
      title: form.title.trim(),
      startsAt: new Date(form.startsAt).toISOString(),
      isActive: form.isActive,
      priority: Number(form.priority) || 0,
      ...(form.subtitle.trim() ? { subtitle: form.subtitle.trim() } : {}),
      ...(form.description.trim() ? { description: form.description.trim() } : {}),
      ...(form.imageObjectKey.trim() ? { imageObjectKey: form.imageObjectKey.trim() } : {}),
      ...(form.imageAlt.trim() ? { imageAlt: form.imageAlt.trim() } : {}),
      ...(form.ctaLabel.trim() ? { ctaLabel: form.ctaLabel.trim() } : {}),
      ...(form.ctaHref.trim() ? { ctaHref: form.ctaHref.trim() } : {}),
      ...(form.endsAt ? { endsAt: new Date(form.endsAt).toISOString() } : {}),
    };

    try {
      const result =
        mode === 'create'
          ? await createBannerAction(payload)
          : await updateBannerAction(banner?.id as string, payload);

      if (!result.ok) {
        setError('We could not save that banner. Please try again.');
        return;
      }

      setSaved(true);
      if (mode === 'create') {
        setForm({
          title: '',
          subtitle: '',
          description: '',
          imageObjectKey: '',
          imageAlt: '',
          ctaLabel: '',
          ctaHref: '',
          startsAt: toLocalInput(new Date().toISOString()),
          endsAt: '',
          isActive: true,
          priority: '0',
        });
      }
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function remove(): Promise<void> {
    setBusy(true);
    try {
      await deleteBannerAction(banner?.id as string);
      router.refresh();
    } finally {
      setBusy(false);
      setConfirmingDelete(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Title"
          required
          value={form.title}
          onChange={(value) => set('title', value)}
          testId="banner-title"
        />
        <Field label="Subtitle" value={form.subtitle} onChange={(value) => set('subtitle', value)} />

        <BannerImageField
          value={form.imageObjectKey}
          previewUrl={banner?.imageUrl}
          onChange={(value) => set('imageObjectKey', value)}
        />

        <Field
          label="Image alt text"
          value={form.imageAlt}
          onChange={(value) => set('imageAlt', value)}
        />
        <Field
          label="Button label"
          value={form.ctaLabel}
          onChange={(value) => set('ctaLabel', value)}
          testId="banner-cta-label"
        />
        <Field
          label="Button link"
          value={form.ctaHref}
          onChange={(value) => set('ctaHref', value)}
          testId="banner-cta-href"
        />

        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-dg-text-muted">
            Starts <span className="text-dg-danger">*</span>
          </span>
          <input
            type="datetime-local"
            value={form.startsAt}
            onChange={(event) => set('startsAt', event.target.value)}
            data-testid="banner-starts"
            className={INPUT}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-dg-text-muted">
            Ends — leave blank to run until switched off
          </span>
          <input
            type="datetime-local"
            value={form.endsAt}
            onChange={(event) => set('endsAt', event.target.value)}
            data-testid="banner-ends"
            className={INPUT}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-dg-text-muted">
            Priority — higher shows first
          </span>
          <input
            type="number"
            min={0}
            max={999}
            value={form.priority}
            onChange={(event) => set('priority', event.target.value)}
            data-testid="banner-priority"
            className={INPUT}
          />
        </label>

        <label className="flex items-center gap-2 self-end pb-2">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={(event) => set('isActive', event.target.checked)}
            data-testid="banner-active"
            className="size-4 accent-dg-saffron-600"
          />
          <span className="text-sm text-dg-text">Active</span>
        </label>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-dg-text-muted">
          Description
        </span>
        <textarea
          rows={2}
          value={form.description}
          onChange={(event) => set('description', event.target.value)}
          className="rounded-lg border border-dg-border-subtle bg-white px-3 py-2 text-sm text-dg-text"
        />
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={busy}
          data-testid={mode === 'create' ? 'banner-create-submit' : `banner-save-${banner?.id}`}
          className="landing-solid-btn min-h-touch px-6 disabled:opacity-60"
        >
          {busy ? 'Saving…' : mode === 'create' ? 'Create banner' : 'Save changes'}
        </button>

        {mode === 'edit' ? (
          confirmingDelete ? (
            <>
              <span className="text-sm text-dg-text">Delete this banner?</span>
              <button
                type="button"
                onClick={() => void remove()}
                data-testid={`banner-delete-confirm-${banner?.id}`}
                className="inline-flex min-h-touch items-center rounded-full bg-dg-danger px-4 text-sm font-medium text-white"
              >
                Yes, delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="inline-flex min-h-touch items-center rounded-full border border-dg-border-subtle px-4 text-sm text-dg-text-muted"
              >
                Keep
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              data-testid={`banner-delete-${banner?.id}`}
              className="inline-flex min-h-touch items-center rounded-full border border-dg-danger px-4 text-sm text-dg-danger"
            >
              Delete
            </button>
          )
        ) : null}

        {error ? (
          <p role="alert" className="text-sm text-dg-danger" data-testid="banner-error">
            {error}
          </p>
        ) : null}
        {saved ? (
          <p role="status" className="text-sm text-dg-success" data-testid="banner-saved">
            Saved.
          </p>
        ) : null}
      </div>
    </form>
  );
}

const INPUT =
  'h-10 rounded-lg border border-dg-border-subtle bg-white px-3 text-sm text-dg-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-dg-border-focus';

function Field({
  label,
  value,
  onChange,
  required,
  testId,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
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
        onChange={(event) => onChange(event.target.value)}
        {...(testId ? { 'data-testid': testId } : {})}
        className={INPUT}
      />
    </label>
  );
}

/**
 * ISO instant → the value a `datetime-local` input wants.
 *
 * Rendered only inside a client component's state initialiser, never during a server
 * render, so the local-timezone conversion cannot cause a hydration mismatch — which
 * would silently strip every event handler on the page.
 */
function toLocalInput(iso: string): string {
  const date = new Date(iso);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}
