import { HttpStatus } from '@nestjs/common';
import {
  createConsultationRequestSchema,
  createSessionRequestSchema,
  presenceUpdateRequestSchema,
} from '@dheergayush/contracts/schemas';
import { describe, expect, it } from 'vitest';

import { AppException, ErrorCode } from './errors';
import { ZodValidationPipe, type ValidationIssueDetail } from './zod-validation.pipe';

const metadata = { type: 'body' } as const;

function expectRejection(pipe: ZodValidationPipe<unknown>, value: unknown): AppException {
  try {
    pipe.transform(value, metadata);
  } catch (error) {
    if (error instanceof AppException) return error;
    throw error;
  }

  throw new Error('Expected the pipe to reject the value, but it passed.');
}

describe('ZodValidationPipe', () => {
  const pipe = new ZodValidationPipe(createConsultationRequestSchema);

  it('returns the parsed value when the body is valid', () => {
    const body = {
      doctorId: '507f1f77bcf86cd799439011',
      symptoms: 'Persistent acidity for three weeks.',
      useFollowUpPlan: true,
    };

    expect(pipe.transform(body, metadata)).toEqual(body);
  });

  it('rejects with VALIDATION_FAILED and 422', () => {
    const error = expectRejection(pipe, { doctorId: 'not-an-object-id', symptoms: '' });

    expect(error.code).toBe(ErrorCode.VALIDATION_FAILED);
    expect(error.getStatus()).toBe(HttpStatus.UNPROCESSABLE_ENTITY);
  });

  it('reports the offending field path so a client can highlight it', () => {
    const error = expectRejection(pipe, { doctorId: '507f1f77bcf86cd799439011', symptoms: '' });
    const issues = (error.details as { issues: ValidationIssueDetail[] }).issues;

    expect(issues.map((issue) => issue.path)).toContain('symptoms');
    expect(issues[0]?.code).toBeTruthy();
  });

  it('rejects a missing required field rather than defaulting it', () => {
    const error = expectRejection(pipe, { symptoms: 'Headache.' });
    const issues = (error.details as { issues: ValidationIssueDetail[] }).issues;

    expect(issues.map((issue) => issue.path)).toContain('doctorId');
  });

  describe('PII', () => {
    // CLAUDE.md rule 8. The response body and the log line both carry these details,
    // so a message that echoes the submitted value leaks it into both.
    it('does not echo the submitted value for an invalid enum', () => {
      const error = expectRejection(new ZodValidationPipe(presenceUpdateRequestSchema), {
        manualOverride: '+919876543210',
      });

      expect(JSON.stringify(error.details)).not.toContain('919876543210');
      expect(JSON.stringify(error.details)).toContain('available');
    });

    it('does not echo a symptom string when it fails a length check', () => {
      const symptoms = 'Severe abdominal pain since Tuesday, worse after meals.';
      const error = expectRejection(pipe, {
        doctorId: '507f1f77bcf86cd799439011',
        symptoms: symptoms.repeat(100),
      });

      expect(JSON.stringify(error.details)).not.toContain('abdominal');
    });

    it('does not echo a Firebase ID token when it is the wrong type', () => {
      const error = expectRejection(new ZodValidationPipe(createSessionRequestSchema), {
        firebaseIdToken: 12345,
      });

      expect(JSON.stringify(error.details)).not.toContain('12345');
      // The client still learns what was expected, which is what it needs.
      expect(JSON.stringify(error.details)).toContain('string');
    });
  });
});
