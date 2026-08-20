'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Badge, Button } from '@dheergayush/ui';
import { SERVER_EVENTS, SHARED_CONSTANTS, type Order } from '@dheergayush/client-ts';

import { useRealtimeEvent } from '@/lib/realtime';
import { cancelOrderAction, invoiceUrlAction, orderAction } from '../../store-actions';

/** Where the customer can still stop it themselves. Mirrors the server's rule. */
const CANCELLABLE = ['pending_payment', 'confirmed'];

/** Every status, in fulfilment order, for the timeline rail. */
const FULFILMENT: Order['status'][] = [
  'pending_payment',
  'confirmed',
  'packed',
  'shipped',
  'out_for_delivery',
  'delivered',
];

/**
 * The order, live.
 *
 * **It polls as well as listening**, exactly like the consultation screen and for the
 * same reason: `order:status` is an optimisation and `GET /orders/{id}` is the truth.
 * This is also the screen somebody sits on immediately after paying, watching for the
 * webhook to land — a socket that never connected must not leave them looking at
 * "awaiting payment" for a confirmed order.
 *
 * The **cancel button mirrors the server's rule rather than owning it.** The API
 * refuses a cancellation after `packed` whatever this component thinks; hiding the
 * button early is a courtesy, and the 409 is the control.
 */
export function OrderDetail({ initial }: { initial: Order }): React.ReactElement {
  const t = useTranslations('order');

  const [order, setOrder] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const settled = ['delivered', 'cancelled', 'returned', 'refunded'].includes(order.status);

  const refresh = React.useCallback(async (): Promise<void> => {
    const result = await orderAction(order.id);
    if (result.ok) setOrder(result.data);
  }, [order.id]);

  useRealtimeEvent<{ orderId?: string }>(SERVER_EVENTS.ORDER_STATUS, (payload) => {
    if (payload.orderId === order.id) void refresh();
  });

  // The polling half. Stops once nothing more will happen — polling a delivered order
  // forever is just load.
  React.useEffect(() => {
    if (settled) return;

    const timer = setInterval(() => void refresh(), SHARED_CONSTANTS.CONSULTATION_POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [settled, refresh]);

  async function cancel(): Promise<void> {
    setBusy(true);
    setError(null);

    try {
      const result = await cancelOrderAction(order.id);

      if (!result.ok) {
        setError(
          result.code === 'INVALID_TRANSITION' ? t('errors.tooLate') : t('errors.cancelFailed'),
        );
        // Whatever it is now, show that rather than the state we assumed.
        await refresh();
        return;
      }

      setOrder(result.data);
    } finally {
      setBusy(false);
    }
  }

  async function openInvoice(): Promise<void> {
    setBusy(true);
    setError(null);

    try {
      const result = await invoiceUrlAction(order.id);

      if (!result.ok) {
        setError(
          result.code === 'DEPENDENCY_UNAVAILABLE'
            ? t('errors.invoicePending')
            : t('errors.invoiceFailed'),
        );
        return;
      }

      window.open(result.data.url, '_blank', 'noopener,noreferrer');
    } finally {
      setBusy(false);
    }
  }

  const reached = FULFILMENT.indexOf(order.status);

  return (
    <div className="mt-6" data-testid="order-detail" data-status={order.status}>
      <span data-testid="order-status">
        <Badge tone={toneFor(order.status)}>{t(`status.${order.status}`)}</Badge>
      </span>

      {/* The timeline (task 16). Statuses off the fulfilment rail — cancelled,
          returned, refunded — are shown from the recorded history instead. */}
      {reached >= 0 ? (
        <ol className="mt-6 grid gap-2" data-testid="order-timeline">
          {FULFILMENT.map((status, index) => {
            const entry = order.timeline.find((step) => step.status === status);
            const done = index <= reached;

            return (
              <li
                key={status}
                data-testid="timeline-step"
                data-step={status}
                data-done={done ? 'yes' : 'no'}
                className={`flex items-baseline justify-between gap-4 rounded-md border px-3 py-2 text-sm ${
                  done
                    ? 'border-dg-border-strong text-dg-text'
                    : 'border-dg-border-subtle text-dg-text-muted'
                }`}
              >
                <span>{t(`status.${status}`)}</span>
                <span className="text-xs">{entry ? formatDate(entry.at) : ''}</span>
              </li>
            );
          })}
        </ol>
      ) : (
        <ol className="mt-6 grid gap-2" data-testid="order-timeline">
          {order.timeline.map((entry, index) => (
            <li
              key={index}
              data-testid="timeline-step"
              data-step={entry.status}
              data-done="yes"
              className="flex items-baseline justify-between gap-4 rounded-md border border-dg-border-strong px-3 py-2 text-sm"
            >
              <span>{t(`status.${entry.status}`)}</span>
              <span className="text-xs">{formatDate(entry.at)}</span>
            </li>
          ))}
        </ol>
      )}

      <section className="mt-8">
        <h2 className="font-display text-lg text-dg-text">{t('items')}</h2>
        <ul className="mt-2 grid gap-2" data-testid="order-items">
          {order.items.map((item) => (
            <li
              key={item.productId}
              data-testid="order-item"
              className="flex flex-wrap items-baseline justify-between gap-3 rounded-md border border-dg-border-subtle px-3 py-2 text-sm"
            >
              <span className="text-dg-text">
                {item.name} × {item.quantity}
              </span>
              <span className="text-dg-text-muted">{item.brand}</span>
              <span className="text-dg-text">₹{((item.unitPrice * item.quantity) / 100).toFixed(0)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-6 rounded-md border border-dg-border-subtle bg-dg-surface-sunken p-4">
        <dl className="grid gap-1 text-sm">
          <Row label={t('subtotal')} value={order.amounts.subtotal} />
          <Row label={t('delivery')} value={order.amounts.deliveryFee} />
          <Row label={t('gstIncluded')} value={order.amounts.gstTotal} muted />
          <div className="mt-2 flex justify-between border-t border-dg-border-subtle pt-2 text-base">
            <dt className="text-dg-text">{t('total')}</dt>
            <dd className="font-medium text-dg-text" data-testid="order-total">
              ₹{(order.amounts.grandTotal / 100).toFixed(0)}
            </dd>
          </div>
        </dl>
      </section>

      {/*
        Courier details (task 11). Shown only when there are any: a manual dispatch
        issues no AWB, and an empty "Tracking: —" row is worse than no row.
      */}
      {order.delivery?.partner ? (
        <section className="mt-6" data-testid="order-delivery">
          <h2 className="font-display text-lg text-dg-text">{t('deliveryHeading')}</h2>
          <dl className="mt-1 grid gap-1 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-dg-text-muted">{t('partner')}</dt>
              <dd className="text-dg-text">{order.delivery.partner}</dd>
            </div>

            {order.delivery.awb ? (
              <div className="flex justify-between gap-4">
                <dt className="text-dg-text-muted">{t('awb')}</dt>
                <dd className="text-dg-text" data-testid="order-awb">
                  {order.delivery.awb}
                </dd>
              </div>
            ) : null}

            {order.delivery.estimatedAt ? (
              <div className="flex justify-between gap-4">
                <dt className="text-dg-text-muted">{t('estimated')}</dt>
                <dd className="text-dg-text">{formatDate(order.delivery.estimatedAt)}</dd>
              </div>
            ) : null}
          </dl>

          {order.delivery.trackingUrl ? (
            <a
              href={order.delivery.trackingUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="tracking-link"
              className="mt-2 inline-block text-sm text-dg-text underline underline-offset-4"
            >
              {t('track')}
            </a>
          ) : (
            <p className="mt-2 text-sm text-dg-text-muted" data-testid="no-tracking">
              {t('noTracking')}
            </p>
          )}
        </section>
      ) : null}

      <section className="mt-6">
        <h2 className="font-display text-lg text-dg-text">{t('deliveringTo')}</h2>
        <address className="mt-1 not-italic text-sm text-dg-text" data-testid="order-address">
          {order.address.name}
          <br />
          {order.address.line1}
          {order.address.line2 ? (
            <>
              <br />
              {order.address.line2}
            </>
          ) : null}
          <br />
          {order.address.city}, {order.address.state} {order.address.pincode}
        </address>
      </section>

      <div className="mt-8 flex flex-wrap gap-3">
        <Button variant="ghost" loading={busy} data-testid="open-invoice" onClick={() => void openInvoice()}>
          {t('openInvoice')}
        </Button>

        {CANCELLABLE.includes(order.status) ? (
          <Button variant="danger" loading={busy} data-testid="cancel-order" onClick={() => void cancel()}>
            {t('cancel')}
          </Button>
        ) : null}
      </div>

      {error ? (
        <p role="alert" data-testid="order-error" className="mt-3 text-sm font-medium text-dg-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function Row({
  label,
  value,
  muted,
}: {
  label: string;
  value: number;
  muted?: boolean;
}): React.ReactElement {
  return (
    <div className="flex justify-between">
      <dt className="text-dg-text-muted">{label}</dt>
      <dd className={muted ? 'text-dg-text-muted' : 'text-dg-text'}>
        ₹{(value / 100).toFixed(2)}
      </dd>
    </div>
  );
}

function toneFor(status: string): 'success' | 'warning' | 'danger' | 'neutral' | 'brand' {
  if (status === 'delivered') return 'success';
  if (status === 'cancelled' || status === 'returned' || status === 'refunded') return 'neutral';
  if (status === 'pending_payment') return 'warning';
  return 'brand';
}

/** Pinned locale and time zone — an unpinned one differs between server and browser. */
function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(iso));
}
