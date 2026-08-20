import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import type { Address, Cart } from '@dheergayush/client-ts';

import { ApiError, userApi } from '@/lib/session';
import { CartClient } from './cart-client';

/**
 * The basket.
 *
 * `force-dynamic`, and it has to be: **the prices on this page are read live from the
 * catalogue on every render** (task 6). A cached basket is a basket that can show a
 * price that is no longer charged, and the whole design — a cart that stores product
 * ids and quantities and nothing else — exists so that cannot happen.
 *
 * The listing and the PDP are cached for five minutes and that is fine, because
 * neither of them is where money is agreed.
 */
export const dynamic = 'force-dynamic';

async function load(): Promise<{ cart: Cart; addresses: Address[] } | null> {
  const api = await userApi();
  if (!api) return null;

  try {
    const init = { init: { cache: 'no-store' as const } };

    const [cart, addresses] = await Promise.all([
      api.getCart(init),
      api.listMyAddresses(init),
    ]);

    return { cart, addresses: addresses.data };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export default async function CartPage(): Promise<React.ReactElement> {
  const t = await getTranslations('cart');
  const loaded = await load();

  if (!loaded) redirect('/login?next=/cart');

  return (
    <main id="main" className="dg-shell py-12">
      <h1 className="font-display text-3xl text-dg-text" data-testid="cart-heading">
        {t('heading')}
      </h1>

      <CartClient initial={loaded.cart} addresses={loaded.addresses} />
    </main>
  );
}
