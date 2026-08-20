import { Wallet } from 'lucide-react';
import type { DoctorPayoutList, PayoutSummary } from '@dheergayush/client-ts';

import {
  DateText,
  EmptyState,
  FilterLink,
  Money,
  PageHeader,
  Panel,
  Pill,
  ResponsiveTable,
} from '@/components/ui/primitives';
import { withFreshSession } from '@/lib/session';
import { CreatePayout, PayoutDecision } from './payout-actions';

export const dynamic = 'force-dynamic';

const STATUSES = ['pending', 'processing', 'paid', 'cancelled'] as const;

/**
 * Doctor earnings and payout tracking.
 *
 * **The platform does not transfer money.** The patient pays the company; the company
 * pays each practitioner by bank transfer or UPI, outside this system. This screen is
 * the ledger that says which consultations a given transfer covered, so both sides can
 * reconcile — and so a practitioner asking "was I paid for the 14th?" has an answer.
 *
 * Two halves, because they answer different questions. The summary is "who do we owe
 * right now"; the batch list is "what have we already done about it".
 */
export default async function AdminPayoutsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; doctorId?: string }>;
}): Promise<React.ReactElement> {
  const params = await searchParams;
  const status = STATUSES.includes(params.status as (typeof STATUSES)[number])
    ? (params.status as (typeof STATUSES)[number])
    : undefined;

  const [summary, payouts] = await Promise.all([
    withFreshSession((api) =>
      api.adminPayoutSummary({}, { init: { cache: 'no-store' } }),
    ) as Promise<PayoutSummary>,
    withFreshSession((api) =>
      api.adminListPayouts(
        { limit: 50, ...(status ? { status } : {}), ...(params.doctorId ? { doctorId: params.doctorId } : {}) },
        { init: { cache: 'no-store' } },
      ),
    ) as Promise<DoctorPayoutList>,
  ]);

  const owed = summary.data.reduce((total, row) => total + row.pendingPayout, 0);

  return (
    <main id="main" className="dg-shell space-y-5 py-6 md:space-y-6 md:py-8">
      <PageHeader
        icon={Wallet}
        eyebrow="Practitioners"
        title="Payouts"
        description="What each practitioner has earned, and what the company has paid them. Transfers happen outside this platform; this is the record of them."
        testId="payouts-heading"
      />

      <Panel
        title="Owed right now"
        description={`Across all practitioners, in the last 30 days. Total outstanding: ${owed === 0 ? 'nothing' : ''}`}
        testId="payout-summary"
        actions={owed > 0 ? <Money paise={owed} className="font-display text-xl text-dg-ink-900" /> : null}
      >
        <ResponsiveTable
          rows={summary.data}
          rowKey={(row) => row.doctorId}
          empty={
            <EmptyState
              icon={Wallet}
              title="Nobody has earned anything in this period"
              description="Completed, paid, unrefunded consultations appear here with what the practitioner is owed."
              testId="payout-summary-empty"
            />
          }
          columns={[
            { key: 'doctor', header: 'Practitioner', render: (row) => row.doctorName },
            {
              key: 'count',
              header: 'Consultations',
              align: 'end',
              render: (row) => row.consultations,
            },
            {
              key: 'gross',
              header: 'Patients paid',
              align: 'end',
              render: (row) => <Money paise={row.gross} />,
            },
            {
              key: 'commission',
              header: 'Platform',
              align: 'end',
              render: (row) => (
                <span className="text-dg-text-muted">
                  <Money paise={row.commission} />
                </span>
              ),
            },
            {
              key: 'net',
              header: 'Doctor share',
              align: 'end',
              render: (row) => <Money paise={row.net} />,
            },
            {
              key: 'pending',
              header: 'Owed',
              align: 'end',
              render: (row) => (
                <Money
                  paise={row.pendingPayout}
                  className="font-semibold text-dg-ink-900"
                  testId={`owed-${row.doctorId}`}
                />
              ),
            },
            {
              key: 'paid',
              header: 'Paid',
              align: 'end',
              render: (row) => (
                <span className="text-dg-text-muted">
                  <Money paise={row.paidOut} />
                </span>
              ),
            },
            {
              key: 'create',
              header: '',
              render: (row) =>
                row.pendingPayout > 0 ? (
                  <CreatePayout doctorId={row.doctorId} doctorName={row.doctorName} />
                ) : null,
            },
          ]}
          card={(row) => (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-3">
                <p className="font-medium text-dg-ink-900">{row.doctorName}</p>
                <Money paise={row.pendingPayout} className="font-semibold text-dg-ink-900" />
              </div>
              <p className="text-xs text-dg-text-muted">
                {row.consultations} consultation{row.consultations === 1 ? '' : 's'} · gross{' '}
                <Money paise={row.gross} /> · platform <Money paise={row.commission} />
              </p>
              {row.pendingPayout > 0 ? (
                <CreatePayout doctorId={row.doctorId} doctorName={row.doctorName} />
              ) : null}
            </div>
          )}
        />
      </Panel>

      <Panel title="Payout batches" testId="payout-batches">
        <nav aria-label="Filter" className="mb-4 flex flex-wrap gap-2">
          <FilterLink href="/admin/payouts" label="All" active={!status} />
          {STATUSES.map((value) => (
            <FilterLink
              key={value}
              href={`/admin/payouts?status=${value}`}
              label={value}
              active={status === value}
              testId={`filter-payouts-${value}`}
            />
          ))}
        </nav>

        <ResponsiveTable
          rows={payouts.data}
          rowKey={(payout) => payout.id}
          empty={
            <EmptyState
              icon={Wallet}
              title="No payout batches yet"
              description="Create one from the table above once a practitioner has earnings owed."
              testId="payout-batches-empty"
            />
          }
          columns={[
            { key: 'doctor', header: 'Practitioner', render: (payout) => payout.doctorName },
            {
              key: 'period',
              header: 'Period',
              render: (payout) => (
                <span className="whitespace-nowrap text-dg-text-muted">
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
              render: (payout) => (
                <span data-testid={`payout-status-${payout.id}`}>
                  <StatusPill status={payout.status} />
                </span>
              ),
            },
            {
              key: 'reference',
              header: 'Reference',
              render: (payout) => (
                <span className="text-dg-text-muted">{payout.reference || '—'}</span>
              ),
            },
            {
              key: 'act',
              header: 'Actions',
              render: (payout) =>
                payout.status === 'paid' || payout.status === 'cancelled' ? (
                  <span className="text-xs text-dg-text-muted">Settled</span>
                ) : (
                  <PayoutDecision payoutId={payout.id} />
                ),
            },
          ]}
          card={(payout) => (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-dg-ink-900">{payout.doctorName}</p>
                  <p className="text-xs text-dg-text-muted">
                    <DateText iso={payout.periodFrom} /> – <DateText iso={payout.periodTo} /> ·{' '}
                    {payout.consultationCount} consultation
                    {payout.consultationCount === 1 ? '' : 's'}
                  </p>
                </div>
                <StatusPill status={payout.status} />
              </div>
              <Money paise={payout.net} className="font-semibold text-dg-ink-900" />
              {payout.status === 'paid' || payout.status === 'cancelled' ? null : (
                <PayoutDecision payoutId={payout.id} />
              )}
            </div>
          )}
        />
      </Panel>
    </main>
  );
}

function StatusPill({ status }: { status: string }): React.ReactElement {
  const tone =
    status === 'paid'
      ? 'success'
      : status === 'cancelled'
        ? 'danger'
        : status === 'processing'
          ? 'brand'
          : 'warning';

  return <Pill tone={tone}>{status}</Pill>;
}
