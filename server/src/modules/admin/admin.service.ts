import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import type {
  AdminDashboard,
  AnalyticsMetric,
  AnalyticsPoint,
  AnalyticsReport,
  AuditLogList,
  Settings,
  SettingsInput,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
// Shared with the practitioner's earnings screen, which has the same "today" problem.
import { startOfIstDay } from '../../common/ist';
import { AuditLog, type AuditLogDocument } from '../audit/audit-log.schema';
import { AuditService } from '../audit/audit.module';
import { Consultation } from '../consultations/consultation.schema';
import { ConsultationsService } from '../consultations/consultations.service';
import { DoctorsService } from '../doctors/doctors.service';
import { SettingsService } from '../settings/settings.module';
import { OrdersService } from '../store/orders.service';
import { ProductsService } from '../store/products.service';

/**
 * The numbers, the log and the settings — the parts of the admin surface that do not
 * belong to a feature module.
 *
 * Everything with a home elsewhere stays there: doctor management is
 * `DoctorsService.admin*`, the fulfilment queue is `OrdersService.adminList`, the live
 * monitor is `ConsultationsService.adminList`. This service exists for what genuinely
 * spans them.
 *
 * **The analytics are aggregations against MongoDB**, which is the capability the phase
 * file specifically calls out as the thing Firestore could not give us. `$dateToString`
 * with a timezone, `$avg`, `$unwind` over order lines — all of it is one round trip, and
 * all of it was a client-side loop over three collections in v1.
 */
@Injectable()
export class AdminService {
  constructor(
    @InjectModel(AuditLog.name) private readonly auditLogs: Model<AuditLog>,
    @InjectModel(Consultation.name) private readonly consultationModel: Model<Consultation>,
    private readonly consultations: ConsultationsService,
    private readonly doctors: DoctorsService,
    private readonly orders: OrdersService,
    private readonly products: ProductsService,
    private readonly settingsService: SettingsService,
    private readonly audit: AuditService,
  ) {}

  // ── dashboard ────────────────────────────────────────────────────────────

  /**
   * The landing tiles.
   *
   * "Today" is **the Indian calendar day**, not the last 24 hours and not UTC. Everyone
   * reading this screen is in one timezone, and a figure that resets at 05:30 is a
   * figure nobody trusts.
   */
  async dashboard(now = new Date()): Promise<AdminDashboard> {
    const since = startOfIstDay(now);

    const [consultationsToday, orderTotals, pendingVerifications, lowStockCount, stuck] =
      await Promise.all([
        this.consultationModel.countDocuments({ createdAt: { $gte: since } }),
        this.orders.countedSince(since),
        this.doctors.countByVerificationStatus('pending'),
        this.products.lowStockCount(),
        this.consultations.stuckCount(now),
      ]);

    return {
      consultationsToday,
      ordersToday: orderTotals.orders,
      revenueToday: orderTotals.revenue,
      pendingVerifications,
      lowStockCount,
      stuckConsultations: stuck,
    };
  }

  // ── analytics ────────────────────────────────────────────────────────────

  /**
   * One metric over a window.
   *
   * The window defaults to the last 30 days. `from` after `to` is refused rather than
   * silently returning nothing — an empty chart from a typo looks exactly like an empty
   * chart from a quiet month.
   */
  async analytics(
    metric: AnalyticsMetric,
    range: { from?: string; to?: string },
    now = new Date(),
  ): Promise<AnalyticsReport> {
    const to = range.to ? new Date(range.to) : now;
    const from = range.from ? new Date(range.from) : new Date(to.getTime() - 30 * 86_400_000);

    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      throw new AppException(ErrorCode.BAD_REQUEST, 'That is not a valid date range.', 400);
    }

    if (from > to) {
      throw new AppException(ErrorCode.BAD_REQUEST, 'The start date is after the end date.', 400);
    }

    const series = await this.seriesFor(metric, from, to);

    return {
      metric,
      // The total of the series, so the headline figure and the chart can never
      // disagree. Computing it with a second aggregation is how they start to.
      total: series.reduce((sum, point) => sum + point.value, 0),
      series,
    };
  }

  private async seriesFor(
    metric: AnalyticsMetric,
    from: Date,
    to: Date,
  ): Promise<AnalyticsPoint[]> {
    switch (metric) {
      case 'revenue':
        return this.orders.revenueSeries(from, to);

      case 'products':
        return this.orders.topProducts(from, to);

      case 'consultations':
        return this.consultationFunnel(from, to);

      case 'doctors':
        return this.doctorPerformance(from, to);
    }
  }

  /**
   * The booked → ringing → accepted → completed funnel.
   *
   * **Cumulative, not a count of consultations currently in each state.** A completed
   * consultation was also accepted and also rang; counting only its present status would
   * show `ringing: 0` on a healthy day and make the funnel meaningless.
   *
   * Derived from the timestamps rather than the status for exactly that reason — the
   * timestamps are the record of what happened, the status is only where it ended up.
   */
  private async consultationFunnel(from: Date, to: Date): Promise<AnalyticsPoint[]> {
    const window = { createdAt: { $gte: from, $lte: to } };

    const [booked, rang, accepted, completed] = await Promise.all([
      this.consultationModel.countDocuments(window),
      this.consultationModel.countDocuments({ ...window, 'timestamps.ringingAt': { $ne: null } }),
      this.consultationModel.countDocuments({ ...window, 'timestamps.acceptedAt': { $ne: null } }),
      this.consultationModel.countDocuments({ ...window, status: 'completed' }),
    ]);

    return [
      { label: 'booked', value: booked },
      { label: 'ringing', value: rang },
      { label: 'accepted', value: accepted },
      { label: 'completed', value: completed },
    ];
  }

  /**
   * Consultations completed per doctor, with their earnings.
   *
   * The value is the **count**; earnings ride along in the label because
   * `AnalyticsPoint` is a label and a number and the contract is not worth widening for
   * one screen. The alternative — a second metric the admin has to cross-reference — is
   * worse for the person reading it.
   */
  private async doctorPerformance(from: Date, to: Date): Promise<AnalyticsPoint[]> {
    const rows = await this.consultationModel.aggregate<{
      _id: Types.ObjectId;
      value: number;
      earnings: number;
    }>([
      { $match: { createdAt: { $gte: from, $lte: to }, status: 'completed' } },
      {
        $group: {
          _id: '$doctorId',
          value: { $sum: 1 },
          // The fee snapshot on the consultation, not the doctor's current fee. A fee
          // raised last week must not retroactively inflate last month's earnings.
          earnings: { $sum: '$snapshot.fee' },
        },
      },
      { $sort: { value: -1 } },
      { $limit: 20 },
    ]);

    const names = await this.doctors.namesForProfiles(rows.map((row) => row._id));

    return rows.map((row) => ({
      label: `${names.get(row._id.toString()) ?? 'Unknown'} · ₹${Math.round(row.earnings / 100)}`,
      value: row.value,
    }));
  }

  // ── audit log ────────────────────────────────────────────────────────────

  /**
   * The read path for `auditLogs` (task 1).
   *
   * Read-only by construction: this service holds the model but exposes only this
   * method, and `AuditService` — the only writer — exposes only `record()`. There is no
   * update or delete path anywhere in the codebase, which is the thing task 1 asks to be
   * confirmed. The UI has no edit or delete affordance for the same reason.
   */
  async auditLog(query: {
    page?: number;
    limit?: number;
    actorId?: string;
    action?: string;
    entityType?: string;
    entityId?: string;
    from?: string;
    to?: string;
  }): Promise<AuditLogList> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 25));

    const filter: FilterQuery<AuditLog> = {};

    if (query.actorId) filter.actorId = objectIdOr404(query.actorId, 'actor');
    if (query.entityId) filter.entityId = objectIdOr404(query.entityId, 'entity');
    // Exact match, not a regex. `action` is a stable dotted string from a known set,
    // and a regex here would be an unindexed scan driven by user input.
    if (query.action) filter.action = query.action;
    if (query.entityType) filter.entityType = query.entityType;

    const createdAt: Record<string, Date> = {};
    if (query.from) createdAt['$gte'] = new Date(query.from);
    if (query.to) createdAt['$lte'] = new Date(query.to);
    if (Object.keys(createdAt).length > 0) filter.createdAt = createdAt;

    const [total, rows] = await Promise.all([
      this.auditLogs.countDocuments(filter),
      this.auditLogs
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    return { data: rows.map(toAuditDto), meta: { page, limit, total } };
  }

  // ── settings ─────────────────────────────────────────────────────────────

  async settings(): Promise<Settings> {
    return this.settingsDto();
  }

  async updateSettings(admin: Types.ObjectId, input: SettingsInput): Promise<Settings> {
    const before = await this.settingsDto();
    await this.settingsService.update({ ...input });
    const after = await this.settingsDto();

    await this.audit.record({
      actorId: admin,
      actorRole: 'admin',
      action: 'settings.updated',
      entityType: 'settings',
      // The settings row has one identity and it is a constant string, so there is no
      // ObjectId to point at. A deterministic zero id keeps the field's type honest
      // rather than inventing a random one that means nothing.
      entityId: new Types.ObjectId('000000000000000000000000'),
      // Only what changed. A whole-document before/after on every save makes the audit
      // log unreadable and hides the one field somebody actually altered.
      before: changedOnly({ ...before }, { ...after }),
      after: changedOnly({ ...after }, { ...before }),
    });

    return after;
  }

  /**
   * The editable row plus the one read-only field.
   *
   * `emergencyDisclaimer` comes from `publicView`, which reads it from code rather than
   * the database — see the note in `SettingsModule`. It appears here so the admin screen
   * can show the wording that is in force without offering to change it.
   */
  private async settingsDto(): Promise<Settings> {
    const [row, publicView] = await Promise.all([
      this.settingsService.current(),
      this.settingsService.publicView(),
    ]);

    return {
      supportPhone: row.supportPhone,
      supportEmail: row.supportEmail,
      deliveryFee: row.deliveryFee,
      freeDeliveryThreshold: row.freeDeliveryThreshold,
      emergencyDisclaimer: publicView.emergencyDisclaimer,
      followUpPlanDays: row.followUpPlanDays,
      followUpFreeCalls: row.followUpFreeCalls,
      consultationTimeoutSeconds: row.consultationTimeoutSeconds,
      platformCommissionBps: row.platformCommissionBps,
    };
  }
}

function objectIdOr404(value: string, what: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(value)) {
    throw new AppException(ErrorCode.BAD_REQUEST, `That is not a valid ${what} id.`, 400);
  }

  return new Types.ObjectId(value);
}

/**
 * The subset of `a` whose values differ from `b`.
 *
 * Used both ways round so the audit row shows old and new for the changed fields only.
 */
function changedOnly(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(a)) {
    if (value !== b[key]) out[key] = value;
  }

  return out;
}

function toAuditDto(row: AuditLogDocument): AuditLogList['data'][number] {
  return {
    id: row._id.toString(),
    ...(row.actorId ? { actorId: row.actorId.toString() } : {}),
    actorRole: row.actorRole,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId.toString(),
    createdAt: (row as AuditLogDocument & { createdAt: Date }).createdAt.toISOString(),
  };
}
