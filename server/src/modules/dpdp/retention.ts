/**
 * The retention policy, in code.
 *
 * `docs/data-retention.md` is the document a regulator or a patient reads. This is the
 * one sentence of it that has to travel on an API response, kept here so the API, the
 * web app and the Flutter app cannot each describe a statutory obligation differently.
 */
export const RETENTION_NOTICE =
  'Your name, phone number, email, date of birth and saved addresses will be erased, ' +
  'and you will no longer be able to sign in. Your medicine reminders and dose history ' +
  'are deleted outright — they are your own record and nothing requires us to keep them. ' +
  'Consultation records and prescriptions must be kept for three years under the ' +
  'Telemedicine Practice Guidelines 2020, and invoices for six years under Indian tax ' +
  'law. Those records are kept, but they are detached from your identity. See our data ' +
  'retention policy for the full detail.';

/**
 * The version of the privacy notice consent is recorded against.
 *
 * Bump it when the notice changes materially. DPDP requires consent to be demonstrable,
 * and "they consented" is not demonstrable without knowing to what.
 */
export const CONSENT_POLICY_VERSION = '2026-01';

/** Version of the terms of use recorded when a practitioner accepts them. */
export const TERMS_VERSION = '2026-01';
