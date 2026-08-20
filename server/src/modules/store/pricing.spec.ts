import { describe, expect, it } from 'vitest';

import { deliveryFeeFor, gstComponent, netOf, priceOrder } from './pricing';

/**
 * The arithmetic on the money path.
 *
 * The first block is the one that matters: **GST is extracted from the price, not added
 * to it.** Getting that backwards overcharges every customer by their tax rate and
 * produces invoices that do not reconcile with what was collected, and it is entirely
 * invisible unless somebody checks the numbers by hand.
 */

const RULE = { deliveryFee: 5_000, freeDeliveryThreshold: 100_000 };

describe('gstComponent — tax is inside the price, not on top', () => {
  it.each([
    // ₹112 at 12% contains ₹12 of tax, and the net is ₹100.
    [11_200, 12, 1_200],
    // ₹105 at 5% contains ₹5.
    [10_500, 5, 500],
    // ₹118 at 18% contains ₹18.
    [11_800, 18, 1_800],
  ])('%i paise at %i%% contains %i paise of tax', (amount, rate, expected) => {
    expect(gstComponent(amount, rate)).toBe(expected);
    expect(netOf(amount, rate)).toBe(amount - expected);
  });

  it('is not the same as adding the rate on top', () => {
    // The mistake this file exists to prevent. ₹499 at 12% inclusive contains ₹53.46
    // of tax; adding 12% on top would charge ₹558.88 — an extra ₹59.88 per line.
    const price = 49_900;

    expect(gstComponent(price, 12)).toBe(5_346);
    expect(gstComponent(price, 12)).not.toBe(Math.round(price * 0.12));
  });

  it('is zero for a zero-rated product', () => {
    expect(gstComponent(49_900, 0)).toBe(0);
    expect(netOf(49_900, 0)).toBe(49_900);
  });

  it('stays an integer number of paise', () => {
    // Money is paise, integer, everywhere (rule 5). A float here would reach the
    // invoice and Razorpay.
    for (const amount of [1, 7, 33, 999, 49_900, 1_234_567]) {
      for (const rate of [5, 12, 18]) {
        expect(Number.isInteger(gstComponent(amount, rate))).toBe(true);
      }
    }
  });
});

describe('deliveryFeeFor', () => {
  it('charges below the threshold and not at or above it', () => {
    expect(deliveryFeeFor(99_999, RULE)).toBe(5_000);
    // Exactly ₹1,000 qualifies — "free delivery above ₹1,000" reads to a customer as
    // including ₹1,000, and charging them at the boundary is the kind of thing that
    // produces a support email.
    expect(deliveryFeeFor(100_000, RULE)).toBe(0);
    expect(deliveryFeeFor(250_000, RULE)).toBe(0);
  });

  it('charges nothing for an empty basket', () => {
    // A £0 basket with a delivery fee would be a checkout for nothing but postage.
    expect(deliveryFeeFor(0, RULE)).toBe(0);
  });

  it('reads the threshold from the rule rather than a constant', () => {
    // The whole point of `settings`: this moves without a deploy.
    expect(deliveryFeeFor(60_000, { deliveryFee: 4_000, freeDeliveryThreshold: 50_000 })).toBe(0);
  });
});

describe('priceOrder', () => {
  it('totals a mixed-rate basket', () => {
    const amounts = priceOrder(
      [
        { unitPrice: 49_900, quantity: 2, gstRate: 12 },
        { unitPrice: 12_500, quantity: 1, gstRate: 5 },
      ],
      RULE,
    );

    expect(amounts.subtotal).toBe(112_300);
    // Free: the subtotal is over ₹1,000.
    expect(amounts.deliveryFee).toBe(0);
    // 99,800 @ 12% = 10,693 (rounded); 12,500 @ 5% = 595.
    expect(amounts.gstTotal).toBe(10_693 + 595);
    // GST is a component of the total, not an addition to it.
    expect(amounts.grandTotal).toBe(112_300);
  });

  it('adds delivery below the threshold', () => {
    const amounts = priceOrder([{ unitPrice: 20_000, quantity: 1, gstRate: 12 }], RULE);

    expect(amounts.subtotal).toBe(20_000);
    expect(amounts.deliveryFee).toBe(5_000);
    expect(amounts.grandTotal).toBe(25_000);
    // Delivery is not silently taxed here — whether it should be is a filing question
    // for the human checkpoint, and inventing an answer would be worse than not.
    expect(amounts.gstTotal).toBe(gstComponent(20_000, 12));
  });

  it('rounds per line, so the invoice adds up', () => {
    // Three lines that each round, summed. Rounding the total instead would leave the
    // printed line figures failing to add to the printed total.
    const lines = [
      { unitPrice: 333, quantity: 1, gstRate: 12 },
      { unitPrice: 333, quantity: 1, gstRate: 12 },
      { unitPrice: 333, quantity: 1, gstRate: 12 },
    ];

    const amounts = priceOrder(lines, RULE);
    const perLine = gstComponent(333, 12);

    expect(amounts.gstTotal).toBe(perLine * 3);
  });

  it('never produces a negative total', () => {
    const amounts = priceOrder([{ unitPrice: 10_000, quantity: 1, gstRate: 12 }], RULE, 999_999);
    expect(amounts.grandTotal).toBe(0);
  });

  it('prices an empty basket at nothing', () => {
    const amounts = priceOrder([], RULE);

    expect(amounts).toMatchObject({
      subtotal: 0,
      deliveryFee: 0,
      gstTotal: 0,
      grandTotal: 0,
    });
  });
});
