import {
  Cormorant_Garamond,
  Noto_Sans_Malayalam,
  Noto_Serif_Devanagari,
  Poppins,
} from 'next/font/google';

/**
 * Type, self-hosted by `next/font` — the files are fetched at build time and served
 * from our own origin, so there is no request to fonts.gstatic.com at runtime. That
 * matters twice over here: it removes a third-party round trip on Indian mobile
 * networks, and it keeps patient page views from being reported to Google, which is
 * the kind of detail the DPDP Act cares about.
 *
 * Each exposes a CSS variable rather than a class, so `tailwind.config.ts` and
 * `globals.css` reference it and nothing hardcodes a family name.
 */

/**
 * One family for everything — display and UI chrome alike.
 *
 * Poppins replaced Fraunces + Inter. Two families meant two font loads on the slowest
 * networks this platform serves, and the optical-size axis Fraunces was chosen for does
 * not do visible work at the sizes this interface actually renders. A single geometric
 * sans also carries the flat, wide-tracking display treatment the redesign is built on.
 *
 * **Five weights, not nine.** Every weight is a separate file, and fonts were already
 * the largest thing on the wire before this change (see the note below). 300 through
 * 700 covers ambient body text up to a hero headline; the extremes were never used.
 */
/**
 * The display face — every heading in the product, not the landing alone.
 *
 * The Ayurvedic redesign put an editorial serif on the headings and left Poppins to do
 * the UI chrome it is good at. `font-display` in `tailwind.config.ts` points here, so a
 * heading in an admin table and a hero headline are the same voice at different sizes.
 *
 * **Preloaded, unlike before.** It was `preload: false` when it appeared on one route;
 * a face that renders above the fold on every screen cannot be, or the first paint of
 * every heading is Poppins and then visibly reflows into Cormorant. Three weights is
 * what pays for that: 400 for large display, 500 for section headings, 600 where a
 * heading has to hold its own against body copy at the same size.
 */
export const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-cormorant',
  weight: ['400', '500', '600'],
  preload: true,
});

/** UI chrome — three weights cover body, labels and buttons. */
export const poppins = Poppins({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-poppins',
  weight: ['400', '500', '600'],
});

/**
 * The two script faces. Wired now although v1 is English-only — doing it later would
 * mean revisiting every screen rather than only the message files.
 *
 * **`preload: false`, and that is the whole point of this note.**
 *
 * Every face attached to `<html>` is preloaded by default, so these two were being
 * downloaded by every patient on every page for text that does not exist yet — about
 * 100 kB, on Indian mobile networks, for nothing. Lighthouse found it in phase 10:
 * fonts were the largest thing on the wire, bigger than all the JavaScript combined,
 * and the two slowest pages sat at 87 on a throttled connection.
 *
 * Without preload the `@font-face` rule is still emitted and the family is still in
 * scope; the browser simply fetches the file the first time a glyph needs it. An
 * English page never does. The day a Malayalam string renders, it loads — which is the
 * behaviour the original wiring was reaching for.
 */
export const notoSerifDevanagari = Noto_Serif_Devanagari({
  subsets: ['devanagari'],
  display: 'swap',
  variable: '--font-noto-devanagari',
  weight: ['400', '600'],
  preload: false,
});

export const notoSansMalayalam = Noto_Sans_Malayalam({
  subsets: ['malayalam'],
  display: 'swap',
  variable: '--font-noto-malayalam',
  weight: ['400', '600'],
  preload: false,
});

/** Applied to `<html>` so every variable is in scope for the whole document. */
export const fontVariables = [
  cormorant.variable,
  poppins.variable,
  notoSerifDevanagari.variable,
  notoSansMalayalam.variable,
].join(' ');
