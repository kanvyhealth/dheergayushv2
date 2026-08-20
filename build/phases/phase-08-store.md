# Phase 8 — Store, cart & orders

**Goal:** the pharmacy side. Server-rendered catalogue for search traffic, a server-side
cart that survives the web→app switch, and stock that cannot go negative under concurrency.

## Prerequisites
Phase 7 complete. **Real product data, or your approval to launch this phase on seed data.**
Ask before assuming.

## Tasks

1. Collections: `products`, `carts`, `orders`. Text index on
   `{ name, brand, indications, ingredients }`.
2. Categories per the existing site: classical, patent, rasaushadha, organic, wellness.
   Preserve the v1 category descriptions — they are written by the practitioners.
3. Product model: brand, subcategory, SKU, form (churna, kashaya, taila, ghrita, vati,
   bhasma, lehya), MRP, price, GST rate, HSN code, stock, low-stock threshold, images,
   indications, ingredients, `requiresPrescription`.
4. `GET /v1/public/products` with filters — category, subcategory, brand, search, price
   range, sort — and `/public/brands`, `/public/categories` for the facet UI.
5. **Server-rendered listing and PDP in Next.js**, `revalidate: 300`. This is the traffic
   that v1 loses entirely by rendering client-side.
6. **Server-side cart.** `carts` stores `productId` and quantity only — **never price**.
   Prices are read live from `products` at every render, so a stale cart cannot lock in an
   old price. Flags out-of-stock and prescription-gated items.
7. Prescription gating: `requiresPrescription` products need a valid, non-superseded
   prescription for that patient. Enforced at checkout, not just hidden in the UI.
8. `POST /v1/checkout/quote` — address in, `{ subtotal, deliveryFee, gstTotal, grandTotal }`
   out. **No side effects.** Free delivery above ₹1,000, read from `settings`, not hardcoded.
9. `POST /v1/checkout/order` — reserves stock with a 10-minute Redis lock, creates the order
   in `pending_payment`, returns a Razorpay order.
10. Order confirmation on the **verified webhook only**, same rule as consultations. Stock
    decrements in the same transaction as `pending_payment → confirmed`.
11. `OrderStatus` state machine mirroring the consultation one:
    `pending_payment → confirmed → packed → shipped → out_for_delivery → delivered`, plus
    `cancelled`, `returned`, `refunded`. Illegal transitions throw.
12. Immutable snapshots on the order: line items with unit price and GST at purchase time,
    and the delivery address. A later product price change must not alter an old invoice.
13. Cancellation allowed until `packed`; restores stock.
14. GST-compliant invoice PDF with HSN codes, GST breakdown, and company details.
15. Prescription→order flow: doctor prescribes to cart, patient pays, order links back to
    the prescription.
16. Order history and detail with a status timeline in the patient portal.

## Verification

```bash
pnpm test --filter=api
```

Required unit tests:
- **concurrent checkout of the last unit: one succeeds, one fails cleanly**
- duplicate order webhook confirms exactly once and decrements stock exactly once
- every illegal order transition throws
- cancelling a confirmed order restores stock exactly once

Playwright `e2e/phase-08.spec.ts`:
- assert product names appear in `view-source` on the listing page, not post-hydration
- filter by category, brand, and price; assert counts and empty states
- add to cart on desktop, sign in on a second context, assert the cart is there
- **change a product's price with an item sitting in the cart; assert the cart shows the new
  price and no order can be placed at the old one**
- add a prescription-required product without a prescription; assert checkout is blocked
- issue a prescription, then assert the same checkout now succeeds
- complete a purchase; assert the invoice PDF has correct GST and HSN
- cancel a confirmed order; assert stock is restored and status is `cancelled`
- attempt to cancel a shipped order; assert it is refused

## Human checkpoint
Confirm GST rates and HSN codes with whoever handles your filings before launch. Getting
these wrong is a tax problem, not a software problem.

## Done when
The catalogue is server-rendered and indexable, stock survives concurrent checkout, cart
prices are always live, and invoices are GST-compliant.
