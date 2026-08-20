import type { PaymentOrderResponse } from '@dheergayush/client-ts';

/** True when the API minted the order locally — Checkout must not be opened. */
export function isSandboxPaymentOrder(order: PaymentOrderResponse): boolean {
  if (order.sandbox) return true;
  return (
    order.razorpayOrderId.startsWith('order_sandbox_') || order.keyId === 'rzp_sandbox_local'
  );
}
