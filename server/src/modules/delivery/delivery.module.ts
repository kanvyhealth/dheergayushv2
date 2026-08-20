import {
  Body,
  Controller,
  HttpCode,
  Inject,
  Injectable,
  Module,
  Param,
  Post,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import type { Acknowledgement } from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { NoThrottle } from '../../common/rate-limit.guard';
import { Public, Roles } from '../auth/auth.decorators';
import { StoreModule } from '../store/store.module';
import { OrdersService } from '../store/orders.service';
import {
  ManualDeliveryProvider,
  mapCourierStatus,
  type DeliveryProvider,
} from './delivery.provider';

export const DELIVERY_PROVIDER = Symbol('DELIVERY_PROVIDER');

/**
 * Books shipments and ingests courier updates.
 *
 * The order module never sees a courier. It calls `dispatch()` and the provider behind
 * this service does whatever the chosen partner needs — which today is nothing, because
 * the partner has not been chosen and `ManualDeliveryProvider` is what is registered.
 */
@Injectable()
export class DeliveryService {
  constructor(
    @Inject(DELIVERY_PROVIDER) private readonly provider: DeliveryProvider,
    private readonly orders: OrdersService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(DeliveryService.name);
  }

  get providerName(): string {
    return this.provider.name;
  }

  /**
   * Books the shipment for a packed order and records what the courier gave back.
   *
   * Called when an admin marks an order shipped. A provider that returns no AWB — the
   * manual one — leaves those fields null rather than filling them with something
   * that looks like a tracking reference.
   */
  async dispatch(orderId: string): Promise<void> {
    const order = await this.orders.rawById(orderId);

    const shipment = await this.provider.createShipment({
      orderNumber: order.orderNumber,
      address: {
        name: order.address.name,
        phone: order.address.phone,
        line1: order.address.line1,
        line2: order.address.line2,
        city: order.address.city,
        state: order.address.state,
        pincode: order.address.pincode,
      },
      // An estimate until somebody weighs the parcel. Ayurvedic preparations are
      // mostly 100–500g packs; 250g a line is close enough to price a booking.
      weightGrams: order.items.reduce((total, item) => total + 250 * item.quantity, 0),
      // Every order here is prepaid — the webhook confirmed it before it was packed.
      codAmount: 0,
    });

    await this.orders.recordShipment(order._id, {
      partner: this.provider.name,
      awb: shipment.awb,
      trackingUrl: shipment.trackingUrl,
      estimatedAt: shipment.estimatedAt,
    });

    this.logger.info(
      { orderNumber: order.orderNumber, partner: this.provider.name, hasAwb: Boolean(shipment.awb) },
      'shipment booked',
    );
  }

  /**
   * A courier telling us something changed (task 9).
   *
   * **An unrecognised status leaves the order alone and logs a warning.** It does not
   * throw — a courier retrying forever against a webhook that will never accept it is
   * an outage on their side and noise on ours — and it does not guess, because guessing
   * marks parcels delivered that are not.
   */
  async ingest(input: {
    awb: string;
    status: string;
    at?: string;
  }): Promise<{ applied: boolean; reason?: string }> {
    const order = await this.orders.byAwb(input.awb);

    if (!order) {
      // Another environment's traffic, or a shipment we did not book. Acknowledged so
      // the courier stops retrying.
      this.logger.warn({ awb: fingerprint(input.awb) }, 'courier update for an unknown AWB');
      return { applied: false, reason: 'unknown_awb' };
    }

    const mapped = mapCourierStatus(input.status);

    if (!mapped) {
      this.logger.warn(
        { orderNumber: order.orderNumber, courierStatus: input.status },
        'unrecognised courier status — order left unchanged',
      );
      return { applied: false, reason: 'unmapped_status' };
    }

    if (mapped === order.status) return { applied: false, reason: 'already_there' };

    try {
      await this.orders.advanceFromCourier(order._id.toString(), mapped, input.at);
      return { applied: true };
    } catch (error) {
      // The state machine refused — a courier reporting `shipped` for something
      // already delivered, say. Not an error worth failing the webhook over.
      this.logger.warn(
        { err: error, orderNumber: order.orderNumber, to: mapped, from: order.status },
        'courier update refused by the state machine',
      );
      return { applied: false, reason: 'illegal_transition' };
    }
  }
}

@Controller()
export class DeliveryController {
  constructor(private readonly delivery: DeliveryService) {}

  /**
   * The courier's webhook.
   *
   * **Unauthenticated and unsigned**, which is why it is deliberately weak: it can only
   * move an order along its own state machine, and only for an AWB that already exists
   * on an order we booked. There is no partner yet, so there is no signature scheme to
   * verify — when one is chosen this needs the same HMAC treatment as the Razorpay
   * webhook, and until then it must not be exposed publicly.
   */
  @Public()
  // Same reasoning as the Razorpay webhook: a courier that cannot deliver a status
  // update retries, and a dropped tracking event is a customer who thinks the parcel
  // is lost. The handler already refuses anything it does not recognise.
  @NoThrottle()
  @Post('webhooks/delivery')
  @HttpCode(200)
  async webhook(
    @Body() body: { awb?: string; status?: string; at?: string },
  ): Promise<Acknowledgement> {
    if (!body.awb || !body.status) {
      throw new AppException(ErrorCode.BAD_REQUEST, 'awb and status are required.', 400);
    }

    const result = await this.delivery.ingest({
      awb: body.awb,
      status: body.status,
      ...(body.at ? { at: body.at } : {}),
    });

    // Always 200. A courier that gets anything else retries, and a retry cannot fix an
    // unrecognised status.
    return { ok: true, ...(result.reason ? { note: result.reason } : {}) };
  }

  /**
   * An admin books the shipment when the parcel is made up.
   *
   * The order id comes from the **path only**. It used to be required in the body as
   * well, which meant a caller could put one id in each and the body silently won —
   * dispatching a different order than the URL named, with the audit trail pointing at
   * the URL.
   */
  @Roles('admin')
  @Post('admin/orders/:orderId/dispatch')
  @HttpCode(200)
  async dispatch(@Param('orderId') orderId: string): Promise<Acknowledgement> {
    await this.delivery.dispatch(orderId);
    return { ok: true };
  }
}

/**
 * Delivery.
 *
 * `DELIVERY_PROVIDER` is a token, so choosing Shiprocket later is a one-line change in
 * this file plus a new class — and nothing in `StoreModule` moves. That is task 7's
 * actual requirement, and it is the reason the interface came before any partner.
 */
@Module({
  imports: [StoreModule],
  controllers: [DeliveryController],
  providers: [
    DeliveryService,
    {
      provide: DELIVERY_PROVIDER,
      // ⚠ No partner chosen. See `delivery.provider.ts`.
      useClass: ManualDeliveryProvider,
    },
  ],
  exports: [DeliveryService],
})
export class DeliveryModule {}

/** Enough to correlate in a log, not enough to look up somebody's parcel. */
function fingerprint(awb: string): string {
  return awb.length > 6 ? `${awb.slice(0, 3)}…${awb.slice(-3)}` : '(short)';
}
