import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { AppException, ErrorCode } from '../../common/errors';
import { AuthService } from './auth.service';
import {
  IS_PUBLIC_KEY,
  ROLES_KEY,
  type RequestWithUser,
  type Role,
} from './auth.decorators';
import { TokenService } from './token.service';

/**
 * The global authentication and role guard.
 *
 * Registered globally in `app.module.ts` and **deny by default**: a route is
 * protected unless it carries `@Public()`. The alternative — opt-in protection —
 * fails silently and in the worst possible direction, because a forgotten decorator
 * publishes patient data rather than breaking a test.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    // `@Roles()` on a `@Public()` route is a contradiction; the roles win, because
    // that is the reading that fails closed.
    if (isPublic && !roles?.length) return true;

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const header = request.headers.authorization;

    if (!header?.startsWith('Bearer ')) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Authentication is required for this request.',
        401,
      );
    }

    const claims = await this.tokens.verifyAccessToken(header.slice('Bearer '.length));

    // Loaded from the database, not read off the token. The token's `role` is a hint
    // for clients; a role change or a suspension must take effect immediately rather
    // than when the current access token happens to expire.
    const user = await this.auth.userForRequest(claims.sub);
    request.user = user;

    if (roles?.length && !roles.includes(user.role)) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'Your account does not have access to this resource.',
        403,
      );
    }

    return true;
  }
}
