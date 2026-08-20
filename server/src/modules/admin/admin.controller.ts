import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { Types } from 'mongoose';
import {
  adminNoteRequestSchema,
  createRefundRequestSchema,
  moderateReviewRequestSchema,
  productInputSchema,
  settingsInputSchema,
  stockAdjustmentRequestSchema,
  updateOrderStatusRequestSchema,
} from '@dheergayush/contracts/schemas';
import type {
  Acknowledgement,
  AdminDashboard,
  AdminNoteRequest,
  AnalyticsMetric,
  AnalyticsReport,
  AuditLogList,
  Consultation,
  ConsultationList,
  ConsultationStatus,
  CreateRefundRequest,
  ModerateReviewRequest,
  Order,
  OrderList,
  OrderStatus,
  Product,
  ProductInput,
  ProductList,
  Refund,
  Review,
  ReviewList,
  ReviewStatus,
  Settings,
  SettingsInput,
  StockAdjustmentRequest,
  UpdateOrderStatusRequest,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { ZodBody } from '../../common/zod.decorators';
import { CurrentUserId, Roles } from '../auth/auth.decorators';
import { AuditService } from '../audit/audit.module';
import { ConsultationsService } from '../consultations/consultations.service';
import { RefundsService } from '../payments/refunds.service';
import { ReviewsService } from '../reviews/reviews.service';
import { OrdersService } from '../store/orders.service';
import { ProductsService } from '../store/products.service';
import { AdminService } from './admin.service';

/**
 * Everything under `/admin` except doctor management, which has its own controller from
 * phase 4.
 *
 * `@Roles('admin')` is on the class, so a route added here is guarded the moment it is
 * written rather than when somebody remembers. The phase-10 spec asserts a non-admin
 * gets 403 on **every** route under this prefix, which is the check that keeps it true.
 *
 * The handlers are thin on purpose. Each one belongs to a feature module's service, and
 * the business rules — an illegal order transition, a stock adjustment that would go
 * negative, a review approval recomputing a rating — live there where the tests are.
 */
@Roles('admin')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly consultations: ConsultationsService,
    private readonly orders: OrdersService,
    private readonly products: ProductsService,
    private readonly refunds: RefundsService,
    private readonly reviews: ReviewsService,
    private readonly audit: AuditService,
  ) {}

  @Get('dashboard')
  dashboard(): Promise<AdminDashboard> {
    return this.admin.dashboard();
  }

  // ── consultations ────────────────────────────────────────────────────────

  @Get('consultations')
  async listConsultations(
    @Query() query: Record<string, string | undefined>,
  ): Promise<ConsultationList> {
    const result = await this.consultations.adminList({
      page: Number(query['page']) || undefined,
      limit: Number(query['limit']) || undefined,
      ...(query['status'] ? { status: query['status'] as ConsultationStatus } : {}),
      stuckOnly: query['stuck'] === 'true',
    });

    return {
      data: result.data,
      meta: { page: result.page, limit: result.limit, total: result.total },
    };
  }

  /*
    200, not Nest's default 201 for a POST. Nothing is created — an existing
    consultation is ended — and the contract says 200. A generated client that checks
    the status would reject a 201 here.
  */
  @HttpCode(200)
  @Post('consultations/:consultationId/force-end')
  forceEnd(
    @Param('consultationId') consultationId: string,
    @CurrentUserId() adminId: Types.ObjectId,
    @ZodBody(adminNoteRequestSchema) body: AdminNoteRequest,
  ): Promise<Consultation> {
    return this.consultations.forceEnd(consultationId, { userId: adminId, role: 'admin' }, body.note);
  }

  // ── products and inventory ───────────────────────────────────────────────

  @Get('products')
  async listProducts(@Query() query: Record<string, string | undefined>): Promise<ProductList> {
    const result = await this.products.adminList({
      page: Number(query['page']) || undefined,
      limit: Number(query['limit']) || undefined,
      ...(query['q'] ? { q: query['q'] } : {}),
      lowStock: query['lowStock'] === 'true',
    });

    return {
      data: result.data,
      meta: { page: result.page, limit: result.limit, total: result.total },
    };
  }

  @Post('products')
  async createProduct(
    @CurrentUserId() adminId: Types.ObjectId,
    @ZodBody(productInputSchema) body: ProductInput,
  ): Promise<Product> {
    const product = await this.products.adminCreate(body);

    await this.audit.record({
      actorId: adminId,
      actorRole: 'admin',
      action: 'product.created',
      entityType: 'product',
      entityId: new Types.ObjectId(product.id),
      after: { name: product.name, sku: product.sku, price: product.price },
    });

    return product;
  }

  @Patch('products/:productId')
  async updateProduct(
    @Param('productId') productId: string,
    @CurrentUserId() adminId: Types.ObjectId,
    @ZodBody(productInputSchema) body: ProductInput,
  ): Promise<Product> {
    // Read first so the audit row has a real before. A price change is the one edit
    // here that somebody will need to reconstruct months later.
    const before = await this.products.requireById(productId);
    const snapshot = { name: before.name, price: before.price, isActive: before.isActive };

    const product = await this.products.adminUpdate(productId, body);

    await this.audit.record({
      actorId: adminId,
      actorRole: 'admin',
      action: 'product.updated',
      entityType: 'product',
      entityId: new Types.ObjectId(product.id),
      before: snapshot,
      after: { name: product.name, price: product.price, isActive: product.isActive },
    });

    return product;
  }

  @Delete('products/:productId')
  async deleteProduct(
    @Param('productId') productId: string,
    @CurrentUserId() adminId: Types.ObjectId,
  ): Promise<Acknowledgement> {
    await this.products.adminDelist(productId);

    await this.audit.record({
      actorId: adminId,
      actorRole: 'admin',
      // Named for what it does. Calling it `product.deleted` would be a lie in the one
      // collection that exists to be believed — the row is still there.
      action: 'product.delisted',
      entityType: 'product',
      entityId: new Types.ObjectId(productId),
      before: { isActive: true },
      after: { isActive: false },
    });

    return { ok: true };
  }

  // 200: an adjustment, not a creation. See the note on force-end.
  @HttpCode(200)
  @Post('products/:productId/stock')
  async adjustStock(
    @Param('productId') productId: string,
    @CurrentUserId() adminId: Types.ObjectId,
    @ZodBody(stockAdjustmentRequestSchema) body: StockAdjustmentRequest,
  ): Promise<Product> {
    const before = await this.products.requireById(productId);
    const product = await this.products.adjustStock(productId, body.delta);

    await this.audit.record({
      actorId: adminId,
      actorRole: 'admin',
      action: 'product.stock_adjusted',
      entityType: 'product',
      entityId: new Types.ObjectId(product.id),
      before: { stock: before.stock },
      // The note is required by the contract, and it is the whole point of auditing
      // this: "delivery of 60 received" and "12 damaged, written off" are the same
      // arithmetic and very different facts.
      after: { stock: product.stock, delta: body.delta, note: body.note },
    });

    return product;
  }

  // ── orders and refunds ───────────────────────────────────────────────────

  @Get('orders')
  async listOrders(@Query() query: Record<string, string | undefined>): Promise<OrderList> {
    const result = await this.orders.adminList({
      page: Number(query['page']) || undefined,
      limit: Number(query['limit']) || undefined,
      ...(query['status'] ? { status: query['status'] as OrderStatus } : {}),
    });

    return {
      data: result.data,
      meta: { page: result.page, limit: result.limit, total: result.total },
    };
  }

  @Post('refunds')
  async createRefund(
    @CurrentUserId() adminId: Types.ObjectId,
    @ZodBody(createRefundRequestSchema) body: CreateRefundRequest,
  ): Promise<Refund> {
    /*
      Straight through to `RefundsService.issue`, which is the same path the automatic
      refunds take. That is deliberate: the double-guard is a unique index inside that
      service (CLAUDE.md rule 6), and a manual refund that took a different route would
      be the one path where it did not apply.
    */
    const outcome = await this.refunds.issue({
      paymentId: new Types.ObjectId(body.paymentId),
      amount: body.amount,
      reason: body.reason,
      initiatedBy: adminId,
    });

    return outcome.refund;
  }

  @Patch('orders/:orderId/status')
  updateOrderStatus(
    @Param('orderId') orderId: string,
    @CurrentUserId() adminId: Types.ObjectId,
    @ZodBody(updateOrderStatusRequestSchema) body: UpdateOrderStatusRequest,
  ): Promise<Order> {
    return this.orders.advance(orderId, body.status, adminId, body.note);
  }

  // ── reviews ──────────────────────────────────────────────────────────────

  @Get('reviews')
  listReviews(@Query() query: Record<string, string | undefined>): Promise<ReviewList> {
    return this.reviews.listForModeration({
      page: Number(query['page']) || undefined,
      limit: Number(query['limit']) || undefined,
      ...(query['status'] ? { status: query['status'] as ReviewStatus } : {}),
    });
  }

  @Patch('reviews/:reviewId')
  moderateReview(
    @Param('reviewId') reviewId: string,
    @CurrentUserId() adminId: Types.ObjectId,
    @ZodBody(moderateReviewRequestSchema) body: ModerateReviewRequest,
  ): Promise<Review> {
    return this.reviews.moderate(reviewId, adminId, body);
  }

  // ── analytics, audit log, settings ───────────────────────────────────────

  @Get('analytics/:metric')
  analytics(
    @Param('metric') metric: string,
    @Query() query: Record<string, string | undefined>,
  ): Promise<AnalyticsReport> {
    return this.admin.analytics(metric as AnalyticsMetric, {
      ...(query['from'] ? { from: query['from'] } : {}),
      ...(query['to'] ? { to: query['to'] } : {}),
    });
  }

  @Get('audit-logs')
  auditLogs(@Query() query: Record<string, string | undefined>): Promise<AuditLogList> {
    return this.admin.auditLog({
      page: Number(query['page']) || undefined,
      limit: Number(query['limit']) || undefined,
      ...(query['actorId'] ? { actorId: query['actorId'] } : {}),
      ...(query['action'] ? { action: query['action'] } : {}),
      ...(query['entityType'] ? { entityType: query['entityType'] } : {}),
      ...(query['entityId'] ? { entityId: query['entityId'] } : {}),
      ...(query['from'] ? { from: query['from'] } : {}),
      ...(query['to'] ? { to: query['to'] } : {}),
    });
  }

  @Get('settings')
  settings(): Promise<Settings> {
    return this.admin.settings();
  }

  /**
   * `emergencyDisclaimer` is refused rather than ignored.
   *
   * Zod strips unknown keys, so a body containing it would answer 200 and change
   * nothing — the caller would believe they had softened a regulatory disclaimer. This
   * codebase already refuses that shape of silence once, where a patient tries to
   * disable a transactional notification, and for the same reason.
   */
  @Put('settings')
  updateSettings(
    @CurrentUserId() adminId: Types.ObjectId,
    @Body() raw: Record<string, unknown>,
    @ZodBody(settingsInputSchema) body: SettingsInput,
  ): Promise<Settings> {
    if (raw && 'emergencyDisclaimer' in raw) {
      throw new AppException(
        ErrorCode.BAD_REQUEST,
        'The emergency disclaimer is regulatory copy and cannot be edited here.',
        400,
      );
    }

    return this.admin.updateSettings(adminId, body);
  }
}
