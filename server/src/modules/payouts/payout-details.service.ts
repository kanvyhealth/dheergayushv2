import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { PinoLogger } from 'nestjs-pino';
import type {
  PayoutDetailsFull,
  PayoutDetailsInput,
  PayoutDetailsSummary,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { FieldCipher, last4Of, payoutFieldContext } from '../../common/field-crypto';
import type { Env } from '../../config/env.schema';
import { AuditService } from '../audit/audit.module';
import {
  DoctorPayoutDetails,
  type DoctorPayoutDetailsDocument,
} from './doctor-payout-details.schema';

/** The sealed fields, and which methods each belongs to. */
const SEALED = [
  { field: 'upiId', column: 'upiIdEnc', methods: ['upi'] },
  { field: 'accountHolderName', column: 'accountHolderNameEnc', methods: ['bank'] },
  { field: 'accountNumber', column: 'accountNumberEnc', methods: ['bank'] },
  { field: 'ifsc', column: 'ifscEnc', methods: ['bank'] },
] as const;

/**
 * Practitioner payout details, sealed at rest.
 *
 * The most directly abusable data on this platform: nothing else in it can be turned
 * into money by whoever reads a database dump. Atlas encrypts the disk, which does not
 * help against a dump pulled through the application — this seals the field itself.
 *
 * Three rules, all structural rather than remembered:
 *
 * 1. **`summary()` is the only shape a practitioner or a listing ever sees.** It cannot
 *    return plaintext because it never decrypts.
 * 2. **`revealForAdmin()` is the only method that decrypts**, and it writes the audit
 *    row itself rather than trusting its caller to. Reading somebody's bank account
 *    leaves a trace.
 * 3. **Fields not belonging to the chosen method are cleared, not left behind.** A
 *    practitioner switching from bank to UPI should not leave an account number sitting
 *    in the database that nothing displays and nobody remembers is there.
 */
@Injectable()
export class PayoutDetailsService implements OnModuleInit {
  private cipher!: FieldCipher;

  constructor(
    @InjectModel(DoctorPayoutDetails.name)
    private readonly details: Model<DoctorPayoutDetails>,
    private readonly config: ConfigService<Env, true>,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PayoutDetailsService.name);
  }

  /**
   * Builds the cipher once, at boot.
   *
   * With a configured key, that key. Without one — development and CI — a key derived
   * from `JWT_SECRET`, so the whole seal/open path is exercised with nothing to
   * distribute. `env.schema.ts` refuses to boot production without a real key, so this
   * fallback cannot reach a deployment holding real bank accounts.
   */
  onModuleInit(): void {
    const configured = this.config.get('PAYOUT_ENCRYPTION_KEY', { infer: true });

    if (configured) {
      this.cipher = FieldCipher.fromHex(configured);
      return;
    }

    this.cipher = FieldCipher.derivedFrom(
      this.config.get('JWT_SECRET', { infer: true }) as string,
    );

    this.logger.warn(
      'PAYOUT_ENCRYPTION_KEY is not set — payout details are sealed with a key derived ' +
        'from JWT_SECRET. Acceptable in development; production refuses to boot this way.',
    );
  }

  // ------------------------------------------------------------------- write --

  async replace(
    doctorId: Types.ObjectId,
    actorId: Types.ObjectId,
    input: PayoutDetailsInput,
  ): Promise<PayoutDetailsSummary> {
    const values = normalise(input);

    // Refused rather than saved half-empty: a payout row that says `upi` with no UPI id
    // is a transfer somebody cannot make, discovered on payout day.
    const missing = requiredFieldsFor(input.method).filter((field) => !values[field]);
    if (missing.length > 0) {
      throw new AppException(
        ErrorCode.VALIDATION_FAILED,
        `Those payout details are incomplete: ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} required for ${input.method}.`,
        422,
      );
    }

    const patch: Record<string, unknown> = { method: input.method, updatedByUserId: actorId };

    for (const { field, column, methods } of SEALED) {
      // Cleared when the method does not use it. See rule 3 in the class comment.
      const applies = (methods as readonly string[]).includes(input.method);
      const plaintext = applies ? (values[field] ?? null) : null;

      patch[column] = this.cipher.seal(
        plaintext,
        payoutFieldContext(doctorId.toString(), field),
      );
    }

    // Plaintext, and only meaningful for a bank account. Cleared on UPI so a switched
    // method does not leave a stale institution beside a UPI id.
    patch['bankName'] = input.method === 'bank' ? values['bankName'] : null;

    patch['last4'] =
      input.method === 'upi'
        ? last4Of(values['upiId'] ?? '')
        : last4Of(values['accountNumber'] ?? '');

    const saved = await this.details.findOneAndUpdate(
      { doctorId },
      { $set: patch, $setOnInsert: { doctorId } },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );

    await this.audit.record({
      actorId,
      actorRole: 'doctor',
      action: 'doctor.payout_details.updated',
      entityType: 'doctor',
      entityId: doctorId,
      // The method and the masked tail. Never the values — this row is read by support
      // staff, and `logging/redact.ts` cannot help with what is written deliberately.
      after: { method: input.method, last4: saved.last4 },
    });

    return toSummary(saved);
  }

  // -------------------------------------------------------------------- read --

  /** The masked form. Never decrypts, so it cannot leak. */
  async summary(doctorId: Types.ObjectId): Promise<PayoutDetailsSummary> {
    const record = await this.details.findOne({ doctorId });
    return record ? toSummary(record) : { configured: false, last4: null, bankName: null, updatedAt: null };
  }

  /** Masked summaries for many practitioners, for an admin listing. */
  async summariesFor(
    doctorIds: Types.ObjectId[],
  ): Promise<Map<string, PayoutDetailsSummary>> {
    if (doctorIds.length === 0) return new Map();

    const rows = await this.details.find({ doctorId: { $in: doctorIds } });
    return new Map(rows.map((row) => [row.doctorId.toString(), toSummary(row)]));
  }

  /**
   * The plaintext. **The only method in the codebase that decrypts these**, and it
   * audits before it answers.
   *
   * The audit row is written here rather than by the controller so that a future caller
   * cannot get the plaintext without the trace — the two are one operation.
   */
  async revealForAdmin(
    doctorId: Types.ObjectId,
    adminId: Types.ObjectId,
  ): Promise<PayoutDetailsFull> {
    const record = await this.details.findOne({ doctorId });

    if (!record) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'That practitioner has not provided payout details.',
        404,
      );
    }

    await this.audit.record({
      actorId: adminId,
      actorRole: 'admin',
      action: 'doctor.payout_details.viewed',
      entityType: 'doctor',
      entityId: doctorId,
      after: { method: record.method, last4: record.last4 },
    });

    const open = (column: (typeof SEALED)[number]['column'], field: string): string | null => {
      try {
        return this.cipher.open(record[column], payoutFieldContext(doctorId.toString(), field));
      } catch (error) {
        /*
          A field that will not open is a key mismatch or a tampered row, and either
          way the honest answer is null rather than a guess. Logged loudly, without the
          value, because an operator needs to know the key has rotated out from under
          the data before a practitioner is not paid.
        */
        this.logger.error(
          { err: error, doctorId: doctorId.toString(), field },
          'a sealed payout field could not be opened',
        );
        return null;
      }
    };

    return {
      method: record.method,
      upiId: open('upiIdEnc', 'upiId'),
      accountHolderName: open('accountHolderNameEnc', 'accountHolderName'),
      accountNumber: open('accountNumberEnc', 'accountNumber'),
      ifsc: open('ifscEnc', 'ifsc'),
      // Never sealed — see the note on the schema field.
      bankName: record.bankName,
      updatedAt: (record.get('updatedAt') as Date).toISOString(),
    };
  }

  /** Deletes a practitioner's details outright. For erasure tooling. */
  async purge(doctorId: Types.ObjectId): Promise<void> {
    await this.details.deleteOne({ doctorId });
  }
}

// ------------------------------------------------------------------ helpers --

function requiredFieldsFor(method: string): string[] {
  return method === 'upi'
    ? ['upiId']
    : ['accountHolderName', 'accountNumber', 'ifsc', 'bankName'];
}

function normalise(input: PayoutDetailsInput): Record<string, string | null> {
  const trim = (value: string | undefined | null): string | null =>
    value === undefined || value === null ? null : value.trim() || null;

  return {
    upiId: trim(input.upiId)?.toLowerCase() ?? null,
    accountHolderName: trim(input.accountHolderName),
    accountNumber: trim(input.accountNumber)?.replace(/\s+/g, '') ?? null,
    // IFSC is case-insensitive on paper and upper-case in every bank's system.
    ifsc: trim(input.ifsc)?.toUpperCase() ?? null,
    bankName: trim(input.bankName),
  };
}

/**
 * The masked form.
 *
 * `bankName` is shown in full and is not a secret — it identifies an institution, not
 * an account, and "HDFC •••• 4471" is what makes the row recognisable to the person
 * who owns it.
 */
function toSummary(record: DoctorPayoutDetailsDocument): PayoutDetailsSummary {
  return {
    configured: true,
    method: record.method,
    last4: record.last4,
    bankName: record.bankName,
    updatedAt: (record.get('updatedAt') as Date).toISOString(),
  };
}
