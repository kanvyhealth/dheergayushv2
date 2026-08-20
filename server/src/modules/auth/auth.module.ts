import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';

import { DoctorsModule } from '../doctors/doctors.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { FirebaseService } from './firebase.service';
import { OtpRateLimitService } from './otp-rate-limit.service';
import { PasswordService } from './password.service';
import { RefreshToken, RefreshTokenSchema } from './refresh-token.schema';
import { TokenService } from './token.service';

@Module({
  imports: [
    // Secrets are passed per-call in TokenService rather than registered here, so
    // the access and refresh paths cannot accidentally share one key.
    JwtModule.register({}),
    MongooseModule.forFeature([{ name: RefreshToken.name, schema: RefreshTokenSchema }]),
    UsersModule,
    DoctorsModule,
    NotificationsModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, TokenService, FirebaseService, OtpRateLimitService, PasswordService],
  exports: [AuthService, TokenService],
})
export class AuthModule {}
