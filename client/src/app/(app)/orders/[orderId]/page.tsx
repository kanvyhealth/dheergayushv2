import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import type { Order } from '@dheergayush/client-ts';

import { ApiError, userApi } from '@/lib/session';
import { OrderDetail } from './order-detail';

/**
 * One order, with its timeline (task 16).
 *
 * `force-dynamic`: an order's status changes while somebody is watching it, and this is
 * also the page a customer lands on straight after paying — when the status is still
 * `pending_payment` and about to become `confirmed` the moment the webhook lands. A
 * cached render here would show "awaiting payment" to somebody who has just paid.
 */
export const dynamic = 'force-dynamic';

async function load(orderId: string): Promise<Order | null | 'gone'> {
  const api = await userApi();
  if (!api) return null;

  try {
    return await api.getOrder({ orderId }, { init: { cache: 'no-store' } });
  } catch (error) {
    // 404 covers "no such order" and "not yours" alike — the API refuses to tell them
    // apart, because a 403 would confirm the id exists.
    if (error instanceof ApiError && error.status === 404) return 'gone';
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export default async function OrderPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}): Promise<React.ReactElement> {
  const t = await getTranslations('order');
  const { orderId } = await params;
  const order = await load(orderId);

  if (order === null) redirect(`/login?next=/orders/${orderId}`);
  if (order === 'gone') notFound();

  return (
    <main id="main" className="dg-shell py-12">
      <h1 className="font-display text-3xl text-dg-text">{t('heading')}</h1>
      <p className="mt-1 text-sm text-dg-text-muted" data-testid="order-number">
        {order.orderNumber}
      </p>

      <OrderDetail initial={order} />
    </main>
  );
}
