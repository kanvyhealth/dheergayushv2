/**
 * Colour maths for the token generator: sRGB <-> OKLab, scale generation, and WCAG
 * contrast.
 *
 * Scales are built in OKLab rather than HSL because HSL lightness is not perceptual —
 * an HSL ramp through saffron goes muddy in the mid tones and the "same" lightness
 * step looks much darker on tulsi than on clay. OKLab steps look even to the eye,
 * which is what a design system needs if a 700 is to mean the same thing everywhere.
 */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface OkLch {
  l: number;
  c: number;
  h: number;
}

export function parseHex(hex: string): Rgb {
  const value = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(value)) {
    throw new Error(`Not a 6-digit hex colour: ${hex}`);
  }
  return {
    r: parseInt(value.slice(0, 2), 16) / 255,
    g: parseInt(value.slice(2, 4), 16) / 255,
    b: parseInt(value.slice(4, 6), 16) / 255,
  };
}

export function toHex({ r, g, b }: Rgb): string {
  const channel = (value: number): string =>
    Math.round(Math.min(1, Math.max(0, value)) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

function toLinear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function fromLinear(channel: number): number {
  return channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055;
}

export function rgbToOkLch(rgb: Rgb): OkLch {
  const r = toLinear(rgb.r);
  const g = toLinear(rgb.g);
  const b = toLinear(rgb.b);

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  const okL = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const okA = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const okB = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;

  return {
    l: okL,
    c: Math.hypot(okA, okB),
    h: (Math.atan2(okB, okA) * 180) / Math.PI,
  };
}

export function okLchToRgb({ l, c, h }: OkLch): Rgb {
  const radians = (h * Math.PI) / 180;
  const okA = c * Math.cos(radians);
  const okB = c * Math.sin(radians);

  const lCube = (l + 0.3963377774 * okA + 0.2158037573 * okB) ** 3;
  const mCube = (l - 0.1055613458 * okA - 0.0638541728 * okB) ** 3;
  const sCube = (l - 0.0894841775 * okA - 1.291485548 * okB) ** 3;

  return {
    r: fromLinear(4.0767416621 * lCube - 3.3077115913 * mCube + 0.2309699292 * sCube),
    g: fromLinear(-1.2684380046 * lCube + 2.6097574011 * mCube - 0.3413193965 * sCube),
    b: fromLinear(-0.0041960863 * lCube - 0.7034186147 * mCube + 1.707614701 * sCube),
  };
}

/**
 * Target OKLab lightness per stop. Evenly spaced to the eye, tightening at the dark
 * end where the same numeric step reads as a bigger jump.
 */
export const SCALE_STOPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const;

const TARGET_LIGHTNESS: Record<number, number> = {
  50: 0.972,
  100: 0.938,
  200: 0.878,
  300: 0.804,
  400: 0.726,
  500: 0.648,
  600: 0.566,
  700: 0.474,
  800: 0.372,
  900: 0.256,
};

/**
 * Chroma falls off at both ends of a ramp. A 50 that keeps full chroma reads as a
 * wash of colour rather than a tint, and a 900 that does looks fluorescent.
 */
const CHROMA_FACTOR: Record<number, number> = {
  50: 0.24,
  100: 0.38,
  200: 0.58,
  300: 0.78,
  400: 0.93,
  500: 1,
  600: 1,
  700: 0.94,
  800: 0.84,
  900: 0.7,
};

/**
 * Builds a 50–900 ramp from one hex.
 *
 * The stop whose target lightness is closest to the source colour is replaced by the
 * source colour *exactly*. The brand saffron is fixed by the existing logo and the
 * `theme-color` meta tag (spec Section 7) — it has to survive the round trip
 * unchanged, not come back as the nearest thing OKLab happened to produce.
 */
export function buildScale(hex: string): Record<number, string> {
  const base = rgbToOkLch(parseHex(hex));

  const anchor = [...SCALE_STOPS].sort(
    (a, b) =>
      Math.abs((TARGET_LIGHTNESS[a] as number) - base.l) -
      Math.abs((TARGET_LIGHTNESS[b] as number) - base.l),
  )[0] as number;

  const anchorChroma = CHROMA_FACTOR[anchor] as number;
  const scale: Record<number, string> = {};

  for (const stop of SCALE_STOPS) {
    if (stop === anchor) {
      scale[stop] = hex.toLowerCase();
      continue;
    }

    scale[stop] = toHex(
      okLchToRgb({
        l: TARGET_LIGHTNESS[stop] as number,
        // Normalised against the anchor so the ramp passes through the source
        // colour's chroma rather than through an arbitrary absolute.
        c: (base.c * (CHROMA_FACTOR[stop] as number)) / anchorChroma,
        h: base.h,
      }),
    );
  }

  return scale;
}

export function anchorStop(hex: string): number {
  const base = rgbToOkLch(parseHex(hex));
  return [...SCALE_STOPS].sort(
    (a, b) =>
      Math.abs((TARGET_LIGHTNESS[a] as number) - base.l) -
      Math.abs((TARGET_LIGHTNESS[b] as number) - base.l),
  )[0] as number;
}

/** WCAG 2.1 relative luminance. */
export function relativeLuminance(hex: string): number {
  const { r, g, b } = parseHex(hex);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * WCAG 2.1 contrast ratio, 1..21. AA needs 4.5 for body text and 3 for large text
 * and non-text UI. The accessibility floor is non-negotiable (spec Section 7), so
 * these numbers are asserted in a test rather than eyeballed.
 */
export function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}
