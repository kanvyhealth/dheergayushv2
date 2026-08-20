/**
 * `tsx scripts/migrate-fee-changes.ts` — retires `doctorProfiles.pendingFeeChange`.
 *
 * A fee change used to be its own approval workflow: a `pendingFeeChange` subdocument
 * on the profile, with two admin routes to approve or reject it. It is now one kind of
 * `doctorProfileChange`, so there is a single mechanism for everything a patient uses
 * to choose a practitioner — and one home for "what is this doctor asking to change".
 *
 * This moves anything still open. It does **not** approve or reject: a request a
 * practitioner made and nobody has decided is still undecided, and quietly applying it
 * would change what a patient is charged with no human in the loop. Requests already
 * approved or rejected are dropped, because the profile already carries their outcome
 * and the audit log already carries the decision.
 *
 * Idempotent. A doctor who already has an open change is skipped rather than given a
 * second one — the unique partial index would refuse it anyway, and refusing loudly on
 * a re-run is worse than saying "already done".
 *
 * Run it **before** deploying the code that drops the field, or the open requests are
 * unreadable afterwards.
 */
import mongoose from 'mongoose';

const MONGODB_URI =
  process.env['MONGODB_URI'] ??
  'mongodb://localhost:27017/dheergayush?replicaSet=rs0&directConnection=true';

interface LegacyFeeChange {
  amount: number;
  requestedAt: Date;
  status: 'pending' | 'verified' | 'rejected';
}

interface LegacyProfile {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  consultationFee: number;
  pendingFeeChange?: LegacyFeeChange | null;
}

async function main(): Promise<void> {
  const connection = await mongoose.createConnection(MONGODB_URI).asPromise();
  const db = connection.db;

  if (!db) throw new Error('No database handle.');

  const profiles = db.collection<LegacyProfile>('doctorProfiles');
  const changes = db.collection('doctorProfileChanges');

  const open = await profiles
    .find({ 'pendingFeeChange.status': 'pending' })
    .toArray();

  console.log(`Found ${open.length} open fee change${open.length === 1 ? '' : 's'}.`);

  let migrated = 0;
  let skipped = 0;

  for (const profile of open) {
    const fee = profile.pendingFeeChange;
    if (!fee) continue;

    const existing = await changes.findOne({ doctorId: profile._id, status: 'pending' });

    if (existing) {
      // The unique partial index allows one open request per practitioner. A re-run
      // finding its own previous output is a success, not a collision.
      skipped += 1;
      continue;
    }

    await changes.insertOne({
      doctorId: profile._id,
      submittedByUserId: profile.userId,
      status: 'pending',
      requested: { consultationFee: fee.amount },
      // The approved fee at the time of the request, which is what the new workflow
      // shows an admin as the left-hand side of the diff.
      current: { consultationFee: profile.consultationFee },
      reviewedByUserId: null,
      reviewedAt: null,
      reviewerNote: null,
      createdAt: fee.requestedAt ?? new Date(),
      updatedAt: new Date(),
    });

    migrated += 1;
  }

  // Dropped from every profile, decided or not. A field nothing reads is a field
  // somebody eventually believes.
  const cleared = await profiles.updateMany(
    { pendingFeeChange: { $exists: true } },
    { $unset: { pendingFeeChange: '' } },
  );

  console.log(
    [
      '',
      `  ${migrated} migrated to doctorProfileChanges`,
      `  ${skipped} skipped — the practitioner already has an open request`,
      `  ${cleared.modifiedCount} profiles had the retired field removed`,
      '',
      '  Decided requests were not migrated: the profile already carries their outcome',
      '  and the audit log carries the decision.',
      '',
    ].join('\n'),
  );

  await connection.close();
}

main().catch((error: unknown) => {
  console.error('✖ Migration failed.\n', error);
  process.exit(1);
});
