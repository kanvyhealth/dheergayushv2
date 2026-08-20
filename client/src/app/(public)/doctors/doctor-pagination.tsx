import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';

import { current, type SearchParams } from './doctor-filter-params';

export function DoctorPagination({
  params,
  page,
  limit,
  total,
  labels,
}: {
  params: SearchParams;
  page: number;
  limit: number;
  total: number;
  labels: { previous: string; next: string };
}): React.ReactElement | null {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  if (totalPages <= 1) return null;

  const pages = buildPageNumbers(page, totalPages);

  return (
    <nav
      aria-label="Pagination"
      className="mt-10 flex items-center justify-center gap-1"
      data-testid="doctors-pagination"
    >
      <PageLink
        href={pageHref(params, page - 1)}
        disabled={page <= 1}
        label={labels.previous}
        testId="pagination-prev"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
      </PageLink>

      {pages.map((entry, index) =>
        entry === '…' ? (
          <span key={`gap-${index}`} className="px-2 text-sm text-dg-text-muted" aria-hidden="true">
            …
          </span>
        ) : (
          <Link
            key={entry}
            href={pageHref(params, entry)}
            aria-current={entry === page ? 'page' : undefined}
            data-testid={`pagination-page-${entry}`}
            className={[
              'inline-flex h-9 min-w-9 items-center justify-center rounded-full text-sm font-medium transition',
              entry === page
                ? 'bg-dg-saffron-600 text-white'
                : 'text-dg-ink-900 hover:bg-dg-clay-100',
            ].join(' ')}
          >
            {entry}
          </Link>
        ),
      )}

      <PageLink
        href={pageHref(params, page + 1)}
        disabled={page >= totalPages}
        label={labels.next}
        testId="pagination-next"
      >
        <ChevronRight className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
      </PageLink>
    </nav>
  );
}

function PageLink({
  href,
  disabled,
  label,
  testId,
  children,
}: {
  href: string;
  disabled: boolean;
  label: string;
  testId: string;
  children: React.ReactNode;
}): React.ReactElement {
  if (disabled) {
    return (
      <span
        aria-disabled="true"
        data-testid={testId}
        className="inline-flex h-9 w-9 items-center justify-center rounded-full text-dg-text-muted opacity-40"
      >
        <span className="sr-only">{label}</span>
        {children}
      </span>
    );
  }

  return (
    <Link
      href={href}
      data-testid={testId}
      className="inline-flex h-9 w-9 items-center justify-center rounded-full text-dg-ink-900 transition hover:bg-dg-clay-100"
    >
      <span className="sr-only">{label}</span>
      {children}
    </Link>
  );
}

function pageHref(params: SearchParams, page: number): string {
  const next = new URLSearchParams();

  for (const [name, raw] of Object.entries(params)) {
    if (typeof raw === 'string' && raw && name !== 'page') next.set(name, raw);
  }

  if (page > 1) next.set('page', String(page));

  const query = next.toString();
  return query ? `/doctors?${query}` : '/doctors';
}

function buildPageNumbers(currentPage: number, totalPages: number): Array<number | '…'> {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  if (currentPage <= 3) return [1, 2, 3, '…', totalPages];
  if (currentPage >= totalPages - 2) return [1, '…', totalPages - 2, totalPages - 1, totalPages];

  return [1, '…', currentPage, '…', totalPages];
}

export function parsePage(params: SearchParams): number {
  const raw = current(params, 'page');
  if (!raw) return 1;
  const page = Number.parseInt(raw, 10);
  return Number.isFinite(page) && page > 0 ? page : 1;
}
