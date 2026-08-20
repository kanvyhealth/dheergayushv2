'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button, Card, CardBody, CardHeader, CardTitle } from '@dheergayush/ui';
import type { EligibilityResponse, PublicDoctorDetail } from '@dheergayush/client-ts';

import { bookAction, eligibilityAction } from './actions';

/**
 * Booking: symptoms → eligibility → book.
 *
 * Eligibility is asked **before** payment is offered, which is the whole point of the
 * endpoint: a patient with free follow-up calls left must never be shown a payment
 * screen. The answer also carries the fee, so the amount on screen is the API's number
 * rather than one the browser worked out.
 *
 * Nothing here computes or sends a price. The consultation's fee is snapshotted server
 * side at creation and the payment order is priced from that snapshot.
 */
export function BookingForm({ detail }: { detail: PublicDoctorDetail }): React.ReactElement {
  const t = useTranslations('booking');
  const router = useRouter();

  const [symptoms, setSymptoms] = React.useState('');
  const [eligibility, setEligibility] = React.useState<EligibilityResponse | null>(null);
  const [useFree, setUseFree] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  // Asked once, on mount. A patient who has just spent their last free call in another
  // tab is caught by the API's conditional update, not by re-asking here.
  React.useEffect(() => {
    let cancelled = false;

    void eligibilityAction(detail.doctor.id).then((result) => {
      if (cancelled || !result.ok) return;
      setEligibility(result.data);
      setUseFree(result.data.canBookFree);
    });

    return () => {
      cancelled = true;
    };
  }, [detail.doctor.id]);

  async function onSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);

    if (symptoms.trim().length < 10) {
      setError(t('errors.symptoms'));
      return;
    }

    setPending(true);
    try {
      const result = await bookAction({
        doctorId: detail.doctor.id,
        symptoms: symptoms.trim(),
        useFollowUpPlan: useFree,
      });

      if (!result.ok) {
        setError(
          result.code === 'PLAN_EXHAUSTED'
            ? t('errors.planExhausted')
            : result.code === 'FORBIDDEN'
              ? t('errors.unavailable')
              : t('errors.generic'),
        );
        return;
      }

      // Everything after this — payment, ringing, the call — happens on the
      // consultation screen, which is also where a client that lost its socket polls.
      router.push(`/consultations/${result.data.id}`);
    } finally {
      setPending(false);
    }
  }

  const fee = eligibility?.fee ?? detail.doctor.consultationFee;
  const free = useFree && eligibility?.canBookFree === true;

  return (
    <form className="mt-8 flex flex-col gap-5" onSubmit={onSubmit} noValidate>
      <div className="flex flex-col gap-1">
        <label htmlFor="symptoms" className="text-sm font-medium text-dg-text">
          {t('symptomsLabel')}
        </label>
        <p id="symptoms-help" className="text-sm text-dg-text-muted">
          {t('symptomsHelp')}
        </p>
        <textarea
          id="symptoms"
          rows={5}
          required
          value={symptoms}
          aria-describedby="symptoms-help"
          data-testid="booking-symptoms"
          onChange={(event) => setSymptoms(event.target.value)}
          className="w-full rounded-md border border-dg-border-strong bg-dg-surface-raised px-3 py-2 text-base text-dg-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dg-border-focus"
        />
      </div>

      {eligibility?.canBookFree ? (
        <Card data-testid="free-call-offer">
          <CardHeader>
            <CardTitle as="h2">{t('freeHeading')}</CardTitle>
          </CardHeader>
          <CardBody>
            <div className="flex gap-3">
              <input
                id="use-free"
                type="checkbox"
                checked={useFree}
                data-testid="use-free-call"
                onChange={(event) => setUseFree(event.target.checked)}
                className="mt-1 size-5 shrink-0 accent-dg-primary"
              />
              <label htmlFor="use-free" className="text-sm text-dg-text">
                {t('freeBody', { remaining: eligibility.remainingCalls ?? 0 })}
              </label>
            </div>
          </CardBody>
        </Card>
      ) : null}

      <p className="text-lg text-dg-text" data-testid="booking-fee">
        {free ? t('feeFree') : t('feeAmount', { amount: (fee / 100).toFixed(0) })}
      </p>

      {/*
        Telemedicine Practice Guidelines 2020: the emergency disclaimer belongs in the
        booking flow, where a patient is minutes away from expecting care.
      */}
      <p
        className="rounded-md border border-dg-border-subtle bg-dg-surface-sunken px-3 py-2 text-sm text-dg-text"
        data-testid="emergency-disclaimer"
      >
        {t('emergency')}
      </p>

      {error ? (
        <p role="alert" data-testid="booking-error" className="text-sm font-medium text-dg-danger">
          {error}
        </p>
      ) : null}

      <div>
        <Button type="submit" loading={pending} data-testid="booking-submit">
          {free ? t('bookFree') : t('bookPaid')}
        </Button>
      </div>
    </form>
  );
}
