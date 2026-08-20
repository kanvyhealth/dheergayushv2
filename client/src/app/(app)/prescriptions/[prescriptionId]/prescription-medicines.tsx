'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { AlertTriangle, Check, PackageX, ShoppingBasket } from 'lucide-react';
import type { PurchasablePrescription } from '@dheergayush/client-ts';

import { Money, Pill } from '@/components/ui/primitives';
import { addToCartAction, prescriptionToCartAction } from '../../store-actions';

/**
 * The prescribed medicines, with prices and a way to buy them.
 *
 * The whole point of Feature 9 is that this is **not** a second shop. Every button here
 * ends in the existing cart: `POST /cart/items` for one line, `to-cart` for the lot.
 * There is no parallel basket, no separate checkout, and no duplicated pricing — the
 * figures come from the catalogue join on the server, so what the patient sees here is
 * what the cart will charge.
 *
 * Medicines the pharmacy does not stock are shown and clearly marked rather than
 * hidden. The patient is holding a document their Vaidya wrote; a buy screen that
 * silently omits two of its five lines leaves them unable to tell which is wrong.
 */
export function PrescriptionMedicines({
  initial,
}: {
  initial: PurchasablePrescription;
}): React.ReactElement {
  const t = useTranslations('prescription');
  const router = useRouter();

  const [busy, setBusy] = React.useState<string | null>(null);
  const [added, setAdded] = React.useState<Set<string>>(new Set());
  const [error, setError] = React.useState<string | null>(null);

  async function addOne(productId: string): Promise<void> {
    const item = initial.items.find((entry) => entry.productId === productId);
    if (!item) return;

    setBusy(productId);
    setError(null);

    try {
      const result = await addToCartAction(productId, item.quantity);

      if (!result.ok) {
        setError(t('errors.addFailed'));
        return;
      }

      setAdded((current) => new Set(current).add(productId));
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function addAll(): Promise<void> {
    setBusy('all');
    setError(null);

    try {
      // The existing endpoint. It links the cart to this prescription, which is what
      // lets checkout satisfy the prescription gate on any medicine that needs one.
      const result = await prescriptionToCartAction(initial.prescriptionId);

      if (!result.ok) {
        setError(t('errors.addFailed'));
        return;
      }

      setAdded(
        new Set(
          initial.items
            .filter((item) => item.available && item.inStock && item.productId)
            .map((item) => item.productId as string),
        ),
      );
      router.push('/cart');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4" data-testid="prescription-medicines">
      {initial.superseded ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-dg-saffron-200 bg-dg-saffron-50 px-4 py-3 text-sm text-dg-text"
          data-testid="prescription-superseded"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-dg-saffron-600"
            aria-hidden="true"
            strokeWidth={1.5}
          />
          {t('supersededNotice')}
        </p>
      ) : null}

      <ul className="grid gap-3">
        {initial.items.map((item, index) => {
          const key = item.productId ?? `${item.name}-${index}`;
          const isAdded = item.productId ? added.has(item.productId) : false;

          return (
            <li
              key={key}
              data-testid="prescription-medicine"
              data-available={item.available ? 'yes' : 'no'}
              className="flex flex-col gap-3 rounded-xl border border-dg-border-subtle bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <p className="font-medium text-dg-ink-900">{item.name}</p>
                <p className="mt-0.5 text-sm text-dg-text-muted">
                  {[item.dosage, item.timing, item.durationDays ? `${item.durationDays} days` : null]
                    .filter(Boolean)
                    .join(' · ')}
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  {item.available ? (
                    <>
                      <span className="text-dg-text-muted">
                        {t('quantity', { count: item.quantity })}
                      </span>
                      {item.unitPrice !== undefined ? (
                        <span className="text-dg-text-muted">
                          <Money paise={item.unitPrice} /> {t('each')}
                        </span>
                      ) : null}
                      {item.lineTotal !== undefined ? (
                        <Money
                          paise={item.lineTotal}
                          className="font-semibold text-dg-ink-900"
                          testId="medicine-line-total"
                        />
                      ) : null}
                    </>
                  ) : null}

                  {!item.available ? (
                    <Pill tone="neutral" testId="medicine-unavailable">
                      <PackageX className="h-3 w-3" aria-hidden="true" strokeWidth={2} />
                      {t('notStocked')}
                    </Pill>
                  ) : !item.inStock ? (
                    <Pill tone="warning" testId="medicine-out-of-stock">
                      {t('outOfStock')}
                    </Pill>
                  ) : null}
                </div>
              </div>

              <div className="shrink-0">
                {item.available && item.inStock && item.productId && !initial.superseded ? (
                  isAdded ? (
                    <span
                      className="inline-flex min-h-touch items-center gap-1.5 rounded-full bg-dg-tulsi-50 px-4 text-sm font-medium text-dg-tulsi-700"
                      data-testid="medicine-added"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" strokeWidth={2.5} />
                      {t('inBasket')}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void addOne(item.productId as string)}
                      disabled={busy !== null}
                      data-testid="add-medicine-to-cart"
                      className="landing-outline-btn min-h-touch px-5 disabled:opacity-60"
                    >
                      {busy === item.productId ? t('adding') : t('addToBasket')}
                    </button>
                  )
                ) : (
                  <p className="text-xs text-dg-text-muted sm:max-w-[10rem] sm:text-end">
                    {item.available ? t('outOfStockHelp') : t('notStockedHelp')}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {error ? (
        <p role="alert" className="text-sm font-medium text-dg-danger" data-testid="prescription-buy-error">
          {error}
        </p>
      ) : null}

      {initial.anyPurchasable ? (
        <div className="flex flex-col gap-3 rounded-xl border border-dg-saffron-200 bg-dg-clay-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-dg-ink-900">{t('buyAllHeading')}</p>
            <p className="mt-0.5 text-sm text-dg-text-muted">
              {t('buyAllBody')} <Money paise={initial.purchasableTotal} />
            </p>
          </div>
          <button
            type="button"
            onClick={() => void addAll()}
            disabled={busy !== null}
            data-testid="buy-prescribed-medicines"
            className="landing-solid-btn min-h-touch px-6 disabled:opacity-60"
          >
            <ShoppingBasket className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
            {busy === 'all' ? t('adding') : t('buyAll')}
          </button>
        </div>
      ) : (
        <p className="text-sm text-dg-text-muted" data-testid="nothing-purchasable">
          {initial.superseded ? t('supersededCannotBuy') : t('nothingPurchasable')}{' '}
          <Link href="/store" className="text-dg-text-link underline-offset-4 hover:underline">
            {t('browseStore')}
          </Link>
        </p>
      )}
    </div>
  );
}
