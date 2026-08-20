import { HttpStatus, type ArgumentMetadata, type PipeTransform } from '@nestjs/common';
import { ZodError, type ZodIssue, type ZodType } from 'zod';

import { AppException, ErrorCode } from './errors';

/**
 * Validates a DTO against a schema generated from `packages/contracts/openapi.yaml`.
 *
 * This replaces Nest's class-validator pipe deliberately. class-validator would mean
 * a second declaration of every request shape, decorated on a class, which is exactly
 * the "one fact, two homes" pattern this rebuild exists to remove: the OpenAPI spec
 * already defines the shape, the generator already turns it into Zod, and the Dart
 * client is generated from the same source. A hand-written DTO class would be a third
 * copy that nothing keeps in sync.
 *
 * ```ts
 * @Post()
 * create(@ZodBody(createConsultationRequestSchema) body: CreateConsultationRequest) {}
 * ```
 */
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown, _metadata: ArgumentMetadata): T {
    const result = this.schema.safeParse(value);

    if (result.success) return result.data;

    throw new AppException(
      ErrorCode.VALIDATION_FAILED,
      'Request validation failed.',
      HttpStatus.UNPROCESSABLE_ENTITY,
      { issues: toIssueDetails(result.error) },
    );
  }
}

/**
 * Zod bakes the *received* value into the message for a few issue codes — an invalid
 * enum reads "Expected 'patient' | 'doctor', received '+919876543210'". That message
 * goes into the response body and, via the exception filter, into a log line. For a
 * phone number, a pincode or a symptom string that is a CLAUDE.md rule 8 leak.
 *
 * So the message is rebuilt from the expectation rather than passed through for those
 * codes. The client gets the path and a stable code either way, which is what it
 * switches on; only the human-readable text loses the echo.
 */
function safeMessage(issue: ZodIssue): string {
  switch (issue.code) {
    case 'invalid_enum_value':
      return `Expected one of: ${issue.options.map(String).join(', ')}.`;
    case 'invalid_literal':
      return 'Value does not match the expected literal.';
    case 'invalid_union_discriminator':
      return `Expected one of: ${issue.options.map(String).join(', ')}.`;
    case 'invalid_type':
      return `Expected ${issue.expected}, received ${issue.received}.`;
    case 'unrecognized_keys':
      return `Unrecognised ${issue.keys.length === 1 ? 'key' : 'keys'}: ${issue.keys.join(', ')}.`;
    case 'invalid_string':
      // Zod's default here is just "Invalid" plus the check name — no value.
      return `Invalid format.`;
    default:
      return issue.message;
  }
}

export interface ValidationIssueDetail {
  /** Dot path to the offending field, or `(root)` for a whole-body failure. */
  path: string;
  /** Zod's stable issue code — `too_small`, `invalid_type`, `invalid_enum_value`. */
  code: string;
  message: string;
}

export function toIssueDetails(error: ZodError): ValidationIssueDetail[] {
  return error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.join('.') : '(root)',
    code: issue.code,
    message: safeMessage(issue),
  }));
}
