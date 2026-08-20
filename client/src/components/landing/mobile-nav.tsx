'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import * as React from 'react';
import { Menu, X } from 'lucide-react';

export interface MobileNavLink {
  href: string;
  label: string;
  testId?: string;
}

/**
 * The public navigation below `md`.
 *
 * This replaced a second row of links pinned under the header, which worked but cost a
 * permanent 44px band on the smallest screens the platform serves — on a 390px phone
 * that band and the announcement bar together were most of what sat above the hero.
 *
 * Three things the obvious version of this gets wrong, handled here:
 *
 * - **Escape closes it.** A panel that only closes via its own button traps anyone who
 *   opened it by accident.
 * - **The page behind does not scroll.** Without the overflow lock, the ivory page
 *   scrolls under the open panel on iOS and the panel appears to drift.
 * - **Navigating closes it.** App Router transitions do not unmount this component, so
 *   without watching the pathname the panel stays open over the page it just opened.
 */
export function MobileNav({ links, label }: { links: MobileNavLink[]; label: string }): React.ReactElement {
  const [open, setOpen] = React.useState(false);
  const pathname = usePathname();
  const panelRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    setOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (!open) return undefined;

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false);
    };

    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);

    // Move focus into the panel so the first Tab lands on a link inside it rather than
    // continuing through the header behind.
    panelRef.current?.focus();

    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className="md:hidden">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="public-mobile-nav"
        aria-label={label}
        data-testid="nav-public-menu"
        className="inline-flex h-11 w-11 items-center justify-center text-dg-ink-900 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dg-border-focus"
      >
        {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
      </button>

      {open ? (
        <div
          id="public-mobile-nav"
          ref={panelRef}
          tabIndex={-1}
          /*
            Absolute against the sticky `<header>`, not fixed against the viewport: the
            header is what the panel has to hang from, and `top-full` tracks it without
            anyone having to keep a hardcoded offset in sync with the announcement bar's
            height.
          */
          className="absolute inset-x-0 top-full max-h-[calc(100vh-100%)] overflow-y-auto border-t border-dg-border-subtle bg-dg-surface shadow-lg outline-none"
        >
          <nav aria-label={label} className="dg-shell flex flex-col py-4">
            {links.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                data-testid={item.testId}
                className="landing-nav-link min-h-touch border-b border-dg-border-subtle py-5 text-sm"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      ) : null}
    </div>
  );
}
