import * as React from 'react';

import { cn } from '../utils/cn';

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'brand';

/**
 * Ink text on a tinted background rather than white on a saturated one. Every pairing
 * clears 4.5:1 and is asserted in `packages/tokens/src/tokens.spec.ts`.
 *
 * Colour is never the *only* signal — a badge always has a text label, because a
 * consultation status conveyed by hue alone is unreadable to a colour-blind Vaidya,
 * and "ringing" versus "refunded" is not a distinction to leave to hue.
 */
const TONES: Record<BadgeTone, string> = {
  neutral: 'bg-dg-surface-sunken text-dg-text border-dg-border-strong',
  success: 'bg-dg-secondary-subtle text-dg-text border-dg-secondary',
  warning: 'bg-dg-warning-subtle text-dg-text border-dg-warning',
  danger: 'bg-dg-danger-subtle text-dg-text border-dg-danger',
  brand: 'bg-dg-primary-subtle text-dg-text border-dg-primary-border',
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

export function Badge({
  tone = 'neutral',
  className,
  children,
  ...rest
}: BadgeProps): React.ReactElement {
  return (
    <span
      className={cn(
        // A full 1px border, not a thick left accent: on a pill the left border
        // follows the radius and renders as a crescent, which reads as a glitch.
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1',
        'text-sm font-medium',
        TONES[tone],
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  );
}
