import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { ArrowLeft, FileText, Stethoscope } from 'lucide-react';
import type { Prescription, PurchasablePrescription } from '@dheergayush/client-ts';

import { DateText, PageHeader, Panel, Pill } from '@/components/ui/primitives';
import { ApiError, userApi } from '@/lib/session';
import { OpenPrescriptionPdf } from './open-pdf';
import { PrescriptionMedicines } from './prescription-medicines';

export const dynamic = 'force-dynamic';

interface PrescriptionPage {
  prescription: Prescription;
  purchasable: PurchasablePrescription | null;
}

async function load(prescriptionId: string): Promise<PrescriptionPage | null | 'gone'> {
  const api = await userApi();
  if (!api) return null;

  try {
    const init = { init: { cache: 'no-store' as const } };
    const prescription = await api.getPrescription({ prescriptionId }, init);

    /*
      Pricing is best-effort. A prescription is a clinical document and must render even
      if the catalogue is unreachable — a patient standing in a pharmacy queue needs to
      read what they were prescribed far more than they need to know its price.
    */
    const purchasable = await api
      .getPurchasablePrescription({ prescriptionId }, init)
      .catch(() => null);

    return { prescription, purchasable };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 404 || error.status === 403) return 'gone';
      if (error.status === 401) return null;
    }
    throw error;
  }
}

/**
 * The prescription, on screen.
 *
 * Before this, a patient's only way to read a prescription was to open a signed PDF
 * link — which meant a download, a viewer, and no way to act on it. The PDF is still
 * there and still the artefact a pharmacist is shown; this is the same content in a
 * form the patient can actually use, with the medicines priced and buyable underneath.
 *
 * Laid out as a medical document rather than a product listing: practitioner and
 * registration number at the top, because the Telemedicine Practice Guidelines 2020
 * require them to be legible, then the medicines, then advice.
 */
export default async function PrescriptionPage({
  params,
}: {
  params: Promise<{ prescriptionId: string }>;
}): Promise<React.ReactElement> {
  const t = await getTranslations('prescription');
  const { prescriptionId } = await params;

  const result = await load(prescriptionId);

  if (result === null) redirect(`/login?next=/prescriptions/${prescriptionId}`);
  if (result === 'gone') notFound();

  const { prescription, purchasable } = result;

  return (
    <main id="main" className="min-h-screen bg-dg-surface-sunken">
      <div className="dg-shell space-y-5 py-6 md:py-8">
        <Link
          href="/records"
          className="inline-flex items-center gap-1.5 text-sm text-dg-text-muted underline-offset-4 hover:text-dg-text hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
          {t('backToRecords')}
        </Link>

        <PageHeader
          icon={FileText}
          eyebrow={t('eyebrow')}
          title={t('heading')}
          description={t('intro')}
          testId="prescription-heading"
          actions={<OpenPrescriptionPdf prescriptionId={prescription.id} />}
        />

        {/* The practitioner. Required on the document by the Telemedicine Guidelines. */}
        <Panel testId="prescription-doctor">
          <div className="flex flex-wrap items-start gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-dg-clay-50">
              <Stethoscope
                className="h-5 w-5 text-dg-saffron-600"
                aria-hidden="true"
                strokeWidth={1.5}
              />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-lg text-dg-ink-900">
                {prescription.snapshot.doctorName}
              </p>
              <p className="mt-0.5 text-sm text-dg-text-muted">
                {prescription.snapshot.qualifications.join(', ') || '—'}
              </p>
              <p className="mt-1 text-sm text-dg-text-muted">
                {t('registration')}: {prescription.snapshot.registrationNumber}
              </p>
            </div>
            <div className="text-sm text-dg-text-muted">
              <p>
                {t('issued')}: <DateText iso={prescription.snapshot.issuedAt} withTime />
              </p>
              {prescription.supersedesId ? (
                <p className="mt-1">
                  <Pill tone="warning">{t('isCorrection')}</Pill>
                </p>
              ) : null}
            </div>
          </div>
        </Panel>

        <Panel title={t('medicinesHeading')} description={t('medicinesIntro')}>
          {prescription.kind === 'uploaded' ? (
            <p className="text-sm text-dg-text-muted" data-testid="prescription-scanned">
              {t('scannedNotice')}
            </p>
          ) : purchasable ? (
            <PrescriptionMedicines initial={purchasable} />
          ) : (
            /* The catalogue was unreachable. The clinical content still renders. */
            <ul className="grid gap-3" data-testid="prescription-medicines-plain">
              {prescription.medicines.map((medicine, index) => (
                <li
                  key={`${medicine.name}-${index}`}
                  className="rounded-xl border border-dg-border-subtle bg-white p-4"
                >
                  <p className="font-medium text-dg-ink-900">{medicine.name}</p>
                  <p className="mt-0.5 text-sm text-dg-text-muted">
                    {medicine.dosage} · {medicine.timing} · {medicine.durationDays} days
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {prescription.advice || prescription.dietAdvice || prescription.followUpAfterDays ? (
          <Panel title={t('adviceHeading')}>
            <dl className="grid gap-4">
              {prescription.advice ? (
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-dg-text-muted">
                    {t('advice')}
                  </dt>
                  <dd className="mt-1 whitespace-pre-line text-sm leading-relaxed text-dg-text">
                    {prescription.advice}
                  </dd>
                </div>
              ) : null}
              {prescription.dietAdvice ? (
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-dg-text-muted">
                    {t('dietAdvice')}
                  </dt>
                  <dd className="mt-1 whitespace-pre-line text-sm leading-relaxed text-dg-text">
                    {prescription.dietAdvice}
                  </dd>
                </div>
              ) : null}
              {prescription.followUpAfterDays ? (
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-dg-text-muted">
                    {t('followUp')}
                  </dt>
                  <dd className="mt-1 text-sm text-dg-text">
                    {t('followUpIn', { days: prescription.followUpAfterDays })}
                  </dd>
                </div>
              ) : null}
            </dl>
          </Panel>
        ) : null}

        <p className="text-xs leading-relaxed text-dg-text-muted">{t('disclaimer')}</p>
      </div>
    </main>
  );
}
