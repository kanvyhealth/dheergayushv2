import { describe, expect, it, beforeEach } from 'vitest';
import { Types } from 'mongoose';

import { AppException } from '../../common/errors';
import { TokenService } from './token.service';
import type { RefreshToken } from './refresh-token.schema';

/**
 * Rotation and reuse detection.
 *
 * These are the two pieces of phase 3 with real logic in them, and both fail silently
 * if they are wrong: a broken rotation looks like a working login until a token is
 * replayed, and broken reuse detection looks like nothing at all. Neither needs Mongo —
 * the service uses four model methods, all of them faked here.
 */

interface FakeRecord extends RefreshToken {
  save: () => Promise<void>;
}

class FakeRefreshTokenModel {
  readonly rows: FakeRecord[] = [];

  async create(input: Omit<RefreshToken, 'usedAt' | 'revokedAt' | 'revokedReason'>): Promise<void> {
    const row: FakeRecord = {
      ...input,
      usedAt: null,
      revokedAt: null,
      revokedReason: null,
      save: async () => {},
    };
    this.rows.push(row);
  }

  async findOne(filter: { tokenHash: string }): Promise<FakeRecord | null> {
    return this.rows.find((row) => row.tokenHash === filter.tokenHash) ?? null;
  }

  async updateOne(
    filter: { tokenHash: string; revokedAt: null },
    update: { $set: Partial<RefreshToken> },
  ): Promise<void> {
    for (const row of this.rows) {
      if (row.tokenHash === filter.tokenHash && row.revokedAt === null) {
        Object.assign(row, update.$set);
      }
    }
  }

  async updateMany(
    filter: { familyId?: string; userId?: Types.ObjectId; revokedAt: null },
    update: { $set: Partial<RefreshToken> },
  ): Promise<void> {
    for (const row of this.rows) {
      if (row.revokedAt !== null) continue;
      if (filter.familyId !== undefined && row.familyId !== filter.familyId) continue;
      if (filter.userId !== undefined && !row.userId.equals(filter.userId)) continue;
      Object.assign(row, update.$set);
    }
  }
}

/**
 * A stand-in for `@nestjs/jwt` that encodes the claims and the expiry the same way a
 * real HS256 token does — the web app's middleware reads `exp` out of the payload
 * without verifying, so a fake that skipped it would not exercise the shape that
 * matters.
 */
const fakeJwt = {
  signAsync: async (claims: object, options: { expiresIn: number }): Promise<string> => {
    const payload = {
      ...claims,
      exp: Math.floor(Date.now() / 1000) + options.expiresIn,
    };
    return ['header', Buffer.from(JSON.stringify(payload)).toString('base64url'), 'sig'].join(
      '.',
    );
  },
  verifyAsync: async (token: string): Promise<Record<string, unknown>> => {
    const segment = token.split('.')[1];
    if (!segment) throw new Error('malformed');
    const claims = JSON.parse(Buffer.from(segment, 'base64url').toString('utf8')) as {
      exp: number;
    };
    if (claims.exp * 1000 <= Date.now()) throw new Error('expired');
    return claims;
  },
};

const CONFIG: Record<string, unknown> = {
  JWT_SECRET: 'test-secret-0123456789abcdefghijklmnop',
  ACCESS_TOKEN_TTL_SECONDS: 900,
  REFRESH_TOKEN_TTL_SECONDS: 2_592_000,
};

const fakeConfig = { get: (key: string): unknown => CONFIG[key] };
const fakeLogger = { setContext: (): void => {}, info: (): void => {}, warn: (): void => {} };

function makeService(): { service: TokenService; model: FakeRefreshTokenModel } {
  const model = new FakeRefreshTokenModel();
  const service = new TokenService(
    fakeJwt as never,
    fakeConfig as never,
    model as never,
    fakeLogger as never,
  );
  return { service, model };
}

describe('TokenService', () => {
  const userId = new Types.ObjectId();
  let service: TokenService;
  let model: FakeRefreshTokenModel;

  beforeEach(() => {
    ({ service, model } = makeService());
  });

  const lookupPatient = async (): Promise<'patient'> => 'patient';

  it('issues an access token carrying the user id and role', async () => {
    const issued = await service.issue(userId, 'doctor');

    expect(issued.expiresIn).toBe(900);
    expect(await service.verifyAccessToken(issued.accessToken)).toMatchObject({
      sub: userId.toString(),
      role: 'doctor',
    });
  });

  it('stores the refresh token hashed, never in the clear', async () => {
    const issued = await service.issue(userId, 'patient');

    expect(model.rows).toHaveLength(1);
    expect(model.rows[0]!.tokenHash).not.toBe(issued.refreshToken);
    // A leaked database dump must not be a session-minting machine.
    expect(JSON.stringify(model.rows)).not.toContain(issued.refreshToken);
  });

  it('rotates: the presented token is consumed and a different one is returned', async () => {
    const first = await service.issue(userId, 'patient');
    const second = await service.rotate(first.refreshToken, lookupPatient);

    expect(second.refreshToken).not.toBe(first.refreshToken);
    expect(second.userId.toString()).toBe(userId.toString());
    expect(model.rows[0]!.usedAt).toBeInstanceOf(Date);
    expect(model.rows).toHaveLength(2);
  });

  it('keeps a rotated token in the same family', async () => {
    const first = await service.issue(userId, 'patient');
    await service.rotate(first.refreshToken, lookupPatient);

    expect(model.rows[1]!.familyId).toBe(model.rows[0]!.familyId);
  });

  it('rejects a replayed token and revokes the whole family with it', async () => {
    const first = await service.issue(userId, 'patient');
    const second = await service.rotate(first.refreshToken, lookupPatient);

    // The replay. At this point we cannot tell the attacker from the legitimate
    // holder, so both lose the session.
    await expect(service.rotate(first.refreshToken, lookupPatient)).rejects.toBeInstanceOf(
      AppException,
    );

    expect(model.rows.every((row) => row.revokedAt !== null)).toBe(true);
    expect(model.rows[0]!.revokedReason).toBe('reuse_detected');

    // And the token that *was* legitimately issued is dead too — that is the point.
    await expect(service.rotate(second.refreshToken, lookupPatient)).rejects.toBeInstanceOf(
      AppException,
    );
  });

  it('rejects a token that was never issued', async () => {
    await expect(service.rotate('not-a-real-token', lookupPatient)).rejects.toBeInstanceOf(
      AppException,
    );
  });

  it('rejects an expired token', async () => {
    const issued = await service.issue(userId, 'patient');
    model.rows[0]!.expiresAt = new Date(Date.now() - 1_000);

    await expect(service.rotate(issued.refreshToken, lookupPatient)).rejects.toBeInstanceOf(
      AppException,
    );
  });

  it('rejects a revoked token without touching the rest of the family', async () => {
    const issued = await service.issue(userId, 'patient');
    await service.revokeByToken(issued.refreshToken);

    expect(model.rows[0]!.revokedReason).toBe('logout');
    await expect(service.rotate(issued.refreshToken, lookupPatient)).rejects.toBeInstanceOf(
      AppException,
    );
  });

  it('logout leaves other sessions alive', async () => {
    const phone = await service.issue(userId, 'patient');
    const laptop = await service.issue(userId, 'patient');

    await service.revokeByToken(phone.refreshToken);

    // Different login, different family: signing out on one device must not sign the
    // user out everywhere.
    await expect(service.rotate(laptop.refreshToken, lookupPatient)).resolves.toBeDefined();
  });

  it('revokeAllForUser ends every session, which is what suspension needs', async () => {
    const phone = await service.issue(userId, 'patient');
    const laptop = await service.issue(userId, 'patient');

    await service.revokeAllForUser(userId, 'suspended');

    await expect(service.rotate(phone.refreshToken, lookupPatient)).rejects.toBeInstanceOf(
      AppException,
    );
    await expect(service.rotate(laptop.refreshToken, lookupPatient)).rejects.toBeInstanceOf(
      AppException,
    );
  });

  it('carries the caller-supplied role onto the rotated access token', async () => {
    // A user promoted (or demoted) between refreshes gets the new role on the next
    // token, not fourteen minutes later.
    const issued = await service.issue(userId, 'patient');
    const rotated = await service.rotate(issued.refreshToken, async () => 'admin');

    expect(await service.verifyAccessToken(rotated.accessToken)).toMatchObject({
      role: 'admin',
    });
  });

  it('rejects a malformed access token rather than throwing a raw JWT error', async () => {
    await expect(service.verifyAccessToken('nonsense')).rejects.toBeInstanceOf(AppException);
  });
});
