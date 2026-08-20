'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function AppNavLink({
  href,
  label,
  testId,
  match = 'exact',
}: {
  href: string;
  label: string;
  testId: string;
  /** `prefix` marks active when the pathname starts with href. */
  match?: 'exact' | 'prefix';
}): React.ReactElement {
  const pathname = usePathname();
  const active =
    match === 'exact'
      ? pathname === href
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      data-testid={testId}
      aria-current={active ? 'page' : undefined}
      className="landing-nav-link rounded-sm px-1 py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dg-border-focus"
    >
      {label}
    </Link>
  );
}
