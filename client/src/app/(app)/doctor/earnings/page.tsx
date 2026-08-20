import Link from 'next/link';
import { redirect } from 'next/navigation';
import { IndianRupee, Landmark, TrendingUp, Wallet } from 'lucide-react';
import type { DoctorPayoutList, EarningsReport } from '@dheergayush/client-ts';

import {
  DateText,
  EmptyState,
  FilterLink,
  Money,
  PageHeader,
  Panel,
  Pill,
  ResponsiveTable,
  Stat,
  StatGrid,
  formatRupees,
} from '@/components/ui/primitives';
import { ApiError, userApi } from '@/lib/session';

export const dynamic = 'force-dynamic';

/** The ranges offered, and what each means as a `from`. */
const RANGES = {
  week: { label: 'Last 7 days', days: 7 },
  month: { label: 'Last 30 days', days: 30 },
  quarter: { label: 'Last 90 days', days: 90 },
  year: { label: 'Last 12 months', days: 365 },
} as const;

type RangeKey = keyof typeof RANGES;

interface EarningsPage {
  report: EarningsReport;
  payouts: DoctorPayoutList;
}

async function load(range: RangeKey): Promise<EarningsPage | null | 'forbidden'> {
  const api = await userApi();
  if (!api) return null;

  const to = new Date();
  const from = new Date(to.getTime() - RANGES[range].days * 86_400_000);

  try {
    const init = { init: { cache: 'no-store' as const } };

    const [report, payouts] = await Promise.all([
      api.getMyEarnings({ from: from.toISOString(), to: to.toISOString() }, init),
      api.listMyPayouts({ limit: 10 }, init),
    ]);

    return { report, payouts };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 403 || error.status === 404) return 'forbidden';
      if (error.status === 401) return null;
    }
    throw error;
  }
}

/**
 * What the practitioner earned, and what has actually been paid.
 *
 * The screen is built around one distinction, because getting it wrong is a dispute
 * about money: **gross is what the patient paid, net is what the practitioner
 * receives.** Every figure says which it is, the commission is shown as its own line
 * rather than buried in the arithmetic, and the two payout states — owed but not yet
 * transferred, and transferred — are separate tiles rather than one ambiguous total.
 *
 * Free follow-ups are counted and never valued. A practitioner who sees "11
 * consultations" against a month's earnings needs to know that three of them were the
 * free follow-ups they agreed to give, or the average per consultation reads as a pay
 * cut nobody made.
 */
export default async function DoctorEarningsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}): Promise<React.ReactElement> {
  const params = await searchParams;
  const range: RangeKey =
    params.range && params.range in RANGES ? (params.range as RangeKey) : 'month';

  const result = await load(range);

  if (result === null) redirect('/login?next=/doctor/earnings');
  if (result === 'forbidden') redirect('/home');

  const { report, payouts } = result;
  const { summary } = report;

  const commissionPercent =
    report.lines.length > 0 ? (report.lines[0]?.commissionBps ?? 0) / 100 : null;

  return (
    <main id="main" className="min-h-screen bg-dg-surface-sunken">
      <div className="dg-shell space-y-5 py-6 md:space-y-6 md:py-8">
        <PageHeader
          icon={IndianRupee}
          eyebrow="Your practice"
          title="Earnings"
          description="What patients paid, what the platform kept, and what has reached you."
          testId="earnings-heading"
        />

        <nav aria-label="Range" className="flex flex-wrap gap-2">
          {(Object.keys(RANGES) as RangeKey[]).map((key) => (
            <FilterLink
              key={key}
              href={`/doctor/earnings?range=${key}`}
              label={RANGES[key].label}
              active={range === key}
              testId={`range-${key}`}
            />
          ))}
        </nav>

        <StatGrid>
          <Stat
            label="You earned"
            value={<Money paise={summary.net} />}
            hint={`After the platform's share${commissionPercent === null ? '' : ` of ${commissionPercent}%`}.`}
            tone="success"
            testId="earnings-net"
          />
          <Stat
            label="Patients paid"
            value={<Money paise={summary.gross} />}
            hint="Gross consultation fees for this period."
            testId="earnings-gross"
          />
          <Stat
            label="Platform share"
            value={<Money paise={summary.commission} />}
            hint="Deducted from the gross above."
            testId="earnings-commission"
          />
          <Stat
            label="Consultations"
            value={summary.consultations}
            hint={
              summary.freeFollowUps > 0
                ? `Plus ${summary.freeFollowUps} free follow-up${summary.freeFollowUps === 1 ? '' : 's'}, which earn nothing.`
                : 'Paid consultations that were completed and not refunded.'
            }
            testId="earnings-count"
          />
        </StatGrid>

        <div className="grid gap-5 lg:grid-cols-2">
          <Stat
            label="Awaiting payout"
            value={<Money paise={summary.pendingPayout} />}
            hint="Earned in this period and not yet transferred to you."
            tone="warning"
            testId="earnings-pending"
          />
          <Stat
            label="Already paid out"
            value={<Money paise={summary.paidOut} />}
            hint="Earned in this period and settled by the company."
            tone="brand"
            testId="earnings-paid"
          />
        </div>

        {report.buckets.length > 0 ? (
          <Panel title="Over time" description={`Net earnings, by ${bucketUnit(report.buckets)}.`}>
            <EarningsChart buckets={report.buckets} unit={bucketUnit(report.buckets)} />
          </Panel>
        ) : null}

        <Panel
          title="Consultations"
          description="Every paid consultation that earned in this period."
          testId="earnings-lines"
        >
          <ResponsiveTable
            rows={report.lines}
            rowKey={(line) => line.consultationId}
            empty={
              <EmptyState
                icon={TrendingUp}
                title="Nothing earned in this period"
                description="Completed paid consultations appear here with what each one earned. Free follow-ups and refunded consultations do not."
                testId="earnings-empty"
              />
            }
            columns={[
              {
                key: 'patient',
                header: 'Patient',
                render: (line) => (
                  <Link
                    href={`/consultations/${line.consultationId}`}
                    className="text-dg-text-link underline-offset-4 hover:underline"
                  >
                    {line.patientName || 'Patient'}
                  </Link>
                ),
              },
              {
                key: 'at',
                header: 'Completed',
                render: (line) => <DateText iso={line.at} withTime />,
              },
              {
                key: 'gross',
                header: 'Patient paid',
                align: 'end',
                render: (line) => <Money paise={line.gross} />,
              },
              {
                key: 'commission',
                header: 'Platform',
                align: 'end',
                render: (line) => (
                  <span className="text-dg-text-muted">
                    −<Money paise={line.commission} />
                  </span>
                ),
              },
              {
                key: 'net',
                header: 'You earned',
                align: 'end',
                render: (line) => (
                  <Money paise={line.net} className="font-semibold text-dg-ink-900" />
                ),
              },
              {
                key: 'payout',
                header: 'Payout',
                render: (line) => <PayoutPill status={line.payoutStatus} />,
              },
            ]}
            card={(line) => (
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-dg-ink-900">
                      {line.patientName || 'Patient'}
                    </p>
                    <p className="text-xs text-dg-text-muted">
                      <DateText iso={line.at} withTime />
                    </p>
                  </div>
                  <PayoutPill status={line.payoutStatus} />
                </div>
                <dl className="grid grid-cols-3 gap-2 border-t border-dg-border-subtle pt-2 text-xs">
                  <div>
                    <dt className="text-dg-text-muted">Paid</dt>
                    <dd className="mt-0.5 tabular-nums">{formatRupees(line.gross)}</dd>
                  </div>
                  <div>
                    <dt className="text-dg-text-muted">Platform</dt>
                    <dd className="mt-0.5 tabular-nums">−{formatRupees(line.commission)}</dd>
                  </div>
                  <div>
                    <dt className="text-dg-text-muted">You</dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-dg-ink-900">
                      {formatRupees(line.net)}
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          />
        </Panel>

        <Panel
          title="Payouts"
          description="Transfers the company has recorded against your earnings."
          testId="payout-history"
        >
          <ResponsiveTable
            rows={payouts.data}
            rowKey={(payout) => payout.id}
            empty={
              <EmptyState
                icon={Wallet}
                title="No payouts yet"
                description="When the company settles your earnings, each transfer appears here with its reference."
                testId="payouts-empty"
              />
            }
            columns={[
              {
                key: 'period',
                header: 'Period',
                render: (payout) => (
                  <span className="whitespace-nowrap">
                    <DateText iso={payout.periodFrom} /> – <DateText iso={payout.periodTo} />
                  </span>
                ),
              },
              {
                key: 'count',
                header: 'Consultations',
                align: 'end',
                render: (payout) => payout.consultationCount,
              },
              {
                key: 'net',
                header: 'Amount',
                align: 'end',
                render: (payout) => (
                  <Money paise={payout.net} className="font-semibold text-dg-ink-900" />
                ),
              },
              {
                key: 'status',
                header: 'Status',
                render: (payout) => <PayoutPill status={payout.status} />,
              },
              {
                key: 'reference',
                header: 'Reference',
                render: (payout) => (
                  <span className="text-dg-text-muted">{payout.reference || '—'}</span>
                ),
              },
              {
                key: 'paidAt',
                header: 'Paid',
                render: (payout) => <DateText iso={payout.paidAt} />,
              },
            ]}
            card={(payout) => (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <Money paise={payout.net} className="font-semibold text-dg-ink-900" />
                  <PayoutPill status={payout.status} />
                </div>
                <p className="text-xs text-dg-text-muted">
                  <DateText iso={payout.periodFrom} /> – <DateText iso={payout.periodTo} /> ·{' '}
                  {payout.consultationCount} consultation
                  {payout.consultationCount === 1 ? '' : 's'}
                </p>
                {payout.reference ? (
                  <p className="text-xs text-dg-text-muted">Ref {payout.reference}</p>
                ) : null}
              </div>
            )}
          />

          <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-dg-text-muted">
            <Landmark className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" strokeWidth={1.5} />
            Payments are made by the company outside this platform. This is the record of
            them — check your{' '}
            <Link href="/doctor/profile" className="text-dg-text-link underline-offset-4 hover:underline">
              payout details
            </Link>{' '}
            are current.
          </p>
        </Panel>
      </div>
    </main>
  );
}

function PayoutPill({ status }: { status: string }): React.ReactElement {
  const tone =
    status === 'paid'
      ? 'success'
      : status === 'cancelled'
        ? 'danger'
        : status === 'processing'
          ? 'brand'
          : 'warning';

  const label =
    status === 'unpaid' ? 'Awaiting payout' : status.charAt(0).toUpperCase() + status.slice(1);

  return <Pill tone={tone}>{label}</Pill>;
}

/**
 * Whether the server bucketed by day or by month.
 *
 * Read off the label shape (`2026-08-16` vs `2026-08`) rather than by re-deriving the
 * window threshold here. The server has already made that call; a second copy of the
 * rule is a second thing to get out of step.
 */
function bucketUnit(buckets: readonly { label: string }[]): 'day' | 'month' {
  return (buckets[0]?.label.length ?? 10) <= 7 ? 'month' : 'day';
}

/**
 * A bar per bucket, drawn with divs.
 *
 * No charting library: this is one series of positive integers, and the smallest chart
 * package would be a larger download than the entire page. Heights are percentages of
 * the tallest bar, so the shape is honest even though the axis is not labelled.
 *
 * The API zero-fills the window, so quiet days arrive as real buckets with `net: 0`.
 * Those must draw as **nothing** — a minimum bar height applied to them turns an empty
 * fortnight into a low plateau, which claims earnings that did not happen.
 */
function EarningsChart({
  buckets,
  unit,
}: {
  buckets: { label: string; net: number; consultations: number }[];
  unit: 'day' | 'month';
}): React.ReactElement {
  const peak = Math.max(...buckets.map((bucket) => bucket.net), 1);

  return (
    <div className="overflow-x-auto">
      <ul className="flex min-w-full items-end gap-1" style={{ height: '9rem' }}>
        {buckets.map((bucket) => {
          // Floor of 4% for anything non-zero so a small day is still visible; exactly
          // 0 for a day that earned nothing.
          const height = bucket.net === 0 ? 0 : Math.max(4, Math.round((bucket.net / peak) * 100));

          return (
            <li
              key={bucket.label}
              /*
                `h-full` is load-bearing. The bar's height is a percentage, which
                resolves against its parent — and a flex item in an `items-end` row is
                sized by its content, so without this the `<li>` is a few pixels tall
                and every bar renders invisible. Found in browser QA; the numbers were
                right and the chart was blank.
              */
              className="flex h-full min-w-[0.75rem] flex-1 flex-col items-center justify-end gap-1"
              title={`${bucket.label}: ${formatRupees(bucket.net)} from ${bucket.consultations} consultation${bucket.consultations === 1 ? '' : 's'}`}
            >
              <span
                className="w-full rounded-t bg-dg-saffron-500"
                style={{ height: `${height}%` }}
                aria-hidden="true"
              />
              <span className="whitespace-nowrap text-[10px] text-dg-text-muted">
                {bucket.label.slice(-2)}
              </span>
            </li>
          );
        })}
      </ul>
      {/* The chart is decoration; the table below it is the accessible record. */}
      <p className="mt-2 text-xs text-dg-text-muted">
        Net earnings per {unit}. Exact figures are in the table below.
      </p>
    </div>
  );
}
