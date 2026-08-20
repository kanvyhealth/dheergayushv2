import { describe, expect, it } from 'vitest';

import { SNIFF_BYTES, sniffMime } from './sniff-mime';

/**
 * What the sniffer must accept, and — more importantly — what it must not.
 *
 * The rejections are the point. A file that reaches the in-call report viewer is
 * rendered in a doctor's browser, so "this is HTML pretending to be a PDF" has to be
 * a `null` here rather than a surprise there.
 */

/** A buffer of `SNIFF_BYTES` beginning with these bytes, as the reader would supply. */
function head(...parts: (number[] | string)[]): Buffer {
  const bytes = parts.flatMap((part) =>
    typeof part === 'string' ? [...part].map((c) => c.charCodeAt(0)) : part,
  );

  return Buffer.concat([Buffer.from(bytes), Buffer.alloc(SNIFF_BYTES)]).subarray(0, SNIFF_BYTES);
}

describe('sniffMime — accepts', () => {
  it.each([
    ['a PDF', head('%PDF-1.7'), 'application/pdf'],
    ['a PNG', head([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'image/png'],
    ['a JFIF JPEG', head([0xff, 0xd8, 0xff, 0xe0], 'JFIF'), 'image/jpeg'],
    ['an Exif JPEG from a phone', head([0xff, 0xd8, 0xff, 0xe1], 'Exif'), 'image/jpeg'],
    ['a WebP', head('RIFF', [0x24, 0x00, 0x00, 0x00], 'WEBP'), 'image/webp'],
    ['an iPhone HEIC', head([0, 0, 0, 0x18], 'ftyp', 'heic'), 'image/heic'],
    ['a HEIC in the mif1 brand', head([0, 0, 0, 0x18], 'ftyp', 'mif1'), 'image/heic'],
  ])('%s', (_name, buffer, expected) => {
    expect(sniffMime(buffer)).toBe(expected);
  });
});

describe('sniffMime — refuses', () => {
  it('HTML dressed up as a report', () => {
    // The one that matters. A signed PUT issued for `scan.pdf` used to store this,
    // then rendered by the in-call viewer, is stored XSS against a doctor's session.
    expect(sniffMime(head('<!DOCTYPE html><script>'))).toBeNull();
  });

  it('an SVG, which is a document that can run scripts', () => {
    expect(sniffMime(head('<svg xmlns="http://www.w3.org/2000/svg">'))).toBeNull();
  });

  it('a Windows executable', () => {
    expect(sniffMime(head('MZ', [0x90, 0x00]))).toBeNull();
  });

  it('a ZIP, which is also what a .docx is', () => {
    expect(sniffMime(head([0x50, 0x4b, 0x03, 0x04]))).toBeNull();
  });

  it('a text file that merely starts with the letters PDF', () => {
    // "%PDF" without the hyphen is not a PDF header, and a prose document could
    // easily begin with those four characters.
    expect(sniffMime(head('%PDF is a file format'))).toBeNull();
  });

  it('a WAV, which is a RIFF container like WebP', () => {
    // Checking only "RIFF" would let this through — the format is decided by the
    // four bytes at offset 8, not by the container.
    expect(sniffMime(head('RIFF', [0x24, 0x00, 0x00, 0x00], 'WAVE'))).toBeNull();
  });

  it('an MP4, which has the same ftyp box as a HEIC', () => {
    // Same container, different brand. Without the brand check a patient could
    // attach a video to a consultation as a "photo".
    expect(sniffMime(head([0, 0, 0, 0x18], 'ftyp', 'isom'))).toBeNull();
  });

  it('an empty file', () => {
    expect(sniffMime(Buffer.alloc(0))).toBeNull();
  });

  it('a file too short to carry any signature', () => {
    expect(sniffMime(Buffer.from([0xff, 0xd8]))).toBeNull();
  });
});
