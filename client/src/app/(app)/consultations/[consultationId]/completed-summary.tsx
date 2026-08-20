'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { FileText, Loader2, ShoppingBasket } from 'lucide-react';
import type { Consultation, Prescription } from '@dheergayush/client-ts';

import { consultationPrescriptionsAction } from '../../clinical-actions';

/** How long to keep asking before deciding the doctor has not written one. */
const ATTEMPTS = 10;
const INTERVAL_MS = 3_000;

/**
 * What the patient sees the moment a consultation ends.
 *
 * The brief asked for the prescription to be available "immediately, without
 * unnecessary refreshes". Server-side it always was — `POST /prescriptions` writes
 * before it answers, and the PDF render is deliberately allowed to lag behind the
 * record. What was missing was any path from the ended call to the document: the
 * patient saw a duration and a sentence saying their prescription would appear
 * somewhere, and had to go and find it.
 *
 * So this polls for a short while. A Vaidya often issues the prescription seconds
 * *after* ending the call — tidying notes while the patient is still on the screen —
 * and a one-shot fetch on completion would miss it and tell them there was none.
 * Polling stops once one arrives, or after thirty seconds, because a doctor who has not
 * written one in that time is going to write it later and the patient should be told
 * that plainly rather than left watching a spinner.
 */
export function CompletedSummary({
  consultation,
}: {
  consultation: Consultation;
}): React.ReactElement {
  const t = useTranslations('consultation');

  const [prescriptions, setPrescriptions] = React.useState<Prescription[]>([]);
  const [settled, setSettled] = React.useState(false);

  const consultationId = consultation.id;

  React.useEffect(() => {
    let cancelled = false;
    let attempts = 0;

    async function check(): Promise<boolean> {
      let result: Awaited<ReturnType<typeof consultationPrescriptionsAction>>;

      try {
        result = await consultationPrescriptionsAction(consultationId);
      } catch {
        // Transport failure. Treated as "not yet" rather than as an error — the next
        // tick may well succeed, and a network blip should not tell a patient their
        // prescription does not exist.
        return false;
      }

      if (cancelled) return true;

      if (result.ok && result.data.data.length > 0) {
        setPrescriptions(result.data.data);
        setSettled(true);
        return true;
      }

      return false;
    }

    void (async () => {
      if (await check()) return;

      const timer = setInterval(() => {
        void (async () => {
          attempts += 1;

          if (await check()) {
            clearInterval(timer);
            return;
          }

          if (attempts >= ATTEMPTS) {
            clearInterval(timer);
            if (!cancelled) setSettled(true);
          }
        })();
      }, INTERVAL_MS);

      return () => clearInterval(timer);
    })();

    return () => {
      cancelled = true;
    };
  }, [consultationId]);

  // The most recent prescription that has not itself been superseded.
  const current = prescriptions.filter(
    (prescription) => !prescriptions.some((other) => other.supersedesId === prescription.id),
  );
  const latest = current[current.length - 1] ?? null;

  return (
    <div
      data-testid="call-summary"
      className="mt-6 space-y-4 rounded-xl border border-dg-border-subtle bg-white p-5"
    >
      <div>
        <h2 className="font-display text-lg text-dg-ink-900">{t('summary.heading')}</h2>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-dg-text-muted">{t('summary.withDoctor')}</dt>
            <dd className="mt-0.5 text-dg-text">{consultation.snapshot.doctorName}</dd>
          </div>
          <div>
            <dt className="text-dg-text-muted">{t('summary.duration')}</dt>
            <dd className="mt-0.5 text-dg-text" data-testid="summary-duration">
              {durationOf(consultation)}
            </dd>
          </div>
          <div>
            <dt className="text-dg-text-muted">{t('summary.registration')}</dt>
            <dd className="mt-0.5 text-dg-text">{consultation.snapshot.doctorRegNo}</dd>
          </div>
        </dl>
      </div>

      <div className="border-t border-dg-border-subtle pt-4">
        {latest ? (
          <div className="space-y-3" data-testid="summary-prescription">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-dg-tulsi-50">
                <FileText
                  className="h-5 w-5 text-dg-tulsi-700"
                  aria-hidden="true"
                  strokeWidth={1.5}
                />
              </span>
              <div className="min-w-0">
                <p className="font-medium text-dg-ink-900">{t('summary.prescriptionReady')}</p>
                <p className="mt-0.5 text-sm text-dg-text-muted">
                  {t('summary.prescriptionCount', { count: latest.medicines.length })}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link
                href={`/prescriptions/${latest.id}`}
                data-testid="summary-view-prescription"
                className="landing-solid-btn min-h-touch px-6"
              >
                <FileText className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
                {t('summary.viewPrescription')}
              </Link>
              <Link
                href={`/prescriptions/${latest.id}`}
                data-testid="summary-buy-medicines"
                className="landing-outline-btn min-h-touch px-6"
              >
                <ShoppingBasket className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
                {t('summary.orderMedicines')}
              </Link>
            </div>
          </div>
        ) : settled ? (
          <p className="text-sm text-dg-text-muted" data-testid="summary-no-prescription">
            {t('summary.noPrescription')}
          </p>
        ) : (
          <p
            className="flex items-center gap-2 text-sm text-dg-text-muted"
            data-testid="summary-awaiting-prescription"
          >
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" strokeWidth={1.5} />
            {t('summary.awaitingPrescription')}
          </p>
        )}
      </div>
    </div>
  );
}

/** `joinedAt → endedAt`, or a dash when the call never connected. */
function durationOf(consultation: Consultation): string {
  const { joinedAt, endedAt } = consultation.timestamps;
  if (!joinedAt || !endedAt) return '—';

  const seconds = Math.max(
    0,
    Math.round((new Date(endedAt).getTime() - new Date(joinedAt).getTime()) / 1000),
  );

  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
