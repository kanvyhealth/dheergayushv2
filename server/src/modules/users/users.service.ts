import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import type {
  Address as AddressDto,
  AddressInput,
  DeviceTokenInput,
  UpdateProfileRequest,
  User as UserDto,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { isValidTimezone } from '../doctors/availability';
import { DeviceToken } from './device-token.schema';
import { User, type UserDocument } from './user.schema';
import { toAddressDto, toUserDto } from './user.mapper';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(DeviceToken.name) private readonly deviceTokens: Model<DeviceToken>,
  ) {}

  private async require(userId: Types.ObjectId): Promise<UserDocument> {
    const user = await this.users.findById(userId);
    if (!user || user._deleted) {
      throw new AppException(ErrorCode.NOT_FOUND, 'User not found.', 404);
    }
    return user;
  }

  async getProfile(userId: Types.ObjectId): Promise<UserDto> {
    return toUserDto(await this.require(userId));
  }

  /**
   * The raw user, for callers that need the address book.
   *
   * Checkout snapshots a delivery address onto the order, and the addresses live here
   * (rule 1). Reading them through this service rather than importing the `User` model
   * is the cross-module convention — and it means "a deleted user has no addresses"
   * is decided once, by `require`, instead of in every caller.
   */
  async requireById(userId: Types.ObjectId): Promise<UserDocument> {
    return this.require(userId);
  }

  async updateProfile(
    userId: Types.ObjectId,
    patch: UpdateProfileRequest,
  ): Promise<UserDto> {
    const user = await this.require(userId);

    // Field by field, not `Object.assign`: a PATCH body is caller-controlled, and a
    // blanket assign would let it set `role`, `status` or `phone`. Phone changes are
    // an identity change and go through re-verification with Firebase, not here.
    if (patch.name !== undefined) user.name = patch.name;
    if (patch.email !== undefined) user.email = patch.email;
    if (patch.gender !== undefined) user.gender = patch.gender;
    /*
      Occupation and allergies: patient-authored, and shown read-only to the treating
      practitioner during a consultation.

      They live on `users` rather than in a clinical collection because they are the
      patient's account of themselves, not a practitioner's record about them — the same
      distinction that keeps `medication/` apart from `clinical/`. A doctor can read
      them and cannot write them.
    */
    if (patch.occupation !== undefined) user.occupation = patch.occupation;
    if (patch.allergies !== undefined) {
      user.allergies = patch.allergies.map((entry) => entry.trim()).filter(Boolean);
    }
    if (patch.preferredLanguage !== undefined) user.preferredLanguage = patch.preferredLanguage;
    if (patch.timezone !== undefined) {
      // Validated here rather than in the contract: "is this a zone" is a question only
      // `Intl` can answer, and a regex over IANA names would accept `Mars/Olympus`.
      if (!isValidTimezone(patch.timezone)) {
        throw new AppException(
          ErrorCode.VALIDATION_FAILED,
          'That is not a timezone this server recognises.',
          422,
        );
      }
      user.timezone = patch.timezone;
    }
    if (patch.dateOfBirth !== undefined) {
      user.dateOfBirth = patch.dateOfBirth ? new Date(patch.dateOfBirth) : null;
    }

    this.markProfileCompleted(user);

    try {
      await user.save();
    } catch (error) {
      // The sparse unique index on email. Reported as a conflict rather than a 500,
      // and without echoing the address back.
      if (isDuplicateKey(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'That email address is already in use.',
          409,
        );
      }
      throw error;
    }

    return toUserDto(user);
  }

  async completeProfileOnboarding(userId: Types.ObjectId): Promise<UserDto> {
    const user = await this.require(userId);
    this.markProfileCompleted(user);
    await user.save();
    return toUserDto(user);
  }

  async listAddresses(userId: Types.ObjectId): Promise<AddressDto[]> {
    const user = await this.require(userId);
    return user.addresses.map(toAddressDto);
  }

  /**
   * The default-address invariant — exactly one default whenever there is at least
   * one address — is enforced by a `pre('save')` hook on the schema, so every write
   * path here can simply set the flag and let the hook settle it. That is deliberate:
   * "zero or two defaults" is the bug this endpoint set is most likely to produce,
   * and it is not a rule worth re-implementing per method.
   */
  async addAddress(userId: Types.ObjectId, input: AddressInput): Promise<AddressDto> {
    const user = await this.require(userId);

    user.addresses.push({
      label: input.label,
      line1: input.line1,
      line2: input.line2 ?? null,
      city: input.city,
      state: input.state,
      pincode: input.pincode,
      // The first address is always the default; there is nothing else to be one.
      isDefault: input.isDefault === true || user.addresses.length === 0,
    });

    if (input.isDefault === true) this.clearOtherDefaults(user, user.addresses.length - 1);

    await user.save();

    return toAddressDto(user.addresses[user.addresses.length - 1]!);
  }

  async updateAddress(
    userId: Types.ObjectId,
    addressId: string,
    input: AddressInput,
  ): Promise<AddressDto> {
    const user = await this.require(userId);
    const index = user.addresses.findIndex((entry) => entry._id.toString() === addressId);

    if (index === -1) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Address not found.', 404);
    }

    const address = user.addresses[index]!;
    address.label = input.label;
    address.line1 = input.line1;
    address.line2 = input.line2 ?? null;
    address.city = input.city;
    address.state = input.state;
    address.pincode = input.pincode;

    if (input.isDefault === true) {
      address.isDefault = true;
      this.clearOtherDefaults(user, index);
    }

    await user.save();
    return toAddressDto(address);
  }

  async deleteAddress(userId: Types.ObjectId, addressId: string): Promise<void> {
    const user = await this.require(userId);
    const index = user.addresses.findIndex((entry) => entry._id.toString() === addressId);

    if (index === -1) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Address not found.', 404);
    }

    user.addresses.splice(index, 1);

    // Deleting the default promotes the next one, so the book never ends up with
    // addresses but no default. The schema hook does this; the save triggers it.
    await user.save();
  }

  private clearOtherDefaults(user: UserDocument, keepIndex: number): void {
    user.addresses.forEach((address, index) => {
      address.isDefault = index === keepIndex;
    });
  }

  /**
   * Registering an FCM token.
   *
   * Keyed on the token, not on (user, platform): FCM hands the same token to
   * whichever app instance holds it, so the same string arriving for a second user
   * means the device changed hands. Reassigning it — rather than inserting a
   * duplicate — is what stops the previous owner receiving the new owner's
   * consultation rings.
   */
  async registerDeviceToken(
    userId: Types.ObjectId,
    input: DeviceTokenInput,
  ): Promise<void> {
    await this.deviceTokens.updateOne(
      { token: input.token },
      {
        $set: { userId, platform: input.platform, lastSeenAt: new Date() },
      },
      { upsert: true },
    );
  }

  /**
   * Sets which channels one notification type may use.
   *
   * Whether a type *can* be turned off is decided by `NotificationsService` against the
   * catalogue, not here — this module owns the storage, notifications own the rule.
   */
  async setNotificationPreference(
    userId: Types.ObjectId,
    type: string,
    channels: string[],
  ): Promise<Record<string, string[]>> {
    const user = await this.require(userId);

    // A dotted `$set` path would break on a type containing a dot. The map is small
    // and rewriting it whole is simpler than escaping keys.
    user.notificationPreferences = { ...user.notificationPreferences, [type]: channels };
    user.markModified('notificationPreferences');
    await user.save();

    return user.notificationPreferences;
  }

  async notificationPreferences(userId: Types.ObjectId): Promise<Record<string, string[]>> {
    return (await this.require(userId)).notificationPreferences ?? {};
  }

  /** Called on logout so a shared handset stops ringing for the previous user. */
  async releaseDeviceToken(token: string): Promise<void> {
    await this.deviceTokens.deleteOne({ token });
  }

  /**
   * Every handset a user has registered, forgotten.
   *
   * Used by the DPDP erasure. A registration token is a capability to ring a specific
   * phone: leaving one behind after an erasure means the device keeps receiving pushes
   * for an account that no longer exists, which is both a leak and a support call.
   */
  async releaseAllDeviceTokens(userId: Types.ObjectId): Promise<number> {
    const result = await this.deviceTokens.deleteMany({ userId });
    return result.deletedCount ?? 0;
  }

  /**
   * Every device registered to a user, for the push half of a ring.
   *
   * Read through this service rather than by importing `DeviceToken` elsewhere: the
   * notifications module owns *sending*, this module owns *who has which handset*, and
   * a cross-module model import is what CLAUDE.md forbids.
   */
  async deviceTokensFor(
    userId: Types.ObjectId,
  ): Promise<{ token: string; platform: 'ios' | 'android' | 'web' }[]> {
    const rows = await this.deviceTokens
      .find({ userId }, { token: 1, platform: 1 })
      .lean();

    return rows.map((row) => ({ token: row.token, platform: row.platform }));
  }

  /**
   * Display names for a set of users, in one query.
   *
   * The doctor list needs a name per profile, and the name lives on `users` while the
   * rest of the profile lives on `doctorProfiles` — one fact, one home (rule 1). This
   * is how another module reads it: through the service, never by importing the model.
   */
  async namesFor(userIds: Types.ObjectId[]): Promise<Map<string, string>> {
    if (userIds.length === 0) return new Map();

    const rows = await this.users.find({ _id: { $in: userIds } }, { name: 1 }).lean();
    return new Map(rows.map((row) => [row._id.toString(), row.name]));
  }

  async findById(userId: Types.ObjectId): Promise<UserDto | null> {
    const user = await this.users.findById(userId);
    return user && !user._deleted ? toUserDto(user) : null;
  }

  /**
   * The document rather than the DTO, for callers that need fields the wire shape does
   * not carry — the consent versions and the practitioner's phone on the admin
   * verification screen.
   *
   * Through this service rather than by importing the model elsewhere, so the storage
   * stays this module's business (CLAUDE.md conventions).
   */
  async rawById(userId: Types.ObjectId): Promise<UserDocument | null> {
    const user = await this.users.findById(userId);
    return user && !user._deleted ? user : null;
  }

  /** Active admin accounts, for fan-out that is not a patient-facing message. */
  async listActiveAdminIds(): Promise<Types.ObjectId[]> {
    const rows = await this.users
      .find({ role: 'admin', status: 'active', _deleted: { $ne: true } })
      .select('_id')
      .lean();

    return rows.map((row) => row._id);
  }

  /**
   * The user record for a practitioner who applied on the public form.
   *
   * Distinct from `createDoctorAccount`: that path is admin-created and must not
   * collide with an existing doctor (it returns the existing row). Self-registration
   * is a new identity — a duplicate phone or email is a conflict, never a reuse.
   */
  async createSelfRegisteredDoctorAccount(input: {
    name: string;
    phone: string;
    email: string;
    passwordHash: string;
    consentPolicyVersion: string;
    termsVersion?: string;
  }): Promise<UserDocument> {
    const clash = await this.users.findOne({
      $or: [{ phone: input.phone }, { email: input.email }],
    });

    if (clash) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'An account with that email or mobile number already exists.',
        409,
      );
    }

    try {
      return await this.users.create({
        firebaseUid: `pending:${new Types.ObjectId().toString()}`,
        role: 'doctor',
        phone: input.phone,
        name: input.name,
        email: input.email,
        passwordHash: input.passwordHash,
        consentedAt: new Date(),
        consentPolicyVersion: input.consentPolicyVersion,
        ...(input.termsVersion
          ? { termsAcceptedAt: new Date(), termsVersion: input.termsVersion }
          : {}),
        profileCompletedAt: new Date(),
      });
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new AppException(ErrorCode.CONFLICT, 'That account already exists.', 409);
      }
      throw error;
    }
  }

  /**
   * Creates the user record behind an admin-created doctor.
   *
   * `firebaseUid` is required and unique, so it gets a `pending:` placeholder; the
   * first real sign-in matches on **phone** and overwrites it, which is the same
   * recycled-number path `AuthService.createSession` already handles.
   *
   * `consentedAt` is deliberately left null. Consent is the doctor's to give, at their
   * first sign-in, and an admin cannot give it for them (DPDP Act 2023).
   */
  async createDoctorAccount(input: {
    name: string;
    phone: string;
    email?: string | null;
  }): Promise<UserDocument> {
    const existing = await this.users.findOne({ phone: input.phone });

    if (existing) {
      if (existing.role !== 'doctor') {
        throw new AppException(
          ErrorCode.CONFLICT,
          'That number already belongs to a patient or admin account.',
          409,
        );
      }
      return existing;
    }

    try {
      return await this.users.create({
        firebaseUid: `pending:${new Types.ObjectId().toString()}`,
        role: 'doctor',
        phone: input.phone,
        name: input.name,
        email: input.email ?? null,
        profileCompletedAt: new Date(),
      });
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new AppException(ErrorCode.CONFLICT, 'That account already exists.', 409);
      }
      throw error;
    }
  }

  /** Suspending or reactivating an account. Admin only; the caller enforces that. */
  async setStatus(userId: Types.ObjectId, status: 'active' | 'suspended'): Promise<void> {
    await this.users.updateOne({ _id: userId }, { $set: { status } });
  }

  /**
   * Renames a practitioner as part of an approved profile change.
   *
   * Takes the caller's session, because it runs inside the transaction that also writes
   * `doctorProfiles`. A name applied without the rest of the change — or the rest
   * applied without the name — would leave the profile disagreeing with the name
   * snapshotted onto every prescription that practitioner has issued.
   *
   * Separate from `updateProfile` on purpose: that one is a patient editing themselves
   * and is reachable from `PATCH /me/profile`. This is only reachable from an admin
   * approving a reviewed change.
   */
  async setName(
    _doctorId: Types.ObjectId,
    userId: Types.ObjectId,
    name: string,
    session?: ClientSession,
  ): Promise<void> {
    const query = this.users.updateOne({ _id: userId }, { $set: { name: name.trim() } });
    await (session ? query.session(session) : query);
  }

  private markProfileCompleted(user: UserDocument): void {
    if (!user.profileCompletedAt) user.profileCompletedAt = new Date();
  }
}

function isDuplicateKey(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: number }).code === 11000
  );
}
