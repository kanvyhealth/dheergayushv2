import * as React from 'react';

import { cn } from '../utils/cn';
import { VisuallyHidden } from './visually-hidden';

const SIZES = {
  sm: 'h-4 w-4 border-2',
  md: 'h-6 w-6 border-2',
  lg: 'h-9 w-9 border-[3px]',
} as const;

export interface SpinnerProps {
  size?: keyof typeof SIZES;
  /**
   * Announced to screen readers. Required rather than optional: a spinner with no
   * accessible name tells a non-sighted user nothing is happening at all.
   */
  label: string;
  className?: string;
}

/**
 * The animation is a CSS `animate-spin`; `prefers-reduced-motion` collapses it to a
 * near-zero duration globally in the base stylesheet, leaving a static ring. That is
 * intentional — the `role="status"` text is what actually conveys the state.
 */
export function Spinner({ size = 'md', label, className }: SpinnerProps): React.ReactElement {
  return (
    <span role="status" className={cn('inline-flex items-center', className)}>
      <span
        aria-hidden="true"
        className={cn(
          'inline-block animate-spin rounded-full',
          'border-current border-t-transparent opacity-80',
          SIZES[size],
        )}
      />
      <VisuallyHidden>{label}</VisuallyHidden>
    </span>
  );
}
