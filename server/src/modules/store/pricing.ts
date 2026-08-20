import type { OrderAmounts } from '@dheergayush/contracts';

/**
 * What an order costs.
 *
 * **The listed price includes GST**, and that is the decision everything else here
 * follows from. In India a Maximum Retail Price is required by law to be inclusive of
 * all taxes, and a shopper who sees ₹499 on a shelf expects to pay ₹499 — so tax is
 * *extracted* from the price for the invoice, never added on top of it. Getting this
 * backwards would overcharge every customer by their GST rate and produce invoices
 * that do not reconcile with what was actually collected.
 *
 * So, for a line at rate `r`:
 *
 * ```
 * lineTotal   = unitPrice × quantity        (what the customer pays)
 * lineGst     = lineTotal × r / (100 + r)   (the tax already inside it)
 * lineNet     = lineTotal − lineGst
 * ```
 *
 * `grandTotal = subtotal + deliveryFee − discount`. GST is **not** added to that; it is
 * a component of it, which is why `gstTotal` sits beside the total rather than in the
 * sum.
 *
 * Everything is paise, integer, and every division rounds once, per line. Rounding the
 * total instead would let the line figures on the invoice fail to add up to the total
 * printed beneath them — which is the kind of thing an auditor notices.
 *
 * ⚠ **The rates themselves are not settled.** `gstRate` and `hsnCode` are per-product
 * data and the seeded values are placeholders. Phase 8's human checkpoint is to confirm
 * them with whoever handles the filings; this file only decides how they are applied.
 */

export interface PricedLine {
  unitPrice: number;
  quantity: number;
  gstRate: number;
}

export interface DeliveryRule {
  deliveryFee: number;
  freeDeliveryThreshold: number;
}

/** The tax already contained in a GST-inclusive amount. */
export function gstComponent(inclusiveAmount: number, gstRate: number): number {
  if (gstRate <= 0) return 0;

  // Half-up on .5, which is what Indian invoicing convention expects, and what
  // `Math.round` does for positive numbers.
  return Math.round((inclusiveAmount * gstRate) / (100 + gstRate));
}

/** The amount before tax, for the invoice's taxable-value column. */
export function netOf(inclusiveAmount: number, gstRate: number): number {
  return inclusiveAmount - gstComponent(inclusiveAmount, gstRate);
}

/**
 * Delivery, free above the threshold (task 8).
 *
 * The comparison is on the **subtotal**, before delivery — otherwise adding the fee
 * could push a basket over the threshold and remove the fee, which removes the fee that
 * pushed it over, which is a loop with no answer.
 */
export function deliveryFeeFor(subtotal: number, rule: DeliveryRule): number {
  if (subtotal <= 0) return 0;
  return subtotal >= rule.freeDeliveryThreshold ? 0 : rule.deliveryFee;
}

/**
 * The full set of figures for a basket.
 *
 * One function, used by both `/checkout/quote` and `/checkout/order`, so the number a
 * customer is shown and the number they are charged cannot come from two different
 * pieces of arithmetic.
 */
export function priceOrder(
  lines: PricedLine[],
  rule: DeliveryRule,
  discount = 0,
): OrderAmounts {
  const subtotal = lines.reduce((total, line) => total + line.unitPrice * line.quantity, 0);

  const gstTotal = lines.reduce(
    (total, line) => total + gstComponent(line.unitPrice * line.quantity, line.gstRate),
    0,
  );

  const deliveryFee = deliveryFeeFor(subtotal, rule);

  return {
    subtotal,
    deliveryFee,
    discount,
    gstTotal,
    // Never below zero: a discount larger than the basket would otherwise produce a
    // negative charge, which Razorpay rejects and which nobody should be able to ask
    // for in the first place.
    grandTotal: Math.max(0, subtotal + deliveryFee - discount),
  };
}
