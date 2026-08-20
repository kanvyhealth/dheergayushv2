import * as React from 'react';

import { cn, focusRing, touchTarget } from '../utils/cn';
import { Spinner } from './spinner';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dangerGhost';
export type ButtonSize = 'sm' | 'md' | 'lg';

/**
 * Variant colours come from the semantic tokens, not the palette, so a re-skin is one
 * edit in `tokens.json` — which is exactly what the Ayurvedic redesign was: the primary
 * fill went from saffron to the deep forest green and not a line here changed.
 *
 * The primary button is now that green with **ivory** text, at 9.7:1. Saffron keeps its
 * hex for the logo and the theme-color meta tag but is no longer an action colour.
 * Every pairing here is asserted against the WCAG AA floor in
 * `packages/tokens/src/tokens.spec.ts`.
 */
const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-dg-primary text-dg-text-on-primary border border-dg-primary-border ' +
    'hover:bg-dg-primary-hover active:bg-dg-primary-active',
  secondary:
    'bg-dg-secondary text-dg-text-on-secondary border border-dg-secondary ' +
    'hover:bg-dg-secondary-hover active:bg-dg-secondary-active',
  ghost:
    'bg-transparent text-dg-text border border-dg-border ' +
    'hover:bg-dg-surface-sunken active:bg-dg-surface-sunken',
  danger:
    'bg-dg-danger text-dg-text-on-secondary border border-dg-danger ' +
    'hover:bg-dg-danger-hover active:bg-dg-danger-hover',
  /*
    A destructive action that is not the point of the screen.

    `danger` is right when destroying the thing is what the user came to do. It is
    wrong when the destructive action sits in every row of a table an operator works
    all day — three solid red buttons down a page shout over the control that is
    actually being used, and after a week nobody sees any of them.

    A variant rather than `<Button variant="ghost" className="text-dg-danger">`,
    because `cn` is a plain join with no Tailwind merge: both text colours would land
    in the class list and whichever the stylesheet emits later would win. That is a
    silent, order-dependent bug, and it is why the kit owns its colour pairings.
  */
  dangerGhost:
    'bg-transparent text-dg-danger border border-dg-border ' +
    'hover:bg-dg-danger-subtle active:bg-dg-danger-subtle',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'px-3 text-sm',
  md: 'px-4 text-base',
  lg: 'px-6 text-lg',
};

/**
 * The button's visual recipe, for elements that must not be a `<button>`.
 *
 * A link that navigates is an `<a>`, and nesting an `<a>` inside a `<button>` is
 * invalid HTML and an axe violation — so a call-to-action link uses this instead of
 * wrapping `<Button>` around a `<Link>`.
 */
export function buttonClasses(
  options: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {},
): string {
  const { variant = 'primary', size = 'md', className } = options;

  return cn(
    'inline-flex items-center justify-center gap-2 rounded-md font-medium',
    'transition-[colors,transform,box-shadow] duration-[--dg-duration-fast]',
    // A lift and a soft shadow, not a coloured bloom. The saffron halo this used to
    // throw was tuned to glow on a near-black page; on ivory the same effect reads as
    // a smudge, and it fought the green fill it was sitting under.
    'hover:-translate-y-px hover:shadow-[0_10px_24px_-12px_rgb(34_69_47_/_45%)]',
    'active:translate-y-0',
    'disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:shadow-none',
    touchTarget,
    focusRing,
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /**
   * Shows a spinner and blocks interaction. Prefer this to disabling the button and
   * rendering your own indicator — a disabled button is removed from the tab order,
   * so a keyboard user loses their place while a request is in flight.
   */
  loading?: boolean;
  /** Announced while `loading`. Defaults to the button's own label being enough. */
  loadingLabel?: string;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    loadingLabel,
    className,
    children,
    disabled,
    type = 'button',
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      // Defaulting to "button": an unset type inside a form is "submit", which is how
      // a "Cancel" button ends up submitting a consultation booking.
      type={type}
      disabled={disabled}
      aria-busy={loading || undefined}
      className={buttonClasses({ variant, size, className })}
      {...rest}
    >
      {loading ? <Spinner size="sm" label={loadingLabel ?? 'Working'} /> : null}
      {children}
    </button>
  );
});
