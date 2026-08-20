import { Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import {
  cancelOrderRequestSchema,
  cartItemInputSchema,
  cartItemQuantityInputSchema,
  checkoutOrderRequestSchema,
  checkoutQuoteRequestSchema,
} from '@dheergayush/contracts/schemas';
import type {
  CancelOrderRequest,
  Cart,
  CartItemInput,
  CartItemQuantityInput,
  CheckoutOrderRequest,
  CheckoutOrderResponse,
  CheckoutQuote,
  CheckoutQuoteRequest,
  FacetList,
  Order,
  OrderList,
  OrderStatus,
  Product,
  ProductCategory,
  ProductList,
  ProductSort,
  PurchasablePrescription,
  SignedUrl,
} from '@dheergayush/contracts';
import type { Types } from 'mongoose';

import { ZodBody } from '../../common/zod.decorators';
import { CurrentUserId, Public, Roles } from '../auth/auth.decorators';
import { PrescriptionsService } from '../clinical/prescriptions.service';
import { CartService } from './cart.service';
import { OrdersService } from './orders.service';
import { PrescriptionPurchaseService } from './prescription-purchase.service';
import { ProductsService } from './products.service';

/**
 * The catalogue. **Public and unauthenticated** — this is the search traffic v1 loses
 * by rendering client-side, and a login wall in front of it would lose it again.
 */
@Controller('public')
export class PublicStoreController {
  constructor(private readonly products: ProductsService) {}

  @Public()
  @Get('products')
  async listProducts(@Query() query: Record<string, string | undefined>): Promise<ProductList> {
    const result = await this.products.search({
      page: Number(query['page']) || undefined,
      limit: Number(query['limit']) || undefined,
      ...(query['category'] ? { category: query['category'] as ProductCategory } : {}),
      ...(query['subcategory'] ? { subcategory: query['subcategory'] } : {}),
      ...(query['brand'] ? { brand: query['brand'] } : {}),
      ...(query['q'] ? { q: query['q'] } : {}),
      // Paise. `Number('')` is 0, which would be a real filter, so the guard is on
      // presence rather than truthiness — `minPrice=0` must mean zero.
      ...(query['minPrice'] !== undefined ? { minPrice: Number(query['minPrice']) } : {}),
      ...(query['maxPrice'] !== undefined ? { maxPrice: Number(query['maxPrice']) } : {}),
      ...(query['sort'] ? { sort: query['sort'] as ProductSort } : {}),
    });

    return {
      data: result.data,
      meta: { page: result.page, limit: result.limit, total: result.total },
    };
  }

  @Public()
  @Get('products/:slug')
  getProduct(@Param('slug') slug: string): Promise<Product> {
    return this.products.bySlug(slug);
  }

  @Public()
  @Get('brands')
  async listBrands(): Promise<FacetList> {
    return { data: await this.products.brandFacets() };
  }

  @Public()
  @Get('categories')
  async listCategories(): Promise<FacetList> {
    return { data: await this.products.categoryFacets() };
  }
}

/**
 * Cart, checkout and orders. Patients only.
 *
 * Nothing here takes a user id: the actor comes from the verified token, so there is no
 * parameter for one customer to point at another's basket or order.
 */
@Controller()
export class StoreController {
  constructor(
    private readonly cart: CartService,
    private readonly orders: OrdersService,
    private readonly prescriptions: PrescriptionsService,
    private readonly purchase: PrescriptionPurchaseService,
  ) {}

  // ------------------------------------------------------------------- cart --

  @Roles('patient')
  @Get('cart')
  getCart(@CurrentUserId() userId: Types.ObjectId): Promise<Cart> {
    return this.cart.get(userId);
  }

  @Roles('patient')
  @Post('cart/items')
  @HttpCode(200)
  addItem(
    @CurrentUserId() userId: Types.ObjectId,
    @ZodBody(cartItemInputSchema) body: CartItemInput,
  ): Promise<Cart> {
    return this.cart.addItem(userId, body.productId, body.quantity);
  }

  @Roles('patient')
  @Patch('cart/items/:productId')
  @HttpCode(200)
  updateItem(
    @CurrentUserId() userId: Types.ObjectId,
    @Param('productId') productId: string,
    @ZodBody(cartItemQuantityInputSchema) body: CartItemQuantityInput,
  ): Promise<Cart> {
    return this.cart.setQuantity(userId, productId, body.quantity);
  }

  @Roles('patient')
  @Delete('cart/items/:productId')
  @HttpCode(200)
  removeItem(
    @CurrentUserId() userId: Types.ObjectId,
    @Param('productId') productId: string,
  ): Promise<Cart> {
    return this.cart.removeItem(userId, productId);
  }

  /**
   * Pushes a prescription's catalogue medicines into the cart (phase 7, task 13).
   *
   * On a prescriptions path but served by the store, because it reads a prescription
   * and writes a cart — and the store already depends on clinical, so this is the
   * direction that does not close a module cycle.
   *
   * Two halves, deliberately: **which** medicines are orderable is a fact about the
   * prescription and `PrescriptionsService` decides it; what a cart is belongs here.
   * Medicines outside our catalogue are simply not added, which is the normal case —
   * a Vaidya prescribes what the patient needs, not what we happen to stock.
   */
  /**
   * The prescription, priced against today's catalogue.
   *
   * Read-only and deliberately separate from `to-cart` below: opening the buy screen
   * must not change what is in somebody's basket. Medicines we do not sell come back
   * marked unavailable rather than dropped, so the screen and the document agree.
   */
  @Roles('patient')
  @Get('prescriptions/:prescriptionId/purchasable')
  purchasablePrescription(
    @CurrentUserId() userId: Types.ObjectId,
    @Param('prescriptionId') prescriptionId: string,
  ): Promise<PurchasablePrescription> {
    return this.purchase.priceFor(prescriptionId, { userId, role: 'patient' });
  }

  @Roles('patient')
  @Post('prescriptions/:prescriptionId/to-cart')
  @HttpCode(200)
  async prescriptionToCart(
    @CurrentUserId() userId: Types.ObjectId,
    @Param('prescriptionId') prescriptionId: string,
  ): Promise<Cart> {
    // Throws 404 for a prescription this caller is not a party to, before anything
    // touches their basket.
    const lines = await this.prescriptions.catalogueMedicines(prescriptionId, {
      userId,
      role: 'patient',
    });

    return this.cart.fillFromPrescription(userId, prescriptionId, lines);
  }

  // --------------------------------------------------------------- checkout --

  /** Prices the basket. No side effects — reserves nothing and creates nothing. */
  @Roles('patient')
  @Post('checkout/quote')
  @HttpCode(200)
  quote(
    @CurrentUserId() userId: Types.ObjectId,
    @ZodBody(checkoutQuoteRequestSchema) body: CheckoutQuoteRequest,
  ): Promise<CheckoutQuote> {
    return this.orders.quote(userId, body.addressId);
  }

  /**
   * Creates the order and its Razorpay order.
   *
   * The order lands in `pending_payment` and **no stock moves**. Only the verified
   * webhook confirms it, and the stock decrement rides in that transaction (rule 4).
   */
  @Roles('patient')
  @Post('checkout/order')
  @HttpCode(201)
  checkout(
    @CurrentUserId() userId: Types.ObjectId,
    @ZodBody(checkoutOrderRequestSchema) body: CheckoutOrderRequest,
  ): Promise<CheckoutOrderResponse> {
    return this.orders.checkout(userId, body.addressId);
  }

  // ----------------------------------------------------------------- orders --

  @Roles('patient')
  @Get('me/orders')
  async listMine(
    @CurrentUserId() userId: Types.ObjectId,
    @Query() query: Record<string, string | undefined>,
  ): Promise<OrderList> {
    const result = await this.orders.listForUser(userId, {
      page: Number(query['page']) || undefined,
      limit: Number(query['limit']) || undefined,
      ...(query['status'] ? { status: query['status'] as OrderStatus } : {}),
    });

    return {
      data: result.data,
      meta: { page: result.page, limit: result.limit, total: result.total },
    };
  }

  /** The REST equivalent of the `order:status` socket event. */
  @Roles('patient')
  @Get('orders/:orderId')
  getOrder(
    @CurrentUserId() userId: Types.ObjectId,
    @Param('orderId') orderId: string,
  ): Promise<Order> {
    return this.orders.get(orderId, userId);
  }

  /** Allowed until `packed`. Restores stock in the same transaction (task 13). */
  @Roles('patient')
  @Post('orders/:orderId/cancel')
  @HttpCode(200)
  cancel(
    @CurrentUserId() userId: Types.ObjectId,
    @Param('orderId') orderId: string,
    @ZodBody(cancelOrderRequestSchema) body: CancelOrderRequest,
  ): Promise<Order> {
    return this.orders.cancel(orderId, userId, body.reason);
  }

  @Roles('patient')
  @Get('orders/:orderId/invoice')
  async invoice(
    @CurrentUserId() userId: Types.ObjectId,
    @Param('orderId') orderId: string,
  ): Promise<SignedUrl> {
    const order = await this.orders.requireOwn(orderId, userId);

    return {
      url: await this.orders.invoiceUrl(order),
      expiresAt: new Date(Date.now() + 120_000).toISOString(),
    };
  }
}

/*
  `AdminOrdersController` used to live here, serving `POST /admin/orders/{id}/status`.
  It is gone, and its removal is the fix rather than a tidy-up.

  It was a **second** route for one action. `AdminController` already declares
  `PATCH /admin/orders/{id}/status` — the verb the contract specifies, the one both
  generated clients call, and the one that validates its body with
  `updateOrderStatusRequestSchema`. This one took a raw `@Body()` and cast
  `body.status as OrderStatus`, so an unknown status reached `OrdersService.advance`
  as an untyped string and any extra key travelled with it. Two doors into the same
  room, and only one of them had a lock.

  The route was also undeclared in `openapi.yaml`, which is how it survived: nothing
  generated it, so nothing compared it against a schema. The phase-8 and phase-9 e2e
  suites were the only callers and now use the PATCH route, which is what they should
  have been proving all along.
*/
