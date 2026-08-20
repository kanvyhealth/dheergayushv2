import Link from 'next/link';
import { Badge, Table } from '@dheergayush/ui';
import type { DeletionRequest, DeletionRequestStatus } from '@dheergayush/client-ts';

import { withFreshSession } from '@/lib/session';
import { stamp } from '../format';
import { DecideErasure } from './decide-erasure';

export const dynamic = 'force-dynamic';

export default async function AdminPrivacyPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}): Promise<React.ReactElement> {
  const params = await searchParams;
  const status = (params.status ?? 'pending') as DeletionRequestStatus;

  const result = await withFreshSession((api) =>
    api.listDeletionRequests({ status, limit: 50 }, { init: { cache: 'no-store' } }),
  );

  return (
    <main id="main" className="dg-shell py-10">
      <h1 className="font-display text-3xl text-dg-text">Erasure requests</h1>

      {/*
        The consequence is stated on the page that carries it out, not left to a policy
        document somebody has to remember exists. Completing one of these is
        irreversible and the operator is entitled to know exactly what it does before
        they press it.
      */}
      <div className="mt-4 max-w-2xl rounded-md border border-dg-border-subtle bg-dg-surface-sunken p-4 text-sm text-dg-text">
        <p className="font-medium">What completing a request does</p>
        <p className="mt-2 text-dg-text-muted">
          Name, phone, email, date of birth, saved addresses and registered devices are
          erased and the account can no longer be signed into. Consultations,
          prescriptions, orders and invoices are <strong>kept</strong> — the Telemedicine
          Practice Guidelines and tax law require it — but are detached from the person.
          The consent record is kept as the evidence we were entitled to hold what was
          erased. It cannot be undone.
        </p>
      </div>

      <nav aria-label="Filter" className="mt-6 flex gap-2 text-sm">
        {(['pending', 'completed', 'rejected'] as const).map((value) => (
          <Link
            key={value}
            href={`/admin/privacy?status=${value}`}
            aria-current={status === value ? 'page' : undefined}
            data-testid={`filter-erasure-${value}`}
            className={
              status === value
                ? 'rounded-full border border-dg-border-strong bg-dg-surface-sunken px-3 py-1 text-dg-text'
                : 'rounded-full border border-dg-border-subtle px-3 py-1 text-dg-text-muted hover:text-dg-text'
            }
          >
            {value}
          </Link>
        ))}
      </nav>

      <div className="mt-8">
        <Table<DeletionRequest>
          caption="Erasure requests, oldest first"
          captionHidden
          rowKey={(row) => row.id}
          rows={result.items}
          emptyMessage="Nothing waiting."
          columns={[
            {
              key: 'requested',
              header: 'Requested',
              render: (row) => <span className="whitespace-nowrap">{stamp(row.requestedAt)}</span>,
            },
            {
              key: 'reason',
              header: 'Their reason',
              render: (row) => (
                <p className="max-w-md whitespace-pre-wrap" data-testid={`erasure-reason-${row.id}`}>
                  {row.reason ?? <span className="text-dg-text-muted">Not given.</span>}
                </p>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              render: (row) => (
                <span data-testid={`erasure-status-${row.id}`}>
                  <Badge
                    tone={
                      row.status === 'completed'
                        ? 'success'
                        : row.status === 'rejected'
                          ? 'danger'
                          : 'warning'
                    }
                  >
                    {row.status}
                  </Badge>
                </span>
              ),
            },
            {
              key: 'action',
              header: 'Decision',
              render: (row) =>
                row.status === 'pending' ? (
                  <DecideErasure requestId={row.id} />
                ) : (
                  <span className="text-sm text-dg-text-muted">
                    {row.actionedAt ? stamp(row.actionedAt) : '—'}
                  </span>
                ),
            },
          ]}
        />
      </div>
    </main>
  );
}
