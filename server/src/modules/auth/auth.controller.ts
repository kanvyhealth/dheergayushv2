import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import {
  createSessionRequestSchema,
  loginRequestSchema,
  logoutRequestSchema,
  refreshRequestSchema,
  registerRequestSchema,
  registerDoctorRequestSchema,
  startOtpRequestSchema,
} from '@dheergayush/contracts/schemas';
import type {
  Acknowledgement,
  CreateSessionRequest,
  CurrentUser,
  LoginRequest,
  LogoutRequest,
  RefreshRequest,
  RegisterRequest,
  RegisterDoctorRequest,
  RegisterDoctorResponse,
  SessionResponse,
  StartOtpRequest,
  StartOtpResponse,
} from '@dheergayush/contracts';
import type { Types } from 'mongoose';

import { Throttle } from '../../common/rate-limit.guard';
import { ZodBody } from '../../common/zod.decorators';
import { AuthService } from './auth.service';
import { CurrentUserId, Public } from './auth.decorators';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle({ limit: 100, windowSeconds: 300 })
  @Post('login')
  @HttpCode(200)
  loginWithPassword(
    @ZodBody(loginRequestSchema) body: LoginRequest,
  ): Promise<SessionResponse> {
    return this.auth.loginWithPassword(body);
  }

  @Public()
  @Throttle({ limit: 100, windowSeconds: 300 })
  @Post('register')
  @HttpCode(200)
  registerWithPassword(
    @ZodBody(registerRequestSchema) body: RegisterRequest,
  ): Promise<SessionResponse> {
    return this.auth.registerWithPassword(body);
  }

  @Public()
  @Throttle({ limit: 100, windowSeconds: 300 })
  @Post('register-doctor')
  @HttpCode(201)
  registerDoctor(
    @ZodBody(registerDoctorRequestSchema) body: RegisterDoctorRequest,
  ): Promise<RegisterDoctorResponse> {
    return this.auth.registerDoctor(body);
  }

  /**
   * Called before the client asks Firebase for an OTP. See `startOtp` in the spec —
   * Firebase sends the SMS, so this is the only place a per-phone limit can live.
   */
  @Public()
  /*
    Tighter than the global default, and per-IP because there is no user yet.

    The phase-3 counter is **per phone number**, which stops one number being spammed
    but not one machine walking a range of numbers to find which are registered — an
    enumeration attack the per-phone counter cannot see. This bounds that sweep.

    **A hundred, not twenty.** Twenty was the first number here and it was wrong for
    the reason this guard's own class comment warns about: the limit is per address, and
    a clinic waiting room, an office, or a whole mobile carrier's NAT is one address. The
    e2e suite tripped it within two runs, which is a cheap version of the same problem —
    the real one is a locked-out patient with no way to tell us. An enumeration sweep is
    already slow because each *number* is capped at five attempts per fifteen minutes;
    this only has to stop a flood, and a hundred in five minutes does.
  */
  @Throttle({ limit: 100, windowSeconds: 300 })
  @Post('otp/start')
  @HttpCode(200)
  startOtp(@ZodBody(startOtpRequestSchema) body: StartOtpRequest): Promise<StartOtpResponse> {
    return this.auth.startOtp(body.phone);
  }

  @Public()
  /*
    The OTP verification step: the one endpoint where a guess is worth something.

    Also per-address, and also raised for the same reason as `otp/start`. What actually
    stops a guessed code is the code space and the per-phone attempt counter, neither of
    which a shared address weakens.
  */
  @Throttle({ limit: 100, windowSeconds: 300 })
  @Post('session')
  @HttpCode(200)
  createSession(
    @ZodBody(createSessionRequestSchema) body: CreateSessionRequest,
  ): Promise<SessionResponse> {
    return this.auth.createSession(body);
  }

  @Public()
  // Generous — a tab that wakes from sleep refreshes, several tabs do it at once, and
  // every device behind one office address does it on the same schedule — but bounded,
  // because a stolen refresh token is otherwise unlimited attempts.
  @Throttle({ limit: 200, windowSeconds: 300 })
  @Post('refresh')
  @HttpCode(200)
  refresh(@ZodBody(refreshRequestSchema) body: RefreshRequest): Promise<SessionResponse> {
    return this.auth.refresh(body.refreshToken);
  }

  /**
   * Public because a client whose access token has already expired must still be
   * able to end its session — requiring a valid access token to log out would leave
   * the refresh token alive precisely when the user wants it dead.
   */
  @Public()
  @Post('logout')
  @HttpCode(200)
  async logout(
    @ZodBody(logoutRequestSchema) body: LogoutRequest,
  ): Promise<Acknowledgement> {
    await this.auth.logout(body.refreshToken);
    return { ok: true };
  }

  @Get('me')
  me(@CurrentUserId() userId: Types.ObjectId): Promise<CurrentUser> {
    return this.auth.currentUser(userId);
  }
}
