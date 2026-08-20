import type { OrderStatus } from '@dheergayush/contracts';

/**
 * A courier, as the rest of the platform sees one.
 *
 * **Written against this interface, not against a partner** (task 7). Swapping
 * Shiprocket for Delhivery, or either for a van and a driver, must not touch the order
 * module — so the order module knows only that a shipment can be *created*, *tracked*
 * and *cancelled*, and that a courier will occasionally tell us something changed.
 *
 * ⚠ **No partner has been chosen.** Phase 9's prerequisite is a decision between
 * Shiprocket, Delhivery and manual dispatch, and it has not been made. What exists is
 * this interface and `ManualDeliveryProvider` — which is not a stub: manual dispatch is
 * one of the three options the phase offers, and it is what a pharmacy shipping locally
 * actually does. A partner integration is one class implementing this, registered in
 * `DeliveryModule`.
 */
export interface DeliveryProvider {
  /** Shown to the patient and stored on the order. */
  readonly name: string;

  /**
   * Books a shipment.
   *
   * Returns the airway bill and a tracking URL when the partner issues them. A manual
   * dispatch has neither, and `null` is the honest answer rather than a fabricated
   * reference number that a customer might try to look up.
   */
  createShipment(input: ShipmentRequest): Promise<ShipmentResult>;

  /** Best-effort. A courier that has already collected may refuse. */
  cancelShipment(awb: string): Promise<{ cancelled: boolean; reason?: string }>;
}

export interface ShipmentRequest {
  orderNumber: string;
  address: {
    name: string;
    phone: string;
    line1: string;
    line2: string | null;
    city: string;
    state: string;
    pincode: string;
  };
  /** Grams. Couriers price on weight; ours is estimated until packing. */
  weightGrams: number;
  /** Paise. Zero for a prepaid order, which every order here is. */
  codAmount: number;
}

export interface ShipmentResult {
  awb: string | null;
  trackingUrl: string | null;
  estimatedAt: Date | null;
}

/**
 * Dispatch by hand.
 *
 * The default, and a real option rather than a placeholder: the pharmacy packs the
 * parcel, hands it to whoever is delivering, and an admin moves the order along. There
 * is no AWB because there is no courier system to issue one, and inventing a
 * plausible-looking reference would give a customer something to type into a tracking
 * page that does not exist.
 *
 * `estimatedAt` is three working days out, which is a promise the pharmacy can keep
 * locally. It is deliberately not read from `settings` yet — a delivery estimate that
 * varies by pincode is a courier's job, and the courier has not been chosen.
 */
export class ManualDeliveryProvider implements DeliveryProvider {
  readonly name = 'Dheergayush dispatch';

  async createShipment(): Promise<ShipmentResult> {
    return {
      awb: null,
      trackingUrl: null,
      estimatedAt: addWorkingDays(new Date(), 3),
    };
  }

  async cancelShipment(): Promise<{ cancelled: boolean }> {
    // Nothing was booked with anybody, so there is nothing to cancel and saying so is
    // not a failure.
    return { cancelled: true };
  }
}

/**
 * Maps a courier's own status string onto ours.
 *
 * **Defensive on purpose** (task 9). Couriers invent status strings, rename them, and
 * send ones that are not in their own documentation — so an unrecognised value must
 * leave the order exactly where it is. The two wrong answers are throwing, which makes
 * the courier retry forever against a webhook that will never accept it, and guessing,
 * which silently marks an order delivered because a string contained the word "deliver".
 *
 * Matching is on a normalised exact value, not a substring. `out for delivery` contains
 * `deliver`, and a substring match would mark a parcel delivered while it was still on
 * a bike.
 */
const COURIER_STATUS_MAP: Record<string, OrderStatus> = {
  // Shiprocket / Delhivery vocabulary, as far as it is documented. Extend when a
  // partner is chosen and its real vocabulary is known.
  manifested: 'packed',
  packed: 'packed',
  pickup_scheduled: 'packed',
  picked_up: 'shipped',
  in_transit: 'shipped',
  shipped: 'shipped',
  dispatched: 'shipped',
  out_for_delivery: 'out_for_delivery',
  ofd: 'out_for_delivery',
  delivered: 'delivered',
  rto_delivered: 'returned',
  returned: 'returned',
  rto: 'returned',
};

/** `null` means "we do not know what this is" — the caller must leave the order alone. */
export function mapCourierStatus(raw: string): OrderStatus | null {
  const normalised = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return COURIER_STATUS_MAP[normalised] ?? null;
}

/** Skips Sundays. Crude, and honest about being a local estimate rather than a quote. */
function addWorkingDays(from: Date, days: number): Date {
  const date = new Date(from);
  let remaining = days;

  while (remaining > 0) {
    date.setDate(date.getDate() + 1);
    if (date.getDay() !== 0) remaining -= 1;
  }

  return date;
}
