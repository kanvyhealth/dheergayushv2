import Link from 'next/link';
import { Card, CardBody, CardHeader, CardTitle } from '@dheergayush/ui';
import type { AnalyticsMetric, AnalyticsReport } from '@dheergayush/client-ts';

import { withFreshSession } from '@/lib/session';
import { rupees } from '../format';

export const dynamic = 'force-dynamic';

const METRICS: { value: AnalyticsMetric; label: string; money: boolean }[] = [
  { value: 'revenue', label: 'Revenue by day', money: true },
  { value: 'consultations', label: 'Consultation funnel', money: false },
  { value: 'products', label: 'Top products by units', money: false },
  { value: 'doctors', label: 'Doctor performance', money: false },
];

export default async function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ metric?: string; from?: string; to?: string }>;
}): Promise<React.ReactElement> {
  const params = await searchParams;
  const metric = (params.metric ?? 'revenue') as AnalyticsMetric;
  const active = METRICS.find((entry) => entry.value === metric) ?? METRICS[0]!;

  const report = await withFreshSession((api) =>
    api.getAdminAnalytics(
      {
        metric,
        ...(params.from ? { from: params.from } : {}),
        ...(params.to ? { to: params.to } : {}),
      },
      { init: { cache: 'no-store' } },
    ),
  );

  return (
    <main id="main" className="dg-shell py-10">
      <h1 className="font-display text-3xl text-dg-text">Analytics</h1>
      <p className="mt-2 text-sm text-dg-text-muted">
        Last thirty days unless a range is given. Days are Indian calendar days.
      </p>

      <nav aria-label="Metric" className="mt-4 flex flex-wrap gap-2 text-sm">
        {METRICS.map((entry) => (
          <Link
            key={entry.value}
            href={`/admin/analytics?metric=${entry.value}`}
            aria-current={entry.value === metric ? 'page' : undefined}
            data-testid={`metric-${entry.value}`}
            className={
              entry.value === metric
                ? 'rounded-full border border-dg-border-strong bg-dg-surface-sunken px-3 py-1 text-dg-text'
                : 'rounded-full border border-dg-border-subtle px-3 py-1 text-dg-text-muted hover:text-dg-text'
            }
          >
            {entry.label}
          </Link>
        ))}
      </nav>

      <Card className="mt-8">
        <CardHeader>
          <CardTitle as="h2">{active.label}</CardTitle>
        </CardHeader>
        <CardBody>
          <p className="text-sm text-dg-text-muted">
            {metric === 'consultations' ? 'Booked in the window' : 'Total'}
          </p>
          <p className="font-display text-3xl text-dg-text" data-testid="analytics-total">
            {active.money ? rupees(report.total) : report.total}
          </p>

          <Series report={report} money={active.money} />
        </CardBody>
      </Card>

      {metric === 'consultations' ? (
        <p className="mt-4 max-w-2xl text-sm text-dg-text-muted">
          The funnel is cumulative: a completed consultation also rang and was also
          accepted, so it is counted at every stage it passed through. Counting only the
          current status would show zero ringing on a healthy day.
        </p>
      ) : null}
    </main>
  );
}

/**
 * A bar per point, drawn with CSS widths.
 *
 * No charting library. These are four small series with labels an operator reads
 * literally, and every value is also written out as text next to its bar — which is
 * what makes the whole thing usable with a screen reader, where a canvas chart is a
 * blank rectangle.
 */
function Series({
  report,
  money,
}: {
  report: AnalyticsReport;
  money: boolean;
}): React.ReactElement {
  if (report.series.length === 0) {
    return (
      <p className="mt-6 text-sm text-dg-text-muted" data-testid="analytics-empty">
        Nothing in this window.
      </p>
    );
  }

  const peak = Math.max(...report.series.map((point) => point.value), 1);

  return (
    <ol className="mt-6 flex flex-col gap-3" data-testid="analytics-series">
      {report.series.map((point) => (
        <li key={point.label} className="flex flex-col gap-1">
          <span className="flex justify-between gap-4 text-sm">
            <span className="text-dg-text">{point.label}</span>
            <span className="tabular-nums text-dg-text-muted">
              {money ? rupees(point.value) : point.value}
            </span>
          </span>
          <span
            aria-hidden="true"
            className="h-2 rounded-full bg-dg-surface-sunken"
          >
            <span
              className="block h-2 rounded-full bg-dg-accent"
              style={{ width: `${Math.max(2, (point.value / peak) * 100)}%` }}
            />
          </span>
        </li>
      ))}
    </ol>
  );
}
