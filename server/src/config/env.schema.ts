import { z } from 'zod';

/**
 * Environment contract for the API.
 *
 * The API refuses to boot when this fails to parse. That is deliberate: a missing
 * JWT_SECRET should stop the process at second zero, not surface as a 500 the first
 * time somebody logs in. Every variable here is documented in `.env.example`.
 */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),

  PORT: z.coerce.number().int().positive().max(65535).default(4000),

  APP_VERSION: z.string().min(1).default('0.0.0-dev'),

  /**
   * Must resolve to a replica set — transactions are required (spec P6) and fail
   * outright on a standalone mongod. We can only check the URI shape here; the real
   * proof is the transaction probe in the health check.
   */
  MONGODB_URI: z
    .string()
    .min(1)
    .refine((v) => v.startsWith('mongodb://') || v.startsWith('mongodb+srv://'), {
      message: 'MONGODB_URI must start with mongodb:// or mongodb+srv://',
    }),

  REDIS_URL: z
    .string()
    .min(1)
    .refine((v) => v.startsWith('redis://') || v.startsWith('rediss://'), {
      message: 'REDIS_URL must start with redis:// or rediss://',
    }),

  /** 32-char floor so a placeholder like "secret" cannot reach staging. */
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),

  /** Comma-separated origin list. Flutter sends no Origin header and is unaffected. */
  CORS_ORIGINS: z.string().default('http://localhost:3000'),

  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),

  // ── Phase 3 — Firebase phone OTP ──────────────────────────────────────────
  // Auth only; Firebase never touches MongoDB (spec Section 3).
  //
  // All three are optional at the schema level and required together at the
  // bottom of this file, because local development and CI run against the
  // Firebase Auth *emulator*, which needs a project id and nothing else. A
  // half-configured production deployment is the case worth refusing.

  FIREBASE_PROJECT_ID: z.string().min(1).optional(),
  FIREBASE_CLIENT_EMAIL: z.string().email().optional(),
  /**
   * The PEM private key. Platform env vars cannot hold real newlines, so `\n`
   * escapes are accepted and unescaped here — getting this wrong produces an
   * opaque "Invalid PEM formatted message" at the first login.
   */
  FIREBASE_PRIVATE_KEY: z
    .string()
    .min(1)
    .transform((value) => value.replace(/\\n/g, '\n'))
    .optional(),

  /**
   * Set by the emulator (`127.0.0.1:9099`). When present, firebase-admin skips
   * signature verification and talks to the emulator instead, so no service
   * account is needed. Refused in production below — it would turn every
   * unsigned token into a valid login.
   */
  FIREBASE_AUTH_EMULATOR_HOST: z.string().min(1).optional(),

  /** Access token lifetime. 15 minutes (docs/api-contract.md). */
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  /** Refresh token lifetime. 30 days, rotating. */
  REFRESH_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(2_592_000),

  /** OTP requests allowed per phone per window, and the window itself. */
  OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  OTP_WINDOW_SECONDS: z.coerce.number().int().positive().default(900),

  /**
   * How often the medicine-reminder sweeper looks for doses that have fallen due.
   *
   * A minute in every real environment — a reminder that is a few seconds late is still a
   * reminder. Configurable only so the e2e suite can drop it to two seconds rather than
   * spending seventy seconds of every run waiting for a tick.
   */
  DOSE_SWEEP_INTERVAL_MS: z.coerce.number().int().positive().default(60_000),

  // ── Phase 3 — Cloudflare R2 (S3-compatible) ───────────────────────────────
  // Optional as a group, including production. Without them `/v1/uploads/sign`
  // answers 503 DEPENDENCY_UNAVAILABLE rather than the API refusing to boot:
  // uploads are one endpoint, and the rest of the platform is usable without them.
  R2_ACCOUNT_ID: z.string().min(1).optional(),
  R2_ACCESS_KEY_ID: z.string().min(1).optional(),
  R2_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  R2_BUCKET: z.string().min(1).optional(),
  R2_PUBLIC_BASE_URL: z.string().url().optional(),

  /**
   * Overrides the S3 endpoint.
   *
   * R2 *is* the S3 API, so pointing this at MinIO runs the entire storage path — signed
   * PUTs, signed short-TTL GETs, content-type and length pinning, real expiry — with no
   * Cloudflare account. That is how phase 7 verifies its access-control rule for real
   * rather than against a stub. Left unset, the endpoint is derived from
   * `R2_ACCOUNT_ID` and points at Cloudflare.
   *
   * Production refuses a local endpoint. See the refinement below.
   */
  R2_ENDPOINT: z.string().url().optional(),

  // ── Public marketing images (Cloudinary) ──────────────────────────────────
  // Optional as a group. Banner artwork is public CDN content, not a private
  // medical report — it lives in folder `dheergayush/banner` on this cloud.
  CLOUDINARY_CLOUD_NAME: z.string().min(1).optional(),
  CLOUDINARY_API_KEY: z.string().min(1).optional(),
  CLOUDINARY_API_SECRET: z.string().min(1).optional(),

  // ── Phase 5 — Razorpay ────────────────────────────────────────────────────
  // Optional as a group, and the group is what matters: with all three present the
  // API talks to the real gateway; with none it runs the *same* code path against a
  // local sandbox that mints order ids and signs its own webhooks. That keeps the
  // state machine, the idempotency guard and the refund index exercisable end to end
  // with no account — the same trade as the Firebase Auth emulator.
  //
  // Production refuses to boot in sandbox mode. See the refinement below.
  RAZORPAY_KEY_ID: z.string().min(1).optional(),
  RAZORPAY_KEY_SECRET: z.string().min(1).optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().min(1).optional(),

  // ── Phase 6 — Agora RTC ───────────────────────────────────────────────────
  // Optional as a pair. With both, tokens are minted for a real Agora project;
  // with neither, the same builder runs against an app id and certificate derived
  // from JWT_SECRET, so every line of our token code is exercised and no client can
  // actually connect. Production requires them — see the refinement below.
  //
  // The format is checked here rather than at the first join: a certificate with a
  // stray newline from a copy-paste produces tokens Agora rejects with a code that
  // names neither the field nor the value.
  AGORA_APP_ID: z
    .string()
    .regex(/^[0-9a-f]{32}$/, 'must be 32 lowercase hex characters')
    .optional(),
  AGORA_APP_CERTIFICATE: z
    .string()
    .regex(/^[0-9a-f]{32}$/, 'must be 32 lowercase hex characters')
    .optional(),

  // ── Phase 6 — FCM push ────────────────────────────────────────────────────
  // There is no separate credential here: ringing a backgrounded app uses the same
  // Firebase service account as auth verification, through firebase-admin. Without
  // it, pushes are recorded in `pushDeliveries` and sent nowhere.
  //
  // This flag exists for the case the service account is present but messaging is
  // deliberately off — a staging deployment that must not ring real handsets.
  FCM_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),

  // ── Phase 9 — transactional email ─────────────────────────────────────────
  /**
   * SMTP connection string.
   *
   * Optional. Without it `EmailChannel` reports itself unavailable and sends nothing
   * rather than pretending — the templates still render and are unit-tested, so the
   * only missing piece is the transport.
   *
   * There is no SMS equivalent here on purpose: Indian DLT rules need a registered
   * sender ID and pre-registered templates, so a connection string alone would not
   * make SMS work. See `SmsChannel`.
   */
  SMTP_URL: z.string().min(1).optional(),

  // ── Phase 12 — doctor payout details ──────────────────────────────────────
  /**
   * The AES-256-GCM key protecting `doctorPayoutDetails`, as 64 hex characters.
   *
   * A practitioner's UPI id or bank account is the most directly abusable data this
   * platform stores — nothing else in it can be turned into money by whoever reads a
   * database dump. Atlas encrypts at rest, but that protects the disk, not a dump
   * pulled through the application; this protects the field itself.
   *
   * Optional outside production, where the cipher falls back to a key derived from
   * `JWT_SECRET` — the same trade `AGORA_APP_CERTIFICATE` makes, and for the same
   * reason: the entire seal/open path stays exercisable locally and in CI without a
   * secret to distribute, while production refuses to boot without a real one.
   *
   * ⚠ Losing this key makes stored payout details unrecoverable. There is no
   * plaintext copy and no recovery path by design.
   */
  PAYOUT_ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-f]{64}$/, 'must be 64 lowercase hex characters (a 32-byte key)')
    .optional(),
})
  .superRefine((env, ctx) => {
    // Production must have a real service account. The emulator is a development
    // tool that accepts any unsigned token as valid.
    if (env.NODE_ENV === 'production') {
      if (env.FIREBASE_AUTH_EMULATOR_HOST) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['FIREBASE_AUTH_EMULATOR_HOST'],
          message:
            'must not be set in production — the emulator accepts unsigned tokens, ' +
            'so this would make every forged token a valid login',
        });
      }

      /*
        The CORS allowlist has to be an allowlist (phase 10, task 11).

        `enableCors` is configured with `credentials: true`, because the web app
        authenticates with an httpOnly cookie. Combined with a wildcard or a stray
        `http://localhost:3000` left in the production env, that lets a page the
        patient happens to be visiting read their consultation history — the browser
        sends the cookie and CORS permits the read.

        Checked here rather than at `enableCors` so a bad value stops the boot instead
        of quietly serving.
      */
      for (const origin of corsOrigins(env.CORS_ORIGINS)) {
        const problem =
          origin === '*'
            ? 'must not be "*" — the API sends credentials, so a wildcard lets any site read authenticated responses'
            : !origin.startsWith('https://')
              ? `must be https in production — "${origin}" is not`
              : null;

        if (problem) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['CORS_ORIGINS'], message: problem });
        }
      }

      for (const key of ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY'] as const) {
        if (!env[key]) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key],
            message: 'is required in production',
          });
        }
      }

      // The sandbox gateway signs its own webhooks with a locally derived secret. In
      // production that would mean anyone who can reach the webhook endpoint can mint
      // a captured payment, so the keys are required rather than optional there.
      for (const key of [
        'RAZORPAY_KEY_ID',
        'RAZORPAY_KEY_SECRET',
        'RAZORPAY_WEBHOOK_SECRET',
      ] as const) {
        if (!env[key]) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key],
            message:
              'is required in production — without it the API would run the local ' +
              'payment sandbox, which signs its own webhooks',
          });
        }
      }

      /*
        Storage is optional even in production until R2 is wired up. Missing config
        means `/v1/uploads/sign` answers 503 rather than a boot failure.

        What is still refused: a production process pointed at a local MinIO. That
        would accept uploads, answer 200, and lose every file on the next deploy.
      */
      if (env.R2_ENDPOINT && /^https?:\/\/(localhost|127\.|0\.0\.0\.0|minio)/i.test(env.R2_ENDPOINT)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['R2_ENDPOINT'],
          message:
            'must not point at a local MinIO in production — uploads would be ' +
            'accepted and then lost',
        });
      }

      /*
        Payout details must not be protected by a key derived from another secret.

        The development fallback derives the cipher key from `JWT_SECRET`, which means
        anyone holding the signing secret could also decrypt every practitioner's bank
        account. That is an acceptable trade on a laptop and an unacceptable one in
        production, where the two secrets protect different things and must fail
        independently.
      */
      if (!env.PAYOUT_ENCRYPTION_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['PAYOUT_ENCRYPTION_KEY'],
          message:
            'is required in production — without it practitioner payout details would ' +
            'be encrypted with a key derived from JWT_SECRET',
        });
      }

      // Without these the API mints correctly-formed tokens that Agora rejects. The
      // deployment would look healthy — every endpoint 200s — and not one video call
      // would connect, which is a worse failure than refusing to start.
      for (const key of ['AGORA_APP_ID', 'AGORA_APP_CERTIFICATE'] as const) {
        if (!env[key]) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key],
            message:
              'is required in production — without it every RTC token is a sandbox ' +
              'token and no consultation can connect',
          });
        }
      }
    }

    // Outside production, either a full service account or the emulator will do,
    // but a project id is needed either way to know which tenant to verify against.
    if (env.NODE_ENV !== 'production' && !env.FIREBASE_PROJECT_ID) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['FIREBASE_PROJECT_ID'],
        message:
          'is required. Use a `demo-` prefixed id with the Firebase Auth emulator ' +
          '(no Firebase account needed), or a real project id with a service account.',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

/**
 * True when a real Razorpay account is configured.
 *
 * All three or none — a key id with no webhook secret would create real orders whose
 * captures could never be verified, which is the worst of both worlds.
 */
export function hasRazorpayConfig(env: Env): boolean {
  return Boolean(
    env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET,
  );
}

/**
 * True when a real Agora project is configured.
 *
 * Both or neither: an app id without its certificate cannot sign a token at all, and
 * an id from one project with a certificate from another produces tokens that are
 * perfectly formed and universally rejected.
 */
export function hasAgoraConfig(env: Env): boolean {
  return Boolean(env.AGORA_APP_ID && env.AGORA_APP_CERTIFICATE);
}

/**
 * True when push notifications can actually reach a handset.
 *
 * FCM rides the same service account as auth verification, so the emulator — which
 * needs no service account — implies no messaging. There is no FCM emulator.
 */
export function hasFcmConfig(env: Env): boolean {
  return Boolean(
    env.FCM_ENABLED &&
      env.FIREBASE_PROJECT_ID &&
      env.FIREBASE_CLIENT_EMAIL &&
      env.FIREBASE_PRIVATE_KEY,
  );
}

/**
 * True when object storage can actually be reached.
 *
 * An **endpoint or an account id** — the two are alternative ways of naming the same
 * thing, and requiring both would mean inventing a Cloudflare account id to talk to a
 * local MinIO. Everything else is required: a key without a bucket cannot sign
 * anything, and a half-configuration that boots is a 500 at the first upload rather
 * than a clear message at second zero.
 */
export function hasR2Config(env: Env): boolean {
  return Boolean(
    (env.R2_ENDPOINT || env.R2_ACCOUNT_ID) &&
      env.R2_ACCESS_KEY_ID &&
      env.R2_SECRET_ACCESS_KEY &&
      env.R2_BUCKET,
  );
}

/**
 * Passed to `ConfigModule.forRoot({ validate })`. Nest calls this before any provider
 * is instantiated, so a bad value aborts the bootstrap.
 */
export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);

  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');

    // Values are deliberately not echoed — half of them are secrets.
    throw new Error(
      `Invalid environment configuration. The API will not start.\n${problems}\n` +
        `See .env.example for the full list of variables.`,
    );
  }

  return result.data;
}

/** Parsed CORS origin list, trimmed and de-duplicated. */
export function corsOrigins(value: string): string[] {
  return [...new Set(value.split(',').map((o) => o.trim()).filter(Boolean))];
}
