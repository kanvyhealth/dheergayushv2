'use client';

import * as React from 'react';
import { motion, useReducedMotion, type HTMLMotionProps, type Transition } from 'framer-motion';

/**
 * Motion primitives.
 *
 * **Page-load animations are off.** Reveal and Stagger render their children immediately
 * so content never starts invisible. Interaction feedback — the top navigation bar, button
 * spinners, and CSS press states — lives elsewhere.
 *
 * `Interactive` is kept for optional hover lift on cards when explicitly used.
 */

/** The house transition. Reserved for explicit interaction animations. */
const EASE: Transition = {
  duration: 0.55,
  ease: [0.16, 1, 0.3, 1],
};

export const SPRING: Transition = {
  type: 'spring',
  stiffness: 380,
  damping: 30,
  mass: 0.7,
};

type MotionTag = 'div' | 'section' | 'li' | 'ul' | 'ol' | 'article' | 'header' | 'footer' | 'nav';

export type RevealDirection = 'up' | 'down' | 'left' | 'right' | 'none';

export interface RevealProps extends React.HTMLAttributes<HTMLElement> {
  from?: RevealDirection;
  delay?: number;
  as?: MotionTag;
}

/** Passthrough wrapper — no scroll-in animation on load. */
export function Reveal({
  as = 'div',
  children,
  className,
  from: _from,
  delay: _delay,
  ...rest
}: RevealProps): React.ReactElement {
  return React.createElement(as, { className, ...rest }, children);
}

export function Stagger({
  children,
  as = 'div',
  className,
  step: _step,
  ...rest
}: React.HTMLAttributes<HTMLElement> & { step?: number; as?: MotionTag }): React.ReactElement {
  return React.createElement(as, { className, ...rest }, children);
}

export function StaggerItem({
  children,
  as = 'div',
  className,
  ...rest
}: React.HTMLAttributes<HTMLElement> & { as?: MotionTag }): React.ReactElement {
  return React.createElement(as, { className, ...rest }, children);
}

export function Interactive({
  children,
  lift = 1.015,
  className,
  ...rest
}: Omit<HTMLMotionProps<'div'>, 'whileHover' | 'whileTap'> & {
  lift?: number;
}): React.ReactElement {
  const reduced = useReducedMotion();

  return (
    <motion.div
      whileHover={reduced ? undefined : { scale: lift, y: -2 }}
      whileTap={reduced ? undefined : { scale: 0.985 }}
      transition={SPRING}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

export { motion, useReducedMotion, EASE };
