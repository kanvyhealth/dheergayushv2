import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { DeviceToken, DeviceTokenSchema } from './device-token.schema';
import { User, UserSchema } from './user.schema';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

/**
 * `/v1/me/*` — profile, address book, device tokens.
 *
 * The reads that later phases own (`/me/consultations`, `/me/prescriptions`,
 * `/me/orders`, `/me/reports`, `/me/follow-up-plans`, `/me/notifications`) are
 * declared in the contract but land with the modules that own their data. Until then
 * they 404 rather than returning a fabricated empty list — an empty list is a lie a
 * client cannot distinguish from "you have none".
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: DeviceToken.name, schema: DeviceTokenSchema },
    ]),
  ],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService, MongooseModule],
})
export class UsersModule {}
