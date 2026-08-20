import { describe, expect, it } from 'vitest';

import { corsOrigins, validateEnv } from './env.schema';

/**
 * A PEM as it actually arrives from a platform environment variable: the newlines are
 * two characters, a backslash and an `n`, because env vars cannot carry real ones.
 * `String.raw` is the readable way to write that without a wall of double backslashes.
 */
const ESCAPED_PEM = String.raw`-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n`;

const valid = {
  NODE_ENV: 'test',
  PORT: '4000',
  APP_VERSION: '0.1.0-test',
  MONGODB_URI: 'mongodb://localhost:27017/dheergayush?replicaSet=rs0',
  REDIS_URL: 'redis://localhost:6379',
  JWT_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
  CORS_ORIGINS: 'http://localhost:3000',
  LOG_LEVEL: 'debug',
  // Phase 3. Outside production a project id is enough — local and CI verify against
  // the Firebase Auth emulator, which needs no service account.
  FIREBASE_PROJECT_ID: 'demo-dheergayush',
};

describe('validateEnv', () => {
  it('accepts a complete configuration and coerces PORT to a number', () => {
    const env = validateEnv(valid);
    expect(env.PORT).toBe(4000);
    expect(env.NODE_ENV).toBe('test');
  });

  it('throws when a required variable is missing', () => {
    const { MONGODB_URI, ...withoutMongo } = valid;
    expect(() => validateEnv(withoutMongo)).toThrow(/MONGODB_URI/);
  });

  it('rejects a malformed MONGODB_URI', () => {
    expect(() => validateEnv({ ...valid, MONGODB_URI: 'localhost:27017' })).toThrow(
      /must start with mongodb/,
    );
  });

  it('rejects a short JWT secret so a placeholder cannot reach staging', () => {
    expect(() => validateEnv({ ...valid, JWT_SECRET: 'secret' })).toThrow(/at least 32/);
  });

  it('never echoes the offending value — half of them are secrets', () => {
    const leaked = 'super-secret-value-that-must-not-appear';
    try {
      validateEnv({ ...valid, JWT_SECRET: leaked });
      throw new Error('expected validateEnv to throw');
    } catch (error) {
      expect((error as Error).message).not.toContain(leaked);
    }
  });

  it('applies defaults for optional variables', () => {
    const { LOG_LEVEL, CORS_ORIGINS, ...minimal } = valid;
    const env = validateEnv(minimal);
    expect(env.LOG_LEVEL).toBe('info');
    expect(env.CORS_ORIGINS).toBe('http://localhost:3000');
  });
});

describe('corsOrigins', () => {
  it('splits, trims, and de-duplicates', () => {
    expect(corsOrigins('http://a.test, http://b.test ,http://a.test,')).toEqual([
      'http://a.test',
      'http://b.test',
    ]);
  });
});

/**
 * Phase 3 added Firebase to the contract. These assert the two ways a deployment can
 * be wrong about it — both of which would otherwise surface as a working login that
 * verifies nothing.
 */
describe('validateEnv — Firebase', () => {
  it('accepts a project id alone outside production, for the emulator', () => {
    const env = validateEnv({ ...valid, FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099' });
    expect(env.FIREBASE_AUTH_EMULATOR_HOST).toBe('127.0.0.1:9099');
  });

  it('rejects a missing project id', () => {
    const { FIREBASE_PROJECT_ID, ...withoutProject } = valid;
    expect(FIREBASE_PROJECT_ID).toBeTruthy();
    expect(() => validateEnv(withoutProject)).toThrow(/FIREBASE_PROJECT_ID/);
  });

  it('refuses to run the emulator in production', () => {
    // The emulator accepts unsigned tokens. In production that turns every forged
    // token into a valid login, so this must stop the process at boot.
    expect(() =>
      validateEnv({
        ...valid,
        NODE_ENV: 'production',
        FIREBASE_CLIENT_EMAIL: 'sa@demo.iam.gserviceaccount.com',
        FIREBASE_PRIVATE_KEY: ESCAPED_PEM,
        FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
      }),
    ).toThrow(/FIREBASE_AUTH_EMULATOR_HOST/);
  });

  it('requires a full service account in production', () => {
    expect(() => validateEnv({ ...valid, NODE_ENV: 'production' })).toThrow(
      /FIREBASE_CLIENT_EMAIL/,
    );
  });

  it('turns escaped newlines in the private key into real ones', () => {
    // Placed here rather than in its own describe so the PEM helper is in scope.
    // Platform env vars cannot hold real newlines. Without this the PEM is invalid
    // and the first login fails with an opaque crypto error.
    const env = validateEnv({
      ...valid,
      FIREBASE_CLIENT_EMAIL: 'sa@demo.iam.gserviceaccount.com',
      FIREBASE_PRIVATE_KEY: ESCAPED_PEM,
    });

    expect(env.FIREBASE_PRIVATE_KEY).toContain('\n');
    expect(env.FIREBASE_PRIVATE_KEY).not.toContain(String.raw`\n`);
  });
});

/**
 * Phase 7 added object storage, and with it the two ways a deployment can be wrong
 * about where medical records are kept. Both would boot, answer 200 to an upload, and
 * lose the file.
 */
describe('validateEnv — object storage', () => {
  const production = {
    ...valid,
    NODE_ENV: 'production',
    // A production deployment has a real origin; the default is localhost, which the
    // CORS refinement below refuses.
    CORS_ORIGINS: 'https://dheergayush.com',
    FIREBASE_CLIENT_EMAIL: 'sa@demo.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: ESCAPED_PEM,
    RAZORPAY_KEY_ID: 'rzp_live_x',
    RAZORPAY_KEY_SECRET: 'secret',
    RAZORPAY_WEBHOOK_SECRET: 'whsecret',
    AGORA_APP_ID: '0'.repeat(32),
    AGORA_APP_CERTIFICATE: 'a'.repeat(32),
    PAYOUT_ENCRYPTION_KEY: 'b'.repeat(64),
  };

  const storage = {
    R2_ACCESS_KEY_ID: 'key',
    R2_SECRET_ACCESS_KEY: 'secret',
    R2_BUCKET: 'dheergayush',
  };

  it('accepts an endpoint instead of an account id, for MinIO', () => {
    // R2 *is* the S3 API. Requiring a Cloudflare account id to talk to a local MinIO
    // would mean inventing one, and an invented id is a value somebody later trusts.
    const env = validateEnv({
      ...valid,
      ...storage,
      R2_ENDPOINT: 'http://localhost:9000',
    });

    expect(env.R2_ENDPOINT).toBe('http://localhost:9000');
    expect(env.R2_ACCOUNT_ID).toBeUndefined();
  });

  it('leaves storage entirely optional, including production', () => {
    // `/v1/uploads/sign` answers 503 rather than the API refusing to boot: uploads are
    // one endpoint, and the rest of the platform is usable without them.
    expect(() => validateEnv(valid)).not.toThrow();
    expect(() => validateEnv(production)).not.toThrow();
  });

  it('refuses a local endpoint in production', () => {
    // Boots, accepts uploads, answers 200, and loses every prescription on the next
    // deploy. Worse than refusing to start.
    for (const endpoint of [
      'http://localhost:9000',
      'http://127.0.0.1:9000',
      'http://minio:9000',
    ]) {
      expect(() =>
        validateEnv({ ...production, ...storage, R2_ENDPOINT: endpoint }),
      ).toThrow(/R2_ENDPOINT/);
    }
  });

  it('accepts a real endpoint in production', () => {
    expect(() =>
      validateEnv({
        ...production,
        ...storage,
        R2_ENDPOINT: 'https://abc123.r2.cloudflarestorage.com',
      }),
    ).not.toThrow();
  });
});

/**
 * The payout encryption key (phase 12).
 *
 * The one secret whose absence is silent rather than loud: without it the cipher falls
 * back to a key derived from `JWT_SECRET` and everything keeps working. That is the
 * right trade on a laptop and the wrong one in production, where it would mean whoever
 * holds the signing secret can also decrypt every practitioner's bank account.
 */
describe('validateEnv — payout encryption', () => {
  // A production environment that is complete apart from this one key, so a failure
  // below is about payout encryption and nothing else.
  const complete = {
    ...valid,
    NODE_ENV: 'production',
    CORS_ORIGINS: 'https://dheergayush.com',
    FIREBASE_CLIENT_EMAIL: 'sa@demo.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: ESCAPED_PEM,
    RAZORPAY_KEY_ID: 'rzp_live_x',
    RAZORPAY_KEY_SECRET: 'secret',
    RAZORPAY_WEBHOOK_SECRET: 'whsecret',
    AGORA_APP_ID: '0'.repeat(32),
    AGORA_APP_CERTIFICATE: 'a'.repeat(32),
    R2_ACCESS_KEY_ID: 'key',
    R2_SECRET_ACCESS_KEY: 'secret',
    R2_BUCKET: 'dheergayush',
    R2_ENDPOINT: 'https://abc123.r2.cloudflarestorage.com',
    PAYOUT_ENCRYPTION_KEY: 'b'.repeat(64),
  };

  it('boots with the fixture as given', () => {
    expect(() => validateEnv({ ...complete })).not.toThrow();
  });

  it('is optional outside production, where the derived fallback is acceptable', () => {
    const env = validateEnv({ ...valid });
    expect(env.PAYOUT_ENCRYPTION_KEY).toBeUndefined();
  });

  it('is required in production', () => {
    const { PAYOUT_ENCRYPTION_KEY: _omitted, ...withoutKey } = complete;

    expect(() => validateEnv(withoutKey)).toThrow(/PAYOUT_ENCRYPTION_KEY/);
  });

  it('must be 32 bytes of lowercase hex', () => {
    // A key pasted at the wrong length produces a cipher that cannot be constructed,
    // and the first symptom would be a practitioner unable to save their bank details.
    for (const bad of ['', 'abc', 'A'.repeat(64), '0'.repeat(63), '0'.repeat(65)]) {
      expect(() =>
        validateEnv({ ...complete, PAYOUT_ENCRYPTION_KEY: bad }),
      ).toThrow(/PAYOUT_ENCRYPTION_KEY/);
    }
  });

  it('accepts a well-formed key', () => {
    const env = validateEnv({ ...complete, PAYOUT_ENCRYPTION_KEY: 'c'.repeat(64) });
    expect(env.PAYOUT_ENCRYPTION_KEY).toBe('c'.repeat(64));
  });
});

/**
 * The CORS allowlist (phase 10, task 11).
 *
 * The API sends credentials, so the allowlist is the only thing standing between a
 * signed-in patient and any site that wants to read their consultation history. The
 * dangerous values are the ones a hurried deploy leaves behind: a wildcard someone used
 * while debugging, and the localhost entry that is correct everywhere except production.
 */
describe('validateEnv — CORS', () => {
  // Complete apart from the origins, so a failure below is about CORS and nothing else.
  const production = {
    ...valid,
    NODE_ENV: 'production',
    CORS_ORIGINS: 'https://dheergayush.com',
    R2_ACCESS_KEY_ID: 'key',
    R2_SECRET_ACCESS_KEY: 'secret',
    R2_BUCKET: 'dheergayush',
    R2_ENDPOINT: 'https://abc123.r2.cloudflarestorage.com',
    FIREBASE_CLIENT_EMAIL: 'sa@demo.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: ESCAPED_PEM,
    RAZORPAY_KEY_ID: 'rzp_live_x',
    RAZORPAY_KEY_SECRET: 'secret',
    RAZORPAY_WEBHOOK_SECRET: 'whsecret',
    AGORA_APP_ID: '0'.repeat(32),
    AGORA_APP_CERTIFICATE: 'a'.repeat(32),
    PAYOUT_ENCRYPTION_KEY: 'b'.repeat(64),
  };

  it('allows localhost in development', () => {
    expect(() => validateEnv({ ...valid })).not.toThrow();
  });

  it('boots with the fixture as given, so the failures below are about CORS alone', () => {
    expect(() => validateEnv({ ...production })).not.toThrow();
  });

  it('refuses a wildcard in production', () => {
    expect(() => validateEnv({ ...production, CORS_ORIGINS: '*' })).toThrow(/CORS_ORIGINS/);
  });

  it('refuses a plaintext origin in production', () => {
    expect(() =>
      validateEnv({ ...production, CORS_ORIGINS: 'http://dheergayush.com' }),
    ).toThrow(/CORS_ORIGINS/);
  });

  it('refuses a localhost entry left in a production list', () => {
    // The realistic mistake: the real origin is there, and so is the one from the
    // developer's machine. One good entry does not make the list safe.
    expect(() =>
      validateEnv({
        ...production,
        CORS_ORIGINS: 'https://dheergayush.com,http://localhost:3000',
      }),
    ).toThrow(/CORS_ORIGINS/);
  });

  it('accepts a list of https origins', () => {
    expect(() =>
      validateEnv({
        ...production,
        CORS_ORIGINS: 'https://dheergayush.com, https://www.dheergayush.com',
      }),
    ).not.toThrow();
  });
});
