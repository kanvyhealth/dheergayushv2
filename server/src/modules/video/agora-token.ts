import { createHmac } from 'node:crypto';
import { deflateSync } from 'node:zlib';

/**
 * Agora AccessToken2 ("007"), implemented from the published wire format.
 *
 * No SDK dependency, for the same reason phase 5 talks to Razorpay over plain HTTP:
 * the whole of this is one HMAC chain and a length-prefixed struct, and a dependency
 * whose version can change what bytes we emit is a liability on a value that Agora
 * verifies byte for byte.
 *
 * **Nothing here reaches the network.** A token is a signed assertion, not a
 * negotiation — which is why this can be implemented and tested in full with no Agora
 * account, unlike the RTC session itself. `agora-token.spec.ts` decodes what this
 * produces with an independently written parser and re-derives the signature, so the
 * test does not merely agree with the implementation's own idea of the format.
 *
 * The layout, all integers little-endian:
 *
 * ```
 * "007" + base64( zlib( packString(signature) + signingInfo ) )
 *
 * signingInfo = packString(appId)
 *             + uint32(issuedAt) + uint32(expiresIn) + uint32(salt)
 *             + uint16(serviceCount) + service*
 *
 * service     = uint16(serviceType)
 *             + uint16(privilegeCount) + (uint16(privilege) + uint32(expiresIn))*
 *             + packString(channel) + packString(uid as decimal string)
 *
 * signature   = HMAC-SHA256( key = HMAC-SHA256( key = uint32(salt),
 *                                               msg = HMAC-SHA256( key = uint32(issuedAt),
 *                                                                  msg = appCertificate ) ),
 *                            msg = signingInfo )
 * ```
 *
 * Note that `appCertificate` is signed as the **hex string it is printed as**, not as
 * the 16 bytes it encodes. That is Agora's choice, it is not obviously right, and
 * getting it wrong produces a token that is structurally perfect and always rejected.
 */

export const AGORA_TOKEN_VERSION = '007';

/** The only service this product uses. Agora also numbers RTM (2) and streaming (3). */
export const SERVICE_TYPE_RTC = 1;

export const RTC_PRIVILEGE = {
  JOIN_CHANNEL: 1,
  PUBLISH_AUDIO_STREAM: 2,
  PUBLISH_VIDEO_STREAM: 3,
  PUBLISH_DATA_STREAM: 4,
} as const;

export interface RtcTokenInput {
  appId: string;
  appCertificate: string;
  channel: string;
  uid: number;
  /** Seconds. The same value bounds every privilege in the token. */
  ttlSeconds: number;
  /** Unix seconds. Injected so the spec is not racing the clock. */
  issuedAt: number;
  /**
   * Agora's own builders pick this at random. Injected here for the same reason as
   * the clock: a signature that cannot be recomputed cannot be checked by a test.
   */
  salt: number;
}

/**
 * Mints an RTC token granting join, audio, video and data on one channel for one uid.
 *
 * All four privileges expire together with the token. Splitting them would let us
 * issue, say, a listener who cannot publish — a real Agora feature and not one this
 * product has a use for. A consultation has exactly two participants and both of them
 * talk.
 */
export function buildRtcToken(input: RtcTokenInput): string {
  assertAgoraId('appId', input.appId);
  assertAgoraId('appCertificate', input.appCertificate);

  if (!Number.isInteger(input.uid) || input.uid < 1) {
    // Agora reads uid 0 as "assign me whatever you like", which would defeat the whole
    // point of deriving a stable uid from the user id.
    throw new Error(`agora uid must be a positive integer, got ${input.uid}`);
  }

  const privileges = new Map<number, number>([
    [RTC_PRIVILEGE.JOIN_CHANNEL, input.ttlSeconds],
    [RTC_PRIVILEGE.PUBLISH_AUDIO_STREAM, input.ttlSeconds],
    [RTC_PRIVILEGE.PUBLISH_VIDEO_STREAM, input.ttlSeconds],
    [RTC_PRIVILEGE.PUBLISH_DATA_STREAM, input.ttlSeconds],
  ]);

  const service = Buffer.concat([
    uint16(SERVICE_TYPE_RTC),
    packPrivileges(privileges),
    packString(Buffer.from(input.channel, 'utf8')),
    // The uid travels as its decimal *string*. An empty string means "any uid", which
    // this product never wants.
    packString(Buffer.from(String(input.uid), 'utf8')),
  ]);

  const signingInfo = Buffer.concat([
    packString(Buffer.from(input.appId, 'utf8')),
    uint32(input.issuedAt),
    uint32(input.ttlSeconds),
    uint32(input.salt),
    uint16(1),
    service,
  ]);

  const signature = sign(signingInfo, input);

  const body = deflateSync(Buffer.concat([packString(signature), signingInfo]));

  return AGORA_TOKEN_VERSION + body.toString('base64');
}

/**
 * The two-round key derivation, then the signature.
 *
 * The rounds exist so the certificate itself never signs anything directly: the key
 * that signs is a function of the certificate, the issue time and the salt, so two
 * tokens for the same channel never share a signing key.
 */
function sign(signingInfo: Buffer, input: Pick<RtcTokenInput, 'appCertificate' | 'issuedAt' | 'salt'>): Buffer {
  const roundOne = createHmac('sha256', uint32(input.issuedAt))
    .update(Buffer.from(input.appCertificate, 'utf8'))
    .digest();

  const key = createHmac('sha256', uint32(input.salt)).update(roundOne).digest();

  return createHmac('sha256', key).update(signingInfo).digest();
}

/** `uint16(count)` then each `(privilege, expiry)` pair, ordered by privilege id. */
function packPrivileges(privileges: Map<number, number>): Buffer {
  // Sorted, not insertion-ordered. The bytes must be reproducible from the same map
  // whoever built it, or a token signed on one code path fails to verify on another.
  const entries = [...privileges.entries()].sort(([a], [b]) => a - b);

  return Buffer.concat([
    uint16(entries.length),
    ...entries.map(([privilege, expiresIn]) =>
      Buffer.concat([uint16(privilege), uint32(expiresIn)]),
    ),
  ]);
}

function packString(value: Buffer): Buffer {
  return Buffer.concat([uint16(value.length), value]);
}

function uint16(value: number): Buffer {
  const buffer = Buffer.allocUnsafe(2);
  buffer.writeUInt16LE(value, 0);
  return buffer;
}

function uint32(value: number): Buffer {
  const buffer = Buffer.allocUnsafe(4);
  buffer.writeUInt32LE(value, 0);
  return buffer;
}

/**
 * Agora app ids and certificates are 32 lowercase hex characters.
 *
 * Checked rather than assumed because the failure mode is otherwise a token that is
 * accepted by every one of our own tests and rejected by Agora with a code that says
 * nothing about which of the two values was wrong.
 */
function assertAgoraId(name: string, value: string): void {
  if (!/^[0-9a-f]{32}$/.test(value)) {
    // The value is not echoed — a certificate is a signing secret.
    throw new Error(`${name} must be 32 lowercase hex characters`);
  }
}
