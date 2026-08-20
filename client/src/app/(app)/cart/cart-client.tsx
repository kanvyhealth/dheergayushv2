'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Badge, Button } from '@dheergayush/ui';
import type { Address, Cart, CheckoutQuote } from '@dheergayush/client-ts';

import {
  getCartAction,
  placeOrderAction,
  quoteCheckoutAction,
  removeFromCartAction,
  setCartQuantityAction,
} from '../store-actions';

/**
 * The basket and the checkout, on one screen.
 *
 * Two things are deliberate:
 *
 * 1. **Every price here came from the server**, on this render. Nothing is computed in
 *    the browser — not the line total, not the delivery fee, not the tax. A total the
 *    browser worked out is a total that can disagree with what is charged, and the
 *    quote endpoint exists precisely so there is one arithmetic.
 * 2. **Blocked lines are shown, not hidden.** An out-of-stock or prescription-gated
 *    item stays visible with the reason attached. Quietly dropping it would leave a
 *    customer wondering where their medicine went, and quietly *shipping around* it is
 *    worse — which is why the API refuses the whole order rather than part of it.
 */
export function CartClient({
  initial,
  addresses,
}: {
  initial: Cart;
  addresses: Address[];
}): React.ReactElement {
  const t = useTranslations('cart');
  const router = useRouter();

  const [cart, setCart] = React.useState(initial);
  const [quote, setQuote] = React.useState<CheckoutQuote | null>(null);
  const [addressId, setAddressId] = React.useState(
    addresses.find((address) => address.isDefault)?.id ?? addresses[0]?.id ?? '',
  );
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [blockedNames, setBlockedNames] = React.useState<string[]>([]);

  const blocked = cart.items.filter(
    (item) => !item.inStock || item.prescriptionSatisfied === false,
  );
  const canOrder = cart.items.length > 0 && blocked.length === 0 && Boolean(addressId);

  /** Re-reads the basket from the server. Never recomputes anything locally. */
  const refresh = React.useCallback(async (): Promise<void> => {
    const result = await getCartAction();
    if (result.ok) setCart(result.data);
  }, []);

  // Quoted whenever the basket or the address changes, so the figure on screen is
  // always the server's answer for what is currently in the basket.
  React.useEffect(() => {
    if (!addressId || cart.items.length === 0) {
      setQuote(null);
      return;
    }

    let cancelled = false;

    void quoteCheckoutAction(addressId).then((result) => {
      if (cancelled) return;
      setQuote(result.ok ? result.data : null);
    });

    return () => {
      cancelled = true;
    };
  }, [addressId, cart.updatedAt, cart.items.length, cart.subtotal]);

  async function changeQuantity(productId: string, quantity: number): Promise<void> {
    setBusy(true);
    try {
      const result = quantity <= 0
        ? await removeFromCartAction(productId)
        : await setCartQuantityAction(productId, quantity);

      if (result.ok) setCart(result.data);
    } finally {
      setBusy(false);
    }
  }

  async function placeOrder(): Promise<void> {
    setBusy(true);
    setError(null);
    setBlockedNames([]);

    try {
      const result = await placeOrderAction(addressId);

      if (!result.ok) {
        // The two refusals a customer can act on get their own wording, and both name
        // the products — a generic "checkout failed" leaves them guessing which line.
        if (result.code === 'PRESCRIPTION_REQUIRED' || result.code === 'OUT_OF_STOCK') {
          setBlockedNames(namesFrom(result.details));
          setError(
            result.code === 'PRESCRIPTION_REQUIRED'
              ? t('errors.prescriptionRequired')
              : t('errors.outOfStock'),
          );
          // The basket may have changed under them; show the truth.
          await refresh();
          return;
        }

        setError(t('errors.generic'));
        return;
      }

      router.push(`/orders/${result.data.order.id}`);
    } finally {
      setBusy(false);
    }
  }

  if (cart.items.length === 0) {
    return (
      <div className="mt-8" data-testid="cart-empty">
        <p className="text-dg-text">{t('empty')}</p>
        <Link href="/store" className="mt-3 inline-block text-sm text-dg-text underline underline-offset-4">
          {t('browse')}
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-8" data-testid="cart" data-lines={cart.items.length}>
      <ul className="grid gap-3">
        {cart.items.map((item) => (
          <li
            key={item.productId}
            data-testid="cart-line"
            data-product-id={item.productId}
            data-in-stock={item.inStock ? 'yes' : 'no'}
            data-prescription-ok={item.prescriptionSatisfied === false ? 'no' : 'yes'}
            className="rounded-md border border-dg-border-subtle p-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <Link
                href={`/store/${item.slug}`}
                className="font-display text-lg text-dg-text underline-offset-4 hover:underline"
              >
                {item.name}
              </Link>
              <span className="text-dg-text" data-testid="line-unit-price">
                ₹{(item.unitPrice / 100).toFixed(0)}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3">
              <label className="text-sm text-dg-text-muted" htmlFor={`qty-${item.productId}`}>
                {t('quantity')}
              </label>
              <input
                id={`qty-${item.productId}`}
                type="number"
                min={0}
                max={99}
                value={item.quantity}
                data-testid="line-quantity"
                disabled={busy}
                onChange={(event) =>
                  void changeQuantity(item.productId, Number(event.target.value))
                }
                className="w-20 rounded-md border border-dg-border-strong bg-dg-surface-raised px-2 py-1 text-base text-dg-text"
              />

              <span className="ms-auto text-dg-text" data-testid="line-total">
                ₹{(item.lineTotal / 100).toFixed(0)}
              </span>

              <Button
                size="sm"
                variant="ghost"
                data-testid="remove-line"
                onClick={() => void changeQuantity(item.productId, 0)}
              >
                {t('remove')}
              </Button>
            </div>

            {/* The reason, attached to the line rather than in a banner. */}
            {!item.inStock ? (
              <p className="mt-2" data-testid="line-out-of-stock">
                <Badge tone="danger">{t('outOfStock')}</Badge>
              </p>
            ) : null}

            {item.prescriptionSatisfied === false ? (
              <p className="mt-2" data-testid="line-needs-prescription">
                <Badge tone="warning">{t('needsPrescription')}</Badge>
              </p>
            ) : null}
          </li>
        ))}
      </ul>

      {/* ------------------------------------------------------------ totals -- */}

      <section className="mt-8 rounded-md border border-dg-border-subtle bg-dg-surface-sunken p-4">
        <h2 className="font-display text-lg text-dg-text">{t('summary')}</h2>

        {addresses.length === 0 ? (
          <p className="mt-3 text-sm text-dg-text" data-testid="no-address">
            {t('noAddress')}{' '}
            <Link href="/profile#delivery-addresses" className="underline underline-offset-4">
              {t('addAddress')}
            </Link>
          </p>
        ) : (
          <div className="mt-3 flex flex-col gap-1">
            <label htmlFor="address" className="text-sm text-dg-text-muted">
              {t('deliverTo')}
            </label>
            <select
              id="address"
              value={addressId}
              data-testid="address-select"
              onChange={(event) => setAddressId(event.target.value)}
              className="w-full rounded-md border border-dg-border-strong bg-dg-surface-raised px-3 py-2 text-base text-dg-text"
            >
              {addresses.map((address) => (
                <option key={address.id} value={address.id}>
                  {address.label} — {address.line1}, {address.city} {address.pincode}
                </option>
              ))}
            </select>
          </div>
        )}

        {quote ? (
          <dl className="mt-4 grid gap-1 text-sm" data-testid="quote">
            <Row label={t('subtotal')} value={quote.amounts.subtotal} testId="quote-subtotal" />
            <Row
              label={quote.amounts.deliveryFee === 0 ? t('deliveryFree') : t('delivery')}
              value={quote.amounts.deliveryFee}
              testId="quote-delivery"
            />
            {/*
              GST is shown as "included in", not added. See `pricing.ts` — an Indian
              retail price is inclusive of tax by law, and presenting it as an addition
              would imply a total nobody is charged.
            */}
            <Row
              label={t('gstIncluded')}
              value={quote.amounts.gstTotal}
              testId="quote-gst"
              muted
            />
            <div className="mt-2 flex justify-between border-t border-dg-border-subtle pt-2 text-base">
              <dt className="text-dg-text">{t('total')}</dt>
              <dd className="font-medium text-dg-text" data-testid="quote-total">
                ₹{(quote.amounts.grandTotal / 100).toFixed(0)}
              </dd>
            </div>

            {quote.amounts.deliveryFee > 0 ? (
              <p className="mt-2 text-xs text-dg-text-muted" data-testid="free-delivery-hint">
                {t('freeDeliveryHint', {
                  amount: ((quote.freeDeliveryThreshold - quote.amounts.subtotal) / 100).toFixed(0),
                })}
              </p>
            ) : null}
          </dl>
        ) : null}

        <div className="mt-5">
          <Button
            loading={busy}
            disabled={!canOrder}
            data-testid="place-order"
            onClick={() => void placeOrder()}
          >
            {t('placeOrder')}
          </Button>
        </div>

        {error ? (
          <div role="alert" data-testid="checkout-error" className="mt-3">
            <p className="text-sm font-medium text-dg-danger">{error}</p>
            {blockedNames.length > 0 ? (
              <p className="mt-1 text-sm text-dg-text-muted" data-testid="checkout-blocked">
                {blockedNames.join(', ')}
              </p>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}

function Row({
  label,
  value,
  testId,
  muted,
}: {
  label: string;
  value: number;
  testId: string;
  muted?: boolean;
}): React.ReactElement {
  return (
    <div className="flex justify-between">
      <dt className="text-dg-text-muted">{label}</dt>
      <dd className={muted ? 'text-dg-text-muted' : 'text-dg-text'} data-testid={testId}>
        ₹{(value / 100).toFixed(2)}
      </dd>
    </div>
  );
}

/** `details.products` from an OUT_OF_STOCK or PRESCRIPTION_REQUIRED refusal. */
function namesFrom(details: unknown): string[] {
  if (typeof details !== 'object' || details === null) return [];

  const products = (details as { products?: unknown }).products;
  return Array.isArray(products) ? products.filter((n): n is string => typeof n === 'string') : [];
}
