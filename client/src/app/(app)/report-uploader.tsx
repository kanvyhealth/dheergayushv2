'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@dheergayush/ui';
import type { MedicalReport } from '@dheergayush/client-ts';

import { REPORT_ACCEPT, REPORT_MAX_BYTES, UploadError, transferToStorage } from '@/lib/upload';
import { registerReportAction, signUploadAction } from './clinical-actions';

/** The server enforces this too; here it is so a sixth file fails before it uploads. */
export const MAX_REPORTS = 5;

/**
 * Attaching medical reports.
 *
 * Used by the patient on the consultation screen. One file at a time, deliberately:
 * a multi-file picker turns a partial failure into "some of them worked, which?", and
 * on a phone connection partial failure is the normal case.
 *
 * The two client-side guards here — the file count and the size — are **convenience,
 * not enforcement.** Both are checked again by the API, which also reads the bytes back
 * to see what they really are. Anything decided in this file can be turned off with
 * devtools; the value is that a patient on a slow connection is told before spending
 * two minutes uploading a file that will be refused.
 */
export function ReportUploader({
  consultationId,
  initial,
  onUploaded,
}: {
  consultationId?: string;
  initial: MedicalReport[];
  onUploaded?: (report: MedicalReport) => void;
}): React.ReactElement {
  const t = useTranslations('reports');

  const [reports, setReports] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement | null>(null);

  const full = reports.length >= MAX_REPORTS;

  async function onPick(event: React.ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    // Reset immediately so picking the same file twice still fires a change event —
    // otherwise a retry after a failure silently does nothing.
    event.target.value = '';

    if (!file) return;

    setError(null);

    if (full) {
      setError(t('errors.tooMany', { max: MAX_REPORTS }));
      return;
    }

    if (file.size > REPORT_MAX_BYTES) {
      setError(t('errors.tooLarge', { mb: Math.floor(REPORT_MAX_BYTES / 1024 / 1024) }));
      return;
    }

    setBusy(true);

    try {
      const signed = await signUploadAction({
        purpose: 'medical_report',
        fileName: file.name,
        contentType: file.type,
        sizeBytes: file.size,
      });

      if (!signed.ok) {
        setError(
          signed.code === 'DEPENDENCY_UNAVAILABLE'
            ? t('errors.storageOff')
            : t('errors.generic'),
        );
        return;
      }

      await transferToStorage(signed.data, file);

      const registered = await registerReportAction({
        objectKey: signed.data.objectKey,
        fileName: file.name,
        ...(consultationId ? { consultationId } : {}),
      });

      if (!registered.ok) {
        // The most likely one by far: the file is not the kind of file it claimed to
        // be. Saying so plainly beats "something went wrong" — the patient can pick a
        // different file rather than retrying the same one.
        setError(
          registered.code === 'VALIDATION_FAILED'
            ? (registered.message ?? t('errors.rejected'))
            : t('errors.generic'),
        );
        return;
      }

      setReports((current) => [...current, registered.data]);
      onUploaded?.(registered.data);
    } catch (uploadError) {
      setError(
        uploadError instanceof UploadError ? t('errors.transfer') : t('errors.generic'),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-testid="report-uploader" data-count={reports.length}>
      <ul className="grid gap-2" data-testid="report-list">
        {reports.map((report) => (
          <li
            key={report.id}
            data-testid="report-item"
            className="flex items-center justify-between gap-3 rounded-md border border-dg-border-subtle px-3 py-2"
          >
            <span className="min-w-0 flex-1 truncate text-sm text-dg-text">{report.fileName}</span>
            <span className="shrink-0 text-xs text-dg-text-muted">
              {formatSize(report.sizeBytes)}
            </span>
          </li>
        ))}
      </ul>

      {reports.length === 0 ? (
        <p className="text-sm text-dg-text-muted" data-testid="reports-empty">
          {t('empty')}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-3">
        {/*
          A hidden input driven by a real Button, rather than a styled `<input>`. The
          native file input cannot be restyled consistently and its label is read out
          as "Choose file, no file chosen", which tells a screen-reader user nothing
          about what kind of file is wanted.
        */}
        <input
          ref={inputRef}
          type="file"
          accept={REPORT_ACCEPT}
          className="sr-only"
          data-testid="report-input"
          aria-label={t('pick')}
          onChange={(event) => void onPick(event)}
        />

        <Button
          type="button"
          variant="secondary"
          loading={busy}
          disabled={full}
          data-testid="report-pick"
          onClick={() => inputRef.current?.click()}
        >
          {t('pick')}
        </Button>

        <span className="text-sm text-dg-text-muted" data-testid="report-remaining">
          {t('remaining', { count: Math.max(0, MAX_REPORTS - reports.length) })}
        </span>
      </div>

      <p className="mt-2 text-xs text-dg-text-muted">{t('accepted')}</p>

      {error ? (
        <p role="alert" data-testid="report-error" className="mt-2 text-sm font-medium text-dg-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
