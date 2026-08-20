'use client';

import * as React from 'react';
import { ImagePlus } from 'lucide-react';
import type { UploadPurpose } from '@dheergayush/client-ts';

import { UploadError, transferToStorage } from '@/lib/upload';
import { signUploadAction } from '@/app/(app)/clinical-actions';
import { uploadBannerImageAction } from '../upload-banner-image';

const ACCEPT = 'image/jpeg,image/png,image/webp';
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Marketing image upload: Cloudinary `dheergayush/banner`, then signed storage fallback.
 */
export function BannerImageField({
  value,
  previewUrl,
  onChange,
  label = 'Image',
  hint = 'JPEG, PNG or WebP, up to 5 MB. Saved in Cloudinary folder dheergayush/banner.',
  testId = 'banner-image-file',
  storagePurpose = 'banner_image',
}: {
  value: string;
  previewUrl?: string | null;
  onChange: (objectKey: string) => void;
  label?: string;
  hint?: string;
  testId?: string;
  storagePurpose?: Extract<UploadPurpose, 'banner_image' | 'landing_media'>;
}): React.ReactElement {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [localPreview, setLocalPreview] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement | null>(null);

  const shown = localPreview ?? previewUrl ?? (value.startsWith('http') ? value : null);

  async function onPick(event: React.ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError(null);

    if (file.size > MAX_BYTES) {
      setError('Keep the image under 5 MB.');
      return;
    }

    setBusy(true);
    setLocalPreview(URL.createObjectURL(file));

    try {
      const form = new FormData();
      form.set('file', file);
      const cloudinary = await uploadBannerImageAction(form);

      if (cloudinary.ok) {
        onChange(cloudinary.data.url);
        return;
      }

      if (cloudinary.code !== 'DEPENDENCY_UNAVAILABLE') {
        setError(cloudinary.message);
        setLocalPreview(null);
        return;
      }

      const signed = await signUploadAction({
        purpose: storagePurpose,
        fileName: file.name,
        contentType: file.type || 'image/jpeg',
        sizeBytes: file.size,
      });

      if (!signed.ok) {
        setError(
          signed.code === 'DEPENDENCY_UNAVAILABLE'
            ? 'Set Cloudinary credentials in .env, or configure file storage, then try again.'
            : 'We could not start the upload. Please try again.',
        );
        setLocalPreview(null);
        return;
      }

      await transferToStorage(signed.data, file);
      onChange(signed.data.objectKey);
    } catch (caught) {
      setError(caught instanceof UploadError ? 'Storage refused the upload.' : 'Upload failed.');
      setLocalPreview(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sm:col-span-2">
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-dg-text-muted">{label}</p>
      <div className="mt-1.5 flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex h-36 w-full shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-dg-border-subtle bg-dg-surface-sunken sm:w-40">
          {shown ? (
            // eslint-disable-next-line @next/next/no-img-element -- preview of a freshly chosen file or a signed CDN URL.
            <img
              src={shown}
              alt=""
              className="h-full w-full object-contain"
              data-testid={`${testId}-preview`}
            />
          ) : (
            <ImagePlus className="h-8 w-8 text-dg-text-muted" aria-hidden="true" strokeWidth={1.5} />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            data-testid={testId}
            className="sr-only"
            onChange={(event) => void onPick(event)}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="inline-flex min-h-10 items-center rounded-lg border border-dg-border-subtle bg-white px-4 text-sm font-medium text-dg-ink-900 hover:bg-dg-clay-50 disabled:opacity-60"
          >
            {busy ? 'Uploading…' : shown ? 'Replace image' : 'Upload poster'}
          </button>
          {value ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setLocalPreview(null);
                onChange('');
              }}
              className="ms-2 text-sm text-dg-text-muted underline underline-offset-4 hover:text-dg-ink-900"
            >
              Remove
            </button>
          ) : null}
          <p className="text-xs text-dg-text-muted">{hint}</p>
          {error ? (
            <p role="alert" className="text-sm text-dg-danger" data-testid={`${testId}-error`}>
              {error}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
