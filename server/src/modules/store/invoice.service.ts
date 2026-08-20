import { Injectable } from '@nestjs/common';
import { renderToBuffer } from '@react-pdf/renderer';
import { PinoLogger } from 'nestjs-pino';

import { SettingsService } from '../settings/settings.module';
import { UploadsService } from '../uploads/uploads.service';
import { InvoiceDocument } from './invoice-document';
import type { OrderDocument } from './order.schema';

/**
 * Renders and stores the GST invoice.
 *
 * The fonts are registered once at boot by `PrescriptionPdfService` — `Font.register`
 * is module-level state in `@react-pdf/renderer`, so registering the same families
 * again here would be redundant work and a second place to keep in step. Both services
 * being in one process is what makes that safe; if the PDF work ever moves to a worker,
 * the registration moves with it.
 *
 * A failed render never fails the order. The order is confirmed, the money is taken and
 * the goods are being packed; an invoice is a document *about* that, and losing it to a
 * transient error must not roll any of it back. `GET /orders/{id}/invoice` answers 503
 * until one exists, which says what is true.
 */
@Injectable()
export class InvoiceService {
  constructor(
    private readonly uploads: UploadsService,
    private readonly settings: SettingsService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(InvoiceService.name);
  }

  /** Returns the object key, or null if the render failed. */
  async renderAndStore(order: OrderDocument): Promise<string | null> {
    try {
      const settings = await this.settings.current();

      const buffer = await renderToBuffer(
        InvoiceDocument({
          orderNumber: order.orderNumber,
          placedAt: order.get('createdAt') as Date,
          seller: {
            name: settings.companyName,
            gstin: settings.companyGstin,
            address: settings.companyAddress,
          },
          buyer: {
            name: order.address.name,
            phone: order.address.phone,
            line1: order.address.line1,
            line2: order.address.line2,
            city: order.address.city,
            state: order.address.state,
            pincode: order.address.pincode,
          },
          items: order.items.map((item) => ({
            name: item.name,
            brand: item.brand,
            hsnCode: item.hsnCode,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            gstRate: item.gstRate,
          })),
          amounts: {
            subtotal: order.amounts.subtotal,
            deliveryFee: order.amounts.deliveryFee,
            discount: order.amounts.discount,
            gstTotal: order.amounts.gstTotal,
            grandTotal: order.amounts.grandTotal,
          },
          supportEmail: settings.supportEmail,
          supportPhone: settings.supportPhone,
        }),
      );

      // Keyed by order, so a re-render replaces rather than accumulating. An order's
      // contents are immutable, so the only reason to re-render is a previous failure.
      const objectKey = `invoices/${order.userId.toString()}/${order._id.toString()}.pdf`;
      await this.uploads.putObject(objectKey, buffer, 'application/pdf');

      this.logger.info(
        { orderNumber: order.orderNumber, bytes: buffer.length },
        'invoice rendered',
      );

      return objectKey;
    } catch (error) {
      this.logger.error(
        { err: error, orderNumber: order.orderNumber },
        'invoice render failed — the order itself is confirmed',
      );

      return null;
    }
  }
}
