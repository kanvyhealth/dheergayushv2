import type { PaymentOrderResponse } from '@dheergayush/client-ts';

interface RazorpaySuccess {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open(): void;
  on(event: 'payment.failed', handler: (response: { error?: { description?: string } }) => void): void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

function loadScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay checkout runs in the browser only.'));
  }

  if (window.Razorpay) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-razorpay-checkout]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Razorpay failed to load.')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.dataset.razorpayCheckout = 'true';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Razorpay failed to load.'));
    document.body.appendChild(script);
  });
}

/** Opens Razorpay Checkout for an order the API already created. */
export async function openRazorpayCheckout(
  order: PaymentOrderResponse,
  options: { doctorName: string; onSuccess: (response: RazorpaySuccess) => void | Promise<void> },
): Promise<void> {
  await loadScript();

  const Razorpay = window.Razorpay;
  if (!Razorpay) throw new Error('Razorpay failed to load.');

  return new Promise((resolve, reject) => {
    const checkout = new Razorpay({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency,
      name: 'Dheergayush',
      description: `Consultation with ${options.doctorName}`,
      order_id: order.razorpayOrderId,
      handler: (response: RazorpaySuccess) => {
        void Promise.resolve(options.onSuccess(response)).then(resolve).catch(reject);
      },
      modal: {
        ondismiss: () => reject(new Error('checkout_dismissed')),
      },
    });

    checkout.on('payment.failed', (response) => {
      reject(new Error(response.error?.description ?? 'Payment failed.'));
    });

    checkout.open();
  });
}
