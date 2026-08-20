import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import type { CurrentUser } from '@dheergayush/client-ts';

import { BrandLogo } from '@/components/brand-logo';
import { ApiError, userApi } from '@/lib/session';
import { SignOutButton } from '../(app)/sign-out-button';
import { AdminNav } from './admin-nav';

/**
 * Never indexed, and not only because `robots.txt` says so.
 *
 * A crawler that ignores robots would still get a 401 from every API call behind these
 * pages, but an indexed `/admin` URL is an invitation, and `noindex` is the header a
 * well-behaved crawler actually honours.
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * The admin shell.
 *
 * **A non-admin gets 404, not 403.** Everywhere else in this app an authorization
 * failure is a 403 with a stable code, because the caller is entitled to know the
 * resource exists. Here the opposite is true: a patient who pokes at `/admin` should
 * learn nothing about what is behind it, and "no such page" is the answer that tells
 * them nothing.
 *
 * This is a convenience, not the control. Every route under `/admin` on the API carries
 * `@Roles('admin')`, and the phase-10 spec asserts a non-admin is refused by the API on
 * every one of them. Hiding the UI and enforcing the rule are separate mechanisms, and
 * only one of them matters.
 */
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}): Promise<React.ReactElement> {
  const current = await loadCurrentUser();
  if (!current) redirect('/login');
  if (current.user.role !== 'admin') notFound();

  const pendingCount = await loadPendingRegistrationCount();

  /**
   * Grouped, because there are now fourteen destinations and a flat row of fourteen
   * links is a wall. The groups are the jobs somebody actually sits down to do:
   * run the clinic, manage practitioners, run the shop, manage the public site, and
   * look at the record.
   */
  const groups: { label: string; links: { href: string; label: string; testId: string }[] }[] = [
    {
      label: 'Clinic',
      links: [
        { href: '/admin/consultations', label: 'Consultations', testId: 'nav-admin-consultations' },
        { href: '/admin/reviews', label: 'Reviews', testId: 'nav-admin-reviews' },
      ],
    },
    {
      label: 'Practitioners',
      links: [
        { href: '/admin/doctors', label: 'Doctors', testId: 'nav-admin-doctors' },
        { href: '/admin/profile-changes', label: 'Changes', testId: 'nav-admin-changes' },
        { href: '/admin/payouts', label: 'Payouts', testId: 'nav-admin-payouts' },
      ],
    },
    {
      label: 'Pharmacy',
      links: [
        { href: '/admin/orders', label: 'Orders', testId: 'nav-admin-orders' },
        { href: '/admin/products', label: 'Inventory', testId: 'nav-admin-products' },
      ],
    },
    {
      label: 'Network & site',
      links: [
        { href: '/admin/franchises', label: 'Franchises', testId: 'nav-admin-franchises' },
        { href: '/admin/banners', label: 'Banners', testId: 'nav-admin-banners' },
        { href: '/admin/landing', label: 'Landing page', testId: 'nav-admin-landing' },
      ],
    },
    {
      label: 'Records',
      links: [
        { href: '/admin/analytics', label: 'Analytics', testId: 'nav-admin-analytics' },
        { href: '/admin/audit', label: 'Audit log', testId: 'nav-admin-audit' },
        { href: '/admin/privacy', label: 'Erasure', testId: 'nav-admin-privacy' },
        { href: '/admin/settings', label: 'Settings', testId: 'nav-admin-settings' },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-dg-surface-sunken">
      <header className="sticky top-0 z-[var(--dg-z-sticky)] border-b border-dg-border-subtle bg-dg-surface-raised/95 backdrop-blur-sm">
        <div className="dg-shell flex items-center gap-4 py-3">
          <BrandLogo href="/admin" size="sm" />
          <span className="rounded-full border border-dg-border-subtle px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-dg-text-muted">
            Admin
          </span>
          <div className="ms-auto flex items-center gap-3">
            <Link
              href="/admin/doctors?status=pending"
              data-testid="nav-admin-pending-doctors"
              className="text-sm font-medium text-dg-text-link underline-offset-4 hover:underline"
            >
              {pendingCount > 0 ? `To verify (${pendingCount})` : 'To verify'}
            </Link>
            <SignOutButton />
          </div>
        </div>

        <AdminNav groups={groups} />
      </header>

      {children}
    </div>
  );
}

async function loadPendingRegistrationCount(): Promise<number> {
  const api = await userApi();
  if (!api) return 0;

  try {
    const notes = await api.listMyNotifications(
      { limit: 20 },
      { init: { cache: 'no-store' } },
    );
    return notes.data.filter(
      (note) => note.type === 'doctor_registration_pending' && !note.readAt,
    ).length;
  } catch {
    return 0;
  }
}

async function loadCurrentUser(): Promise<CurrentUser | null> {
  const api = await userApi();
  if (!api) return null;

  try {
    return await api.getCurrentUser({ init: { cache: 'no-store' } });
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return null;
    throw error;
  }
}
