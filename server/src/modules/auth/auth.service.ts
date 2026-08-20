import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { createHash } from 'node:crypto';
import { Connection, Model, Types } from 'mongoose';
import { PinoLogger } from 'nestjs-pino';
import type {
  CreateSessionRequest,
  CurrentUser,
  LoginRequest,
  RegisterDoctorRequest,
  RegisterDoctorResponse,
  RegisterRequest,
  SessionResponse,
  StartOtpResponse,
  User as UserDto,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { DoctorsService } from '../doctors/doctors.service';
import { NotificationsService } from '../notifications/notifications.service';
import { User, type UserDocument } from '../users/user.schema';
import { UsersService } from '../users/users.service';
import { toUserDto } from '../users/user.mapper';
import { FirebaseService } from './firebase.service';
import { OtpRateLimitService } from './otp-rate-limit.service';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';
import { CONSENT_POLICY_VERSION } from '../dpdp/retention';

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectConnection() private readonly connection: Connection,
    private readonly firebase: FirebaseService,
    private readonly tokens: TokenService,
    private readonly otpLimits: OtpRateLimitService,
    private readonly passwords: PasswordService,
    private readonly doctors: DoctorsService,
    private readonly accounts: UsersService,
    private readonly notices: NotificationsService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AuthService.name);
  }

  async startOtp(phone: string): Promise<StartOtpResponse> {
    return this.otpLimits.consume(phone);
  }

  /**
   * Returning-user sign-in. The response deliberately does not say whether the email
   * or the password was wrong — that distinction is an enumeration oracle.
   */
  async loginWithPassword(body: LoginRequest): Promise<SessionResponse> {
    const email = normalizeEmail(body.email);

    const user = await this.users
      .findOne({ email })
      .select('+passwordHash')
      .exec();

    const invalid = () =>
      new AppException(ErrorCode.UNAUTHORIZED, 'Invalid email or password.', 401);

    if (!user?.passwordHash) throw invalid();

    const ok = await this.passwords.verify(body.password, user.passwordHash);
    if (!ok) throw invalid();

    return this.issueSessionForUser(user);
  }

  /**
   * Creates a patient account with email and password. The phone number is collected
   * later from the profile; until then a reserved placeholder keeps the schema happy.
   */
  async registerWithPassword(body: RegisterRequest): Promise<SessionResponse> {
    if (body.consent !== true) {
      throw new AppException(
        ErrorCode.BAD_REQUEST,
        'Consent is required to create an account.',
        400,
      );
    }

    const email = normalizeEmail(body.email);
    const existing = await this.users.findOne({ email }).exec();
    if (existing) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'An account with this email address already exists.',
        409,
      );
    }

    const passwordHash = await this.passwords.hash(body.password);

    const session = await this.connection.transaction(async (dbSession) => {
      const user = new this.users({
        firebaseUid: placeholderFirebaseUid(email),
        phone: placeholderPhone(email),
        email,
        name: 'New patient',
        role: 'patient',
        passwordHash,
        consentedAt: new Date(),
        consentPolicyVersion: CONSENT_POLICY_VERSION,
      });

      await user.save({ session: dbSession });
      this.assertMaySignIn(user);
      await this.assertRoleEligible(user);

      const issued = await this.tokens.issue(user._id, user.role);
      return { issued, user };
    });

    this.logger.info(
      { userId: session.user._id.toString(), role: session.user.role },
      'account registered',
    );

    return {
      accessToken: session.issued.accessToken,
      refreshToken: session.issued.refreshToken,
      expiresIn: session.issued.expiresIn,
      user: toUserDto(session.user),
    };
  }

  /**
   * Practitioner application. No session — they cannot consult until verified.
   */
  async registerDoctor(body: RegisterDoctorRequest): Promise<RegisterDoctorResponse> {
    if (body.consent !== true) {
      throw new AppException(
        ErrorCode.BAD_REQUEST,
        'Consent is required to create an account.',
        400,
      );
    }

    const email = normalizeEmail(body.email);
    const existing = await this.users.findOne({ email }).exec();
    if (existing) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'An account with this email address already exists.',
        409,
      );
    }

    const passwordHash = await this.passwords.hash(body.password);
    const profile = await this.doctors.registerApplication({
      name: body.name.trim(),
      phone: body.phone,
      email,
      passwordHash,
      consentPolicyVersion: CONSENT_POLICY_VERSION,
      qualifications: body.qualifications ?? [],
      specialisations: body.specialisations ?? [],
      languages: body.languages ?? [],
      experienceYears: body.experienceYears ?? 0,
      city: body.city ?? '',
      state: body.state ?? '',
      consultationFee: body.consultationFee,
      photoObjectKey: body.photoObjectKey ?? null,
      documents: body.documents ?? [],
    });

    const user = await this.users.findById(profile.userId);
    if (!user) {
      throw new AppException(ErrorCode.INTERNAL_ERROR, 'Account was not created.', 500);
    }

    const admins = await this.accounts.listActiveAdminIds();
    await Promise.all(
      admins.map((adminId) =>
        this.notices.notify(adminId, 'doctor_registration_pending', {
          doctorName: user.name,
          doctorId: profile.id,
        }, { dedupeKey: `doctor-reg:${profile.id}` }),
      ),
    );

    this.logger.info({ userId: user._id.toString(), role: 'doctor' }, 'practitioner applied');

    return { user: toUserDto(user), verificationStatus: 'pending' };
  }

  /**
   * Verifies the Firebase token, upserts the user, and issues our own pair.
   *
   * The upsert and the token issue run in one transaction (spec P6): a crash between
   * them would otherwise leave a user with a session referencing a record that does
   * not exist, or a first-time user created but unable to sign in.
   */
  async createSession(body: CreateSessionRequest): Promise<SessionResponse> {
    const verified = await this.firebase.verifyIdToken(body.firebaseIdToken);

    // Charged even on the Firebase-verified path: an attacker with a valid token for
    // one number should not be able to hammer the exchange endpoint for free.
    await this.otpLimits.consume(verified.phone);

    const session = await this.connection.transaction(async (dbSession) => {
      let user = await this.users
        .findOne({ firebaseUid: verified.firebaseUid })
        .session(dbSession);

      if (!user) {
        // A phone that already belongs to another Firebase account means the number
        // was recycled or the account was recreated. Adopt the existing record
        // rather than creating a duplicate: the phone is the human identity here.
        user = await this.users.findOne({ phone: verified.phone }).session(dbSession);

        if (user) {
          user.firebaseUid = verified.firebaseUid;
        } else {
          if (body.consent !== true) {
            // DPDP Act 2023: consent is captured at signup and is not a pre-ticked
            // box. A first sign-in without it does not create an account.
            throw new AppException(
              ErrorCode.BAD_REQUEST,
              'Consent is required to create an account.',
              400,
            );
          }

          user = new this.users({
            firebaseUid: verified.firebaseUid,
            phone: verified.phone,
            // Real name is collected on the profile screen straight after signup;
            // an empty string here would fail the schema and lose the account.
            name: 'New patient',
            role: 'patient',
            consentedAt: new Date(),
            // Which notice they agreed to. DPDP wants consent demonstrable, and a
            // timestamp alone does not say what was consented to.
            consentPolicyVersion: CONSENT_POLICY_VERSION,
          });
        }
      }

      if (body.consent === true && !user.consentedAt) {
        user.consentedAt = new Date();
        user.consentPolicyVersion = CONSENT_POLICY_VERSION;
      }

      await user.save({ session: dbSession });

      this.assertMaySignIn(user);
      await this.assertRoleEligible(user);

      const issued = await this.tokens.issue(user._id, user.role);
      return { issued, user };
    });

    await this.otpLimits.clear(verified.phone);

    this.logger.info(
      { userId: session.user._id.toString(), role: session.user.role },
      'session created',
    );

    return {
      accessToken: session.issued.accessToken,
      refreshToken: session.issued.refreshToken,
      expiresIn: session.issued.expiresIn,
      user: toUserDto(session.user),
    };
  }

  async refresh(refreshToken: string): Promise<SessionResponse> {
    const rotated = await this.tokens.rotate(refreshToken, async (userId) => {
      const user = await this.users.findById(userId);
      if (!user) {
        throw new AppException(ErrorCode.UNAUTHORIZED, 'Session expired.', 401);
      }
      this.assertMaySignIn(user);
      return user.role;
    });

    const user = await this.requireUser(rotated.userId);

    return {
      accessToken: rotated.accessToken,
      refreshToken: rotated.refreshToken,
      expiresIn: rotated.expiresIn,
      user: toUserDto(user),
    };
  }

  async logout(refreshToken?: string): Promise<void> {
    // Idempotent (spec P4): logging out twice, or with a token that was already
    // rotated away, is a success. A client that cannot log out is worse than one
    // that logs out twice.
    if (refreshToken) await this.tokens.revokeByToken(refreshToken);
  }

  async currentUser(userId: Types.ObjectId): Promise<CurrentUser> {
    const user = await this.requireUser(userId);

    const doctorProfile =
      user.role === 'doctor' ? await this.doctors.findProfileByUserId(user._id) : undefined;

    return { user: toUserDto(user), ...(doctorProfile ? { doctorProfile } : {}) };
  }

  async requireUser(userId: Types.ObjectId): Promise<UserDocument> {
    const user = await this.users.findById(userId);
    if (!user || user._deleted) {
      throw new AppException(ErrorCode.UNAUTHORIZED, 'Session expired.', 401);
    }
    return user;
  }

  /**
   * Reads a user for the auth guard.
   *
   * **Both eligibility checks run on every request, not only at sign-in.** The
   * suspension check always did; the verification check did not, and that was a real
   * hole: `assertRoleEligible` ran when a session was *issued*, so a practitioner
   * whose registration was rejected or revoked kept full access for the remaining life
   * of their access token — up to fifteen minutes of consulting, prescribing and
   * reading patient records after an admin had decided they should not.
   *
   * The comment on `@CurrentUser()` already promised this ("a user suspended thirty
   * seconds ago must not keep working for the remaining fourteen minutes"). It was
   * true for `status` and not for `verification.status`. Now it is true for both.
   *
   * The cost is one indexed point lookup on `doctorProfiles`, and only for doctors —
   * `assertRoleEligible` returns immediately for everyone else.
   */
  async userForRequest(userId: string): Promise<UserDocument> {
    if (!Types.ObjectId.isValid(userId)) {
      throw new AppException(ErrorCode.UNAUTHORIZED, 'Session expired.', 401);
    }

    const user = await this.requireUser(new Types.ObjectId(userId));
    this.assertMaySignIn(user);
    await this.assertRoleEligible(user);
    return user;
  }

  private assertMaySignIn(user: UserDocument): void {
    if (user.status !== 'active') {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'This account has been suspended. Contact support.',
        403,
      );
    }
  }

  /**
   * A doctor account is only usable once an admin has verified the registration.
   *
   * The Telemedicine Practice Guidelines 2020 require a doctor's registration number
   * to be shown to the patient before a consultation; letting an unverified account
   * hold a session would mean an unverified number could reach one.
   */
  private async assertRoleEligible(user: UserDocument): Promise<void> {
    if (user.role !== 'doctor') return;

    if (!(await this.doctors.isVerified(user._id))) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'This practitioner account is awaiting verification.',
        403,
      );
    }
  }

  /** Used by the profile controller after a name change, so the DTO stays fresh. */
  toDto(user: UserDocument): UserDto {
    return toUserDto(user);
  }

  private async issueSessionForUser(user: UserDocument): Promise<SessionResponse> {
    this.assertMaySignIn(user);
    await this.assertRoleEligible(user);

    const issued = await this.tokens.issue(user._id, user.role);

    this.logger.info(
      { userId: user._id.toString(), role: user.role },
      'session created',
    );

    return {
      accessToken: issued.accessToken,
      refreshToken: issued.refreshToken,
      expiresIn: issued.expiresIn,
      user: toUserDto(user),
    };
  }
}

/** Stand-in Firebase UID until the account links a real one via OTP registration. */
function placeholderFirebaseUid(email: string): string {
  return `pwd-${createHash('sha256').update(normalizeEmail(email)).digest('hex').slice(0, 24)}`;
}

/**
 * Reserved `+919998xxxxxx` band for email sign-ups before a real number is added.
 * Collisions are vanishingly unlikely and caught by the unique index anyway.
 */
function placeholderPhone(email: string): string {
  const suffix = [...createHash('sha256').update(normalizeEmail(email)).digest('hex')]
    .map((char) => parseInt(char, 16))
    .join('')
    .slice(0, 6)
    .padEnd(6, '0');
  return `+919998${suffix}`;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
