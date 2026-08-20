import { Controller, Delete, Get, HttpCode, Patch, Post } from '@nestjs/common';
import {
  addressInputSchema,
  deviceTokenInputSchema,
  objectIdSchema,
  updateProfileRequestSchema,
} from '@dheergayush/contracts/schemas';
import type {
  Acknowledgement,
  Address,
  AddressInput,
  AddressList,
  DeviceTokenInput,
  UpdateProfileRequest,
  User,
} from '@dheergayush/contracts';
import type { Types } from 'mongoose';

import { ZodBody, ZodParam } from '../../common/zod.decorators';
import { CurrentUserId } from '../auth/auth.decorators';
import { UsersService } from './users.service';

/**
 * Everything under `/v1/me` is scoped to the caller.
 *
 * No endpoint here takes a user id — the id comes from the verified access token via
 * `@CurrentUserId()`. That is what makes horizontal access control structural rather
 * than a check somebody has to remember: there is no parameter to tamper with.
 */
@Controller('me')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('profile')
  getProfile(@CurrentUserId() userId: Types.ObjectId): Promise<User> {
    return this.users.getProfile(userId);
  }

  @Patch('profile')
  updateProfile(
    @CurrentUserId() userId: Types.ObjectId,
    @ZodBody(updateProfileRequestSchema) body: UpdateProfileRequest,
  ): Promise<User> {
    return this.users.updateProfile(userId, body);
  }

  @Post('profile/complete-onboarding')
  @HttpCode(200)
  completeProfileOnboarding(@CurrentUserId() userId: Types.ObjectId): Promise<User> {
    return this.users.completeProfileOnboarding(userId);
  }

  @Get('addresses')
  async listAddresses(@CurrentUserId() userId: Types.ObjectId): Promise<AddressList> {
    return { data: await this.users.listAddresses(userId) };
  }

  @Post('addresses')
  createAddress(
    @CurrentUserId() userId: Types.ObjectId,
    @ZodBody(addressInputSchema) body: AddressInput,
  ): Promise<Address> {
    return this.users.addAddress(userId, body);
  }

  @Patch('addresses/:addressId')
  updateAddress(
    @CurrentUserId() userId: Types.ObjectId,
    @ZodParam('addressId', objectIdSchema) addressId: string,
    @ZodBody(addressInputSchema) body: AddressInput,
  ): Promise<Address> {
    return this.users.updateAddress(userId, addressId, body);
  }

  @Delete('addresses/:addressId')
  async deleteAddress(
    @CurrentUserId() userId: Types.ObjectId,
    @ZodParam('addressId', objectIdSchema) addressId: string,
  ): Promise<Acknowledgement> {
    await this.users.deleteAddress(userId, addressId);
    return { ok: true };
  }

  @Post('device-tokens')
  @HttpCode(201)
  async registerDeviceToken(
    @CurrentUserId() userId: Types.ObjectId,
    @ZodBody(deviceTokenInputSchema) body: DeviceTokenInput,
  ): Promise<Acknowledgement> {
    await this.users.registerDeviceToken(userId, body);
    return { ok: true };
  }
}
