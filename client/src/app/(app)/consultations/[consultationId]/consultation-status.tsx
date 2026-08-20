'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Badge, Button } from '@dheergayush/ui';
import {
  SERVER_EVENTS,
  SHARED_CONSTANTS,
  type Consultation,
  type PaymentOrderResponse,
} from '@dheergayush/client-ts';

import { useRealtimeEvent } from '@/lib/realtime';
import { ReportUploader } from '../../report-uploader';
import { CallStage } from './call-stage';
import { ClinicalPanel } from './clinical-panel';
import { CompletedSummary } from './completed-summary';
import { ConsultationWorkspace } from './consultation-workspace';
import { cancelConsultationAction, refreshConsultationAction } from './actions';
import {
  paymentOrderAction,
  simulateSandboxPaymentAction,
  verifyPaymentAction,
} from '../../book/[doctorId]/actions';
import { openRazorpayCheckout } from '@/lib/razorpay-checkout';
import { isSandboxPaymentOrder } from '@/lib/payment-mode';

/**
 * The live consultation screen — payment, ringing, and what happened next.
 *
 * **It polls as well as listening.** Every server→client event in the contract declares
 * a REST equivalent precisely so a client that missed one recovers, and this is that
 * client: the socket is an optimisation and `GET /consultations/{id}` is the truth. A
 * screen that only listened would leave a patient watching a spinner after a dropped
 * connection, which is indistinguishable from "I paid and nothing happened".
 */
export function ConsultationStatus({
  initial,
  role,
  agoraConfigured,
}: {
  initial: Consultation;
  role: 'patient' | 'doctor' | 'admin';
  agoraConfigured: boolean;
}): React.ReactElement {
  const t = useTranslations('consultation');
  const router = useRouter();

  const [consultation, setConsultation] = React.useState(initial);
  const [order, setOrder] = React.useState<PaymentOrderResponse | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const settled = TERMINAL.includes(consultation.status);

  // Any consultation event for this id is a reason to re-read, whatever it said. The
  // payload is a hint; the API is the answer.
  const onEvent = React.useCallback(
    (payload: { consultationId?: string }) => {
      if (payload.consultationId === consultation.id) void refresh();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [consultation.id],
  );

  useRealtimeEvent(SERVER_EVENTS.CONSULTATION_ACCEPTED, onEvent);
  useRealtimeEvent(SERVER_EVENTS.CONSULTATION_REJECTED, onEvent);
  useRealtimeEvent(SERVER_EVENTS.CONSULTATION_TIMEOUT, onEvent);
  useRealtimeEvent(SERVER_EVENTS.CONSULTATION_CANCELLED, onEvent);
  useRealtimeEvent(SERVER_EVENTS.CONSULTATION_COMPLETED, onEvent);
  useRealtimeEvent(SERVER_EVENTS.CONSULTATION_PARTICIPANT_JOINED, onEvent);
  useRealtimeEvent(SERVER_EVENTS.CONSULTATION_PARTICIPANT_LEFT, onEvent);

  async function refresh(): Promise<void> {
    const result = await refreshConsultationAction(consultation.id);
    if (result.ok) setConsultation(result.data);
  }

  // The polling fallback. Stops once the consultation reaches a state nothing moves
  // out of — polling a completed consultation forever is just load.
  React.useEffect(() => {
    if (settled) return;

    const timer = setInterval(() => {
      void refresh();
    }, SHARED_CONSTANTS.CONSULTATION_POLL_INTERVAL_MS);

    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled, consultation.id]);

  async function openPayment(): Promise<void> {
    setError(null);
    setBusy(true);

    try {
      const result = await paymentOrderAction(consultation.id);
      if (!result.ok) {
        setError(t('errors.paymentFailed'));
        return;
      }

      setOrder(result.data);

      if (isSandboxPaymentOrder(result.data)) return;

      try {
        await openRazorpayCheckout(result.data, {
          doctorName: consultation.snapshot.doctorName,
          onSuccess: async (response) => {
            await verifyPaymentAction({
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            await waitForPaymentConfirmation();
          },
        });
      } catch (checkoutError) {
        if (checkoutError instanceof Error && checkoutError.message === 'checkout_dismissed') {
          return;
        }
        setError(
          checkoutError instanceof Error ? checkoutError.message : t('errors.paymentFailed'),
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function confirmSandboxPayment(): Promise<void> {
    if (!order) return;

    setError(null);
    setBusy(true);

    try {
      const result = await simulateSandboxPaymentAction(order.razorpayOrderId);
      if (!result.ok) {
        setError(t('errors.paymentFailed'));
        return;
      }

      await waitForPaymentConfirmation();
    } finally {
      setBusy(false);
    }
  }

  /** Poll until the webhook moves the consultation out of `awaiting_payment`. */
  async function waitForPaymentConfirmation(): Promise<void> {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const result = await refreshConsultationAction(consultation.id);
      if (result.ok && result.data.status !== 'awaiting_payment') {
        setConsultation(result.data);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 1_000));
    }
  }

  async function cancel(): Promise<void> {
    setBusy(true);
    try {
      const result = await cancelConsultationAction(consultation.id);
      if (result.ok) {
        setConsultation(result.data);
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-testid="consultation-status" data-status={consultation.status}>
      <div className="flex flex-wrap items-center gap-3">
        <span data-testid="status-badge">
          <Badge tone={toneFor(consultation.status)}>{t(`status.${consultation.status}`)}</Badge>
        </span>
        <span className="text-sm text-dg-text-muted">
          {t('withDoctor', { name: consultation.snapshot.doctorName })}
        </span>
      </div>

      <p className="mt-4 text-dg-text" data-testid="status-explanation">
        {t(`explain.${consultation.status}`)}
      </p>

      {consultation.status === 'awaiting_payment' ? (
        <div className="mt-6">
          <Button loading={busy} data-testid="open-payment" onClick={() => void openPayment()}>
            {t('pay', { amount: (consultation.snapshot.fee / 100).toFixed(0) })}
          </Button>

          {order ? (
            <div className="mt-4 rounded-md border border-dg-border-subtle bg-dg-surface-sunken p-4">
              <p className="text-sm text-dg-text" data-testid="order-id">
                {t('orderCreated', { id: order.razorpayOrderId })}
              </p>
              {order && isSandboxPaymentOrder(order) ? (
                /*
                  No real checkout to open. Saying so plainly beats a button that opens
                  nothing — and it is the same honesty the API applies, where the
                  sandbox is loud in the logs and refused outright in production.
                */
                <>
                  <p className="mt-2 text-sm text-dg-text-muted" data-testid="sandbox-notice">
                    {t('sandboxNotice')}
                  </p>
                  <Button
                    className="mt-3"
                    loading={busy}
                    data-testid="confirm-sandbox-payment"
                    onClick={() => void confirmSandboxPayment()}
                  >
                    {t('confirmSandboxPayment')}
                  </Button>
                </>
              ) : order ? (
                <Button
                  className="mt-3"
                  loading={busy}
                  data-testid="open-checkout"
                  onClick={() => void openPayment()}
                >
                  {t('openCheckout')}
                </Button>
              ) : null}
              {order && !isSandboxPaymentOrder(order) ? (
                <p className="mt-2 text-sm text-dg-text-muted">{t('awaitingWebhook')}</p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/*
        The call. Rendered for `accepted` as well as `in_call`, because joining is what
        *causes* `in_call` — waiting for the status to change first would be waiting for
        something only this component can do.

        A practitioner gets the full workspace: the patient's history on one side, the
        clinical form on the other, and the video between them. Everyone else gets the
        call on its own, which is all a patient needs and all an admin monitoring a
        stuck call is entitled to.
      */}
      {consultation.status === 'accepted' || consultation.status === 'in_call' ? (
        role === 'doctor' ? (
          <ConsultationWorkspace
            consultation={consultation}
            agoraConfigured={agoraConfigured}
            onChanged={setConsultation}
          />
        ) : (
          <CallStage
            consultation={consultation}
            role={role}
            agoraConfigured={agoraConfigured}
            onChanged={setConsultation}
          />
        )
      ) : null}

      {/*
        The patient's reports.

        Offered from the moment the consultation exists and until the call ends — a
        patient told "bring your blood test" mid-call must be able to attach it there
        and then, not only before booking.
      */}
      {role === 'patient' && ATTACHABLE.includes(consultation.status) ? (
        <section className="mt-8" data-testid="patient-reports">
          <h2 className="font-display text-lg text-dg-text">{t('reportsHeading')}</h2>
          <p className="mt-1 text-sm text-dg-text-muted">{t('reportsIntro')}</p>
          <div className="mt-3">
            <ReportUploader consultationId={consultation.id} initial={[]} />
          </div>
        </section>
      ) : null}

      {/*
        After the call, the clinical panel on its own.

        During the call it is one column of the workspace above; here it is the whole
        width, because notes get tidied and corrections get issued when nobody is
        waiting. Same component, so the form does not change shape under the doctor.
      */}
      {role === 'doctor' && consultation.status === 'completed' ? (
        <ClinicalPanel consultation={consultation} />
      ) : null}

      {/*
        The post-call summary.

        It used to say the prescription "will appear in your records" and stop there,
        which left the patient to go and find it. It now waits for the prescription and
        links straight to it — and to ordering the medicines on it — because that is the
        next thing the patient actually wants to do.
      */}
      {consultation.status === 'completed' && role === 'patient' ? (
        <CompletedSummary consultation={consultation} />
      ) : null}

      {error ? (
        <p role="alert" data-testid="consultation-error" className="mt-4 text-sm font-medium text-dg-danger">
          {error}
        </p>
      ) : null}

      {CANCELLABLE.includes(consultation.status) ? (
        <div className="mt-6">
          <Button variant="ghost" loading={busy} data-testid="cancel-consultation" onClick={() => void cancel()}>
            {t('cancel')}
          </Button>
        </div>
      ) : null}

      {consultation.refundId ? (
        <p className="mt-6 text-sm text-dg-success" data-testid="refund-note">
          {t('refunded', { amount: (consultation.snapshot.fee / 100).toFixed(0) })}
        </p>
      ) : null}
    </div>
  );
}

const TERMINAL = ['completed', 'refunded', 'rejected', 'timeout', 'cancelled'];
const CANCELLABLE = ['created', 'awaiting_payment', 'ringing'];

/** A patient may attach reports right up to the end of the call, not only before it. */
const ATTACHABLE = ['created', 'awaiting_payment', 'ringing', 'accepted', 'in_call'];

/**
 * When the Vaidya's panel appears.
 *
 * `completed` is included: notes get tidied and a correction gets issued after the
 * call, and locking the panel the moment the call ends would push that work off the
 * platform and onto paper.
 */
const CLINICAL = ['in_call', 'completed'];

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

function toneFor(status: string): 'success' | 'warning' | 'danger' | 'neutral' | 'brand' {
  if (status === 'completed') return 'success';
  if (status === 'ringing' || status === 'accepted' || status === 'in_call') return 'brand';
  if (status === 'awaiting_payment' || status === 'created') return 'warning';
  return 'neutral';
}
