/**
 * `pnpm tsx scripts/freeze-uid-vectors.ts [--force]`
 *
 * Writes `packages/contracts/shared/uid-vectors.json` — the fixture that both the
 * TypeScript and the Dart test suites read.
 *
 * This is deliberately **not** part of `pnpm generate:clients`. The fixture's whole
 * job is to be frozen: it pins today's behaviour so that a change to either
 * implementation of `agoraUid` fails a test. Regenerating it on every build would
 * make it follow whatever the code currently does, which is the same as having no
 * fixture at all.
 *
 * Rerun it with `--force` only when the algorithm is deliberately changed — for
 * example when the v1 Flutter implementation is supplied in phase 6 and turns out to
 * differ from ours. Then re-run both suites and read the diff.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import {
  AGORA_UID_MAX,
  AGORA_UID_MIN,
  CONSULTATION_TIMEOUT_MS,
  FOLLOW_UP_PLAN_DAYS,
  HEARTBEAT_INTERVAL_MS,
  PRESENCE_GRACE_MS,
  agoraUid,
  roomId,
} from '../packages/contracts/src/constants';

const repoRoot = resolve(__dirname, '..');
const outputPath = join(repoRoot, 'packages', 'contracts', 'shared', 'uid-vectors.json');

/**
 * Eighteen ObjectIds in the shape real user ids take, plus two inputs chosen to
 * catch the failure mode a pure-ASCII fixture would miss: if TypeScript and Dart
 * disagree about how a string becomes bytes, only a non-ASCII id reveals it.
 */
const USER_IDS = [
  '507f1f77bcf86cd799439011',
  '507f1f77bcf86cd799439012',
  '507f191e810c19729de860ea',
  '5f8d0d55b54764421b7156c3',
  '6098a1b2c3d4e5f601234567',
  '61a3f5c9d2e4b8a70c1d9e2f',
  '62b4e6dab3f5c9a81d2e0f30',
  '63c5f7ebc406dab92e3f1041',
  '64d608fcd517ebca3f402152',
  '65e719ade628fcdb40513263',
  '66f82abef739adec51624374',
  '67093bcf084abefd62735485',
  '681a4cd0195bcf0e73846596',
  '692b5de12a6cd01f849576a7',
  '6a3c6ef23b7de1209506870b',
  '6b4d7f034c8ef2310617981c',
  '6c5e80145d90031728289a2d',
  '6d6f91256ea114283939ab3e',
  // Firebase UIDs are not ObjectIds — a doctor account created through the admin
  // flow can carry one, and the derivation must not assume hex.
  'aBcDeF0123456789xyzUVW',
  // Malayalam and Devanagari. If either language mis-encodes UTF-8, this vector
  // is the one that catches it.
  'വൈദ്യൻ-आयुर्वेद-42',
] as const;

function main(): void {
  if (existsSync(outputPath) && !process.argv.includes('--force')) {
    console.error(
      `✖ ${outputPath} already exists.\n\n` +
        `  This fixture is frozen on purpose — it is the guard that stops the\n` +
        `  TypeScript and Dart UID derivations drifting apart. Overwriting it would\n` +
        `  make it agree with whatever the code does today.\n\n` +
        `  Pass --force only when the algorithm is being changed deliberately.\n`,
    );
    process.exit(1);
  }

  if (USER_IDS.length !== 20) {
    throw new Error(`Expected 20 vectors, have ${USER_IDS.length}.`);
  }

  const fixture = {
    $comment:
      'Frozen fixture. Read by packages/contracts/src/constants.spec.ts and ' +
      'packages/client-dart/test/uid_vectors_test.dart. Regenerate only with ' +
      'scripts/freeze-uid-vectors.ts --force, and only when the algorithm changes ' +
      'on purpose. roomId is computed from the same id purely as a string-format ' +
      'vector.',
    algorithm:
      'SHA-256(utf8(userId)) -> first 4 bytes as big-endian uint32 -> ' +
      '(value % AGORA_UID_MAX) + AGORA_UID_MIN',
    constants: {
      CONSULTATION_TIMEOUT_MS,
      PRESENCE_GRACE_MS,
      HEARTBEAT_INTERVAL_MS,
      FOLLOW_UP_PLAN_DAYS,
      AGORA_UID_MIN,
      AGORA_UID_MAX,
    },
    vectors: USER_IDS.map((userId) => ({
      userId,
      uid: agoraUid(userId),
      roomId: roomId(userId),
    })),
  };

  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, `${JSON.stringify(fixture, null, 2)}\n`, 'utf8');

  console.log(`✔ Wrote ${USER_IDS.length} vectors to packages/contracts/shared/uid-vectors.json`);
}

main();
