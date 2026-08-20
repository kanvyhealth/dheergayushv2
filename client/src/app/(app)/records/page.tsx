import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Card, CardBody, CardHeader, CardTitle } from '@dheergayush/ui';
import type {
  Consultation,
  FollowUpPlan,
  MedicalReport,
  Order,
  Prescription,
} from '@dheergayush/client-ts';

import { ApiError, userApi } from '@/lib/session';
import { RecordsClient } from './records-client';

/**
 * The patient portal (phase 7, task 14).
 *
 * Everything a patient can take away from the platform in one place: their
 * consultations, the prescriptions issued from them, the reports they uploaded, and how
 * many free follow-up calls they have left.
 *
 * Server-rendered on every request. This is the page somebody opens to find a
 * prescription in a pharmacy queue, so it must be right on the first paint rather than
 * after four client-side fetches — and it must be right, not cached.
 */
export const dynamic = 'force-dynamic';

interface Records {
  consultations: Consultation[];
  prescriptions: Prescription[];
  reports: MedicalReport[];
  plans: FollowUpPlan[];
  orders: Order[];
}

async function load(): Promise<Records | null> {
  const api = await userApi();
  if (!api) return null;

  try {
    const init = { init: { cache: 'no-store' as const } };

    const [consultations, prescriptions, reports, plans, orders] = await Promise.all([
      api.listMyConsultations({ limit: 20 }, init),
      api.listMyPrescriptions({ limit: 20 }, init),
      api.listMyReports({}, init),
      api.listMyFollowUpPlans(init),
      api.listMyOrders({ limit: 20 }, init),
    ]);

    return {
      consultations: consultations.data,
      prescriptions: prescriptions.data,
      reports: reports.data,
      plans: plans.data,
      orders: orders.data,
    };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export default async function RecordsPage(): Promise<React.ReactElement> {
  const t = await getTranslations('records');
  const records = await load();

  if (!records) redirect('/login?next=/records');

  return (
    <main id="main" className="dg-shell py-12">
      <h1 className="font-display text-3xl text-dg-text" data-testid="records-heading">
        {t('heading')}
      </h1>
      <p className="mt-2 text-sm text-dg-text-muted">{t('intro')}</p>

      <Card className="mt-8">
        <CardHeader>
          <CardTitle as="h2">{t('plansHeading')}</CardTitle>
        </CardHeader>
        <CardBody>
          {records.plans.length === 0 ? (
            <p className="text-sm text-dg-text-muted" data-testid="plans-empty">
              {t('plansEmpty')}
            </p>
          ) : (
            <ul className="grid gap-2" data-testid="plan-list">
              {records.plans.map((plan) => (
                <li
                  key={plan.id}
                  data-testid="plan-item"
                  data-status={plan.status}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dg-border-subtle px-3 py-2 text-sm"
                >
                  {/*
                    Named, because a free follow-up is only good with the practitioner
                    who granted it. Four consultations produced four rows all reading
                    "3 of 3 free calls left" with nothing to tell them apart — a patient
                    could not see which Vaidya to call back.
                  */}
                  <span className="text-dg-text">
                    {plan.doctorName ? (
                      <span className="font-semibold text-dg-ink-900">{plan.doctorName}</span>
                    ) : null}
                    {plan.doctorName ? ' — ' : null}
                    {t('planRemaining', {
                      remaining: plan.totalFreeCalls - plan.usedFreeCalls,
                      total: plan.totalFreeCalls,
                    })}
                  </span>
                  <span className="text-dg-text-muted">
                    {t('planExpires', { date: formatDate(plan.expiresAt) })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      {/*
        Prescriptions and reports need a click to produce a signed URL, so they live in
        a client component. The *data* is still server-rendered — only the short-lived
        link is fetched on demand, because a URL that admits its holder to a
        prescription has no business sitting in cached HTML.
      */}
      <RecordsClient prescriptions={records.prescriptions} reports={records.reports} />

      {/* Order history (task 16). The timeline itself lives on the order page. */}
      <Card className="mt-8">
        <CardHeader>
          <CardTitle as="h2">{t('ordersHeading')}</CardTitle>
        </CardHeader>
        <CardBody>
          {records.orders.length === 0 ? (
            <p className="text-sm text-dg-text-muted" data-testid="orders-empty">
              {t('ordersEmpty')}
            </p>
          ) : (
            <ul className="grid gap-2" data-testid="order-list">
              {records.orders.map((order) => (
                <li
                  key={order.id}
                  data-testid="order-row"
                  data-status={order.status}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dg-border-subtle px-3 py-2 text-sm"
                >
                  {/*
                    `min-h-touch`, because this is the only way into the order and it
                    was a bare line of text about seventeen pixels tall on a phone.
                  */}
                  <a
                    href={`/orders/${order.id}`}
                    className="inline-flex min-h-touch items-center text-dg-text underline-offset-4 hover:underline"
                    data-testid="order-link"
                  >
                    {order.orderNumber}
                  </a>
                  <span className="text-dg-text-muted">{t(`orderStatus.${order.status}`)}</span>
                  <span className="text-dg-text">
                    ₹{(order.amounts.grandTotal / 100).toFixed(0)}
                  </span>
                  <span className="text-dg-text-muted">{formatDate(order.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      <Card className="mt-8">
        <CardHeader>
          <CardTitle as="h2">{t('consultationsHeading')}</CardTitle>
        </CardHeader>
        <CardBody>
          {records.consultations.length === 0 ? (
            <p className="text-sm text-dg-text-muted" data-testid="consultations-empty">
              {t('consultationsEmpty')}
            </p>
          ) : (
            <ul className="grid gap-2" data-testid="consultation-list">
              {records.consultations.map((consultation) => (
                <li
                  key={consultation.id}
                  data-testid="consultation-item"
                  data-status={consultation.status}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dg-border-subtle px-3 py-2 text-sm"
                >
                  <a
                    href={`/consultations/${consultation.id}`}
                    className="inline-flex min-h-touch items-center text-dg-text underline-offset-4 hover:underline"
                  >
                    {consultation.snapshot.doctorName}
                  </a>
                  <span className="text-dg-text-muted">{formatDate(consultation.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </main>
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
