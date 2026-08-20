'use client';

import * as React from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

/**
 * Interaction feedback for navigation — not page-load decoration.
 *
 * A thin bar at the top starts when the user clicks an in-app link or submits a form
 * that will navigate, and completes when the route settles. Page content itself renders
 * immediately with no fade-in or skeleton.
 */
export function NavigationFeedback(): React.ReactElement {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;

  const [visible, setVisible] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const pendingNav = React.useRef(false);
  const tickRef = React.useRef<number | null>(null);

  const start = React.useCallback(() => {
    pendingNav.current = true;
    setVisible(true);
    setProgress(12);
  }, []);

  const finish = React.useCallback(() => {
    pendingNav.current = false;
    setProgress(100);
    window.setTimeout(() => {
      setVisible(false);
      setProgress(0);
    }, 220);
  }, []);

  React.useEffect(() => {
    function onClick(event: MouseEvent): void {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const target = event.target;
      if (!(target instanceof Element)) return;

      const anchor = target.closest('a[href]') as HTMLAnchorElement | null;
      if (anchor) {
        const href = anchor.getAttribute('href');
        if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:'))
          return;
        if (anchor.target === '_blank' || anchor.hasAttribute('download')) return;

        try {
          const next = new URL(href, window.location.origin);
          if (next.origin !== window.location.origin) return;
          if (
            next.pathname === window.location.pathname &&
            next.search === window.location.search &&
            href.includes('#')
          ) {
            return;
          }
        } catch {
          return;
        }

        start();
        return;
      }

      const submitControl = target.closest('button[type="submit"], input[type="submit"]');
      if (submitControl) {
        const form = submitControl.closest('form');
        if (form && !form.hasAttribute('data-no-nav-feedback')) start();
      }
    }

    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [start]);

  React.useEffect(() => {
    if (!visible) return undefined;

    tickRef.current = window.setInterval(() => {
      setProgress((value) => (value >= 92 ? value : value + Math.random() * 10));
    }, 180);

    return () => {
      if (tickRef.current !== null) window.clearInterval(tickRef.current);
    };
  }, [visible]);

  React.useEffect(() => {
    if (!pendingNav.current) return;
    finish();
  }, [routeKey, finish]);

  React.useEffect(() => {
    if (!visible) return undefined;
    const safety = window.setTimeout(() => finish(), 8_000);
    return () => window.clearTimeout(safety);
  }, [visible, finish]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[calc(var(--dg-z-toast)+1)] h-[3px] overflow-hidden"
    >
      <div
        className="h-full origin-left bg-dg-accent shadow-[0_0_12px_rgb(242_103_39_/_55%)] transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none"
        style={{
          transform: `scaleX(${visible ? progress / 100 : 0})`,
          opacity: visible ? 1 : 0,
        }}
      />
    </div>
  );
}
