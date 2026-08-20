import { describe, expect, it } from 'vitest';

import { REDACTION_PLACEHOLDER, redactDeep } from './redact';

/**
 * CLAUDE.md rule 8 is a compliance requirement, not a preference. These tests are the
 * thing that stops a future refactor from quietly reopening the leak.
 */
describe('redactDeep', () => {
  it('redacts every key CLAUDE.md rule 8 names', () => {
    const result = redactDeep({
      phone: '+919876543210',
      address: '12 MG Road',
      symptoms: 'fever, joint pain',
      diagnosis: 'Amavata',
      authorization: 'Bearer abc.def.ghi',
    }) as Record<string, unknown>;

    for (const key of ['phone', 'address', 'symptoms', 'diagnosis', 'authorization']) {
      expect(result[key]).toBe(REDACTION_PLACEHOLDER);
    }
  });

  it('redacts at arbitrary depth, not just the top level', () => {
    const result = redactDeep({
      consultation: { patient: { profile: { phone: '+919876543210' } } },
    }) as { consultation: { patient: { profile: { phone: string } } } };

    expect(result.consultation.patient.profile.phone).toBe(REDACTION_PLACEHOLDER);
  });

  it('redacts inside arrays', () => {
    const result = redactDeep({
      addresses: [{ line1: '12 MG Road', city: 'Kochi' }],
    }) as Record<string, unknown>;

    // `addresses` itself is a redacted key, so the whole list goes.
    expect(result['addresses']).toBe(REDACTION_PLACEHOLDER);

    const nested = redactDeep({
      patients: [{ name: 'A', phone: '+91987', city: 'Kochi' }],
    }) as { patients: Array<{ name: string; phone: string; city: string }> };

    expect(nested.patients[0]?.phone).toBe(REDACTION_PLACEHOLDER);
    expect(nested.patients[0]?.name).toBe('A');
  });

  it('matches keys case-insensitively', () => {
    const result = redactDeep({ Phone: '+91987', AUTHORIZATION: 'Bearer x' }) as Record<
      string,
      unknown
    >;

    expect(result['Phone']).toBe(REDACTION_PLACEHOLDER);
    expect(result['AUTHORIZATION']).toBe(REDACTION_PLACEHOLDER);
  });

  it('leaves non-sensitive fields intact so logs stay useful', () => {
    const result = redactDeep({
      consultationId: '507f1f77bcf86cd799439011',
      status: 'ringing',
      fee: 50000,
      city: 'Kochi',
    });

    expect(result).toEqual({
      consultationId: '507f1f77bcf86cd799439011',
      status: 'ringing',
      fee: 50000,
      city: 'Kochi',
    });
  });

  it('does not mutate the caller’s object', () => {
    const original = { phone: '+919876543210', status: 'ringing' };
    redactDeep(original);
    expect(original.phone).toBe('+919876543210');
  });

  it('survives circular references', () => {
    const node: Record<string, unknown> = { phone: '+91987' };
    node['self'] = node;

    const result = redactDeep(node) as Record<string, unknown>;
    expect(result['phone']).toBe(REDACTION_PLACEHOLDER);
    expect(result['self']).toBe('[circular]');
  });

  it('reduces an Error to type, message, and stack', () => {
    const result = redactDeep(new TypeError('boom')) as Record<string, unknown>;
    expect(result['type']).toBe('TypeError');
    expect(result['message']).toBe('boom');
  });

  it('passes primitives and Dates through untouched', () => {
    const date = new Date('2026-08-05T00:00:00.000Z');
    expect(redactDeep('hello')).toBe('hello');
    expect(redactDeep(42)).toBe(42);
    expect(redactDeep(null)).toBe(null);
    expect(redactDeep(date)).toBe(date);
  });
});
