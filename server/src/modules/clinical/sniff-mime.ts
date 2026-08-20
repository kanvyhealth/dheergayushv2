/**
 * Identifies a file from its own first bytes.
 *
 * Phase 7, task 2: "MIME sniffed server-side rather than trusting the extension." Both
 * of the things we would otherwise trust are chosen by the uploader — the file name and
 * the `Content-Type` on the signed PUT — and the signature only pinned what was
 * *declared*. Nothing until now has looked at what actually arrived.
 *
 * The concrete failure this prevents: a signed URL issued for `report.pdf` used to
 * store an HTML document, which the in-call report viewer would then render in the
 * doctor's browser. That is stored XSS with a doctor's session on the other side of it.
 *
 * Dependency-free, like `sha256` in `packages/contracts` and the Razorpay and Agora
 * clients. Five formats are allowed and their magic numbers are a dozen bytes each; a
 * dependency here would be more code than it replaces, and `file-type@22` is ESM-only,
 * which does not load in this CommonJS build.
 *
 * **This is not a virus scanner.** It answers "is this the kind of file it claims to
 * be", which is what decides whether we will render it. Malware in a genuine PDF is a
 * different problem and needs a different tool.
 */

/** Enough for every signature below; HEIC's brand sits at offset 8. */
export const SNIFF_BYTES = 32;

export type SniffedType =
  | 'application/pdf'
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'image/heic';

interface Signature {
  type: SniffedType;
  /** Byte sequences that must all match, each at its own offset. */
  at: { offset: number; bytes: number[] }[];
}

const ascii = (text: string): number[] => [...text].map((character) => character.charCodeAt(0));

const SIGNATURES: Signature[] = [
  // "%PDF-". Note the hyphen: without it, any file starting "%PDF" passes, and a
  // text file beginning with that string is not a PDF.
  { type: 'application/pdf', at: [{ offset: 0, bytes: ascii('%PDF-') }] },

  { type: 'image/png', at: [{ offset: 0, bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] }] },

  // JPEG's SOI marker plus the first byte of the next one. Only three bytes are
  // universal across JFIF, Exif and raw JPEG streams.
  { type: 'image/jpeg', at: [{ offset: 0, bytes: [0xff, 0xd8, 0xff] }] },

  // A RIFF container that declares itself WEBP. Checking only "RIFF" would also
  // accept a WAV file.
  {
    type: 'image/webp',
    at: [
      { offset: 0, bytes: ascii('RIFF') },
      { offset: 8, bytes: ascii('WEBP') },
    ],
  },
];

/**
 * HEIC brands. An ISO base-media file says `ftyp` at offset 4 and its brand at 8, and
 * the same container shape is also MP4 — so the brand is what distinguishes a photo
 * from an iPhone from a video.
 */
const HEIC_BRANDS = ['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1', 'heim', 'heis'];

/** The type this file actually is, or `null` if it is none we accept. */
export function sniffMime(head: Buffer): SniffedType | null {
  for (const signature of SIGNATURES) {
    const matches = signature.at.every(({ offset, bytes }) =>
      bytes.every((byte, index) => head[offset + index] === byte),
    );

    if (matches) return signature.type;
  }

  if (head.subarray(4, 8).toString('latin1') === 'ftyp') {
    const brand = head.subarray(8, 12).toString('latin1');
    if (HEIC_BRANDS.includes(brand)) return 'image/heic';
  }

  return null;
}
