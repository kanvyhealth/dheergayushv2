'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Badge, Button, Card, CardBody, CardHeader, CardTitle } from '@dheergayush/ui';
import type { MedicalReport, Prescription } from '@dheergayush/client-ts';

import { prescriptionPdfAction, reportAction } from '../clinical-actions';

/**
 * Prescriptions and reports, with their documents fetched on demand.
 *
 * The list itself is server-rendered and handed down as props. Only the **link** is
 * client-side, and only when asked for: a signed URL admits whoever holds it to a
 * medical document for two minutes, and one embedded in server-rendered HTML would be
 * cached by the browser, logged by any proxy, and pasted into a support ticket.
 *
 * A superseded prescription is shown, marked, and still openable. A pharmacist may be
 * holding a printout of it, and a record that quietly disappears cannot be reconciled
 * with the paper in somebody's hand.
 */
export function RecordsClient({
  prescriptions,
  reports,
}: {
  prescriptions: Prescription[];
  reports: MedicalReport[];
}): React.ReactElement {
  const t = useTranslations('records');

  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  // Which prescriptions have been replaced by a later correction.
  const supersededIds = new Set(
    prescriptions.map((prescription) => prescription.supersedesId).filter(Boolean),
  );

  async function openPrescription(prescriptionId: string): Promise<void> {
    setError(null);
    setBusy(prescriptionId);

    try {
      const result = await prescriptionPdfAction(prescriptionId);

      if (!result.ok) {
        setError(
          result.code === 'DEPENDENCY_UNAVAILABLE'
            ? t('errors.documentPending')
            : t('errors.generic'),
        );
        return;
      }

      window.open(result.data.url, '_blank', 'noopener,noreferrer');
    } finally {
      setBusy(null);
    }
  }

  async function openReport(reportId: string): Promise<void> {
    setError(null);
    setBusy(reportId);

    try {
      const result = await reportAction(reportId);

      if (!result.ok || !result.data.fileUrl) {
        setError(t('errors.generic'));
        return;
      }

      window.open(result.data.fileUrl, '_blank', 'noopener,noreferrer');
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <Card className="mt-8">
        <CardHeader>
          <CardTitle as="h2">{t('prescriptionsHeading')}</CardTitle>
        </CardHeader>
        <CardBody>
          {prescriptions.length === 0 ? (
            <p className="text-sm text-dg-text-muted" data-testid="prescriptions-empty">
              {t('prescriptionsEmpty')}
            </p>
          ) : (
            <ul className="grid gap-2" data-testid="prescription-list">
              {prescriptions.map((prescription) => (
                <li
                  key={prescription.id}
                  data-testid="prescription-item"
                  data-prescription-id={prescription.id}
                  data-superseded={supersededIds.has(prescription.id) ? 'yes' : 'no'}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dg-border-subtle px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate text-dg-text" data-testid="prescription-doctor">
                      {prescription.snapshot.doctorName}
                    </p>
                    <p className="text-xs text-dg-text-muted">
                      {t('issuedOn', { date: formatDate(prescription.snapshot.issuedAt) })} ·{' '}
                      {prescription.snapshot.registrationNumber}
                    </p>
                  </div>

                  {supersededIds.has(prescription.id) ? (
                    <Badge tone="neutral">{t('replaced')}</Badge>
                  ) : null}

                  {/*
                    The prescription now has a page of its own — readable on screen,
                    with the medicines priced and buyable. The PDF is still there and
                    is still what a pharmacist is shown; it is no longer the only way
                    a patient can see what they were prescribed.
                  */}
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={`/prescriptions/${prescription.id}`}
                      data-testid="view-prescription"
                      className="inline-flex min-h-touch items-center rounded-full border border-dg-saffron-600 bg-dg-saffron-600 px-4 text-sm font-medium text-white"
                    >
                      {t('viewPrescription')}
                    </Link>
                    <Button
                      size="sm"
                      variant="ghost"
                      loading={busy === prescription.id}
                      data-testid="open-prescription"
                      onClick={() => void openPrescription(prescription.id)}
                    >
                      {t('openDocument')}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      <Card className="mt-8">
        <CardHeader>
          <CardTitle as="h2">{t('reportsHeading')}</CardTitle>
        </CardHeader>
        <CardBody>
          {reports.length === 0 ? (
            <p className="text-sm text-dg-text-muted" data-testid="records-reports-empty">
              {t('reportsEmpty')}
            </p>
          ) : (
            <ul className="grid gap-2" data-testid="records-report-list">
              {reports.map((report) => (
                <li
                  key={report.id}
                  data-testid="records-report-item"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dg-border-subtle px-3 py-2 text-sm"
                >
                  <span className="min-w-0 flex-1 truncate text-dg-text">{report.fileName}</span>
                  <span className="text-xs text-dg-text-muted">
                    {formatDate(report.createdAt)}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    loading={busy === report.id}
                    data-testid="open-record-report"
                    onClick={() => void openReport(report.id)}
                  >
                    {t('openDocument')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      {error ? (
        <p role="alert" data-testid="records-error" className="mt-4 text-sm font-medium text-dg-danger">
          {error}
        </p>
      ) : null}
    </>
  );
}

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(iso));
}
