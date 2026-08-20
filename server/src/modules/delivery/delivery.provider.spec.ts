import { describe, expect, it } from 'vitest';

import { ManualDeliveryProvider, mapCourierStatus } from './delivery.provider';

/**
 * Courier status mapping.
 *
 * The rejections matter more than the matches. A courier that invents a status string
 * — and they all do — must leave the order where it is, because the two alternatives
 * are both worse: throwing makes the courier retry against a webhook that will never
 * accept it, and guessing marks a parcel delivered while it is still on a bike.
 */

describe('mapCourierStatus — recognises', () => {
  it.each([
    ['delivered', 'delivered'],
    ['DELIVERED', 'delivered'],
    ['Out For Delivery', 'out_for_delivery'],
    ['out-for-delivery', 'out_for_delivery'],
    ['  in_transit  ', 'shipped'],
    ['picked_up', 'shipped'],
    ['manifested', 'packed'],
    ['rto_delivered', 'returned'],
  ])('%j → %s', (raw, expected) => {
    expect(mapCourierStatus(raw)).toBe(expected);
  });

  it('normalises spacing, case and separators', () => {
    // A courier sending "Out For Delivery" one week and "OUT-FOR-DELIVERY" the next is
    // not a change worth an incident.
    for (const variant of ['out for delivery', 'OUT_FOR_DELIVERY', 'Out-For-Delivery']) {
      expect(mapCourierStatus(variant)).toBe('out_for_delivery');
    }
  });
});

describe('mapCourierStatus — refuses', () => {
  it('an invented status', () => {
    expect(mapCourierStatus('shipment_undergoing_customs_review')).toBeNull();
  });

  it('the empty string and whitespace', () => {
    expect(mapCourierStatus('')).toBeNull();
    expect(mapCourierStatus('   ')).toBeNull();
  });

  it('a status that merely contains a word we know', () => {
    /*
      The one that matters. A substring match on "deliver" would map every one of
      these to `delivered` — including a *failed* delivery attempt, which would mark
      the order complete and stop anybody chasing it.
    */
    expect(mapCourierStatus('delivery_attempt_failed')).toBeNull();
    expect(mapCourierStatus('undelivered')).toBeNull();
    expect(mapCourierStatus('delivery_rescheduled')).toBeNull();
    expect(mapCourierStatus('address_incorrect_delivery_on_hold')).toBeNull();
  });

  it('a status that looks like one of ours but is not in the map', () => {
    // `confirmed`, `cancelled` and `refunded` are ours to set, not a courier's. A
    // courier saying "cancelled" must not cancel an order and restock it.
    expect(mapCourierStatus('cancelled')).toBeNull();
    expect(mapCourierStatus('confirmed')).toBeNull();
    expect(mapCourierStatus('refunded')).toBeNull();
  });
});

describe('ManualDeliveryProvider', () => {
  const provider = new ManualDeliveryProvider();

  it('books nothing and invents no tracking reference', async () => {
    // A fabricated AWB is something a customer can type into a tracking page that
    // does not exist, which is worse than an empty field.
    const shipment = await provider.createShipment();

    expect(shipment.awb).toBeNull();
    expect(shipment.trackingUrl).toBeNull();
  });

  it('estimates three working days, skipping Sunday', async () => {
    const shipment = await provider.createShipment();

    expect(shipment.estimatedAt).toBeInstanceOf(Date);
    expect((shipment.estimatedAt as Date).getTime()).toBeGreaterThan(Date.now());
    expect((shipment.estimatedAt as Date).getDay()).not.toBe(0);
  });

  it('treats cancelling as a success, because nothing was booked', async () => {
    expect(await provider.cancelShipment()).toEqual({ cancelled: true });
  });
});
