import Link from 'next/link';
import { Building2, Search } from 'lucide-react';
import type { Franchise, FranchiseFacets, FranchiseList } from '@dheergayush/client-ts';

import {
  DateText,
  EmptyState,
  FilterLink,
  PageHeader,
  Panel,
  Pagination,
  Pill,
  ResponsiveTable,
} from '@/components/ui/primitives';
import { withFreshSession } from '@/lib/session';
import { FranchiseEditor } from './franchise-editor';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 25;

/**
 * Franchise management.
 *
 * A directory, deliberately. Franchises do not own doctors, hold revenue, fulfil orders
 * or have logins in this phase — the hierarchy is being established first, and the
 * business logic that hangs off it can be added when there is some. There is no
 * `franchiseId` on practitioners for the same reason: a field nothing writes is how the
 * verification-documents field sat dead for eight phases.
 *
 * The hierarchy is State → District → Franchise, filtered from facets derived from the
 * data itself, so a filter can never offer a region with nothing behind it.
 */
export default async function AdminFranchisesPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    q?: string;
    state?: string;
    district?: string;
    status?: string;
  }>;
}): Promise<React.ReactElement> {
  const params = await searchParams;
  const page = Math.max(1, Number(params.page) || 1);
  const q = params.q?.trim() || undefined;
  const status = params.status === 'active' || params.status === 'inactive' ? params.status : undefined;

  const [franchises, facets] = await Promise.all([
    withFreshSession((api) =>
      api.adminListFranchises(
        {
          page,
          limit: PAGE_SIZE,
          ...(q ? { q } : {}),
          ...(params.state ? { state: params.state } : {}),
          ...(params.district ? { district: params.district } : {}),
          ...(status ? { status } : {}),
        },
        { init: { cache: 'no-store' } },
      ),
    ) as Promise<FranchiseList>,
    withFreshSession((api) =>
      api.adminFranchiseFacets({ init: { cache: 'no-store' } }),
    ) as Promise<FranchiseFacets>,
  ]);

  const query = (overrides: Record<string, string | undefined>): string => {
    const next = new URLSearchParams();
    const merged = { q, state: params.state, district: params.district, status, ...overrides };

    for (const [key, value] of Object.entries(merged)) {
      if (value) next.set(key, value);
    }

    const search = next.toString();
    return search ? `/admin/franchises?${search}` : '/admin/franchises';
  };

  return (
    <main id="main" className="dg-shell space-y-5 py-6 md:space-y-6 md:py-8">
      <PageHeader
        icon={Building2}
        eyebrow="Network"
        title="Franchises"
        description="Dheergayush centres by state and district. A directory for now — franchises do not yet own practitioners or orders."
        testId="franchises-heading"
      />

      <Panel title="Add a franchise" testId="franchise-create">
        <FranchiseEditor mode="create" />
      </Panel>

      <Panel title="All franchises" testId="franchise-list">
        <form method="get" role="search" action="/admin/franchises" className="mb-4 flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-[10px] uppercase tracking-[0.12em] text-dg-text-muted">
            Search
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-dg-text-muted"
                aria-hidden="true"
                strokeWidth={1.5}
              />
              <input
                name="q"
                type="search"
                defaultValue={q ?? ''}
                placeholder="Name, code, city or contact"
                data-testid="franchise-search"
                className="h-10 w-64 rounded-lg border border-dg-border-subtle bg-white pl-9 pr-3 text-sm text-dg-text"
              />
            </div>
          </label>

          <label className="flex flex-col gap-1 text-[10px] uppercase tracking-[0.12em] text-dg-text-muted">
            State
            <select
              name="state"
              defaultValue={params.state ?? ''}
              data-testid="franchise-filter-state"
              className="h-10 rounded-lg border border-dg-border-subtle bg-white px-2 text-sm text-dg-text"
            >
              <option value="">All states</option>
              {facets.states.map((state) => (
                <option key={state} value={state}>
                  {state}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-[10px] uppercase tracking-[0.12em] text-dg-text-muted">
            District
            <select
              name="district"
              defaultValue={params.district ?? ''}
              data-testid="franchise-filter-district"
              className="h-10 rounded-lg border border-dg-border-subtle bg-white px-2 text-sm text-dg-text"
            >
              <option value="">All districts</option>
              {facets.districts.map((district) => (
                <option key={district} value={district}>
                  {district}
                </option>
              ))}
            </select>
          </label>

          <button type="submit" className="landing-solid-btn min-h-touch px-6">
            Apply
          </button>
          <Link href="/admin/franchises" className="landing-outline-btn min-h-touch px-5">
            Clear
          </Link>
        </form>

        <nav aria-label="Status" className="mb-4 flex flex-wrap gap-2">
          <FilterLink href={query({ status: undefined })} label="All" active={!status} />
          <FilterLink
            href={query({ status: 'active' })}
            label="Active"
            active={status === 'active'}
            testId="filter-franchise-active"
          />
          <FilterLink
            href={query({ status: 'inactive' })}
            label="Inactive"
            active={status === 'inactive'}
            testId="filter-franchise-inactive"
          />
        </nav>

        <ResponsiveTable
          rows={franchises.data}
          rowKey={(franchise) => franchise.id}
          empty={
            <EmptyState
              icon={Building2}
              title="No franchises match"
              description="Add one above, or clear the filters."
              testId="franchises-empty"
            />
          }
          columns={[
            {
              key: 'name',
              header: 'Franchise',
              render: (franchise) => (
                <div>
                  <p className="font-medium text-dg-ink-900">{franchise.name}</p>
                  {franchise.code ? (
                    <p className="text-xs text-dg-text-muted">{franchise.code}</p>
                  ) : null}
                </div>
              ),
            },
            {
              key: 'region',
              header: 'Region',
              render: (franchise) => (
                <span className="text-dg-text-muted">
                  {franchise.district}, {franchise.state}
                </span>
              ),
            },
            {
              key: 'contact',
              header: 'Contact',
              render: (franchise) => (
                <div className="text-sm">
                  <p>{franchise.contactPerson || '—'}</p>
                  {franchise.contactPhone ? (
                    <p className="text-xs text-dg-text-muted">{franchise.contactPhone}</p>
                  ) : null}
                </div>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              render: (franchise) => (
                <span data-testid={`franchise-status-${franchise.id}`}>
                  <Pill tone={franchise.status === 'active' ? 'success' : 'neutral'}>
                    {franchise.status}
                  </Pill>
                </span>
              ),
            },
            {
              key: 'added',
              header: 'Added',
              render: (franchise) => <DateText iso={franchise.createdAt} />,
            },
            {
              key: 'edit',
              header: '',
              render: (franchise) => <FranchiseEditor mode="edit" franchise={franchise} />,
            },
          ]}
          card={(franchise: Franchise) => (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-dg-ink-900">{franchise.name}</p>
                  <p className="text-xs text-dg-text-muted">
                    {franchise.district}, {franchise.state}
                  </p>
                </div>
                <Pill tone={franchise.status === 'active' ? 'success' : 'neutral'}>
                  {franchise.status}
                </Pill>
              </div>
              {franchise.contactPerson ? (
                <p className="text-xs text-dg-text-muted">
                  {franchise.contactPerson}
                  {franchise.contactPhone ? ` · ${franchise.contactPhone}` : ''}
                </p>
              ) : null}
              <FranchiseEditor mode="edit" franchise={franchise} />
            </div>
          )}
        />

        <Pagination
          page={franchises.meta.page}
          limit={franchises.meta.limit}
          total={franchises.meta.total}
          hrefFor={(next) => query({ page: String(next) })}
        />
      </Panel>
    </main>
  );
}
