import Link from 'next/link';
import { Table } from '@dheergayush/ui';
import type { AuditLog } from '@dheergayush/client-ts';

import { withFreshSession } from '@/lib/session';
import { stamp } from '../format';

export const dynamic = 'force-dynamic';

/** The entity kinds worth a filter chip. Anything else is reachable by typing a filter. */
const ENTITY_TYPES = [
  'consultation',
  'order',
  'payment',
  'refund',
  'prescription',
  'product',
  'review',
  'doctorProfile',
  'user',
  'settings',
];

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<{
    entityType?: string;
    action?: string;
    actorId?: string;
    entityId?: string;
    page?: string;
  }>;
}): Promise<React.ReactElement> {
  const params = await searchParams;
  const page = Number(params.page) || 1;

  const result = await withFreshSession((api) =>
    api.adminListAuditLogs(
      {
        page,
        limit: 50,
        ...(params.entityType ? { entityType: params.entityType } : {}),
        ...(params.action ? { action: params.action } : {}),
        ...(params.actorId ? { actorId: params.actorId } : {}),
        ...(params.entityId ? { entityId: params.entityId } : {}),
      },
      { init: { cache: 'no-store' } },
    ),
  );

  const pages = Math.max(1, Math.ceil(result.meta.total / result.meta.limit));

  return (
    <main id="main" className="dg-shell py-10">
      <h1 className="font-display text-3xl text-dg-text">Audit log</h1>

      {/*
        Said in the interface, not only in a design document.

        `auditLogs` has no update or delete path anywhere in the codebase — `AuditService`
        exposes `record()` and nothing else — and there is deliberately no edit or delete
        control on this page. Somebody reading a row needs to know that what they are
        looking at cannot have been altered, including by them.
      */}
      <p className="mt-2 max-w-2xl text-sm text-dg-text-muted" data-testid="audit-append-only">
        Append-only. Entries cannot be edited or deleted, by anyone, including from here.
      </p>

      <nav aria-label="Filter by entity" className="mt-4 flex flex-wrap gap-2 text-sm">
        <FilterLink href="/admin/audit" label="Everything" active={!params.entityType} />
        {ENTITY_TYPES.map((value) => (
          <FilterLink
            key={value}
            href={`/admin/audit?entityType=${value}`}
            label={value}
            active={params.entityType === value}
          />
        ))}
      </nav>

      <div className="mt-8">
        <Table<AuditLog>
          caption="Audit entries, newest first"
          captionHidden
          rowKey={(row) => row.id}
          rows={result.data}
          emptyMessage="No entries match."
          columns={[
            {
              key: 'when',
              header: 'When',
              render: (row) => <span className="whitespace-nowrap">{stamp(row.createdAt)}</span>,
            },
            {
              key: 'actor',
              header: 'Who',
              render: (row) => (
                <div>
                  <p>{row.actorRole}</p>
                  {row.actorId ? (
                    <Link
                      href={`/admin/audit?actorId=${row.actorId}`}
                      className="text-xs text-dg-text-muted underline underline-offset-2"
                    >
                      {row.actorId.slice(-8)}
                    </Link>
                  ) : (
                    // No actor means a sweeper, a webhook or a scheduled job did it.
                    // Worth distinguishing: "nobody decided this" is a real answer.
                    <p className="text-xs text-dg-text-muted">automatic</p>
                  )}
                </div>
              ),
            },
            {
              key: 'action',
              header: 'What',
              render: (row) => (
                <Link
                  href={`/admin/audit?action=${encodeURIComponent(row.action)}`}
                  data-testid={`audit-action-${row.id}`}
                  className="underline underline-offset-2"
                >
                  {row.action}
                </Link>
              ),
            },
            {
              key: 'entity',
              header: 'To what',
              render: (row) => (
                <Link
                  href={`/admin/audit?entityId=${row.entityId}`}
                  className="text-xs underline underline-offset-2"
                >
                  {row.entityType} · {row.entityId.slice(-8)}
                </Link>
              ),
            },
          ]}
        />
      </div>

      <div className="mt-4 flex items-center justify-between text-sm text-dg-text-muted">
        <span>
          Page {result.meta.page} of {pages} · {result.meta.total} entries
        </span>
        <span className="flex gap-3">
          {page > 1 ? (
            <Link href={pageHref(params, page - 1)} className="underline underline-offset-2">
              Previous
            </Link>
          ) : null}
          {page < pages ? (
            <Link
              href={pageHref(params, page + 1)}
              data-testid="audit-next"
              className="underline underline-offset-2"
            >
              Next
            </Link>
          ) : null}
        </span>
      </div>
    </main>
  );
}

/** Keeps the active filters when paging. Dropping them is the classic pagination bug. */
function pageHref(params: Record<string, string | undefined>, page: number): string {
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value && key !== 'page') query.set(key, value);
  }

  query.set('page', String(page));
  return `/admin/audit?${query.toString()}`;
}

function FilterLink({
  href,
  label,
  active,
}: {
  href: string;
  label: string;
  active: boolean;
}): React.ReactElement {
  return (
    <Link
      href={href}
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
