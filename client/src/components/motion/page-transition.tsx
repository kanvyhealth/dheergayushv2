'use client';

import * as React from 'react';
import { usePathname } from 'next/navigation';
import { MotionConfig, motion, useReducedMotion } from 'framer-motion';

/**
 * Fades each route in, and sets the reduced-motion policy for the whole tree.
 *
 * **No `AnimatePresence`, deliberately, and this was a bug before it was a decision.**
 *
 * The first version wrapped the children in `AnimatePresence` so the outgoing page could
 * fade out. That keeps both pages mounted at once, which on this app means two `<main>`
 * landmarks, two `id="main"` targets for the skip link, and two of every `data-testid` —
 * the e2e suite caught it as a strict-mode violation on three separate flows, and a
 * screen reader would have hit the same duplication with no error message.
 *
 * `mode="wait"` fixes the duplication by holding the new page off screen until the old
 * one has left, at the cost of doubling perceived navigation latency. On a platform
 * where somebody may be tapping through to join a consultation they have paid for, that
 * is the wrong trade.
 *
 * So only the arriving page animates. Next unmounts the old route immediately, the
 * `key` remounts this element, and its `initial → animate` runs — a cross-fade in, with
 * nothing overlapping and no latency added.
 *
 * **The key is the pathname, not the search string.** Filtering the doctor list is a
 * search-param change; re-mounting and re-fading the whole page on every filter click
 * would throw away scroll position and make the facets feel broken.
 *
 * `MotionConfig reducedMotion="user"` is the other half of the accessibility contract:
 * the stylesheet neutralises CSS animation, and this makes every Framer Motion component
 * in the tree respect the same preference without each one checking for itself.
 */
export function PageTransition({ children }: { children: React.ReactNode }): React.ReactElement {
  const pathname = usePathname();
  const reduced = useReducedMotion();

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        key={pathname}
        initial={reduced ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      >
        {children}
      </motion.div>
    </MotionConfig>
  );
}
