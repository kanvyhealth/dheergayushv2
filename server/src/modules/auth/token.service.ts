import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { JwtService } from '@nestjs/jwt';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { Model, Types } from 'mongoose';
import { PinoLogger } from 'nestjs-pino';

import { AppException, ErrorCode } from '../../common/errors';
import type { Env } from '../../config/env.schema';
import { RefreshToken, type RefreshTokenDocument } from './refresh-token.schema';

export interface AccessTokenClaims {
  /** User id. */
  sub: string;
  role: 'patient' | 'doctor' | 'admin';
}

export interface IssuedSession {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
    @InjectModel(RefreshToken.name)
    private readonly refreshTokens: Model<RefreshToken>,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(TokenService.name);
  }

  /**
   * Refresh tokens are opaque random strings, not JWTs.
   *
   * A JWT would carry its own claims and be accepted on signature alone, which makes
   * revocation a special case bolted on afterwards. An opaque token means every
   * refresh is a database lookup, and revocation is just a row.
   */
  private mint(): { token: string; hash: string } {
    const token = randomBytes(48).toString('base64url');
    return { token, hash: this.hash(token) };
  }

  private hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private accessTtl(): number {
    return this.config.get('ACCESS_TOKEN_TTL_SECONDS', { infer: true });
  }

  private refreshTtl(): number {
    return this.config.get('REFRESH_TOKEN_TTL_SECONDS', { infer: true });
  }

  /** Issues a fresh pair at the start of a new session. */
  async issue(
    userId: Types.ObjectId,
    role: AccessTokenClaims['role'],
  ): Promise<IssuedSession> {
    return this.issueForFamily(userId, role, randomUUID());
  }

  private async issueForFamily(
    userId: Types.ObjectId,
    role: AccessTokenClaims['role'],
    familyId: string,
  ): Promise<IssuedSession> {
    const expiresIn = this.accessTtl();

    const accessToken = await this.jwt.signAsync(
      { sub: userId.toString(), role } satisfies AccessTokenClaims,
      {
        secret: this.config.get('JWT_SECRET', { infer: true }),
        expiresIn,
      },
    );

    const { token, hash } = this.mint();

    await this.refreshTokens.create({
      userId,
      tokenHash: hash,
      familyId,
      expiresAt: new Date(Date.now() + this.refreshTtl() * 1000),
    });

    return { accessToken, refreshToken: token, expiresIn };
  }

  async verifyAccessToken(token: string): Promise<AccessTokenClaims> {
    try {
      return await this.jwt.verifyAsync<AccessTokenClaims>(token, {
        secret: this.config.get('JWT_SECRET', { infer: true }),
      });
    } catch {
      throw new AppException(ErrorCode.UNAUTHORIZED, 'Session expired or invalid.', 401);
    }
  }

  /**
   * Exchanges a refresh token for a new pair, consuming the old one.
   *
   * Reuse detection: a token that has already been exchanged is being replayed, which
   * means it leaked. At that point we cannot tell the attacker from the legitimate
   * holder, so the whole family is revoked and both are forced to sign in again. That
   * is the correct trade — a spurious re-login is an annoyance, a live session in an
   * attacker's hands is not.
   */
  async rotate(
    presented: string,
    lookupRole: (userId: Types.ObjectId) => Promise<AccessTokenClaims['role']>,
  ): Promise<IssuedSession & { userId: Types.ObjectId }> {
    const record = await this.refreshTokens.findOne({ tokenHash: this.hash(presented) });

    const reject = (): never => {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Session expired. Please sign in again.',
        401,
      );
    };

    if (!record) reject();
    const found = record as RefreshTokenDocument;

    if (found.usedAt) {
      this.logger.warn(
        { familyId: found.familyId },
        'Refresh token replayed — revoking the whole family',
      );
      await this.revokeFamily(found.familyId, 'reuse_detected');
      reject();
    }

    if (found.revokedAt || found.expiresAt.getTime() <= Date.now()) reject();

    found.usedAt = new Date();
    await found.save();

    const role = await lookupRole(found.userId);
    const issued = await this.issueForFamily(found.userId, role, found.familyId);

    return { ...issued, userId: found.userId };
  }

  /** Ends one session. Other devices keep theirs. */
  async revokeByToken(presented: string): Promise<void> {
    await this.refreshTokens.updateOne(
      { tokenHash: this.hash(presented), revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: 'logout' } },
    );
  }

  async revokeFamily(familyId: string, reason: string): Promise<void> {
    await this.refreshTokens.updateMany(
      { familyId, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: reason } },
    );
  }

  /** Every session, everywhere. Used when an account is suspended. */
  async revokeAllForUser(userId: Types.ObjectId, reason: string): Promise<void> {
    await this.refreshTokens.updateMany(
      { userId, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: reason } },
    );
  }
}
