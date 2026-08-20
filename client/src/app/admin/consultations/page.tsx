import Link from 'next/link';
import { Badge, Table } from '@dheergayush/ui';
import type { Consultation, ConsultationStatus } from '@dheergayush/client-ts';

import { withFreshSession } from '@/lib/session';
import { stamp } from '../format';
import { ForceEnd } from './force-end';

export const dynamic = 'force-dynamic';

const STATUSES: ConsultationStatus[] = [
  'created',
  'awaiting_payment',
  'ringing',
  'accepted',
  'in_call',
  'completed',
  'rejected',
  'timeout',
  'cancelled',
  'failed',
  'refunded',
];

/** Which statuses read as trouble at a glance. */
function tone(status: string): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'completed') return 'success';
  if (status === 'in_call' || status === 'ringing') return 'warning';
  if (status === 'failed' || status === 'timeout' || status === 'rejected') return 'danger';
  return 'neutral';
}

export default async function AdminConsultationsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; stuck?: string }>;
}): Promise<React.ReactElement> {
  const params = await searchParams;
  const stuckOnly = params.stuck === 'true';

  const result = await withFreshSession((api) =>
    api.adminListConsultations(
      {
        limit: 50,
        ...(stuckOnly ? { stuck: true } : {}),
        ...(params.status && !stuckOnly ? { status: params.status as ConsultationStatus } : {}),
      },
      { init: { cache: 'no-store' } },
    ),
  );

  return (
    <main id="main" className="dg-shell py-10">
      <h1 className="font-display text-3xl text-dg-text">Consultations</h1>

      {/*
        Filters are links, not client state — the same decision as the doctor search and
        the catalogue. An operator can bookmark "stuck calls" and send the URL to a
        colleague, and the back button works for free.
      */}
      <nav aria-label="Filter" className="mt-4 flex flex-wrap gap-2 text-sm">
        <FilterLink href="/admin/consultations" label="All" active={!params.status && !stuckOnly} />
        <FilterLink
          href="/admin/consultations?stuck=true"
          label="Stuck calls"
          active={stuckOnly}
          testId="filter-stuck"
        />
        {STATUSES.map((status) => (
          <FilterLink
            key={status}
            href={`/admin/consultations?status=${status}`}
            label={status.replace(/_/g, ' ')}
            active={params.status === status && !stuckOnly}
          />
        ))}
      </nav>

      {stuckOnly ? (
        <p className="mt-4 text-sm text-dg-text-muted" data-testid="stuck-explainer">
          Calls marked <code>in_call</code> where neither side has sent a heartbeat inside
          the grace window. The sweeper ends and refunds these automatically; anything
          listed here for more than a few minutes means the sweeper is not running.
        </p>
      ) : null}

      <div className="mt-8">
        <Table<Consultation>
          caption="Consultations, newest first"
          captionHidden
          rowKey={(row) => row.id}
          rows={result.data}
          emptyMessage={stuckOnly ? 'No stuck calls. Good.' : 'Nothing here.'}
          columns={[
            {
              key: 'created',
              header: 'Booked',
              render: (row) => <span className="whitespace-nowrap">{stamp(row.createdAt)}</span>,
            },
            {
              key: 'status',
              header: 'Status',
              render: (row) => (
                <span data-testid={`consultation-status-${row.id}`}>
                  <Badge tone={tone(row.status)}>{row.status.replace(/_/g, ' ')}</Badge>
                </span>
              ),
            },
            { key: 'type', header: 'Type', render: (row) => row.type.replace(/_/g, ' ') },
            {
              key: 'id',
              header: 'Reference',
              // The id, not the patient's name. This screen is a queue of incidents and
              // it does not need to identify anybody to do its job — CLAUDE.md rule 8
              // is about logs, but the same reasoning applies to a screen support staff
              // leave open on a shared desk.
              render: (row) => <code className="text-xs">{row.id}</code>,
            },
            {
              key: 'action',
              header: 'Action',
              render: (row) =>
                row.status === 'in_call' || row.status === 'accepted' || row.status === 'ringing' ? (
                  <ForceEnd consultationId={row.id} />
                ) : (
                  <span className="text-sm text-dg-text-muted">—</span>
                ),
            },
          ]}
        />
      </div>

      <p className="mt-4 text-sm text-dg-text-muted">
        Showing {result.data.length} of {result.meta.total}.
      </p>
    </main>
  );
}

function FilterLink({
  href,
  label,
  active,
  testId,
}: {
  href: string;
  label: string;
  active: boolean;
  testId?: string;
}): React.ReactElement {
  return (
    <Link
      href={href}
      {...(testId ? { 'data-testid': testId } : {})}
      aria-current={active ? 'page' : undefined}
      className={
        active
          ? 'rounded-full border border-dg-border-strong bg-dg-surface-sunken px-3 py-1 text-dg-text'
          : 'rounded-full border border-dg-border-subtle px-3 py-1 text-dg-text-muted hover:text-dg-text'
      }
    >
      {label}
    </Link>
  );
}
