'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import type {
  Cart,
  CheckoutOrderResponse,
  CheckoutQuote,
  Order,
  OrderList,
  ProductList,
  PurchasablePrescription,
  SignedUrl,
} from '@dheergayush/client-ts';

import { type ActionResult, attemptAction } from '@/lib/action-result';
import { SessionExpiredError, withFreshSession } from '@/lib/session';

/**
 * Cart, checkout and order actions.
 *
 * Server actions rather than browser fetches, for the usual reason: the access token
 * lives in an httpOnly cookie. It also means the **cart is never touched from the
 * browser** — every mutation goes through the API, which is CLAUDE.md rule 2 applied to
 * the one piece of state a shop is most tempted to keep client-side.
 */
async function run<T>(call: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return await attemptAction(call);
  } catch (error) {
    if (error instanceof SessionExpiredError) redirect('/login');
    throw error;
  }
}

// ------------------------------------------------------------------ catalogue --

/**
 * Catalogue search, for the prescription builder's medicine picker.
 *
 * The **existing** public product endpoint and its text index — there is no second
 * medicine database, and the brief was explicit that there must not be. A practitioner
 * searching for "avipattikara" hits the same index a patient browsing the shop does.
 */
export async function searchMedicinesAction(
  query: string,
): Promise<ActionResult<ProductList>> {
  return run(() =>
    withFreshSession((api) => api.listPublicProducts({ q: query, limit: 8, sort: 'relevance' })),
  );
}

/**
 * A prescription's medicines, priced against today's catalogue.
 *
 * Read-only: it reports what things cost and whether they are in stock, and touches
 * nobody's basket. Adding to the cart is a separate, deliberate action by the patient.
 */
export async function purchasablePrescriptionAction(
  prescriptionId: string,
): Promise<ActionResult<PurchasablePrescription>> {
  return run(() => withFreshSession((api) => api.getPurchasablePrescription({ prescriptionId })));
}

// ---------------------------------------------------------------------- cart --

export async function getCartAction(): Promise<ActionResult<Cart>> {
  return run(() => withFreshSession((api) => api.getCart()));
}

export async function addToCartAction(
  productId: string,
  quantity: number,
): Promise<ActionResult<Cart>> {
  const result = await run(() =>
    withFreshSession((api) => api.addCartItem({ body: { productId, quantity } })),
  );

  if (result.ok) revalidatePath('/cart');
  return result;
}

export async function setCartQuantityAction(
  productId: string,
  quantity: number,
): Promise<ActionResult<Cart>> {
  const result = await run(() =>
    withFreshSession((api) => api.updateCartItem({ productId, body: { quantity } })),
  );

  if (result.ok) revalidatePath('/cart');
  return result;
}

export async function removeFromCartAction(productId: string): Promise<ActionResult<Cart>> {
  const result = await run(() => withFreshSession((api) => api.removeCartItem({ productId })));

  if (result.ok) revalidatePath('/cart');
  return result;
}

/** Pushes a prescription's catalogue medicines into the basket. */
export async function prescriptionToCartAction(
  prescriptionId: string,
): Promise<ActionResult<Cart>> {
  const result = await run(() =>
    withFreshSession((api) => api.pushPrescriptionToCart({ prescriptionId })),
  );

  if (result.ok) revalidatePath('/cart');
  return result;
}

// ------------------------------------------------------------------ checkout --

/** Prices the basket against an address. No side effects. */
export async function quoteCheckoutAction(addressId: string): Promise<ActionResult<CheckoutQuote>> {
  return run(() => withFreshSession((api) => api.quoteCheckout({ body: { addressId } })));
}

/**
 * Creates the order and its Razorpay order.
 *
 * The order lands in `pending_payment`. **Nothing here marks it paid** — only the
 * verified webhook does, and it decrements stock in that same transaction.
 */
export async function placeOrderAction(
  addressId: string,
): Promise<ActionResult<CheckoutOrderResponse>> {
  const result = await run(() =>
    withFreshSession((api) => api.createCheckoutOrder({ body: { addressId } })),
  );

  if (result.ok) {
    revalidatePath('/cart');
    revalidatePath('/records');
  }
  return result;
}

// -------------------------------------------------------------------- orders --

export async function myOrdersAction(): Promise<ActionResult<OrderList>> {
  return run(() => withFreshSession((api) => api.listMyOrders({})));
}

export async function orderAction(orderId: string): Promise<ActionResult<Order>> {
  return run(() => withFreshSession((api) => api.getOrder({ orderId })));
}

/** Allowed until the order is packed. Restores stock server-side. */
export async function cancelOrderAction(
  orderId: string,
  reason?: string,
): Promise<ActionResult<Order>> {
  const result = await run(() =>
    withFreshSession((api) => api.cancelOrder({ orderId, body: reason ? { reason } : {} })),
  );

  if (result.ok) revalidatePath('/records');
  return result;
}

/** A short-lived signed URL for the GST invoice, fetched only when asked for. */
export async function invoiceUrlAction(orderId: string): Promise<ActionResult<SignedUrl>> {
  return run(() => withFreshSession((api) => api.getOrderInvoice({ orderId })));
}
