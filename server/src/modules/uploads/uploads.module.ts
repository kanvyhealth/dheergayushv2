import { Controller, HttpCode, Module, Post } from '@nestjs/common';
import {
  signApplicationUploadRequestSchema,
  signUploadRequestSchema,
} from '@dheergayush/contracts/schemas';
import type {
  SignApplicationUploadRequest,
  SignUploadRequest,
  SignedUpload,
} from '@dheergayush/contracts';
import type { Types } from 'mongoose';

import type { UserDocument } from '../users/user.schema';

import { Throttle } from '../../common/rate-limit.guard';
import { ZodBody } from '../../common/zod.decorators';
import { CurrentUser, CurrentUserId, Public } from '../auth/auth.decorators';
import { UploadsService } from './uploads.service';

/**
 * Direct browser-to-R2 uploads. Files never pass through the API — routing a 20 MB
 * scan through a Node process to write it straight back out again wastes the one
 * resource the API is short of.
 */
@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploads: UploadsService) {}

  @Post('sign')
  @HttpCode(201)
  sign(
    @CurrentUserId() userId: Types.ObjectId,
    @CurrentUser() user: UserDocument,
    @ZodBody(signUploadRequestSchema) body: SignUploadRequest,
  ): Promise<SignedUpload> {
    // The role travels with the request rather than being re-read inside the service:
    // `@CurrentUser` is already the freshly-loaded user the guard checked this request,
    // so there is no window where a revoked role signs one last URL.
    return this.uploads.sign(userId, user.role, body);
  }

  /**
   * Practitioner application uploads, before an account exists.
   *
   * Public and throttled. Only the two `doctor_application_*` purposes are accepted —
   * see `UploadsService.signApplication`.
   */
  @Public()
  @Throttle({ limit: 40, windowSeconds: 300 })
  @Post('sign-application')
  @HttpCode(201)
  signApplication(
    @ZodBody(signApplicationUploadRequestSchema) body: SignApplicationUploadRequest,
  ): Promise<SignedUpload> {
    return this.uploads.signApplication(body);
  }
}

@Module({
  controllers: [UploadsController],
  providers: [UploadsService],
  exports: [UploadsService],
})
export class UploadsModule {}
