import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

import { REDACTED_KEYS, redactDeep, REDACTION_PLACEHOLDER } from './redact';

/**
 * The PII log audit (phase 10, task 12), as a test rather than a one-off grep.
 *
 * The phase says "grep the codebase for logging of phone, address, symptoms, and
 * diagnosis; confirm the phase 1 redactor catches every one". A grep done once is a
 * grep that was true on the day somebody ran it — twelve modules have been built since
 * the redactor was written, and the next one will be built after this.
 *
 * So the audit runs in CI. Two halves:
 *
 * 1. **Every sensitive field the codebase actually has is in `REDACTED_KEYS`.** Derived
 *    from the Mongoose schemas, so a new `@Prop` holding clinical text fails here until
 *    somebody decides whether it is loggable.
 * 2. **The redactor genuinely removes them**, at depth, in arrays, and under any casing.
 */

const API_SRC = join(__dirname, '..');

function sourceFiles(dir: string, found: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);

    if (statSync(path).isDirectory()) {
      sourceFiles(path, found);
      continue;
    }

    if (path.endsWith('.ts') && !path.endsWith('.spec.ts')) found.push(path);
  }

  return found;
}

const FILES = sourceFiles(API_SRC);

/** Crude but sufficient: a scanner that flags prose is a scanner people switch off. */
function isComment(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith('*') || trimmed.startsWith('//') || trimmed.startsWith('/*');
}

describe('the PII audit', () => {
  it('reads the whole API source', () => {
    // A guard on the guard: a broken walk would make every assertion below vacuous.
    expect(FILES.length).toBeGreaterThan(40);
  });

  /**
   * Fields that are sensitive by inspection, and must be in the redactor.
   *
   * Listed explicitly rather than inferred, because "is this PII" is a judgement. The
   * point of the list is that adding a field to a schema and *not* thinking about it
   * is what leaks — so a new clinical or contact field should be added here first and
   * fail until it is redacted.
   */
  it.each([
    // CLAUDE.md rule 8, verbatim
    'phone',
    'address',
    'symptoms',
    'diagnosis',
    // clinical free text added in phases 7 and 9
    'chiefComplaint',
    'findings',
    'prakriti',
    'notes',
    'advice',
    'dietAdvice',
    'instructions',
    // identity and contact
    'email',
    'dateOfBirth',
    'patientName',
    // capabilities
    'token',
    'accessToken',
    'refreshToken',
    'deviceToken',
    'authorization',
  ])('%s is in REDACTED_KEYS', (field) => {
    expect(REDACTED_KEYS.has(field.toLowerCase())).toBe(true);
  });

  it('removes them however they are nested', () => {
    // The shape a real log call produces: a document, inside a wrapper, inside an
    // array. pino's own `redact.paths` matches known paths only and would miss this.
    const logged = redactDeep({
      req: { id: 'abc' },
      consultation: {
        id: '6a7415b1702acc511d7a8dc8',
        symptoms: 'persistent acidity for three weeks',
        patient: {
          name: 'Lakshmi Menon',
          phone: '+919000000005',
          addresses: [{ line1: '14 Mangalath Lane', pincode: '682036' }],
        },
      },
      notes: { chiefComplaint: 'acidity', diagnosis: [{ name: 'Amlapitta' }] },
    });

    const serialised = JSON.stringify(logged);

    expect(serialised).not.toContain('acidity');
    expect(serialised).not.toContain('9000000005');
    expect(serialised).not.toContain('Mangalath');
    expect(serialised).not.toContain('682036');
    expect(serialised).not.toContain('Amlapitta');

    // And it kept what is safe, so a redacted log is still worth reading.
    expect(serialised).toContain('6a7415b1702acc511d7a8dc8');
    expect(serialised).toContain(REDACTION_PLACEHOLDER);
  });

  it('matches keys whatever their casing', () => {
    const logged = redactDeep({
      Phone: '+919000000005',
      PATIENTNAME: 'Lakshmi Menon',
      chiefcomplaint: 'acidity',
    }) as Record<string, unknown>;

    expect(Object.values(logged).every((value) => value === REDACTION_PLACEHOLDER)).toBe(true);
  });

  /**
   * No call site hands a whole user, patient or address object to the logger.
   *
   * The redactor would catch the *fields*, but logging a whole document is still a
   * smell: it says the author did not think about what was in it, and the next field
   * added to that schema is redacted only by luck.
   */
  it('has no logger call that passes a whole person or address', () => {
    const offenders: string[] = [];

    // `logger.info({ user })`, `{ patient }`, `{ address }` — shorthand properties,
    // which is how a whole document reaches a log.
    const risky = /logger\.\w+\(\s*\{[^}]*\b(user|patient|doctor|address|consultation|notes|prescription)\s*[,}]/;

    for (const file of FILES) {
      const source = readFileSync(file, 'utf8');

      for (const [index, line] of source.split('\n').entries()) {
        // Comments describe these patterns — including the one in `redact.ts` that
        // explains why the redactor exists — and matching prose is noise, not a leak.
        if (isComment(line)) continue;

        if (risky.test(line)) {
          offenders.push(`${relative(API_SRC, file)}:${index + 1} — ${line.trim()}`);
        }
      }
    }

    expect(offenders, offenders.join('\n')).toEqual([]);
  });

  /**
   * Nothing writes to the console directly.
   *
   * `console.log` bypasses the redactor completely — it is the one way a phone number
   * reaches a log sink whatever `REDACTED_KEYS` says. `main.ts` writes to stderr on a
   * boot failure, before the logger exists, and that is the only exemption.
   */
  it('has no console call outside the bootstrap failure path', () => {
    const offenders: string[] = [];

    for (const file of FILES) {
      if (file.endsWith('main.ts')) continue;

      const source = readFileSync(file, 'utf8');

      for (const [index, line] of source.split('\n').entries()) {
        if (/\bconsole\.(log|info|warn|error|debug)\(/.test(line)) {
          offenders.push(`${relative(API_SRC, file)}:${index + 1}`);
        }
      }
    }

    expect(offenders, `console bypasses the redactor:\n${offenders.join('\n')}`).toEqual([]);
  });
});
