import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { ClinicalModule } from '../clinical/clinical.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PaymentsCoreModule } from '../payments/payments-core.module';
import { UploadsModule } from '../uploads/uploads.module';
import { UsersModule } from '../users/users.module';
import { Cart, CartSchema } from './cart.schema';
import { CartService } from './cart.service';
import { Counter, CounterSchema } from './counter.schema';
import { InvoiceService } from './invoice.service';
import { Order, OrderSchema } from './order.schema';
import { OrdersService } from './orders.service';
import { PrescriptionPurchaseService } from './prescription-purchase.service';
import { Product, ProductSchema } from './product.schema';
import { ProductsService } from './products.service';
import { PublicStoreController, StoreController } from './store.controller';

/**
 * The pharmacy: catalogue, cart, checkout and orders.
 *
 * `PaymentsCoreModule` rather than `PaymentsModule`, for exactly the reason phase 5
 * split them: the webhook handler in `PaymentsModule` needs *this* module to confirm an
 * order, so importing the whole thing would be a cycle. This end needs only the gateway
 * client and the `Payment` model.
 *
 * `ClinicalModule` is imported for the prescription gate — whether a prescription is
 * current, and which catalogue medicines it covers, are facts about prescriptions and
 * are asked of the service that owns them.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Product.name, schema: ProductSchema },
      { name: Cart.name, schema: CartSchema },
      { name: Order.name, schema: OrderSchema },
      { name: Counter.name, schema: CounterSchema },
    ]),
    PaymentsCoreModule,
    ClinicalModule,
    // Phase 9: an order status change tells the customer. One direction —
    // notifications depends only on users, so there is no cycle.
    NotificationsModule,
    UsersModule,
    UploadsModule,
  ],
  controllers: [PublicStoreController, StoreController],
  providers: [
    ProductsService,
    CartService,
    OrdersService,
    InvoiceService,
    PrescriptionPurchaseService,
  ],
  exports: [ProductsService, CartService, OrdersService, MongooseModule],
})
export class StoreModule {}
