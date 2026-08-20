import { describe, expect, it } from 'vitest';

import { AppException } from '../../common/errors';
import { RazorpayService } from './razorpay.service';

/**
 * The webhook signature is the whole authentication for an unauthenticated endpoint
 * that moves money. These are the tests for it.
 */

const CONFIG: Record<string, string | undefined> = {
  JWT_SECRET: 'test-secret-0123456789abcdefghijklmnop',
};

function sandbox(): RazorpayService {
  return new RazorpayService(
    { get: (key: string) => CONFIG[key] } as never,
    { setContext: (): void => {}, warn: (): void => {}, error: (): void => {} } as never,
  );
}

function live(): RazorpayService {
  const config: Record<string, string> = {
    ...CONFIG,
    RAZORPAY_KEY_ID: 'rzp_test_abc123',
    RAZORPAY_KEY_SECRET: 'secret',
    RAZORPAY_WEBHOOK_SECRET: 'webhook-secret',
  } as Record<string, string>;

  return new RazorpayService(
    { get: (key: string) => config[key] } as never,
    { setContext: (): void => {}, warn: (): void => {}, error: (): void => {} } as never,
  );
}

describe('mode selection', () => {
  it('runs the sandbox when no credentials are configured', () => {
    const service = sandbox();
    expect(service.isLive).toBe(false);
    expect(service.publishableKey).toBe('rzp_sandbox_local');
  });

  it('goes live only when all three variables are present', () => {
    expect(live().isLive).toBe(true);
    expect(live().publishableKey).toBe('rzp_test_abc123');
  });

  it('derives the sandbox webhook secret rather than hardcoding one', () => {
    // A constant would mean every developer machine and every CI run shared a signing
    // key, and that anyone reading the repo could forge a sandbox capture.
    expect(sandbox().webhookSecret()).not.toBe('');
    expect(sandbox().webhookSecret()).not.toContain(CONFIG['JWT_SECRET'] as string);
  });
});

describe('webhook signature verification', () => {
  const body = Buffer.from(JSON.stringify({ event: 'payment.captured', payload: {} }), 'utf8');

  it('accepts a signature it produced', () => {
    const service = sandbox();
    expect(service.verifyWebhookSignature(body, service.signWebhook(body))).toBe(true);
  });

  it('rejects a missing signature', () => {
    expect(sandbox().verifyWebhookSignature(body, undefined)).toBe(false);
    expect(sandbox().verifyWebhookSignature(body, '')).toBe(false);
  });

  it('rejects a signature for different bytes', () => {
    const service = sandbox();
    const other = Buffer.from(JSON.stringify({ event: 'payment.failed' }), 'utf8');

    expect(service.verifyWebhookSignature(body, service.signWebhook(other))).toBe(false);
  });

  it('rejects a body that differs by one byte', () => {
    const service = sandbox();
    const signature = service.signWebhook(body);
    const tampered = Buffer.concat([body.subarray(0, body.length - 1), Buffer.from('X')]);

    expect(service.verifyWebhookSignature(tampered, signature)).toBe(false);
  });

  it('rejects a signature of the wrong length without comparing', () => {
    // `timingSafeEqual` throws on mismatched lengths, so the guard has to come first —
    // and a thrown error from an unauthenticated endpoint would be a 500 rather than a
    // clean 401.
    expect(sandbox().verifyWebhookSignature(body, 'short')).toBe(false);
  });

  it('is not fooled by a signature from a different secret', () => {
    const signature = live().signWebhook(body);
    expect(sandbox().verifyWebhookSignature(body, signature)).toBe(false);
  });
});

describe('order creation', () => {
  it('mints a sandbox order without touching the network', async () => {
    const order = await sandbox().createOrder({ amountPaise: 49_900, receipt: 'abc' });

    expect(order.amount).toBe(49_900);
    expect(order.currency).toBe('INR');
    expect(order.id.startsWith('order_sandbox_')).toBe(true);
  });

  it('refuses a non-integer or non-positive amount', async () => {
    // Paise, integer (rule 5). Failing here names our bug rather than Razorpay's.
    for (const amount of [0, -100, 49_900.5, Number.NaN]) {
      await expect(sandbox().createOrder({ amountPaise: amount, receipt: 'x' })).rejects.toBeInstanceOf(
        AppException,
      );
    }
  });

  it('two sandbox orders never collide', async () => {
    const service = sandbox();
    const ids = new Set<string>();

    for (let index = 0; index < 50; index += 1) {
      ids.add((await service.createOrder({ amountPaise: 100, receipt: 'x' })).id);
    }

    expect(ids.size).toBe(50);
  });
});

describe('payload hashing', () => {
  it('is stable for identical bytes and different for different ones', () => {
    const a = Buffer.from('{"event":"payment.captured"}', 'utf8');
    const b = Buffer.from('{"event":"payment.failed"}', 'utf8');

    expect(RazorpayService.payloadHash(a)).toBe(RazorpayService.payloadHash(a));
    expect(RazorpayService.payloadHash(a)).not.toBe(RazorpayService.payloadHash(b));
  });
});
