import Link from 'next/link';
import { Badge, Table } from '@dheergayush/ui';
import type { Product } from '@dheergayush/client-ts';

import { withFreshSession } from '@/lib/session';
import { rupees } from '../format';
import { AdjustStock, Delist } from './inventory-actions';

export const dynamic = 'force-dynamic';

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ lowStock?: string; q?: string }>;
}): Promise<React.ReactElement> {
  const params = await searchParams;
  const lowStock = params.lowStock === 'true';

  const result = await withFreshSession((api) =>
    api.adminListProducts(
      { limit: 100, ...(lowStock ? { lowStock: true } : {}), ...(params.q ? { q: params.q } : {}) },
      { init: { cache: 'no-store' } },
    ),
  );

  return (
    <main id="main" className="dg-shell py-10">
      <h1 className="font-display text-3xl text-dg-text">Inventory</h1>
      <p className="mt-2 max-w-2xl text-sm text-dg-text-muted">
        Stock only moves through an adjustment with a note. &ldquo;Delivery of 60
        received&rdquo; and &ldquo;12 damaged, written off&rdquo; are the same arithmetic
        and very different facts, and the audit log keeps both.
      </p>

      <nav aria-label="Filter" className="mt-4 flex gap-2 text-sm">
        <Link
          href="/admin/products"
          aria-current={!lowStock ? 'page' : undefined}
          className={
            !lowStock
              ? 'rounded-full border border-dg-border-strong bg-dg-surface-sunken px-3 py-1 text-dg-text'
              : 'rounded-full border border-dg-border-subtle px-3 py-1 text-dg-text-muted hover:text-dg-text'
          }
        >
          All
        </Link>
        <Link
          href="/admin/products?lowStock=true"
          data-testid="filter-low-stock"
          aria-current={lowStock ? 'page' : undefined}
          className={
            lowStock
              ? 'rounded-full border border-dg-border-strong bg-dg-surface-sunken px-3 py-1 text-dg-text'
              : 'rounded-full border border-dg-border-subtle px-3 py-1 text-dg-text-muted hover:text-dg-text'
          }
        >
          Low stock
        </Link>
      </nav>

      <div className="mt-8">
        <Table<Product>
          caption="Products, alphabetical"
          captionHidden
          rowKey={(row) => row.id}
          rows={result.data}
          emptyMessage={lowStock ? 'Nothing is running low.' : 'No products.'}
          columns={[
            {
              key: 'name',
              header: 'Product',
              render: (row) => (
                <div>
                  <p className="text-dg-text" data-testid={`admin-product-${row.id}`}>
                    {row.name}
                  </p>
                  <p className="text-xs text-dg-text-muted">
                    {row.brand} · {row.sku}
                  </p>
                </div>
              ),
            },
            {
              key: 'price',
              header: 'Price',
              align: 'end',
              render: (row) => <span className="whitespace-nowrap">{rupees(row.price)}</span>,
            },
            {
              key: 'stock',
              header: 'Stock',
              align: 'end',
              render: (row) => (
                <span
                  className="flex items-center justify-end gap-2"
                  data-testid={`stock-${row.id}`}
                >
                  {row.stock}
                  {/*
                    Compared against the product's own threshold, not a global number. A
                    fast-moving churna and a rarely-ordered taila do not run low at the
                    same count.
                  */}
                  {row.stock <= (row.lowStockThreshold ?? 5) ? (
                    <Badge tone="warning">Low</Badge>
                  ) : null}
                </span>
              ),
            },
            {
              key: 'flags',
              header: 'Flags',
              render: (row) => (
                <span className="flex flex-wrap gap-1">
                  {row.requiresPrescription ? <Badge tone="warning">Rx</Badge> : null}
                  {row.isActive === false ? (
                    <span data-testid={`delisted-${row.id}`}>
                      <Badge tone="neutral">Delisted</Badge>
                    </span>
                  ) : null}
                </span>
              ),
            },
            {
              key: 'adjust',
              header: 'Adjust stock',
              render: (row) => <AdjustStock productId={row.id} />,
            },
            {
              key: 'delist',
              header: '',
              render: (row) =>
                row.isActive === false ? (
                  <span className="text-sm text-dg-text-muted">—</span>
                ) : (
                  <Delist productId={row.id} />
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
