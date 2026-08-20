import type { Address as AddressDto, User as UserDto } from '@dheergayush/contracts';

import type { UserDocument } from './user.schema';

/**
 * Mongoose document → the wire shape generated from `openapi.yaml`.
 *
 * Explicit rather than `toJSON()`: a spread would leak `firebaseUid`, `_deleted` and
 * anything a later phase adds to the schema. Field-by-field means adding a field to
 * the database does not silently publish it to every client.
 */
export function toUserDto(user: UserDocument): UserDto {
  return {
    id: user._id.toString(),
    role: user.role,
    phone: user.phone,
    name: user.name,
    email: user.email,
    ...(user.gender ? { gender: user.gender } : {}),
    dateOfBirth: user.dateOfBirth ? toDateOnly(user.dateOfBirth) : null,
    preferredLanguage: user.preferredLanguage,
    timezone: user.timezone,
    addresses: user.addresses.map(toAddressDto),
    occupation: user.occupation,
    allergies: user.allergies,
    consentedAt: user.consentedAt ? user.consentedAt.toISOString() : null,
    profileCompletedAt: user.profileCompletedAt
      ? user.profileCompletedAt.toISOString()
      : null,
    status: user.status,
    createdAt: (user.get('createdAt') as Date).toISOString(),
  };
}

export function toAddressDto(address: UserDocument['addresses'][number]): AddressDto {
  return {
    id: address._id.toString(),
    label: address.label,
    line1: address.line1,
    line2: address.line2,
    city: address.city,
    state: address.state,
    pincode: address.pincode,
    isDefault: address.isDefault,
  };
}

/** `format: date` in the contract means a calendar day, not an instant. */
function toDateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}
