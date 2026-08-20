'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button } from '@dheergayush/ui';

import { addToCartAction } from '@/app/(app)/store-actions';

/**
 * The one interactive control on an otherwise static page.
 *
 * A client component this small keeps the rest of the PDP server-rendered and
 * cacheable — making the whole page a client component to get one button would cost
 * the indexability the page exists for.
 *
 * A signed-out visitor is sent to sign in and back again. The cart is server-side, so
 * there is nowhere to put an item without a session — and pretending otherwise with a
 * local cart that vanishes on sign-in is the behaviour this design was chosen to avoid.
 */
export function AddToCart({
  productId,
  disabled,
}: {
  productId: string;
  disabled: boolean;
}): React.ReactElement {
  const t = useTranslations('store');
  const router = useRouter();

  const [busy, setBusy] = React.useState(false);
  const [added, setAdded] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function add(): Promise<void> {
    setBusy(true);
    setError(null);

    try {
      const result = await addToCartAction(productId, 1);

      if (!result.ok) {
        if (result.code === 'UNAUTHORIZED' || result.code === 'FORBIDDEN') {
          router.push(`/login?next=${encodeURIComponent(window.location.pathname)}`);
          return;
        }
        setError(t('errors.addFailed'));
        return;
      }

      setAdded(true);
      // Refreshes the header's cart count without a full navigation.
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          loading={busy}
          disabled={disabled}
          data-testid="add-to-cart"
          onClick={() => void add()}
        >
          {disabled ? t('outOfStock') : t('addToCart')}
        </Button>

        {added ? (
          <a
            href="/cart"
            role="status"
            data-testid="added-to-cart"
            className="text-sm text-dg-success underline underline-offset-4"
          >
            {t('addedToCart')}
          </a>
        ) : null}
      </div>

      {error ? (
        <p role="alert" data-testid="add-error" className="mt-2 text-sm font-medium text-dg-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
