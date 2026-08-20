/**
 * The vocabularies a practitioner is described with.
 *
 * One home, because these lists are rendered in three places that must agree: the
 * public doctor filter, the practitioner's own profile form, and the registration
 * form. A language offered on a profile but missing from the filter is a doctor
 * nobody can find by the language they actually speak.
 *
 * **Codes, not display names.** `doctorProfiles.languages` is an indexed array of
 * strings and the public search filters on an exact match, so what is stored has to be
 * stable while what is shown is translated — `messages/*.json` under `doctors.language`
 * holds the labels. Storing "Malayalam" would make the filter break the day the UI is
 * translated, which is the whole reason `next-intl` is wired in from day one.
 *
 * ISO 639-1 throughout.
 */
export const DOCTOR_LANGUAGES = ['en', 'hi', 'te', 'kn', 'ml', 'ta'] as const;

export type DoctorLanguage = (typeof DOCTOR_LANGUAGES)[number];

/**
 * The specialisations with a translated label.
 *
 * Not a closed set on the server — `specialisations` is a free array, and a Vaidya
 * with a specialism nobody anticipated should not be unrepresentable. These are the
 * ones the filter offers and the ones with proper names in the message files;
 * anything else falls back to its own value with underscores replaced.
 */
export const DOCTOR_SPECIALISATIONS = [
  'panchakarma',
  'kayachikitsa',
  'shalya',
  'prasuti',
] as const;

export type DoctorSpecialisation = (typeof DOCTOR_SPECIALISATIONS)[number];

export function isKnownSpecialisation(value: string): value is DoctorSpecialisation {
  return (DOCTOR_SPECIALISATIONS as readonly string[]).includes(value);
}

export function isKnownLanguage(value: string): value is DoctorLanguage {
  return (DOCTOR_LANGUAGES as readonly string[]).includes(value);
}
