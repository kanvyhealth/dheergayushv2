import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';

import { ConfigModule } from './config/config.module';
import type { Env } from './config/env.schema';
import { HealthModule } from './health/health.module';
import { LoggingModule } from './logging/logging.module';
import { AdminModule } from './modules/admin/admin.module';
import { AuditModule } from './modules/audit/audit.module';
import { ClinicalModule } from './modules/clinical/clinical.module';
import { MedicationModule } from './modules/medication/medication.module';
import { SettingsModule } from './modules/settings/settings.module';
import { StoreModule } from './modules/store/store.module';
import { DeliveryModule } from './modules/delivery/delivery.module';
import { ConsultationsModule } from './modules/consultations/consultations.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { PayoutsModule } from './modules/payouts/payouts.module';
import { AuthModule } from './modules/auth/auth.module';
import { JwtAuthGuard } from './modules/auth/auth.guard';
import { MongoSanitizeMiddleware } from './common/mongo-sanitize.middleware';
import { RateLimitGuard } from './common/rate-limit.guard';
import { DoctorsModule } from './modules/doctors/doctors.module';
import { DpdpModule } from './modules/dpdp/dpdp.module';
import { FranchisesModule } from './modules/franchises/franchises.module';
import { LandingModule } from './modules/landing/landing.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { RealtimeCoreModule } from './modules/realtime/realtime-core.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { UploadsModule } from './modules/uploads/uploads.module';
import { UsersModule } from './modules/users/users.module';
import { RedisModule } from './redis/redis.module';

/**
 * Root module: config, logging, the two infrastructure connections, health, and the
 * phase 3 feature modules.
 *
 * Remaining feature modules land from phase 4 onward — availability, consultations,
 * video, prescriptions, reports, catalog, cart, orders, delivery, payments, reviews,
 * notifications, admin, audit (spec Section 4).
 */
@Module({
  imports: [
    ConfigModule,
    LoggingModule,
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        uri: config.get('MONGODB_URI', { infer: true }),
        // Fail fast and loudly rather than hanging on an unreachable host. Every
        // endpoint needs Mongo, so booting without it would only defer the error.
        serverSelectionTimeoutMS: 5_000,
        retryAttempts: 3,
        retryDelay: 1_000,
      }),
    }),
    RedisModule,
    // Global, and listed before anything that broadcasts: `RealtimeService` is a
    // holder the gateway registers into, so a feature module can emit without
    // importing the gateway and the gateway can inject feature services without a
    // module cycle.
    RealtimeCoreModule,
    // Global and append-only. Every transition, refund and fee change records here.
    AuditModule,
    // Global. One row of business settings — delivery threshold, support contacts —
    // read by the store, the invoice and the web app's footer alike.
    SettingsModule,
    HealthModule,
    AuthModule,
    UsersModule,
    DoctorsModule,
    ReviewsModule,
    UploadsModule,
    ConsultationsModule,
    ClinicalModule,
    MedicationModule,
    StoreModule,
    DeliveryModule,
    PaymentsModule,
    // Consultation revenue, practitioner earnings and the payout ledger. Reads
    // consultations and refunds for aggregation; moves no money.
    PayoutsModule,
    // Admin-managed directory. Owns no doctors, no revenue and no logins in this phase.
    FranchisesModule,
    // Landing-page banners and section overrides. Copy still lives in the message files.
    LandingModule,
    AdminModule,
    // DPDP Act 2023: data export, erasure requests, consent records.
    DpdpModule,
    RealtimeModule,
  ],
  providers: [
    {
      // Deny by default. Every route requires a valid access token unless it carries
      // `@Public()`, so a controller added in a later phase is protected the moment
      // it is written rather than when somebody remembers to guard it.
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      /*
        Rate limiting, declared **after** the auth guard on purpose.

        Nest runs global guards in declaration order, so by the time this one runs the
        auth guard has already put the user on the request — which is what lets the
        bucket be per-user rather than per-IP. Declared first, it would see no user on
        every request and put a whole office behind one NAT into a single bucket.
      */
      provide: APP_GUARD,
      useClass: RateLimitGuard,
    },
  ],
})
export class AppModule implements NestModule {
  /*
    Runs before every guard and pipe, on every route including the webhooks. A guard
    would be too late for the query string: Nest resolves `@Query()` after guards, but
    the object it hands the controller was built by Express long before either.
  */
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(MongoSanitizeMiddleware).forRoutes('*');
  }
}
