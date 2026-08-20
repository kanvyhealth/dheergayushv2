import { createHmac } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

import {
  AGORA_TOKEN_VERSION,
  RTC_PRIVILEGE,
  SERVICE_TYPE_RTC,
  buildRtcToken,
  type RtcTokenInput,
} from './agora-token';

/**
 * The token builder, checked by taking a token apart again.
 *
 * The decoder below is written from the wire format rather than from the builder — it
 * walks the buffer with its own cursor and re-derives the HMAC chain from scratch. That
 * matters: a test that called the builder's own `packString` would agree with it about
 * a wrong format, and a wrong format is exactly the failure this file exists to catch,
 * because Agora rejects it with a code that names neither the field nor the value.
 *
 * What this cannot prove is that the format itself is the one Agora's servers parse.
 * No credentials have been supplied, so no token here has ever been presented to Agora.
 * That single check is recorded as owed in build/PROGRESS.md.
 */

// Fixture values, not credentials. 32 lowercase hex characters each, which is the
// shape Agora issues.
const APP_ID = '4d1f2a9e6b7c48f0a3d5e8b1c6f90a27';
const APP_CERTIFICATE = '9c3e7b21d4a86f05e2b9c1d7a3f64e80';

const BASE: RtcTokenInput = {
  appId: APP_ID,
  appCertificate: APP_CERTIFICATE,
  channel: 'room_cons_6a7415b1702acc511d7a8dc8',
  uid: 1_874_223_951,
  ttlSeconds: 3_600,
  issuedAt: 1_754_400_000,
  salt: 58_291_774,
};

// ------------------------------------------------------------------- decoder --

class Cursor {
  private offset = 0;

  constructor(private readonly buffer: Buffer) {}

  uint16(): number {
    const value = this.buffer.readUInt16LE(this.offset);
    this.offset += 2;
    return value;
  }

  uint32(): number {
    const value = this.buffer.readUInt32LE(this.offset);
    this.offset += 4;
    return value;
  }

  bytes(): Buffer {
    const length = this.uint16();
    const value = this.buffer.subarray(this.offset, this.offset + length);
    this.offset += length;
    return value;
  }

  text(): string {
    return this.bytes().toString('utf8');
  }

  get consumed(): number {
    return this.offset;
  }
}

interface DecodedToken {
  version: string;
  signature: Buffer;
  signingInfo: Buffer;
  appId: string;
  issuedAt: number;
  ttlSeconds: number;
  salt: number;
  services: {
    type: number;
    privileges: Map<number, number>;
    channel: string;
    uid: string;
  }[];
}

function decode(token: string): DecodedToken {
  const version = token.slice(0, 3);
  const raw = inflateSync(Buffer.from(token.slice(3), 'base64'));

  const cursor = new Cursor(raw);
  const signature = cursor.bytes();
  const signingInfoStart = cursor.consumed;

  const appId = cursor.text();
  const issuedAt = cursor.uint32();
  const ttlSeconds = cursor.uint32();
  const salt = cursor.uint32();

  const services: DecodedToken['services'] = [];

  for (let index = cursor.uint16(); index > 0; index -= 1) {
    const type = cursor.uint16();
    const privileges = new Map<number, number>();

    for (let count = cursor.uint16(); count > 0; count -= 1) {
      privileges.set(cursor.uint16(), cursor.uint32());
    }

    services.push({ type, privileges, channel: cursor.text(), uid: cursor.text() });
  }

  return {
    version,
    signature,
    signingInfo: raw.subarray(signingInfoStart),
    appId,
    issuedAt,
    ttlSeconds,
    salt,
    services,
  };
}

/** The HMAC chain, restated rather than imported, so the two have to agree. */
function expectedSignature(decoded: DecodedToken, certificate: string): Buffer {
  const le32 = (value: number): Buffer => {
    const buffer = Buffer.alloc(4);
    buffer.writeUInt32LE(value, 0);
    return buffer;
  };

  const first = createHmac('sha256', le32(decoded.issuedAt)).update(certificate).digest();
  const key = createHmac('sha256', le32(decoded.salt)).update(first).digest();

  return createHmac('sha256', key).update(decoded.signingInfo).digest();
}

// ---------------------------------------------------------------- the spec --

describe('buildRtcToken', () => {
  it('produces a token that decodes to exactly what was asked for', () => {
    const decoded = decode(buildRtcToken(BASE));

    expect(decoded.version).toBe(AGORA_TOKEN_VERSION);
    expect(decoded.appId).toBe(APP_ID);
    expect(decoded.issuedAt).toBe(BASE.issuedAt);
    expect(decoded.ttlSeconds).toBe(BASE.ttlSeconds);
    expect(decoded.salt).toBe(BASE.salt);

    expect(decoded.services).toHaveLength(1);
    const [rtc] = decoded.services;

    expect(rtc?.type).toBe(SERVICE_TYPE_RTC);
    expect(rtc?.channel).toBe(BASE.channel);
    // A decimal string, not four bytes. Agora's own builders do this and a client
    // joining with the integer 1874223951 must match the token that says "1874223951".
    expect(rtc?.uid).toBe('1874223951');
  });

  it('signs with the documented two-round HMAC chain', () => {
    const decoded = decode(buildRtcToken(BASE));

    expect(decoded.signature.toString('hex')).toBe(
      expectedSignature(decoded, APP_CERTIFICATE).toString('hex'),
    );
    expect(decoded.signature).toHaveLength(32);
  });

  it('signs the certificate as its hex string, not as decoded bytes', () => {
    // The distinction is invisible in every structural assertion above and is the
    // single most likely way to produce a perfectly-shaped token Agora always rejects.
    const decoded = decode(buildRtcToken(BASE));

    const asBytes = expectedSignature(
      decoded,
      Buffer.from(APP_CERTIFICATE, 'hex') as unknown as string,
    );

    expect(decoded.signature.toString('hex')).not.toBe(asBytes.toString('hex'));
  });

  it('grants join, audio, video and data, all expiring with the token', () => {
    const [rtc] = decode(buildRtcToken(BASE)).services;

    expect([...(rtc?.privileges.keys() ?? [])].sort((a, b) => a - b)).toEqual([
      RTC_PRIVILEGE.JOIN_CHANNEL,
      RTC_PRIVILEGE.PUBLISH_AUDIO_STREAM,
      RTC_PRIVILEGE.PUBLISH_VIDEO_STREAM,
      RTC_PRIVILEGE.PUBLISH_DATA_STREAM,
    ]);

    for (const expiry of rtc?.privileges.values() ?? []) {
      expect(expiry).toBe(BASE.ttlSeconds);
    }
  });

  it('gives the two participants in one channel different tokens', () => {
    const patient = buildRtcToken(BASE);
    const doctor = buildRtcToken({ ...BASE, uid: 902_113_447 });

    expect(patient).not.toBe(doctor);
    expect(decode(patient).services[0]?.channel).toBe(decode(doctor).services[0]?.channel);
    expect(decode(patient).services[0]?.uid).not.toBe(decode(doctor).services[0]?.uid);
  });

  it('is deterministic for the same inputs and diverges on the salt', () => {
    expect(buildRtcToken(BASE)).toBe(buildRtcToken(BASE));
    expect(buildRtcToken({ ...BASE, salt: BASE.salt + 1 })).not.toBe(buildRtcToken(BASE));
  });

  it('survives a channel name outside ASCII', () => {
    // Channel names are `room_cons_{objectId}` today, so this is defensive. It is worth
    // one assertion because a length prefix counting characters instead of bytes is a
    // classic, and it is invisible until the first non-ASCII value.
    const channel = 'വൈദ്യൻ-आयुर्वेद-42';
    const [rtc] = decode(buildRtcToken({ ...BASE, channel })).services;

    expect(rtc?.channel).toBe(channel);
  });

  it.each([
    ['appId', { appId: 'not-hex' }],
    ['appId', { appId: APP_ID.toUpperCase() }],
    ['appCertificate', { appCertificate: `${APP_CERTIFICATE}00` }],
  ])('refuses a malformed %s', (_name, override) => {
    expect(() => buildRtcToken({ ...BASE, ...override })).toThrow(/32 lowercase hex/);
  });

  it('never echoes the certificate in an error', () => {
    // The message goes to a log, and the certificate is the signing secret.
    try {
      buildRtcToken({ ...BASE, appCertificate: 'ZZZ' });
      expect.unreachable('a malformed certificate must throw');
    } catch (error) {
      expect((error as Error).message).not.toContain('ZZZ');
    }
  });

  it.each([0, -1, 1.5])('refuses uid %s', (uid) => {
    // Agora reads 0 as "assign me any uid", which would silently undo the whole point
    // of deriving a stable uid from the user id.
    expect(() => buildRtcToken({ ...BASE, uid })).toThrow(/positive integer/);
  });
});
