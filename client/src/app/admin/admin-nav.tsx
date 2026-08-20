'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function AdminNav({
  groups,
}: {
  groups: { label: string; links: { href: string; label: string; testId: string }[] }[];
}): React.ReactElement {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Admin sections"
      className="dg-scrollbar-hidden border-t border-dg-border-subtle bg-dg-surface-raised"
    >
      <div className="dg-shell flex items-stretch gap-5 overflow-x-auto py-2">
        {groups.map((group) => (
          <div
            key={group.label}
            className="flex shrink-0 items-center gap-2 border-e border-dg-border-subtle pe-5 last:border-e-0 last:pe-0"
          >
            <span className="hidden text-[10px] font-semibold uppercase tracking-[0.14em] text-dg-text-muted sm:inline">
              {group.label}
            </span>
            <div className="flex items-center gap-1">
              {group.links.map((link) => {
                const active =
                  pathname === link.href || pathname.startsWith(`${link.href}/`);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    data-testid={link.testId}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-full px-3 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dg-border-focus ${
                      active
                        ? 'bg-dg-saffron-600 font-medium text-white'
                        : 'text-dg-text-muted hover:bg-dg-clay-50 hover:text-dg-ink-900'
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </nav>
  );
}
