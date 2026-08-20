'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import type { LandingSection, LandingSectionInput } from '@dheergayush/client-ts';

import { updateLandingSectionAction } from '../management-actions';
import { BannerImageField } from '../banners/banner-image-field';

/**
 * One landing-page surface's overrides.
 *
 * **Blank means "use the built-in copy", and that is a real instruction rather than a
 * missing value.** The API distinguishes an absent field (leave it alone) from an
 * explicit null (clear the override), so this form always sends every field: an admin
 * who deletes a headline gets the message-file default back, which is what they meant.
 * If it only sent non-empty fields, clearing something would be impossible.
 */
export function SectionEditor({ section }: { section: LandingSection }): React.ReactElement {
  const router = useRouter();

  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);

  const [form, setForm] = React.useState({
    mediaObjectKey: section.mediaObjectKey ?? '',
    mediaAlt: section.mediaAlt ?? '',
    headline: section.headline ?? '',
    subheadline: section.subheadline ?? '',
    ctaLabel: section.ctaLabel ?? '',
    ctaHref: section.ctaHref ?? '',
  });

  function set(key: keyof typeof form, value: string): void {
    setForm((current) => ({ ...current, [key]: value }));
    setSaved(false);
  }

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);

    const payload: LandingSectionInput = {
      mediaObjectKey: form.mediaObjectKey.trim() || null,
      mediaAlt: form.mediaAlt.trim() || null,
      headline: form.headline.trim() || null,
      subheadline: form.subheadline.trim() || null,
      ctaLabel: form.ctaLabel.trim() || null,
      ctaHref: form.ctaHref.trim() || null,
    };

    try {
      const result = await updateLandingSectionAction(section.key, payload);

      if (!result.ok) {
        setError('We could not save that section. Please try again.');
        return;
      }

      setSaved(true);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const isAbout = section.key === 'about';

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <BannerImageField
        value={form.mediaObjectKey}
        previewUrl={section.mediaUrl}
        onChange={(value) => set('mediaObjectKey', value)}
        label={isAbout ? 'Poster image' : 'Section image'}
        hint={
          isAbout
            ? 'Shown on the left of “Our approach”. Portrait posters work best. Saved in Cloudinary folder dheergayush/banner.'
            : 'JPEG, PNG or WebP, up to 5 MB. Saved in Cloudinary folder dheergayush/banner.'
        }
        testId={`section-media-file-${section.key}`}
        storagePurpose="landing_media"
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Image alt text"
          value={form.mediaAlt}
          onChange={(value) => set('mediaAlt', value)}
        />
        <Field
          label="Headline"
          hint="Blank uses the built-in wording"
          value={form.headline}
          onChange={(value) => set('headline', value)}
          testId={`section-headline-${section.key}`}
        />
        <Field
          label="Subheading"
          value={form.subheadline}
          onChange={(value) => set('subheadline', value)}
        />
        <Field
          label="Button label"
          value={form.ctaLabel}
          onChange={(value) => set('ctaLabel', value)}
        />
        <Field
          label="Button link"
          value={form.ctaHref}
          onChange={(value) => set('ctaHref', value)}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={busy}
          data-testid={`section-save-${section.key}`}
          className="landing-solid-btn min-h-touch px-6 disabled:opacity-60"
        >
          {busy ? 'Saving…' : 'Save section'}
        </button>

        {error ? (
          <p role="alert" className="text-sm text-dg-danger">
            {error}
          </p>
        ) : null}
        {saved ? (
          <p role="status" className="text-sm text-dg-success" data-testid={`section-saved-${section.key}`}>
            Saved.
          </p>
        ) : null}
      </div>
    </form>
  );
}

function Field({
  label,
  hint,
  value,
  onChange,
  testId,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  testId?: string;
}): React.ReactElement {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-dg-text-muted">
        {label}
      </span>
      {hint ? <span className="text-xs text-dg-text-muted">{hint}</span> : null}
      <input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        {...(testId ? { 'data-testid': testId } : {})}
        className="h-10 rounded-lg border border-dg-border-subtle bg-white px-3 text-sm text-dg-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-dg-border-focus"
      />
    </label>
  );
}
