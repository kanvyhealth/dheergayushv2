import { Controller, Get, Global, Injectable, Module } from '@nestjs/common';
import { InjectModel, MongooseModule } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { PublicSettings } from '@dheergayush/contracts';

import { Public } from '../auth/auth.decorators';
import { Settings, SettingsSchema, type SettingsDocument } from './settings.schema';

/**
 * The emergency disclaimer.
 *
 * Not in the database: it is regulatory copy under the Telemedicine Practice Guidelines
 * 2020, it is translated with the rest of the UI, and it is not something an admin
 * should be able to soften from a settings screen. It is served here so both clients
 * read one wording, and it lives in code so changing it is a reviewed change.
 */
const EMERGENCY_DISCLAIMER =
  'Dheergayush is not for emergencies. If this is urgent, call 112 or go to your ' +
  'nearest hospital.';

const REGISTERED_OFFICE =
  '21-8-89, Revenue Ward 46, Satyanarayanapuram, Vijayawada Urban, Krishna District – 520011, Andhra Pradesh, India.';

/**
 * Reads the one settings document, and creates it on first use.
 *
 * Cached for a minute. These are read on nearly every page — the checkout quote, the
 * footer, the invoice — and they change perhaps twice a year; a database round trip
 * per render would be pure waste. A minute is short enough that an admin who changes
 * the delivery threshold sees it take effect while they are still looking at it.
 */
@Injectable()
export class SettingsService {
  private cached: { at: number; value: SettingsDocument } | null = null;

  private static readonly TTL_MS = 60_000;

  constructor(@InjectModel(Settings.name) private readonly settings: Model<Settings>) {}

  async current(): Promise<SettingsDocument> {
    if (this.cached && Date.now() - this.cached.at < SettingsService.TTL_MS) {
      return this.cached.value;
    }

    // Upsert rather than "find, and create if missing": two requests on a cold
    // database would otherwise both find nothing and both insert, and the unique index
    // on `key` would fail one of them for no reason.
    const value = await this.settings.findOneAndUpdate(
      { key: 'global' },
      { $setOnInsert: { key: 'global' } },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );

    if (!value.companyAddress) {
      value.companyAddress = REGISTERED_OFFICE;
      await this.settings.updateOne(
        { key: 'global' },
        { $set: { companyAddress: REGISTERED_OFFICE } },
      );
    }

    this.cached = { at: Date.now(), value };
    return value;
  }

  /**
   * The admin editor (phase 10, task 8).
   *
   * Only the keys actually present are written, so a form that submits three fields
   * cannot blank the other five. The cache is invalidated on the way out — without it
   * an admin changes the delivery threshold, reloads, and sees the old value for up to
   * a minute, which reads as "the save did not work".
   */
  async update(input: Record<string, unknown>): Promise<SettingsDocument> {
    const writable = [
      'supportPhone',
      'supportEmail',
      'deliveryFee',
      'freeDeliveryThreshold',
      'followUpPlanDays',
      'followUpFreeCalls',
      'consultationTimeoutSeconds',
      'platformCommissionBps',
    ] as const;

    const patch: Record<string, unknown> = {};
    for (const key of writable) {
      if (input[key] !== undefined) patch[key] = input[key];
    }

    const updated = await this.settings.findOneAndUpdate(
      { key: 'global' },
      { $set: patch, $setOnInsert: { key: 'global' } },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );

    this.invalidate();
    return updated;
  }

  /** Called after an admin write so the change is visible immediately. */
  invalidate(): void {
    this.cached = null;
  }

  async publicView(): Promise<PublicSettings> {
    const settings = await this.current();

    return {
      supportPhone: settings.supportPhone,
      supportEmail: settings.supportEmail,
      deliveryFee: settings.deliveryFee,
      freeDeliveryThreshold: settings.freeDeliveryThreshold,
      emergencyDisclaimer: EMERGENCY_DISCLAIMER,
    };
  }
}

@Controller('public')
export class PublicSettingsController {
  constructor(private readonly settings: SettingsService) {}

  /**
   * What both clients read instead of hardcoding it.
   *
   * Public and unauthenticated: a support number and a delivery threshold are on the
   * marketing pages anyway, and requiring a session to read them would mean the
   * signed-out catalogue could not show "free delivery over ₹1,000".
   */
  @Public()
  @Get('settings')
  getPublicSettings(): Promise<PublicSettings> {
    return this.settings.publicView();
  }
}

/**
 * Global, because the settings are read from the store, the invoice and the web app's
 * footer alike, and threading an import through each of them would be noise.
 */
@Global()
@Module({
  imports: [MongooseModule.forFeature([{ name: Settings.name, schema: SettingsSchema }])],
  controllers: [PublicSettingsController],
  providers: [SettingsService],
  exports: [SettingsService, MongooseModule],
})
export class SettingsModule {}
