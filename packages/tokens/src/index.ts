/**
 * @dheergayush/tokens — the single source for colour, spacing and type.
 *
 * `tokens.json` is hand-authored. Everything under `src/generated/` and `generated/`
 * is produced by `pnpm generate:tokens`:
 *
 *   generated/tokens.css     CSS custom properties, imported by client
 *   generated/tokens.dart    ThemeData extension, consumed by the Flutter app
 *   generated/tokens.json    resolved set, for tooling
 *   src/generated/tokens.ts  this module's data, plus the Tailwind colour map
 *
 * No raw hex in a component (CLAUDE.md conventions). In React that means a Tailwind
 * class such as `bg-dg-primary`, which resolves to `var(--dg-primary)`; in Flutter it
 * means `Theme.of(context).extension<DheergayushColors>()`.
 */

export {
  motion,
  palette,
  radius,
  scales,
  semantic,
  semanticDark,
  shadow,
  shadowDark,
  spacing,
  tailwindColors,
  typography,
  zIndex,
} from './generated/tokens';

import { palette, scales, semantic, spacing, typography } from './generated/tokens';

/** A base palette colour name — `saffron`, `tulsi`, `ink`. */
export type PaletteToken = keyof typeof palette;

/** A semantic token name — `primary`, `text-muted`, `border-focus`. */
export type SemanticToken = keyof typeof semantic;

/** A scale stop. Every palette colour has all ten. */
export type ScaleStop = keyof (typeof scales)['saffron'];

/**
 * The minimum interactive target, in pixels. Non-negotiable accessibility floor
 * (spec Section 7) — exported so a component can assert it rather than hardcode 44.
 */
export const TOUCH_TARGET_PX = spacing.touch;

/**
 * The display face is never set below this size (spec Section 7). Fraunces at 16px
 * loses the optical-size character that is the reason for choosing it.
 */
export const DISPLAY_MIN_PX = typography.displayMinimumPx;
