'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button, Input } from '@dheergayush/ui';
import type { DoctorDocumentInput, PayoutDetailsMethod } from '@dheergayush/client-ts';
import { ImagePlus, Plus, X } from 'lucide-react';

import { DOCTOR_LANGUAGES, DOCTOR_SPECIALISATIONS } from '@/lib/doctor-vocabulary';
import { registerDoctorAction } from './actions';
import { uploadDoctorApplicationFileAction } from './upload-doctor-application';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UPI_PATTERN = /^[\w.-]{2,256}@[a-zA-Z]{2,64}$/;
const IFSC_PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const BIO_MAX = 300;

type DoctorField =
  | 'name'
  | 'email'
  | 'phone'
  | 'password'
  | 'confirmPassword'
  | 'qualifications'
  | 'specialisations'
  | 'languages'
  | 'experienceYears'
  | 'city'
  | 'state'
  | 'feeRupees'
  | 'bio'
  | 'photo'
  | 'documents'
  | 'upiId'
  | 'accountHolderName'
  | 'bankName'
  | 'accountNumber'
  | 'ifsc'
  | 'consent'
  | 'terms';

type UploadedDocument = DoctorDocumentInput & { previewUrl?: string };

export function DoctorRegisterForm(): React.ReactElement {
  const t = useTranslations('register');
  const tDoctors = useTranslations('doctors');

  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [qualifications, setQualifications] = React.useState('');
  const [specialisations, setSpecialisations] = React.useState<string[]>([]);
  const [languages, setLanguages] = React.useState<string[]>([]);
  const [experienceYears, setExperienceYears] = React.useState('');
  const [city, setCity] = React.useState('');
  const [state, setState] = React.useState('');
  const [feeRupees, setFeeRupees] = React.useState('');
  const [bio, setBio] = React.useState('');
  const [payoutMethod, setPayoutMethod] = React.useState<PayoutDetailsMethod>('upi');
  const [upiId, setUpiId] = React.useState('');
  const [accountHolderName, setAccountHolderName] = React.useState('');
  const [bankName, setBankName] = React.useState('');
  const [accountNumber, setAccountNumber] = React.useState('');
  const [ifsc, setIfsc] = React.useState('');
  const [photoKey, setPhotoKey] = React.useState('');
  const [photoPreview, setPhotoPreview] = React.useState<string | null>(null);
  const [documents, setDocuments] = React.useState<UploadedDocument[]>([]);
  const [consent, setConsent] = React.useState(false);
  const [termsAccepted, setTermsAccepted] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<Partial<Record<DoctorField, string>>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [done, setDone] = React.useState(false);

  function clearField(field: DoctorField): void {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function validate(): boolean {
    const next: Partial<Record<DoctorField, string>> = {};
    const e164 = toE164(phone);
    const experience = Number(experienceYears);
    const rupees = Number(feeRupees);

    if (!name.trim()) next.name = t('errors.nameRequired');
    if (!email.trim()) next.email = t('errors.emailRequired');
    else if (!EMAIL_PATTERN.test(email.trim())) next.email = t('errors.emailFormat');
    if (!phone.trim()) next.phone = t('errors.phoneRequired');
    else if (!/^\+91[6-9]\d{9}$/.test(e164)) next.phone = t('errors.phoneFormat');
    if (!password) next.password = t('errors.passwordRequired');
    else if (password.length < 8) next.password = t('errors.passwordTooShort');
    if (!confirmPassword) next.confirmPassword = t('errors.confirmPasswordRequired');
    else if (password !== confirmPassword) next.confirmPassword = t('errors.passwordMismatch');
    if (!qualifications.trim()) next.qualifications = t('errors.qualificationsRequired');
    if (specialisations.length === 0) next.specialisations = t('errors.specialisationsRequired');
    if (languages.length === 0) next.languages = t('errors.languagesRequired');
    if (experienceYears.trim() === '') next.experienceYears = t('errors.experienceRequired');
    else if (!Number.isInteger(experience) || experience < 0 || experience > 60) {
      next.experienceYears = t('errors.experienceInvalid');
    }
    if (!city.trim()) next.city = t('errors.cityRequired');
    if (!state.trim()) next.state = t('errors.stateRequired');
    if (feeRupees.trim() === '') next.feeRupees = t('errors.feeRequired');
    else if (!Number.isInteger(rupees) || rupees < 1) next.feeRupees = t('errors.feeInvalid');
    if (bio.trim().length > BIO_MAX) next.bio = t('errors.generic');
    if (!photoKey) next.photo = t('errors.photoRequired');
    if (documents.length === 0) next.documents = t('errors.documentsRequired');

    if (payoutMethod === 'upi') {
      if (!upiId.trim()) next.upiId = t('errors.upiIdRequired');
      else if (!UPI_PATTERN.test(upiId.trim())) next.upiId = t('errors.upiIdInvalid');
    } else {
      if (!accountHolderName.trim()) next.accountHolderName = t('errors.accountHolderRequired');
      if (!bankName.trim()) next.bankName = t('errors.bankNameRequired');
      if (!accountNumber.trim()) next.accountNumber = t('errors.accountNumberRequired');
      if (!ifsc.trim()) next.ifsc = t('errors.ifscRequired');
      else if (!IFSC_PATTERN.test(ifsc.trim().toUpperCase())) next.ifsc = t('errors.ifscInvalid');
    }

    if (!consent) next.consent = t('errors.consentRequired');
    if (!termsAccepted) next.terms = t('errors.termsRequired');

    setFieldErrors(next);
    return Object.keys(next).length === 0;
  }

  async function onSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setFormError(null);
    if (!validate()) return;

    setPending(true);
    try {
      const result = await registerDoctorAction({
        email: email.trim().toLowerCase(),
        password,
        consent,
        termsAccepted,
        name: name.trim(),
        phone: toE164(phone),
        qualifications: splitList(qualifications),
        specialisations,
        languages,
        experienceYears: Number(experienceYears) || 0,
        city: city.trim(),
        state: state.trim(),
        consultationFee: Number(feeRupees) * 100,
        bio: bio.trim() || undefined,
        payoutDetails:
          payoutMethod === 'upi'
            ? { method: 'upi', upiId: upiId.trim() }
            : {
                method: 'bank',
                accountHolderName: accountHolderName.trim(),
                bankName: bankName.trim(),
                accountNumber: accountNumber.trim().replace(/\s+/g, ''),
                ifsc: ifsc.trim().toUpperCase(),
              },
        photoObjectKey: photoKey,
        documents: documents.map(({ objectKey, fileName, mimeType, sizeBytes, label }) => ({
          objectKey,
          fileName,
          mimeType,
          sizeBytes,
          ...(label ? { label } : {}),
        })),
      });
      if (!result.ok) {
        setFormError(messageFor(result.code));
        return;
      }
      setDone(true);
    } finally {
      setPending(false);
    }
  }

  function messageFor(code: string): string {
    if (code === 'CONFLICT') return t('errors.doctorTaken');
    return t('errors.generic');
  }

  async function uploadPhoto(file: File): Promise<void> {
    setUploading(true);
    setFormError(null);
    clearField('photo');
    setPhotoPreview(URL.createObjectURL(file));

    try {
      const key = await uploadApplicationFile(file, 'photo');
      setPhotoKey(key);
    } catch (error) {
      setPhotoKey('');
      setPhotoPreview(null);
      setFormError(error instanceof Error ? error.message : t('errors.uploadFailed'));
    } finally {
      setUploading(false);
    }
  }

  async function uploadDocument(file: File): Promise<void> {
    setUploading(true);
    setFormError(null);
    clearField('documents');

    try {
      const key = await uploadApplicationFile(file, 'document');
      setDocuments((current) => [
        ...current,
        {
          objectKey: key,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          label: file.name,
          previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
        },
      ]);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : t('errors.uploadFailed'));
    } finally {
      setUploading(false);
    }
  }

  if (done) {
    return (
      <div data-testid="practitioner-submitted">
        <h2 className="text-sm font-medium text-dg-ink-900">{t('practitionerSubmittedHeading')}</h2>
        <p className="mt-2 text-sm leading-relaxed text-dg-text-muted">
          {t('practitionerSubmittedBody')}
        </p>
        <p className="mt-5 text-center text-sm text-dg-text-muted">
          <Link
            href="/login"
            className="font-medium text-dg-text-link underline-offset-2 hover:underline"
          >
            {t('signIn')}
          </Link>
        </p>
      </div>
    );
  }

  return (
    <>
      <h2 className="text-sm font-medium text-dg-ink-900">{t('practitionerHeading')}</h2>
      <p className="mt-1 text-sm text-dg-text-muted">{t('practitionerIntro')}</p>

      <form
        className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2"
        onSubmit={onSubmit}
        noValidate
        data-testid="practitioner-form"
      >
        <Input
          label={t('nameLabel')}
          name="name"
          required
          value={name}
          error={fieldErrors.name}
          data-testid="doctor-name-input"
          onChange={(event) => {
            setName(event.target.value);
            clearField('name');
          }}
        />
        <Input
          label={t('emailLabel')}
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          error={fieldErrors.email}
          data-testid="doctor-email-input"
          onChange={(event) => {
            setEmail(event.target.value);
            clearField('email');
          }}
        />
        <Input
          label={t('phoneLabel')}
          description={t('phoneHelp')}
          name="phone"
          type="tel"
          required
          value={phone}
          error={fieldErrors.phone}
          data-testid="doctor-phone-input"
          onChange={(event) => {
            setPhone(event.target.value);
            clearField('phone');
          }}
        />
        <Input
          label={t('experienceLabel')}
          name="experienceYears"
          type="number"
          min={0}
          max={60}
          required
          value={experienceYears}
          error={fieldErrors.experienceYears}
          data-testid="doctor-experience-input"
          onChange={(event) => {
            setExperienceYears(event.target.value);
            clearField('experienceYears');
          }}
        />
        <Input
          label={t('passwordLabel')}
          description={t('passwordHelp')}
          name="password"
          type="password"
          autoComplete="new-password"
          required
          value={password}
          error={fieldErrors.password}
          revealLabel={t('showPassword')}
          hideLabel={t('hidePassword')}
          data-testid="doctor-password-input"
          onChange={(event) => {
            setPassword(event.target.value);
            clearField('password');
          }}
        />
        <Input
          label={t('confirmPasswordLabel')}
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          value={confirmPassword}
          error={fieldErrors.confirmPassword}
          revealLabel={t('showPassword')}
          hideLabel={t('hidePassword')}
          data-testid="doctor-confirm-password-input"
          onChange={(event) => {
            setConfirmPassword(event.target.value);
            clearField('confirmPassword');
          }}
        />

        <div className="sm:col-span-2">
          <Input
            label={t('qualificationsLabel')}
            description={t('commaSeparated')}
            name="qualifications"
            required
            value={qualifications}
            error={fieldErrors.qualifications}
            data-testid="doctor-qualifications-input"
            onChange={(event) => {
              setQualifications(event.target.value);
              clearField('qualifications');
            }}
          />
        </div>

        <div className="sm:col-span-2">
          <TagField
            label={t('specialisationsLabel')}
            hint={t('tagHint')}
            values={specialisations}
            suggestions={DOCTOR_SPECIALISATIONS.map((value) => ({
              value,
              label: tDoctors(`specialisation.${value}`),
            }))}
            error={fieldErrors.specialisations}
            testId="doctor-specialisations"
            onChange={(next) => {
              setSpecialisations(next);
              clearField('specialisations');
            }}
          />
        </div>

        <div className="sm:col-span-2">
          <TagField
            label={t('languagesLabel')}
            hint={t('tagHint')}
            values={languages}
            suggestions={DOCTOR_LANGUAGES.map((value) => ({
              value,
              label: tDoctors(`language.${value}`),
            }))}
            error={fieldErrors.languages}
            testId="doctor-languages"
            onChange={(next) => {
              setLanguages(next);
              clearField('languages');
            }}
          />
        </div>

        <Input
          label={t('cityLabel')}
          name="city"
          required
          value={city}
          error={fieldErrors.city}
          data-testid="doctor-city-input"
          onChange={(event) => {
            setCity(event.target.value);
            clearField('city');
          }}
        />
        <Input
          label={t('stateLabel')}
          name="state"
          required
          value={state}
          error={fieldErrors.state}
          data-testid="doctor-state-input"
          onChange={(event) => {
            setState(event.target.value);
            clearField('state');
          }}
        />
        <div className="sm:col-span-2">
          <Input
            label={t('feeLabel')}
            description={t('feeHelp')}
            name="consultationFee"
            type="number"
            min={1}
            required
            value={feeRupees}
            error={fieldErrors.feeRupees}
            data-testid="doctor-fee-input"
            onChange={(event) => {
              setFeeRupees(event.target.value);
              clearField('feeRupees');
            }}
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="doctor-bio" className="text-sm font-medium text-dg-ink-900">
            {t('bioLabel')}
          </label>
          <p className="mt-1 text-sm text-dg-text-muted">{t('bioHelp')}</p>
          <textarea
            id="doctor-bio"
            name="bio"
            rows={4}
            maxLength={BIO_MAX}
            value={bio}
            data-testid="doctor-bio-input"
            onChange={(event) => {
              setBio(event.target.value);
              clearField('bio');
            }}
            className="mt-2 w-full rounded-md border border-dg-border-strong bg-dg-surface-raised px-3 py-2.5 text-sm leading-relaxed text-dg-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dg-border-focus"
          />
          <p className="mt-1 text-right text-xs text-dg-text-muted">
            {t('bioCounter', { count: bio.length, max: BIO_MAX })}
          </p>
          {fieldErrors.bio ? (
            <p role="alert" className="mt-1 text-sm font-medium text-dg-danger">
              {fieldErrors.bio}
            </p>
          ) : null}
        </div>

        <div className="sm:col-span-2">
          <p className="text-sm font-medium text-dg-ink-900">
            {t('photoLabel')}
            <span className="ml-1 text-dg-danger" aria-hidden="true">
              *
            </span>
          </p>
          <p className="mt-1 text-sm text-dg-text-muted">{t('photoHelp')}</p>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-md border border-dashed border-dg-border-subtle bg-dg-surface-sunken">
              {photoPreview ? (
                // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
                <img src={photoPreview} alt="" className="h-full w-full object-cover" />
              ) : (
                <ImagePlus className="h-7 w-7 text-dg-text-muted" aria-hidden="true" strokeWidth={1.5} />
              )}
            </div>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              data-testid="doctor-photo-input"
              disabled={uploading || pending}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void uploadPhoto(file);
              }}
            />
          </div>
          {fieldErrors.photo ? (
            <p role="alert" className="mt-1 text-sm font-medium text-dg-danger">
              {fieldErrors.photo}
            </p>
          ) : null}
        </div>

        <div className="sm:col-span-2">
          <p className="text-sm font-medium text-dg-ink-900">
            {t('documentsLabel')}
            <span className="ml-1 text-dg-danger" aria-hidden="true">
              *
            </span>
          </p>
          <p className="mt-1 text-sm text-dg-text-muted">{t('documentsHelp')}</p>
          <input
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            className="mt-2"
            data-testid="doctor-documents-input"
            disabled={uploading || pending}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void uploadDocument(file);
            }}
          />
          {documents.length > 0 ? (
            <ul className="mt-3 space-y-2">
              {documents.map((document) => (
                <li
                  key={document.objectKey}
                  className="flex items-center justify-between gap-3 rounded-md border border-dg-border-subtle px-3 py-2 text-sm"
                >
                  <span className="truncate text-dg-text">{document.fileName}</span>
                  <button
                    type="button"
                    className="text-dg-text-muted hover:text-dg-danger"
                    aria-label={t('removeFile')}
                    onClick={() =>
                      setDocuments((current) =>
                        current.filter((entry) => entry.objectKey !== document.objectKey),
                      )
                    }
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {fieldErrors.documents ? (
            <p role="alert" className="mt-1 text-sm font-medium text-dg-danger">
              {fieldErrors.documents}
            </p>
          ) : null}
        </div>

        <fieldset className="sm:col-span-2 space-y-4" data-testid="doctor-payout-section">
          <legend className="text-sm font-medium text-dg-ink-900">
            {t('payoutHeading')}
            <span className="ml-1 text-dg-danger" aria-hidden="true">
              *
            </span>
          </legend>
          <p className="text-sm text-dg-text-muted">{t('payoutHelp')}</p>

          <div className="flex flex-wrap gap-4">
            <label className="inline-flex items-center gap-2 text-sm text-dg-ink-900">
              <input
                type="radio"
                name="payoutMethod"
                value="upi"
                checked={payoutMethod === 'upi'}
                data-testid="doctor-payout-upi"
                onChange={() => setPayoutMethod('upi')}
                className="size-4 accent-dg-primary"
              />
              {t('payoutMethodUpi')}
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-dg-ink-900">
              <input
                type="radio"
                name="payoutMethod"
                value="bank"
                checked={payoutMethod === 'bank'}
                data-testid="doctor-payout-bank"
                onChange={() => setPayoutMethod('bank')}
                className="size-4 accent-dg-primary"
              />
              {t('payoutMethodBank')}
            </label>
          </div>

          {payoutMethod === 'upi' ? (
            <Input
              label={t('upiIdLabel')}
              name="upiId"
              required
              placeholder={t('upiIdPlaceholder')}
              value={upiId}
              error={fieldErrors.upiId}
              data-testid="doctor-upi-input"
              onChange={(event) => {
                setUpiId(event.target.value);
                clearField('upiId');
              }}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Input
                  label={t('accountHolderLabel')}
                  name="accountHolderName"
                  required
                  placeholder={t('accountHolderPlaceholder')}
                  value={accountHolderName}
                  error={fieldErrors.accountHolderName}
                  data-testid="doctor-account-holder-input"
                  onChange={(event) => {
                    setAccountHolderName(event.target.value);
                    clearField('accountHolderName');
                  }}
                />
              </div>
              <Input
                label={t('bankNameLabel')}
                name="bankName"
                required
                placeholder={t('bankNamePlaceholder')}
                value={bankName}
                error={fieldErrors.bankName}
                data-testid="doctor-bank-name-input"
                onChange={(event) => {
                  setBankName(event.target.value);
                  clearField('bankName');
                }}
              />
              <Input
                label={t('ifscLabel')}
                name="ifsc"
                required
                placeholder={t('ifscPlaceholder')}
                value={ifsc}
                error={fieldErrors.ifsc}
                data-testid="doctor-ifsc-input"
                onChange={(event) => {
                  setIfsc(event.target.value);
                  clearField('ifsc');
                }}
              />
              <div className="sm:col-span-2">
                <Input
                  label={t('accountNumberLabel')}
                  name="accountNumber"
                  required
                  placeholder={t('accountNumberPlaceholder')}
                  value={accountNumber}
                  error={fieldErrors.accountNumber}
                  data-testid="doctor-account-number-input"
                  onChange={(event) => {
                    setAccountNumber(event.target.value);
                    clearField('accountNumber');
                  }}
                />
              </div>
            </div>
          )}
        </fieldset>

        <div
          className={
            fieldErrors.consent || fieldErrors.terms
              ? 'sm:col-span-2 space-y-3 rounded-md border border-dg-danger bg-dg-surface-sunken p-3'
              : 'sm:col-span-2 space-y-3 rounded-md border border-dg-border-subtle bg-dg-surface-sunken p-3'
          }
        >
          <LegalCheck
            checked={consent}
            error={fieldErrors.consent}
            testId="consent"
            onChange={(next) => {
              setConsent(next);
              clearField('consent');
            }}
          >
            {t.rich('agreePrivacy', {
              privacy: (chunks) => (
                <Link
                  href="/privacy"
                  target="_blank"
                  className="font-medium text-dg-text-link underline-offset-2 hover:underline"
                >
                  {chunks}
                </Link>
              ),
            })}
          </LegalCheck>
          <LegalCheck
            checked={termsAccepted}
            error={fieldErrors.terms}
            testId="terms"
            onChange={(next) => {
              setTermsAccepted(next);
              clearField('terms');
            }}
          >
            {t.rich('agreeTerms', {
              terms: (chunks) => (
                <Link
                  href="/terms"
                  target="_blank"
                  className="font-medium text-dg-text-link underline-offset-2 hover:underline"
                >
                  {chunks}
                </Link>
              ),
            })}
          </LegalCheck>
        </div>

        {formError ? (
          <div className="sm:col-span-2">
            <p
              role="alert"
              data-testid="register-error"
              className="rounded-md bg-dg-danger-subtle px-3 py-2 text-sm font-medium text-dg-danger"
            >
              {formError}
            </p>
          </div>
        ) : null}

        <div className="sm:col-span-2">
          <Button
            type="submit"
            loading={pending || uploading}
            data-testid="doctor-register-submit"
          >
            {t('practitionerSubmit')}
          </Button>
        </div>

        <p className="text-center text-sm text-dg-text-muted sm:col-span-2">
          {t('hasAccount')}{' '}
          <Link
            href="/login"
            className="font-medium text-dg-text-link underline-offset-2 hover:underline"
            data-testid="practitioner-sign-in"
          >
            {t('signIn')}
          </Link>
        </p>
      </form>
    </>
  );
}

async function uploadApplicationFile(file: File, kind: 'photo' | 'document'): Promise<string> {
  const form = new FormData();
  form.set('file', file);
  form.set('kind', kind);
  const uploaded = await uploadDoctorApplicationFileAction(form);

  if (!uploaded.ok) {
    throw new Error(uploaded.message);
  }

  return uploaded.data.objectKey;
}

function TagField({
  label,
  hint,
  values,
  suggestions,
  error,
  testId,
  onChange,
}: {
  label: string;
  hint: string;
  values: string[];
  suggestions: { value: string; label: string }[];
  error?: string;
  testId: string;
  onChange: (next: string[]) => void;
}): React.ReactElement {
  const t = useTranslations('register');
  const [draft, setDraft] = React.useState('');

  function add(raw: string): void {
    const value = raw.trim();
    if (!value || values.includes(value)) return;
    onChange([...values, value]);
    setDraft('');
  }

  function toggleSuggestion(value: string): void {
    onChange(values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value]);
  }

  return (
    <fieldset>
      <legend className="text-sm font-medium text-dg-ink-900">
        {label}
        <span className="ml-1 text-dg-danger" aria-hidden="true">
          *
        </span>
      </legend>
      <p className="mt-1 text-sm text-dg-text-muted">{hint}</p>

      <div className="mt-2 flex flex-wrap gap-2">
        {suggestions.map((item) => {
          const active = values.includes(item.value);
          return (
            <button
              key={item.value}
              type="button"
              data-testid={`${testId}-suggest-${item.value}`}
              onClick={() => toggleSuggestion(item.value)}
              className={
                active
                  ? 'rounded-full border border-dg-primary bg-dg-primary px-3 py-1 text-sm text-dg-text-on-primary'
                  : 'rounded-full border border-dg-border-subtle px-3 py-1 text-sm text-dg-text-muted hover:text-dg-ink-900'
              }
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {values.filter((value) => !suggestions.some((item) => item.value === value)).length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {values
            .filter((value) => !suggestions.some((item) => item.value === value))
            .map((value) => (
              <span
                key={value}
                className="inline-flex items-center gap-1 rounded-full border border-dg-border-subtle bg-dg-surface-sunken px-3 py-1 text-sm text-dg-ink-900"
              >
                {value}
                <button
                  type="button"
                  aria-label={t('removeTag')}
                  onClick={() => onChange(values.filter((entry) => entry !== value))}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            ))}
        </div>
      ) : null}

      <div className="mt-2 flex gap-2">
        <input
          value={draft}
          data-testid={`${testId}-custom`}
          placeholder={t('addCustomPlaceholder')}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              add(draft);
            }
          }}
          className="min-h-touch flex-1 rounded-md border border-dg-border-strong bg-dg-surface-raised px-3 text-sm text-dg-text"
        />
        <Button type="button" variant="secondary" size="sm" onClick={() => add(draft)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('addCustom')}
        </Button>
      </div>

      {error ? (
        <p role="alert" className="mt-1 text-sm font-medium text-dg-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

function LegalCheck({
  checked,
  onChange,
  error,
  testId,
  children,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  error?: string;
  testId: string;
  children: React.ReactNode;
}): React.ReactElement {
  const id = React.useId();

  return (
    <div className="flex gap-3">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        data-testid={testId}
        aria-invalid={error ? true : undefined}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 size-5 shrink-0 accent-dg-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dg-border-focus"
      />
      <div>
        <label htmlFor={id} className="text-sm text-dg-text">
          {children}
        </label>
        {error ? (
          <p role="alert" className="mt-1 text-sm font-medium text-dg-danger">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function toE164(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return raw.trim();
}

function splitList(value: string): string[] {
  return value
    .split(/[,;\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}
