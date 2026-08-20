import Link from 'next/link';
import { Badge, Table } from '@dheergayush/ui';
import type { Order, OrderStatus } from '@dheergayush/client-ts';

import { withFreshSession } from '@/lib/session';
import { rupees, stamp } from '../format';
import { Advance, Dispatch } from './fulfilment-actions';

export const dynamic = 'force-dynamic';

/**
 * What an order may move to next, mirrored from `order.state-machine.ts`.
 *
 * A copy, and knowingly so: the API refuses an illegal transition regardless, so this
 * is a convenience that keeps an operator from being told "no" — not a second
 * definition of the rule. Where the two disagree the API wins, visibly, with its own
 * message shown next to the row.
 */
const NEXT: Partial<Record<OrderStatus, OrderStatus[]>> = {
  confirmed: ['packed', 'cancelled'],
  packed: ['shipped', 'cancelled'],
  shipped: ['out_for_delivery', 'delivered'],
  out_for_delivery: ['delivered'],
};

const QUEUES: OrderStatus[] = [
  'confirmed',
  'packed',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
];

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}): Promise<React.ReactElement> {
  const params = await searchParams;
  // Confirmed by default — paid, unpacked, and the only queue with work in it.
  const status = (params.status ?? 'confirmed') as OrderStatus;

  const result = await withFreshSession((api) =>
    api.adminListOrders({ status, limit: 50 }, { init: { cache: 'no-store' } }),
  );

  return (
    <main id="main" className="dg-shell py-10">
      <h1 className="font-display text-3xl text-dg-text">Fulfilment</h1>
      <p className="mt-2 text-sm text-dg-text-muted">
        Oldest first inside a queue. The oldest order is the one already being waited on.
      </p>

      <nav aria-label="Queue" className="mt-4 flex flex-wrap gap-2 text-sm">
        {QUEUES.map((value) => (
          <Link
            key={value}
            href={`/admin/orders?status=${value}`}
            aria-current={status === value ? 'page' : undefined}
            data-testid={`queue-${value}`}
            className={
              status === value
                ? 'rounded-full border border-dg-border-strong bg-dg-surface-sunken px-3 py-1 text-dg-text'
                : 'rounded-full border border-dg-border-subtle px-3 py-1 text-dg-text-muted hover:text-dg-text'
            }
          >
            {value.replace(/_/g, ' ')}
          </Link>
        ))}
      </nav>

      <div className="mt-8">
        <Table<Order>
          caption="Orders in the selected queue"
          captionHidden
          rowKey={(row) => row.id}
          rows={result.data}
          emptyMessage="Nothing in this queue."
          columns={[
            {
              key: 'order',
              header: 'Order',
              render: (row) => (
                <div>
                  <p data-testid={`order-number-${row.id}`}>{row.orderNumber}</p>
                  <p className="text-xs text-dg-text-muted">{stamp(row.createdAt)}</p>
                </div>
              ),
            },
            {
              key: 'items',
              header: 'Items',
              render: (row) => (
                <ul className="text-sm">
                  {row.items.map((item) => (
                    <li key={`${row.id}-${item.productId}`}>
                      {item.quantity}× {item.name}
                    </li>
                  ))}
                </ul>
              ),
            },
            {
              key: 'total',
              header: 'Total',
              align: 'end',
              render: (row) => (
                <span className="whitespace-nowrap">{rupees(row.amounts.grandTotal)}</span>
              ),
            },
            {
              key: 'ship',
              header: 'Ship to',
              // City and pincode only. A packing bench screen does not need a full
              // address on it, and the picking slip already has one.
              render: (row) => (
                <span className="text-sm">
                  {row.address.city}, {row.address.pincode}
                </span>
              ),
            },
            {
              key: 'delivery',
              header: 'Tracking',
              render: (row) =>
                row.delivery?.awb ? (
                  <span className="text-xs" data-testid={`awb-${row.id}`}>
                    {row.delivery.partner} · {row.delivery.awb}
                  </span>
                ) : (
                  <span className="whitespace-nowrap"><Badge tone="neutral">Not booked</Badge></span>
                ),
            },
            {
              key: 'action',
              header: 'Move to',
              render: (row) => {
                const next = NEXT[row.status] ?? [];
                if (next.length === 0) {
                  return <span className="text-sm text-dg-text-muted">—</span>;
                }

                return (
                  <div className="flex flex-col gap-2">
                    <Advance orderId={row.id} next={next} />
                    {row.status === 'packed' && !row.delivery?.awb ? (
                      <Dispatch orderId={row.id} />
                    ) : null}
                  </div>
                );
              },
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
