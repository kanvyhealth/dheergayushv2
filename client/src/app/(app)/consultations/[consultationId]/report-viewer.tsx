'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@dheergayush/ui';
import type { MedicalReport } from '@dheergayush/client-ts';

import { reportAction } from '../../clinical-actions';

/**
 * The in-call report viewer (phase 7, task 4).
 *
 * **The URL is fetched when the doctor asks to open a report, not when the list
 * renders.** A signed read URL lives two minutes; minting one for every report on load
 * means most of them have expired by the time the doctor gets to the third, and the
 * failure looks like a broken file rather than an expired link.
 *
 * Images render inline, because a doctor mid-consultation should not be navigating away
 * from the call to look at a photograph of a rash. PDFs open in a new tab: rendering an
 * arbitrary PDF in an iframe hands the page over to a document the *patient* supplied,
 * and the server's MIME sniffing is a floor rather than a guarantee about content.
 */
export function ReportViewer({ reports }: { reports: MedicalReport[] }): React.ReactElement {
  const t = useTranslations('clinical');

  const [openId, setOpenId] = React.useState<string | null>(null);
  const [url, setUrl] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function open(report: MedicalReport): Promise<void> {
    setError(null);
    setBusy(report.id);

    try {
      // Re-fetched every time, deliberately. The URL on the list payload is already
      // minutes old by the time a doctor clicks it.
      const result = await reportAction(report.id);

      if (!result.ok || !result.data.fileUrl) {
        setError(t('errors.reportUnavailable'));
        return;
      }

      if (report.mimeType === 'application/pdf') {
        window.open(result.data.fileUrl, '_blank', 'noopener,noreferrer');
        return;
      }

      setOpenId(report.id);
      setUrl(result.data.fileUrl);
    } finally {
      setBusy(null);
    }
  }

  if (reports.length === 0) {
    return (
      <p className="text-sm text-dg-text-muted" data-testid="no-reports">
        {t('noReports')}
      </p>
    );
  }

  return (
    <div data-testid="report-viewer" data-count={reports.length}>
      <ul className="grid gap-2">
        {reports.map((report) => (
          <li
            key={report.id}
            data-testid="viewer-report"
            data-report-id={report.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dg-border-subtle px-3 py-2"
          >
            <span className="min-w-0 flex-1 truncate text-sm text-dg-text">{report.fileName}</span>
            <span className="shrink-0 text-xs text-dg-text-muted">{report.mimeType}</span>
            <Button
              size="sm"
              variant="ghost"
              loading={busy === report.id}
              data-testid="open-report"
              onClick={() => void open(report)}
            >
              {t('openReport')}
            </Button>
          </li>
        ))}
      </ul>

      {openId && url ? (
        <div className="mt-3" data-testid="report-preview">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt={reports.find((report) => report.id === openId)?.fileName ?? ''}
            className="max-h-[28rem] w-full rounded-md border border-dg-border-subtle object-contain"
          />
          <Button
            size="sm"
            variant="ghost"
            data-testid="close-report"
            onClick={() => {
              setOpenId(null);
              setUrl(null);
            }}
          >
            {t('closeReport')}
          </Button>
        </div>
      ) : null}

      {error ? (
        <p role="alert" data-testid="viewer-error" className="mt-2 text-sm font-medium text-dg-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
