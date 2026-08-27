/**
 * `pnpm seed` â€” resets the local database with demo data.
 *
 * Every later phase depends on this having realistic data (spec Section 9): three
 * doctors, one admin, one patient, and â€” from phases 5 and 8 â€” thirty products and a
 * completed consultation, so every screen has something to show on first run.
 *
 * Destructive by design: it empties the collections it owns. It refuses to run
 * against anything that looks like production.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';

import {
  PLACEHOLDER_GST_RATE,
  PLACEHOLDER_HSN,
  loadSeedProducts,
} from './seed-products';

const repoRoot = resolve(__dirname, '..');

// dotenv is not a dependency of this package; the .env file is parsed by hand rather
// than adding one for a single script.
function loadEnvFile(): void {
  const envPath = join(repoRoot, '.env');
  if (!existsSync(envPath)) return;

  for (const line of require('node:fs').readFileSync(envPath, 'utf8').split('\n')) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!match) continue;
    const [, key, rawValue] = match;
    if (key && process.env[key] === undefined) {
      process.env[key] = (rawValue ?? '').replace(/^["']|["']$/g, '');
    }
  }
}

loadEnvFile();

/**
 * Reserved for seed data. Nothing outside `+91 9000 0000 0x` is ever created here, so
 * a demo account can never collide with a real patient's number.
 */
export const SEED_PHONES = {
  admin: '+919000000001',
  doctorAnjali: '+919000000002',
  doctorRamesh: '+919000000003',
  doctorMeera: '+919000000004',
  patient: '+919000000005',
} as const;

/** Demo login emails for seeded accounts. */
export const SEED_EMAILS = {
  admin: 'admin@dheergayush.net',
  doctorAnjali: 'anjali@demo.dheergayush.local',
  doctorRamesh: 'ramesh@demo.dheergayush.local',
  doctorMeera: 'meera@demo.dheergayush.local',
  patient: 'patient@demo.dheergayush.local',
} as const;

/** Demo password for all seeded accounts. Change before staging/production. */
export const SEED_DEMO_PASSWORD = 'Demo1234!';

/**
 * Demo practitioner photographs.
 *
 * Absolute URLs rather than object keys, which `UploadsService.resolveUrl` passes
 * straight through — the same pattern the seeded product catalogue already uses. It
 * means the doctor list and the public profile have real images on first run without
 * this script needing S3 credentials or a bucket to write to.
 *
 * A real photo uploaded by a practitioner is an object key in our private bucket and is
 * signed per request; nothing about that path is bypassed here, it simply is not the
 * path a seed needs to exercise.
 */
export const DEMO_PHOTOS = {
  anjali: 'https://images.unsplash.com/photo-1594824476967-48c8b964273f?w=400&q=70',
  ramesh: 'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?w=400&q=70',
  meera: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=400&q=70',
} as const;

/**
 * Demo verification documents.
 *
 * Same passthrough reasoning as the photos. Meera is the pending registration, so she
 * is the one who needs papers attached — the admin verification screen exists to be
 * looked at, and a screen with nothing on it cannot be reviewed.
 */
function demoDocument(label: string, fileName: string): Record<string, unknown> {
  return {
    objectKey: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
    fileName,
    mimeType: 'application/pdf',
    sizeBytes: 13_264,
    label,
    uploadedAt: new Date(),
  };
}

/**
 * The consent versions in force.
 *
 * Mirrors `server/src/modules/dpdp/retention.ts`. Duplicated rather than imported
 * because this script runs outside the server's module graph; the constant is a short
 * string that changes when a notice materially changes, and a mismatch here only
 * affects demo data.
 */
const CONSENT_POLICY_VERSION = '2026-01';
const TERMS_VERSION = '2026-01';

const BCRYPT_ROUNDS = 12;

/**
 * A stand-in Firebase UID, derived from the phone so a re-seed produces the same
 * ids. The real UID is assigned by Firebase at first sign-in; `AuthService` adopts
 * the existing record by phone number and overwrites this, which is exactly the
 * "number recycled to a new Firebase account" path â€” so seeding this way exercises
 * it rather than avoiding it.
 */
function seedFirebaseUid(phone: string): string {
  return `seed-${createHash('sha256').update(phone).digest('hex').slice(0, 24)}`;
}

function user(
  phone: string,
  name: string,
  role: 'patient' | 'doctor' | 'admin',
  email: string | null = null,
  passwordHash: string,
): Record<string, unknown> {
  const now = new Date();
  return {
    firebaseUid: seedFirebaseUid(phone),
    role,
    phone,
    name,
    email,
    passwordHash,
    // Given for the patient so the practitioner's context panel shows a real age and
    // gender rather than two dashes. Both are clinically load-bearing in Ayurveda, and
    // a screen that only ever renders its empty state has not been tested.
    gender: role === 'patient' ? 'female' : null,
    dateOfBirth: role === 'patient' ? new Date('1986-04-17T00:00:00.000Z') : null,
    preferredLanguage: 'en',
    addresses: [],
    // Patient-authored, and shown read-only to a treating practitioner. Seeded on the
    // patient only — the consultation workspace exists to be looked at, and a screen
    // with nothing on it does not tell you whether it works.
    occupation: role === 'patient' ? 'Handloom weaver' : null,
    allergies: role === 'patient' ? ['Penicillin', 'Sesame'] : [],
    consentedAt: now,
    consentPolicyVersion: CONSENT_POLICY_VERSION,
    // Practitioners agree to two documents, patients to one. Recorded separately
    // because DPDP wants consent demonstrable, and one timestamp cannot say which of
    // two things somebody accepted.
    termsAcceptedAt: role === 'doctor' ? now : null,
    termsVersion: role === 'doctor' ? TERMS_VERSION : null,
    profileCompletedAt: now,
    status: 'active',
    _deleted: false,
    createdAt: now,
    updatedAt: now,
  };
}

async function main(): Promise<void> {
  const uri = process.env['MONGODB_URI'];

  if (!uri) {
    throw new Error('MONGODB_URI is not set. Copy .env.example to .env first.');
  }

  // This script empties collections. Getting that wrong once is unrecoverable, so
  // the guard is a refusal rather than a warning. Trial/staging Atlas is allowed when:
  // - the URI contains "staging", or
  // - SEED_ALLOW_ATLAS=true is set explicitly (destroys data on that cluster).
  if (uri.startsWith('mongodb+srv:') && !/staging/i.test(uri)) {
    if (process.env['SEED_ALLOW_ATLAS'] !== 'true') {
      throw new Error(
        'MONGODB_URI points at a hosted cluster that is not staging. Refusing to seed — ' +
          'this script deletes data. For a trial Atlas seed, set SEED_ALLOW_ATLAS=true ' +
          '(and use the same MONGODB_URI as Render).',
      );
    }
    console.warn(
      '⚠ SEED_ALLOW_ATLAS=true — seeding a hosted MongoDB cluster. Collections will be cleared.',
    );
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5_000 });

  const db = mongoose.connection.db;
  if (!db) throw new Error('Connected, but no database handle.');

  const hello = await db.admin().command({ hello: 1 });
  if (!hello['setName']) {
    // Host → Docker Desktop often uses directConnection=true, which omits setName
    // from hello even on a healthy single-node replica set. Prove transactions work.
    try {
      const session = await mongoose.startSession();
      session.startTransaction();
      await session.abortTransaction();
      await session.endSession();
    } catch {
      throw new Error(
        'MongoDB is not running as a replica set. Transactions are required from phase 5 ' +
          '(spec P6) and fail outright on a standalone mongod. Run `docker compose up -d`.',
      );
    }
  }

  console.log(
    `✔ connected to ${db.databaseName} (replica set ${String(hello['setName'] ?? 'rs0')})`,
  );

  /*
   * Drop the indexes this script's collections own, so they are rebuilt from the
   * current schema definitions.
   *
   * Mongoose's `autoIndex` only *creates* indexes that are missing. It will not rebuild
   * one whose options changed, and it reports the failure on an `index` event nobody
   * listens to â€” so a definition that changed from `sparse` to `partialFilterExpression`
   * leaves the old, wrong index in place and the API boots as if all is well. Phase 5
   * hit exactly that, twice.
   *
   * Safe here because `pnpm seed` is already destructive by design and refuses to run
   * against anything that looks like production. A real deployment needs a migration,
   * not this.
   */
  /*
    âš  Only the collections whose index *options* changed after they were first
    deployed. Dropping an index the API is not about to recreate breaks the feature
    that needs it, and the API recreates indexes at **boot** â€” not when this script
    runs â€” so anything dropped here is gone until the next restart.

    That is exactly what happened when `products` was on this list: `pnpm seed` dropped
    the text index, and every catalogue search answered 500 until the API restarted.
    The five below are the phase-5 sparseâ†’partial fixes, where an index that is stale
    is worse than one that is briefly missing.
  */
  for (const name of ['users', 'payments', 'refunds', 'consultations', 'followUpPlans']) {
    await db
      .collection(name)
      .dropIndexes()
      .catch(() => undefined);
  }

  // Only the collections this script owns. Later phases extend the list.
  for (const name of [
    'users',
    'doctorProfiles',
    'doctorAvailability',
    'doctorPresence',
    'refreshTokens',
    'deviceTokens',
    'consultations',
    'followUpPlans',
    'payments',
    'refunds',
    'auditLogs',
    // Phases 6, 7 and 8.
    'pushDeliveries',
    'medicalReports',
    'consultationNotes',
    'prescriptions',
    'products',
    'carts',
    'orders',
    'counters',
    'settings',
    // Phase 10.
    'reviews',
    'deletionRequests',
    // Phase 12: the approval workflow, the payout ledger, and the landing CMS.
    'doctorProfileChanges',
    'doctorPayouts',
    'doctorPayoutDetails',
    'franchises',
    'landingBanners',
    'landingSections',
  ]) {
    await db.collection(name).deleteMany({});
  }

  const passwordHash = await bcrypt.hash(SEED_DEMO_PASSWORD, BCRYPT_ROUNDS);

  const inserted = await db.collection('users').insertMany([
    user(SEED_PHONES.admin, 'Platform Admin', 'admin', SEED_EMAILS.admin, passwordHash),
    user(SEED_PHONES.doctorAnjali, 'Dr Anjali Nair', 'doctor', SEED_EMAILS.doctorAnjali, passwordHash),
    user(SEED_PHONES.doctorRamesh, 'Dr Ramesh Varma', 'doctor', SEED_EMAILS.doctorRamesh, passwordHash),
    user(SEED_PHONES.doctorMeera, 'Dr Meera Pillai', 'doctor', SEED_EMAILS.doctorMeera, passwordHash),
    user(SEED_PHONES.patient, 'Lakshmi Menon', 'patient', SEED_EMAILS.patient, passwordHash),
  ]);

  const idOf = (index: number): unknown => inserted.insertedIds[index];
  const now = new Date();

  await db.collection('doctorProfiles').insertMany([
    {
      userId: idOf(1),
      registrationNumber: 'KAB-2019-4471',
      registrationCouncil: 'Kerala Ayurveda Medical Council',
      qualifications: ['BAMS', 'MD (Ayu)'],
      specialisations: ['panchakarma', 'kayachikitsa'],
      languages: ['en', 'ml'],
      experienceYears: 16,
      bio: 'Panchakarma and kayachikitsa. Sixteen years in practice.',
      photoObjectKey: DEMO_PHOTOS.anjali,
      slotMinutes: 60,
      city: 'Kochi',
      state: 'Kerala',
      // Paise, integer â€” â‚¹499. No floats in the money path (CLAUDE.md rule 5).
      consultationFee: 49_900,
      verification: {
        status: 'verified',
        documents: [demoDocument('BAMS degree', 'bams-degree.pdf')],
        reviewedBy: idOf(0),
        note: null,
      },
      // Recomputed from the seeded reviews below â€” see the note there.
      rating: { average: 0, count: 0 },
      isAcceptingPatients: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      userId: idOf(2),
      registrationNumber: 'KAB-2011-1180',
      registrationCouncil: 'Kerala Ayurveda Medical Council',
      qualifications: ['BAMS'],
      specialisations: ['kayachikitsa', 'shalya'],
      languages: ['en', 'hi', 'ml'],
      experienceYears: 24,
      bio: 'General practice, with a focus on chronic digestive complaints.',
      photoObjectKey: DEMO_PHOTOS.ramesh,
      slotMinutes: 60,
      city: 'Thiruvananthapuram',
      state: 'Kerala',
      consultationFee: 79_900,
      verification: {
        status: 'verified',
        documents: [demoDocument('BAMS degree', 'bams-degree.pdf')],
        reviewedBy: idOf(0),
        note: null,
      },
      rating: { average: 0, count: 0 },
      isAcceptingPatients: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      // Deliberately left unverified. A doctor account is unusable until an admin
      // verifies the registration, and the phase-3 e2e suite asserts that this
      // account is refused a session rather than merely hidden from search.
      userId: idOf(3),
      registrationNumber: 'KAB-2023-9902',
      registrationCouncil: 'Kerala Ayurveda Medical Council',
      qualifications: ['BAMS'],
      specialisations: ['prasuti'],
      languages: ['en', 'ml'],
      experienceYears: 3,
      bio: 'Awaiting verification.',
      photoObjectKey: DEMO_PHOTOS.meera,
      slotMinutes: 60,
      city: 'Kozhikode',
      state: 'Kerala',
      consultationFee: 39_900,
      verification: {
        status: 'pending',
        // The pending registration is the one an admin actually has to review, so it
        // is the one with papers attached.
        documents: [
          demoDocument('BAMS degree', 'bams-degree.pdf'),
          demoDocument('Council registration', 'council-registration.pdf'),
        ],
        reviewedBy: null,
        note: null,
      },
      rating: { average: 0, count: 0 },
      isAcceptingPatients: false,
      createdAt: now,
      updatedAt: now,
    },
  ]);

  const doctorIds = await db
    .collection('doctorProfiles')
    .find({}, { projection: { _id: 1, registrationNumber: 1 } })
    .toArray();

  const idByRegistration = new Map(
    doctorIds.map((row) => [String(row['registrationNumber']), row['_id']]),
  );

  /*
   * Availability, in Asia/Kolkata.
   *
   * Anjali is given a schedule that covers **every day, all day** rather than a
   * realistic 09:00-13:00. That is deliberate: `isWithinSchedule` is one of the two
   * inputs to presence, and a seed whose hours had already passed would make the
   * phase-4 verification pass or fail depending on what time of day it ran. Ramesh
   * gets ordinary weekday hours, so the difference between the two is itself testable.
   */
  const allDay = [{ start: '00:00', end: '23:59' }];
  const officeHours = [
    { start: '09:00', end: '13:00' },
    { start: '16:00', end: '19:00' },
  ];

  await db.collection('doctorAvailability').insertMany([
    {
      doctorId: idByRegistration.get('KAB-2019-4471'),
      timezone: 'Asia/Kolkata',
      weekly: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({ dayOfWeek, slots: allDay })),
      overrides: [],
      createdAt: now,
      updatedAt: now,
    },
    {
      doctorId: idByRegistration.get('KAB-2011-1180'),
      timezone: 'Asia/Kolkata',
      weekly: [1, 2, 3, 4, 5].map((dayOfWeek) => ({ dayOfWeek, slots: officeHours })),
      overrides: [],
      createdAt: now,
      updatedAt: now,
    },
  ]);

  /*
   * Presence rows exist but start offline with no heartbeat, which is the truth: a
   * seeded doctor has no socket. Seeding them "available" would be a stored fact
   * contradicting a computed one within seconds of boot â€” the exact denormalisation
   * this rebuild exists to avoid (CLAUDE.md rule 1).
   */
  await db.collection('doctorPresence').insertMany(
    doctorIds.map((row) => ({
      doctorId: row['_id'],
      status: 'offline',
      manualOverride: null,
      lastHeartbeatAt: null,
      activeSocketIds: [],
      createdAt: now,
      updatedAt: now,
    })),
  );

  // An address book for the patient, so the checkout screens have real data from
  // phase 8 and the "exactly one default" invariant has something to hold.
  await db.collection('users').updateOne(
    { phone: SEED_PHONES.patient },
    {
      $set: {
        addresses: [
          {
            _id: new mongoose.Types.ObjectId(),
            label: 'Home',
            line1: '14 Mangalath Lane',
            line2: 'Panampilly Nagar',
            city: 'Kochi',
            state: 'Kerala',
            pincode: '682036',
            isDefault: true,
          },
        ],
      },
    },
  );

  // ------------------------------------------------------------------ store --

  /*
    Business settings, as one document.

    `companyGstin` is deliberately left null. The invoice prints it only when it
    exists, because a placeholder GSTIN on a tax document is worse than a missing one
    â€” the missing one is obvious to whoever reviews the first invoice.
  */
  /*
   * Reviews, and the ratings derived from them (phase 10, task 6).
   *
   * **The rating is computed from these rows, not written alongside them.** The seed
   * used to state `{ average: 4.8, count: 132 }` with no reviews behind it, which was a
   * lie the product told on the doctor's public page â€” and it was worse than cosmetic:
   * the first real moderation recomputes from the approved set and the count would drop
   * from 132 to 1 in front of a patient. Found by the phase-10 spec, which asserted the
   * count went up by one and got the truth instead.
   *
   * A pending one is included so the moderation queue has something in it on a fresh
   * database, and a rejected one so the filters are testable.
   *
   * **Ramesh is left with no approved reviews on purpose.** A newly verified
   * practitioner with nothing written about them yet is a real state the doctor page
   * has to render well, and phase 4 asserts it does. Giving every seeded doctor
   * reviews would delete that case from the demo data.
   */
  const reviewSeed: { registration: string; rating: number; text: string | null; status: string }[] =
    [
      { registration: 'KAB-2019-4471', rating: 5, text: 'Unhurried and thorough.', status: 'approved' },
      { registration: 'KAB-2019-4471', rating: 5, text: 'The diet advice actually helped.', status: 'approved' },
      { registration: 'KAB-2019-4471', rating: 4, text: null, status: 'approved' },
      { registration: 'KAB-2019-4471', rating: 3, text: 'Waiting on moderation.', status: 'pending' },
      { registration: 'KAB-2011-1180', rating: 1, text: 'Rejected in moderation.', status: 'rejected' },
    ];

  await db.collection('reviews').insertMany(
    reviewSeed.map((entry, index) => ({
      // No consultation behind these, and the unique index is on `consultationId`, so
      // each needs its own id. Deterministic rather than random: a seed that produces
      // different ids on every run makes a failing test unreproducible.
      consultationId: new mongoose.Types.ObjectId(
        `6a7400000000000000000${(index + 1).toString().padStart(3, '0')}`,
      ),
      doctorId: idByRegistration.get(entry.registration),
      patientId: idOf(4),
      rating: entry.rating,
      text: entry.text,
      status: entry.status,
      moderatedBy: entry.status === 'pending' ? null : idOf(0),
      moderatedAt: entry.status === 'pending' ? null : now,
      moderationNote: null,
      createdAt: now,
      updatedAt: now,
    })),
  );

  // The same aggregation `ReviewsService.recomputeRating` runs, so the seeded rating and
  // the one the app would compute cannot disagree.
  for (const registration of ['KAB-2019-4471', 'KAB-2011-1180']) {
    const doctorId = idByRegistration.get(registration);

    const [aggregate] = await db
      .collection('reviews')
      .aggregate<{ average: number; count: number }>([
        { $match: { doctorId, status: 'approved' } },
        { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
      ])
      .toArray();

    await db.collection('doctorProfiles').updateOne(
      { _id: doctorId },
      {
        $set: {
          'rating.average': aggregate ? Math.round(aggregate.average * 10) / 10 : 0,
          'rating.count': aggregate?.count ?? 0,
        },
      },
    );
  }

  await db.collection('settings').insertOne({
    key: 'global',
    deliveryFee: 5_000,
    freeDeliveryThreshold: 100_000,
    supportEmail: 'support@dheergayush.net',
    supportPhone: '+91 7842736777',
    companyGstin: null,
    companyName: 'DHEERGAYUSH INDIA PRIVATE LIMITED',
    companyAddress:
      '21-8-89, Revenue Ward 46, Satyanarayanapuram, Vijayawada Urban, Krishna District – 520011, Andhra Pradesh, India.',
    createdAt: now,
    updatedAt: now,
  });

  /*
    Thirty products (clears the phase-3 debt).

    âš  Every one carries a **placeholder GST rate and HSN code** â€” see
    `seed-products.ts`. They are one constant each so a single search finds them all,
    and phase 8's human checkpoint is to replace them with values somebody who handles
    the filings has confirmed.
  */
  const seedProducts = loadSeedProducts();

  await db.collection('products').insertMany(
    seedProducts.map((product) => ({
      ...product,
      gstRate: PLACEHOLDER_GST_RATE,
      hsnCode: PLACEHOLDER_HSN,
      lowStockThreshold: 5,
      images: product.images ?? [],
      isActive: true,
      rating: { average: 0, count: 0 },
      createdAt: now,
      updatedAt: now,
    })),
  );

  const productCount = seedProducts.length;

  console.log(
    [
      'âœ” seeded',
      '    5 users â€” 1 admin, 3 doctors (2 verified, 1 pending), 1 patient',
      '    3 doctor profiles â€” 2 with availability, all 3 offline until a socket connects',
      `    ${productCount} products â€” v1 catalogue export plus pinned e2e fixtures`,
      '    5 reviews â€” 3 approved, 1 awaiting moderation, 1 rejected; ratings derived from them',
      '    Dr Ramesh is left un-reviewed on purpose â€” the empty state is a real case',
      '    1 settings document â€” delivery threshold â‚¹1,000, no GSTIN yet',
      '',
      `  Demo password for all seeded accounts: ${SEED_DEMO_PASSWORD}`,
      '  Sign in at /login with email + password:',
      ...Object.entries(SEED_EMAILS).map(([role, email]) => `    ${role.padEnd(14)} ${email}`),
      '',
      '  âš  Product GST rates and HSN codes are PLACEHOLDERS. Confirm them with whoever',
      '    handles the filings before launch â€” see scripts/seed-products.ts.',
    ].join('\n'),
  );

  await mongoose.disconnect();
}

/**
 * Only when this file is what was run.
 *
 * **This module is imported for its constants.** `SEED_EMAILS` and
 * `SEED_DEMO_PASSWORD` are the credentials the e2e suite signs in with, and importing
 * them used to execute `main()` as a side effect — so loading a spec file emptied every
 * collection it owns, concurrently with the tests that were relying on them. The symptom
 * was a suite that half-passed and left `users` empty, with each spec blaming the
 * seed for being absent. The seed was not absent; it was the thing deleting it.
 *
 * A CommonJS `require.main === module` check is not enough on its own here: this runs
 * under `tsx`, and the wrappers involved do not reliably make this module the main one.
 * Matching the invoked path is blunt but true in every runner — Playwright, Vitest and
 * `pnpm seed` alike.
 */
if (/[\\/]seed\.(ts|js)$/.test(process.argv[1] ?? '')) {
  main().catch(async (error: unknown) => {
    console.error(
      `âœ– Seed failed.\n\n  ${error instanceof Error ? error.message : String(error)}\n`,
    );
    await mongoose.disconnect().catch(() => undefined);
    process.exit(1);
  });
}
