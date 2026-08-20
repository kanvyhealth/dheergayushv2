import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import type {
  PurchasableMedicine,
  PurchasablePrescription,
} from '@dheergayush/contracts';

import { PrescriptionsService } from '../clinical/prescriptions.service';
import type { Actor } from '../consultations/consultations.service';
import { ProductsService } from './products.service';
import { UploadsService } from '../uploads/uploads.service';

/**
 * A prescription, priced against today's catalogue.
 *
 * Read-only. Nothing here touches a cart — adding to the basket is
 * `POST /cart/items` or `POST /prescriptions/{id}/to-cart`, and keeping the two apart
 * means opening the buy screen cannot quietly change what somebody is about to pay for.
 *
 * Three decisions worth stating:
 *
 * 1. **A medicine we do not sell is returned marked unavailable, not omitted.** The
 *    patient has to be able to see their whole prescription; a buy screen that silently
 *    drops two of five lines disagrees with the document their Vaidya wrote, and the
 *    person holding it cannot tell which of them is wrong. `productId` is null for
 *    those, which is the normal case rather than a gap — a practitioner prescribes what
 *    the patient needs, not what we happen to stock.
 * 2. **Prices are read live, never from the prescription.** The same rule the cart
 *    already follows: nothing about a price is stored on a clinical document, so a
 *    prescription written in March cannot lock in March's price.
 * 3. **A superseded prescription is refused, loudly.** A correction changes the dose,
 *    and dispensing against the replaced version is dispensing the wrong thing.
 */
@Injectable()
export class PrescriptionPurchaseService {
  constructor(
    private readonly prescriptions: PrescriptionsService,
    private readonly products: ProductsService,
    private readonly uploads: UploadsService,
  ) {}

  async priceFor(prescriptionId: string, actor: Actor): Promise<PurchasablePrescription> {
    // Throws 404 for a prescription this caller is not a party to, before anything is
    // priced. The definition of "party" lives in one place and this is not it.
    const prescription = await this.prescriptions.requireReadableFor(prescriptionId, actor);
    const superseded = await this.prescriptions.isSuperseded(prescription._id);

    const productIds = prescription.medicines
      .map((medicine) => medicine.productId)
      .filter((id): id is Types.ObjectId => Boolean(id));

    const catalogue = await this.products.rawByIds(productIds);

    const items: PurchasableMedicine[] = await Promise.all(
      prescription.medicines.map(async (medicine) => {
        const product = medicine.productId
          ? catalogue.get(medicine.productId.toString())
          : undefined;

        // The practitioner's pack count, or one. Never derived from the free-text dose.
        const quantity = medicine.quantity ?? 1;

        // Delisted counts as unavailable, the same as never having stocked it. The
        // patient's question is "can I buy this here", and `isActive: false` answers no.
        const available = Boolean(product && product.isActive);

        if (!product || !available) {
          return {
            name: medicine.name,
            ...(medicine.form ? {} : {}),
            dosage: medicine.dosage,
            timing: medicine.timing,
            durationDays: medicine.durationDays,
            quantity,
            slug: null,
            image: null,
            stock: null,
            inStock: false,
            available: false,
            requiresPrescription: false,
          } satisfies PurchasableMedicine;
        }

        return {
          name: product.name,
          productId: product._id.toString(),
          slug: product.slug,
          image: await this.uploads.resolveUrl(product.images[0], 3_600),
          dosage: medicine.dosage,
          timing: medicine.timing,
          durationDays: medicine.durationDays,
          quantity,
          unitPrice: product.price,
          mrp: product.mrp,
          lineTotal: product.price * quantity,
          stock: product.stock,
          inStock: product.stock >= quantity,
          available: true,
          requiresPrescription: product.requiresPrescription,
        } satisfies PurchasableMedicine;
      }),
    );

    /*
      The total counts only what can actually be bought right now.

      Including an out-of-stock line would show a figure the checkout will not charge,
      and a patient comparing the two would be right to distrust both.
    */
    const buyable = items.filter((item) => item.available && item.inStock);

    return {
      prescriptionId: prescription._id.toString(),
      superseded,
      items,
      purchasableTotal: buyable.reduce((total, item) => total + (item.lineTotal ?? 0), 0),
      // A superseded prescription buys nothing, whatever is in stock.
      anyPurchasable: !superseded && buyable.length > 0,
    };
  }
}
