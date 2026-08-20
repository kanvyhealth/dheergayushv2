'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Download } from 'lucide-react';

import { prescriptionPdfAction } from '../../clinical-actions';

/**
 * Opens the rendered prescription PDF.
 *
 * The URL is minted on click rather than embedded in the page. A signed URL admits
 * whoever holds it to a medical document for two minutes, and one rendered into the
 * HTML would be cached by the browser, logged by any proxy in between, and pasted into
 * a support ticket. The same reasoning the records page already applies.
 */
export function OpenPrescriptionPdf({
  prescriptionId,
}: {
  prescriptionId: string;
}): React.ReactElement {
  const t = useTranslations('prescription');

  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function open(): Promise<void> {
    setBusy(true);
    setError(null);

    try {
      const result = await prescriptionPdfAction(prescriptionId);

      if (!result.ok) {
        // A render that has not finished is a real, temporary state — the prescription
        // exists and is readable on this page; only the paper version is not ready.
        setError(
          result.code === 'DEPENDENCY_UNAVAILABLE' ? t('errors.pdfPending') : t('errors.pdfFailed'),
        );
        return;
      }

      window.open(result.data.url, '_blank', 'noopener,noreferrer');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => void open()}
        disabled={busy}
        data-testid="open-prescription-pdf"
        className="landing-outline-btn min-h-touch px-5 disabled:opacity-60"
      >
        <Download className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
        {busy ? t('opening') : t('openPdf')}
      </button>
      {error ? (
        <p role="alert" className="text-xs text-dg-danger" data-testid="prescription-pdf-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
