import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  AGORA_TOKEN_TTL_SECONDS,
  AGORA_UID_MAX,
  AGORA_UID_MIN,
  CALL_GRACE_MS,
  CALL_HEARTBEAT_INTERVAL_MS,
  CONSULTATION_POLL_INTERVAL_MS,
  CONSULTATION_TIMEOUT_MS,
  FOLLOW_UP_FREE_CALLS,
  FOLLOW_UP_PLAN_DAYS,
  HEARTBEAT_INTERVAL_MS,
  PRESENCE_GRACE_MS,
  ROOM_ID_PREFIX,
  agoraChannel,
  agoraUid,
  roomId,
  socketRooms,
} from './constants';
import { SHARED_CONSTANTS } from './generated/shared-constants';
import { sha256, sha256Hex } from './sha256';

interface UidVector {
  userId: string;
  uid: number;
  roomId: string;
}

interface UidFixture {
  constants: Record<string, number>;
  vectors: UidVector[];
}

/**
 * The same file `packages/client-dart/test/uid_vectors_test.dart` reads. Loaded from
 * disk rather than imported so both languages consume one artifact, not two copies.
 */
function loadFixture(): UidFixture {
  const candidates = [
    join(process.cwd(), 'shared', 'uid-vectors.json'),
    join(process.cwd(), 'packages', 'contracts', 'shared', 'uid-vectors.json'),
  ];

  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) {
    throw new Error(
      `uid-vectors.json not found. Looked in:\n${candidates.map((c) => `  ${c}`).join('\n')}`,
    );
  }

  return JSON.parse(readFileSync(found, 'utf8')) as UidFixture;
}

const fixture = loadFixture();

describe('sha256', () => {
  const encode = (value: string): Uint8Array => new TextEncoder().encode(value);

  // Published FIPS 180-4 vectors. If the dependency-free implementation is wrong,
  // every UID it derives is wrong too, so this is checked before anything else.
  it.each([
    ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
    ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
    [
      'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq',
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    ],
  ])('matches the published digest for %j', (input, expected) => {
    expect(sha256Hex(encode(input))).toBe(expected);
  });

  it('agrees with node:crypto across ASCII, unicode and block boundaries', () => {
    const inputs = [
      '',
      'a',
      '507f1f77bcf86cd799439011',
      'വൈദ്യൻ-आयुर्वेद-42',
      // 55, 56, 63, 64 and 65 bytes — the lengths where SHA-256 padding either
      // just fits in the final block or forces an extra one.
      'x'.repeat(55),
      'x'.repeat(56),
      'x'.repeat(63),
      'x'.repeat(64),
      'x'.repeat(65),
      'x'.repeat(1000),
    ];

    for (const input of inputs) {
      expect(sha256Hex(encode(input)), `digest of ${input.length} bytes`).toBe(
        createHash('sha256').update(input, 'utf8').digest('hex'),
      );
    }
  });

  it('returns 32 bytes', () => {
    expect(sha256(encode('anything'))).toHaveLength(32);
  });
});

describe('agoraUid', () => {
  it('matches every frozen vector', () => {
    expect(fixture.vectors).toHaveLength(20);

    for (const vector of fixture.vectors) {
      expect(
        agoraUid(vector.userId),
        `agoraUid("${vector.userId}") drifted from the frozen fixture. If this was ` +
          `deliberate, the Dart implementation must change too — regenerate with ` +
          `scripts/freeze-uid-vectors.ts --force and re-run both suites.`,
      ).toBe(vector.uid);
    }
  });

  it("always lands inside Agora's usable range", () => {
    // 0 is reserved by Agora for "assign me a UID", and anything above 2^31-1
    // overflows a signed int on the Dart and Java sides.
    for (const vector of fixture.vectors) {
      expect(vector.uid).toBeGreaterThanOrEqual(AGORA_UID_MIN);
      expect(vector.uid).toBeLessThanOrEqual(AGORA_UID_MAX);
    }
  });

  it('is deterministic', () => {
    expect(agoraUid('stability-probe')).toBe(agoraUid('stability-probe'));
  });

  it('does not collapse distinct users onto one UID', () => {
    // The reason the mapping is a modulo and not a saturating clamp: a clamp would
    // put roughly half of all users on 2147483647, and two participants sharing a
    // UID in one Agora channel means one of them is evicted mid-consultation.
    const ids = Array.from({ length: 2000 }, (_, index) => `user-${index}`);
    const uids = new Set(ids.map(agoraUid));

    expect(uids.size).toBe(ids.length);
    expect([...uids].filter((uid) => uid === AGORA_UID_MAX)).toHaveLength(0);
  });
});

describe('roomId', () => {
  it('matches every frozen vector', () => {
    for (const vector of fixture.vectors) {
      expect(roomId(vector.userId)).toBe(vector.roomId);
    }
  });

  it('uses the shared prefix', () => {
    expect(roomId('507f1f77bcf86cd799439011')).toBe(
      `${ROOM_ID_PREFIX}507f1f77bcf86cd799439011`,
    );
  });

  it('agoraChannel is the same string as roomId', () => {
    // Not a tautology worth skipping: if these ever diverge, the two participants
    // join different Agora channels and each sees an empty call.
    expect(agoraChannel('507f1f77bcf86cd799439011')).toBe(roomId('507f1f77bcf86cd799439011'));
  });
});

describe('socketRooms', () => {
  it('namespaces each room by entity', () => {
    expect(socketRooms.user('u1')).toBe('user:u1');
    expect(socketRooms.doctor('d1')).toBe('doctor:d1');
    expect(socketRooms.consultation('c1')).toBe('consultation:c1');
  });
});

describe('shared constants', () => {
  it('match openapi.yaml — the spec is the source, this file is the port', () => {
    expect(CONSULTATION_TIMEOUT_MS).toBe(SHARED_CONSTANTS.CONSULTATION_TIMEOUT_MS);
    expect(PRESENCE_GRACE_MS).toBe(SHARED_CONSTANTS.PRESENCE_GRACE_MS);
    expect(HEARTBEAT_INTERVAL_MS).toBe(SHARED_CONSTANTS.HEARTBEAT_INTERVAL_MS);
    expect(FOLLOW_UP_PLAN_DAYS).toBe(SHARED_CONSTANTS.FOLLOW_UP_PLAN_DAYS);
    expect(FOLLOW_UP_FREE_CALLS).toBe(SHARED_CONSTANTS.FOLLOW_UP_FREE_CALLS);
    expect(CONSULTATION_POLL_INTERVAL_MS).toBe(SHARED_CONSTANTS.CONSULTATION_POLL_INTERVAL_MS);
    expect(ROOM_ID_PREFIX).toBe(SHARED_CONSTANTS.ROOM_ID_PREFIX);
    expect(AGORA_UID_MIN).toBe(SHARED_CONSTANTS.AGORA_UID_MIN);
    expect(AGORA_UID_MAX).toBe(SHARED_CONSTANTS.AGORA_UID_MAX);
    expect(CALL_HEARTBEAT_INTERVAL_MS).toBe(SHARED_CONSTANTS.CALL_HEARTBEAT_INTERVAL_MS);
    expect(CALL_GRACE_MS).toBe(SHARED_CONSTANTS.CALL_GRACE_MS);
    expect(AGORA_TOKEN_TTL_SECONDS).toBe(SHARED_CONSTANTS.AGORA_TOKEN_TTL_SECONDS);
  });

  it('match the values frozen alongside the UID vectors', () => {
    expect(CONSULTATION_TIMEOUT_MS).toBe(fixture.constants['CONSULTATION_TIMEOUT_MS']);
    expect(PRESENCE_GRACE_MS).toBe(fixture.constants['PRESENCE_GRACE_MS']);
    expect(HEARTBEAT_INTERVAL_MS).toBe(fixture.constants['HEARTBEAT_INTERVAL_MS']);
    expect(FOLLOW_UP_PLAN_DAYS).toBe(fixture.constants['FOLLOW_UP_PLAN_DAYS']);
  });

  it('keeps the presence grace window aligned with the heartbeat interval', () => {
    // A grace window shorter than the heartbeat would mark every doctor offline
    // between beats. Three beats of headroom is the design (docs/data-model.md).
    expect(PRESENCE_GRACE_MS).toBeGreaterThanOrEqual(HEARTBEAT_INTERVAL_MS * 2);
  });

  it('lets a call survive a twenty-second network drop', () => {
    // Phase 6, task 10, stated as an inequality rather than a comment. A grace
    // window at or below the drop the spec says must be survivable would end real
    // consultations over a lift, and the failure would look like Agora's fault.
    const SURVIVABLE_DROP_MS = 20_000;

    expect(CALL_GRACE_MS).toBeGreaterThan(SURVIVABLE_DROP_MS);
    expect(CALL_GRACE_MS).toBeGreaterThanOrEqual(CALL_HEARTBEAT_INTERVAL_MS * 3);
  });

  it('gives an RTC token more life than a consultation needs', () => {
    // A token that expires mid-call evicts a participant, and the eviction looks
    // exactly like a network problem to both of them.
    expect(AGORA_TOKEN_TTL_SECONDS * 1_000).toBeGreaterThan(CALL_GRACE_MS);
    expect(AGORA_TOKEN_TTL_SECONDS * 1_000).toBeGreaterThan(CONSULTATION_TIMEOUT_MS);
  });
});
