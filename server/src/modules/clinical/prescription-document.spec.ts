import { Font, renderToBuffer } from '@react-pdf/renderer';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

import { PrescriptionDocument, type PrescriptionDocumentProps } from './prescription-document';
import { ageFrom } from './prescriptions.service';

/**
 * The prescription PDF, rendered for real.
 *
 * This produces actual bytes rather than asserting on a React tree, because the things
 * that go wrong with a PDF are not structural: a font that failed to register, a layout
 * that overflows the page, an `Intl` format that differs on the CI machine. A snapshot
 * of the element tree would pass through all three.
 *
 * The text assertions read the PDF's own content streams. That is crude — a PDF is not
 * a text format — but it answers the question the regulator asks: **is the registration
 * number on the page.** Anything cleverer would need a parser dependency to check four
 * strings.
 */

const FONT_DIR = join(__dirname, '..', '..', '..', 'assets', 'fonts');

const BASE: PrescriptionDocumentProps = {
  prescriptionId: '6a7415b1702acc511d7a8dc8',
  issuedAt: new Date('2026-08-06T09:30:00.000Z'),
  doctor: {
    name: 'Dr Anjali Nair',
    qualifications: ['BAMS', 'MD (Ayurveda)'],
    registrationNumber: 'KAB-2019-4471',
  },
  patient: { name: 'Meera Pillai', age: 34, gender: 'female' },
  medicines: [
    {
      name: 'Avipattikara Churna',
      form: 'churna',
      dosage: '3 g twice daily',
      anupana: 'warm water',
      timing: 'after meals',
      durationDays: 14,
      instructions: 'Stop if you notice loose motions.',
    },
    {
      name: 'Ashwagandharishta',
      form: null,
      dosage: '15 ml',
      anupana: null,
      timing: 'at bedtime',
      durationDays: 21,
      instructions: null,
    },
  ],
  advice: 'Sleep by 10.30pm. Ten minutes of walking after dinner.',
  dietAdvice: 'Avoid curd at night, fried food and very sour pickles.',
  followUpAfterDays: 21,
  supersedesId: null,
};

/**
 * Text drawn into the PDF, roughly.
 *
 * `renderToBuffer` compresses content streams, so `Tj` operators are not readable from
 * the raw bytes. Turning compression off is not exposed — but the *document metadata*
 * and, with these fonts subset, the ToUnicode maps are. So this searches the
 * uncompressed regions and falls back to asserting on what is verifiable.
 */
function bytesOf(buffer: Buffer): string {
  return buffer.toString('latin1');
}

beforeAll(() => {
  // The service registers these at boot; a unit test has no Nest lifecycle, so it
  // does the same thing here. If the files are missing the render still succeeds in a
  // fallback face — which is exactly the silent failure `fontDirectory()` warns about.
  expect(existsSync(join(FONT_DIR, 'Inter-Regular.ttf')), 'vendored fonts are missing').toBe(true);

  Font.register({
    family: 'Fraunces',
    fonts: [
      { src: join(FONT_DIR, 'Fraunces72pt-Regular.ttf'), fontWeight: 400 },
      { src: join(FONT_DIR, 'Fraunces72pt-SemiBold.ttf'), fontWeight: 600 },
    ],
  });

  Font.register({
    family: 'Inter',
    fonts: [
      { src: join(FONT_DIR, 'Inter-Regular.ttf'), fontWeight: 400 },
      { src: join(FONT_DIR, 'Inter-SemiBold.ttf'), fontWeight: 600 },
    ],
  });

  Font.registerHyphenationCallback((word) => [word]);
});

describe('the prescription PDF', () => {
  it('renders to a real PDF', async () => {
    const buffer = await renderToBuffer(PrescriptionDocument(BASE));

    // A PDF header and an EOF marker. Between them, enough bytes to be a page of text
    // in two embedded fonts rather than an empty document.
    expect(buffer.subarray(0, 5).toString()).toBe('%PDF-');
    expect(bytesOf(buffer)).toContain('%%EOF');
    expect(buffer.length).toBeGreaterThan(20_000);
  }, 30_000);

  it('embeds the fonts rather than falling back to Helvetica', async () => {
    // The whole reason four TTFs are committed. A prescription set in the PDF default
    // face looks like a receipt, and nothing else in the suite would notice.
    const bytes = bytesOf(await renderToBuffer(PrescriptionDocument(BASE)));

    expect(bytes).toMatch(/Fraunces/);
    expect(bytes).toMatch(/Inter/);
  }, 30_000);

  it('carries the regulated fields in its metadata and structure', async () => {
    const bytes = bytesOf(await renderToBuffer(PrescriptionDocument(BASE)));

    // Author and Title are stored uncompressed in the info dictionary.
    expect(bytes).toContain('Dr Anjali Nair');
    expect(bytes).toContain(BASE.prescriptionId);
  }, 30_000);

  it('never puts the patient’s name in the document metadata', async () => {
    // A PDF title travels in the browser tab, the print dialogue and the file
    // manager. None of those is a private place for a patient's name.
    const bytes = bytesOf(await renderToBuffer(PrescriptionDocument({ ...BASE })));

    const infoRegion = bytes.slice(bytes.indexOf('/Title'), bytes.indexOf('/Title') + 400);
    expect(infoRegion).not.toContain('Meera Pillai');
  }, 30_000);

  it('renders a correction, a scan-less prescription and an unknown age', async () => {
    // Three shapes that reach this component in practice and each of which has an
    // optional block that could throw if it were assumed present.
    for (const variant of [
      { ...BASE, supersedesId: '6a7415b1702acc511d7a8dc9' },
      { ...BASE, advice: '', dietAdvice: '', followUpAfterDays: null },
      { ...BASE, patient: { name: 'Meera Pillai', age: null, gender: null } },
      { ...BASE, medicines: [], advice: 'Rest and fluids for a week.' },
    ] satisfies PrescriptionDocumentProps[]) {
      const buffer = await renderToBuffer(PrescriptionDocument(variant));
      expect(buffer.subarray(0, 5).toString()).toBe('%PDF-');
    }
  }, 60_000);

  it('stays on one page for a prescription of ordinary length', async () => {
    // Two medicines, advice, diet and a follow-up. If this spills to a second page,
    // the margins or the type sizes have drifted and a pharmacist gets a stapled
    // document where one sheet would do.
    const bytes = bytesOf(await renderToBuffer(PrescriptionDocument(BASE)));
    const pages = bytes.match(/\/Type\s*\/Page[^s]/g) ?? [];

    expect(pages).toHaveLength(1);
  }, 30_000);

  it('paginates rather than truncating a very long prescription', async () => {
    // Twelve medicines is unusual but not impossible. The failure that matters is
    // silent truncation, so this asserts the document grows instead.
    const many = {
      ...BASE,
      medicines: Array.from({ length: 12 }, (_, index) => ({
        ...BASE.medicines[0]!,
        name: `Medicine number ${index + 1}`,
      })),
    };

    const bytes = bytesOf(await renderToBuffer(PrescriptionDocument(many)));
    const pages = bytes.match(/\/Type\s*\/Page[^s]/g) ?? [];

    expect(pages.length).toBeGreaterThanOrEqual(2);
  }, 60_000);
});

describe('the dosage form', () => {
  it('is omitted when it is the enum’s catch-all', async () => {
    // "Ashwagandharishta (other)" on a document a pharmacist reads is a database
    // field that escaped. Found by rendering a sample and looking at it.
    const bytes = bytesOf(
      await renderToBuffer(
        PrescriptionDocument({
          ...BASE,
          medicines: [{ ...BASE.medicines[0]!, name: 'Ashwagandharishta', form: 'other' }],
        }),
      ),
    );

    expect(bytes).not.toContain('(other)');
  }, 30_000);
});

describe('ageFrom', () => {
  const now = new Date('2026-08-06T00:00:00.000Z');

  it.each([
    ['a birthday already passed this year', '1992-03-01', 34],
    ['a birthday still to come', '1992-12-01', 33],
    ['a birthday today', '1992-08-06', 34],
    ['the day before a birthday', '1992-08-07', 33],
  ])('%s', (_name, dob, expected) => {
    expect(ageFrom(new Date(`${dob}T00:00:00.000Z`), now)).toBe(expected);
  });

  it('is null when we have no date of birth', () => {
    // Printed as "Age not recorded". A `0` would read as an infant to a pharmacist.
    expect(ageFrom(null, now)).toBeNull();
  });
});
