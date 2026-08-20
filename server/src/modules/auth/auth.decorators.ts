import { SetMetadata, createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { Types } from 'mongoose';

import type { UserDocument } from '../users/user.schema';

export const IS_PUBLIC_KEY = 'dg:isPublic';
export const ROLES_KEY = 'dg:roles';

export type Role = 'patient' | 'doctor' | 'admin';

/**
 * Opts a route out of authentication.
 *
 * The guard is global and deny-by-default, so a new controller is protected the
 * moment it is written. Making a route public is the thing that requires a
 * deliberate, greppable decision — the opposite way round is how an endpoint ends up
 * unauthenticated because somebody forgot a decorator.
 */
export const Public = (): MethodDecorator & ClassDecorator =>
  SetMetadata(IS_PUBLIC_KEY, true);

/** Restricts a route to the listed roles. Implies authentication. */
export const Roles = (...roles: Role[]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES_KEY, roles);

export interface RequestWithUser extends Request {
  user?: UserDocument;
}

/**
 * `@CurrentUser() user: UserDocument` — the authenticated principal.
 *
 * Populated by `JwtAuthGuard`, which loads it fresh on every request rather than
 * trusting the token's claims. A user suspended thirty seconds ago must not keep
 * working for the remaining fourteen minutes of their access token.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): UserDocument => {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    if (!request.user) {
      throw new Error('@CurrentUser() used on a route that is not authenticated.');
    }
    return request.user;
  },
);

/** `@CurrentUserId() id: Types.ObjectId` for the common case. */
export const CurrentUserId = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Types.ObjectId => {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    if (!request.user) {
      throw new Error('@CurrentUserId() used on a route that is not authenticated.');
    }
    return request.user._id;
  },
);
