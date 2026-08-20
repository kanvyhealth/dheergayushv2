import Link from 'next/link';

/**
 * The pieces every screen built after phase 11 is assembled from.
 *
 * They exist because the app had drifted into three visual tiers — a polished landing
 * page and doctor dashboard, a plain patient records page, and an admin console of bare
 * tables with unstyled `<select>`s inline in the cells. Rebuilding each new screen by
 * hand would have produced a fourth.
 *
 * Deliberately in the app rather than in `@dheergayush/ui`. That package is the shared
 * kit consumed by three portals and pinned by an axe scan in `phase-02.spec.ts`; these
 * are layout conventions — a page header, a stat tile, a money cell — that only this
 * app has an opinion about. Anything here that turns out to be genuinely universal can
 * move down later; moving up is the harder direction.
 *
 * Server components by default. Nothing here holds state, so nothing here needs to ship
 * JavaScript to the browser.
 */

// ------------------------------------------------------------------- page --

export function PageHeader({
  eyebrow,
  title,
  description,
  icon: Icon,
  actions,
  testId,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  icon?: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  actions?: React.ReactNode;
  testId?: string;
}): React.ReactElement {
  return (
    <header className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
      <div className="flex items-start gap-4">
        {Icon ? (
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-dg-saffron-100 bg-dg-clay-50 md:h-14 md:w-14">
            <Icon
              className="h-5 w-5 text-dg-saffron-600 md:h-6 md:w-6"
              aria-hidden="true"
              strokeWidth={1.5}
            />
          </span>
        ) : null}

        <div className="min-w-0">
          {eyebrow ? (
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-dg-saffron-600">
              {eyebrow}
            </p>
          ) : null}
          <h1
            className="font-display text-[clamp(1.5rem,2.6vw,2.25rem)] leading-tight text-dg-ink-900"
            data-testid={testId}
          >
            {title}
          </h1>
          {description ? (
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-dg-text-muted">
              {description}
            </p>
          ) : null}
        </div>
      </div>

      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function Panel({
  title,
  description,
  actions,
  children,
  className,
  testId,
}: {
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  testId?: string;
}): React.ReactElement {
  return (
    <section
      data-testid={testId}
      className={`landing-card overflow-hidden border-dg-border-subtle bg-white shadow-sm ${className ?? ''}`}
    >
      {title ? (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-dg-border-subtle px-5 py-4 md:px-6">
          <div className="min-w-0">
            <h2 className="font-display text-lg text-dg-ink-900">{title}</h2>
            {description ? (
              <p className="mt-1 text-sm leading-relaxed text-dg-text-muted">{description}</p>
            ) : null}
          </div>
          {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
        </div>
      ) : null}
      <div className="px-5 py-5 md:px-6">{children}</div>
    </section>
  );
}

// ------------------------------------------------------------------ money --

/**
 * Paise → rupees, at the boundary and nowhere else.
 *
 * The whole platform stores integer paise (CLAUDE.md rule 5); this is where that
 * becomes something a person reads. `en-IN` grouping, so ₹1,27,245 uses the lakh
 * separators an Indian reader expects rather than ₹127,245.
 *
 * The locale and grouping are pinned rather than left to the runtime, because this
 * renders on the server and again in the browser — and a text mismatch fails hydration
 * for the entire tree, which silently removes every event handler on the page.
 */
export function formatRupees(paise: number, options?: { decimals?: boolean }): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: options?.decimals ? 2 : 0,
    maximumFractionDigits: options?.decimals ? 2 : 0,
  }).format(paise / 100);
}

export function Money({
  paise,
  decimals,
  className,
  testId,
}: {
  paise: number;
  decimals?: boolean;
  className?: string;
  testId?: string;
}): React.ReactElement {
  return (
    <span className={`tabular-nums ${className ?? ''}`} data-testid={testId}>
      {formatRupees(paise, { decimals: decimals ?? false })}
    </span>
  );
}

/** Pinned locale and zone, for the same hydration reason as `formatRupees`. */
export function formatDate(iso: string, withTime = false): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
    timeZone: 'Asia/Kolkata',
  }).format(new Date(iso));
}

export function DateText({
  iso,
  withTime,
  className,
}: {
  iso: string | null | undefined;
  withTime?: boolean;
  className?: string;
}): React.ReactElement {
  if (!iso) return <span className={className}>—</span>;
  return <span className={className}>{formatDate(iso, withTime ?? false)}</span>;
}

// ------------------------------------------------------------------ tiles --

export type StatTone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger';

const STAT_TONES: Record<StatTone, string> = {
  neutral: 'border-dg-border-subtle bg-white',
  brand: 'border-dg-saffron-200 bg-dg-saffron-50/60',
  success: 'border-dg-tulsi-200 bg-dg-tulsi-50/60',
  warning: 'border-dg-saffron-200 bg-dg-clay-50',
  danger: 'border-dg-danger/30 bg-dg-danger-subtle',
};

/**
 * One figure, with the label it needs to be understood.
 *
 * `hint` exists because most numbers on these screens are ambiguous without it —
 * "₹1,27,245" is meaningless until it says whether it is gross or net, and a
 * practitioner who reads the wrong one plans around 15% they will not receive.
 */
export function Stat({
  label,
  value,
  hint,
  tone = 'neutral',
  testId,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: StatTone;
  testId?: string;
}): React.ReactElement {
  return (
    <div className={`rounded-xl border p-4 md:p-5 ${STAT_TONES[tone]}`} data-testid={testId}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-dg-text-muted">
        {label}
      </p>
      <p className="mt-2 font-display text-[clamp(1.375rem,2.2vw,1.875rem)] leading-none text-dg-ink-900">
        {value}
      </p>
      {hint ? <p className="mt-2 text-xs leading-relaxed text-dg-text-muted">{hint}</p> : null}
    </div>
  );
}

export function StatGrid({ children }: { children: React.ReactNode }): React.ReactElement {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 md:gap-4">{children}</div>
  );
}

// ----------------------------------------------------------------- states --

/**
 * The empty state.
 *
 * A named component because "no results" and "nothing here yet" are different messages
 * and both were previously a bare sentence in muted grey. A screen whose empty state is
 * an afterthought is a screen most users meet at its worst.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  testId,
}: {
  icon?: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  title: string;
  description?: string;
  action?: React.ReactNode;
  testId?: string;
}): React.ReactElement {
  return (
    <div
      className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-dg-border-subtle px-6 py-10 text-center"
      data-testid={testId}
    >
      {Icon ? (
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-dg-clay-50">
          <Icon className="h-5 w-5 text-dg-saffron-600" aria-hidden="true" strokeWidth={1.5} />
        </span>
      ) : null}
      <p className="font-display text-base text-dg-ink-900">{title}</p>
      {description ? (
        <p className="max-w-md text-sm leading-relaxed text-dg-text-muted">{description}</p>
      ) : null}
      {action}
    </div>
  );
}

export type PillTone = 'neutral' | 'success' | 'warning' | 'danger' | 'brand';

const PILL_TONES: Record<PillTone, string> = {
  neutral: 'border-dg-border-subtle bg-dg-surface-sunken text-dg-text-muted',
  success: 'border-dg-tulsi-200 bg-dg-tulsi-50 text-dg-tulsi-700',
  warning: 'border-dg-saffron-200 bg-dg-saffron-50 text-dg-saffron-700',
  danger: 'border-dg-danger/30 bg-dg-danger-subtle text-dg-danger',
  brand: 'border-dg-saffron-300 bg-dg-saffron-600 text-white',
};

export function Pill({
  tone = 'neutral',
  children,
  testId,
}: {
  tone?: PillTone;
  children: React.ReactNode;
  testId?: string;
}): React.ReactElement {
  return (
    <span
      data-testid={testId}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${PILL_TONES[tone]}`}
    >
      {children}
    </span>
  );
}

// ------------------------------------------------------------ definitions --

export function DefinitionList({
  items,
  columns = 2,
}: {
  items: { label: string; value: React.ReactNode; testId?: string }[];
  columns?: 1 | 2 | 3;
}): React.ReactElement {
  const grid =
    columns === 1 ? '' : columns === 3 ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2';

  return (
    <dl className={`grid gap-x-8 gap-y-5 ${grid}`}>
      {items.map((item) => (
        <div key={item.label}>
          <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-dg-text-muted">
            {item.label}
          </dt>
          <dd className="mt-1.5 text-sm text-dg-ink-900" data-testid={item.testId}>
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

// -------------------------------------------------------------- responsive --

/**
 * A table on a wide screen, a list of cards on a narrow one.
 *
 * The two are rendered from the same rows rather than the table being made to scroll.
 * An admin table squeezed onto a phone is unreadable however carefully it scrolls, and
 * this is the platform's most common narrow-screen failure — nine columns of order data
 * at 360px.
 */
export function ResponsiveTable<Row>({
  rows,
  columns,
  rowKey,
  card,
  empty,
  testId,
}: {
  rows: readonly Row[];
  columns: { key: string; header: string; align?: 'start' | 'end'; render: (row: Row) => React.ReactNode }[];
  rowKey: (row: Row) => string;
  card: (row: Row) => React.ReactNode;
  empty: React.ReactNode;
  testId?: string;
}): React.ReactElement {
  if (rows.length === 0) return <>{empty}</>;

  return (
    <div data-testid={testId}>
      {/* Wide: a real table. */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-dg-border-subtle">
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={`whitespace-nowrap px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-dg-text-muted ${
                    column.align === 'end' ? 'text-end' : 'text-start'
                  }`}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={rowKey(row)}
                className="border-b border-dg-border-subtle last:border-0 hover:bg-dg-clay-50/40"
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={`px-3 py-3 align-middle text-dg-text ${
                      column.align === 'end' ? 'text-end' : 'text-start'
                    }`}
                  >
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Narrow: cards, composed by the caller because only it knows what matters most. */}
      <ul className="grid gap-3 md:hidden">
        {rows.map((row) => (
          <li
            key={rowKey(row)}
            className="rounded-xl border border-dg-border-subtle bg-white p-4"
          >
            {card(row)}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ------------------------------------------------------------- navigation --

export function FilterLink({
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
          ? 'inline-flex min-h-touch items-center rounded-full border border-dg-saffron-600 bg-dg-saffron-600 px-4 py-1.5 text-sm font-medium text-white'
          : 'inline-flex min-h-touch items-center rounded-full border border-dg-border-subtle bg-white px-4 py-1.5 text-sm text-dg-text-muted transition-colors hover:border-dg-saffron-300 hover:text-dg-text'
      }
    >
      {label}
    </Link>
  );
}

export function Pagination({
  page,
  limit,
  total,
  hrefFor,
}: {
  page: number;
  limit: number;
  total: number;
  hrefFor: (page: number) => string;
}): React.ReactElement | null {
  const pages = Math.ceil(total / limit);
  if (pages <= 1) return null;

  const from = (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);

  return (
    <nav
      aria-label="Pagination"
      className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm"
    >
      <p className="text-dg-text-muted">
        {from}–{to} of {total}
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link href={hrefFor(page - 1)} className="landing-outline-btn min-h-touch px-4 py-1.5">
            Previous
          </Link>
        ) : null}
        {page < pages ? (
          <Link href={hrefFor(page + 1)} className="landing-outline-btn min-h-touch px-4 py-1.5">
            Next
          </Link>
        ) : null}
      </div>
    </nav>
  );
}
