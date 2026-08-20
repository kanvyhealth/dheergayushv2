'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ChevronDown, LogOut, ShoppingCart, UserRound } from 'lucide-react';

import { signOutAction } from '@/app/(auth)/login/actions';

export function DoctorUserMenu({
  name,
  specialty,
  showBasket = false,
  testId = 'nav-user-menu',
}: {
  name: string;
  specialty: string | null;
  /** Patients reach the basket from here instead of the centre nav. */
  showBasket?: boolean;
  testId?: string;
}): React.ReactElement {
  const t = useTranslations('nav');
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  const menuRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!open) return;

    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false);
    };
    const onClick = (event: MouseEvent): void => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    };

    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  function signOut(): void {
    startTransition(async () => {
      await signOutAction();
      router.refresh();
    });
  }

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        data-testid={testId}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 items-center gap-2 rounded-full border border-dg-border-subtle bg-dg-surface-sunken py-1 pl-1 pr-2.5 transition-colors hover:border-dg-saffron-300 sm:pr-3"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-dg-saffron-600 text-xs font-semibold text-white">
          {initials(name)}
        </span>
        <span className="hidden min-w-0 text-left sm:block">
          <span className="block max-w-[9rem] truncate text-sm font-medium text-dg-ink-900">
            {name}
          </span>
          {specialty ? (
            <span className="block max-w-[9rem] truncate text-xs text-dg-text-muted">
              {specialty}
            </span>
          ) : null}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-dg-text-muted transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
          strokeWidth={1.5}
        />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label={t('accountMenu')}
          className="absolute end-0 z-30 mt-2 w-52 overflow-hidden rounded-xl border border-dg-border-subtle bg-dg-surface-raised py-1 shadow-lg"
        >
          {showBasket ? (
            <Link
              href="/cart"
              role="menuitem"
              data-testid="nav-cart"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 px-4 py-2.5 text-sm text-dg-text hover:bg-dg-surface-sunken"
            >
              <ShoppingCart
                className="h-4 w-4 text-dg-saffron-600"
                aria-hidden="true"
                strokeWidth={1.5}
              />
              {t('cart')}
            </Link>
          ) : null}
          <Link
            href="/profile"
            role="menuitem"
            data-testid="nav-profile"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 px-4 py-2.5 text-sm text-dg-text hover:bg-dg-surface-sunken"
          >
            <UserRound className="h-4 w-4 text-dg-saffron-600" aria-hidden="true" strokeWidth={1.5} />
            {t('profile')}
          </Link>
          <button
            type="button"
            role="menuitem"
            data-testid="sign-out"
            disabled={pending}
            onClick={signOut}
            className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-dg-text hover:bg-dg-surface-sunken disabled:opacity-60"
          >
            <LogOut className="h-4 w-4 text-dg-saffron-600" aria-hidden="true" strokeWidth={1.5} />
            {t('signOut')}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 1).toUpperCase();
  return `${parts[0]!.slice(0, 1)}${parts[parts.length - 1]!.slice(0, 1)}`.toUpperCase();
}
