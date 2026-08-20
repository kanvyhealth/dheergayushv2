/**
 * Joins class names, dropping anything falsy.
 *
 * Deliberately not `clsx` — this is the whole of what the kit needs, and a
 * dependency here would end up in both the web bundle and every future package that
 * touches the UI kit.
 */
export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

/**
 * The focus ring every interactive element in the kit wears.
 *
 * `focus-visible`, not `focus`: a mouse click should not leave a ring behind, but a
 * keyboard user must always be able to see where they are. Visible keyboard focus is
 * part of the non-negotiable accessibility floor (spec Section 7), so it lives in one
 * constant rather than being retyped — and forgotten — per component.
 */
export const focusRing =
  'outline-none focus-visible:outline focus-visible:outline-2 ' +
  'focus-visible:outline-offset-2 focus-visible:outline-dg-border-focus';

/**
 * Minimum interactive height. 44px is the floor from spec Section 7; it is applied to
 * every control in the kit, including the small size, which only tightens padding and
 * type rather than shrinking the target.
 */
export const touchTarget = 'min-h-touch';
