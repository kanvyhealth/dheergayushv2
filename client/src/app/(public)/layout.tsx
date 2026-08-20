import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import {
  CreditCard,
  Headphones,
  Leaf,
  Package,
  ShieldCheck,
  Truck,
} from 'lucide-react';

import { BrandLogo } from '@/components/brand-logo';
import { AppShell } from '@/components/app-shell';
import { MobileNav } from '@/components/landing/mobile-nav';
import { SiteFooter } from '@/components/site-footer';
import { accessTokenRole } from '@/lib/session-token';
import { loadCurrentUser, readSession } from '@/lib/session';

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}): Promise<React.ReactElement> {
  const session = await readSession();
  const role = session ? accessTokenRole(session.accessToken) : null;

  /*
    Shared catalogue pages (/doctors, /store, …) stay public for crawlers and guests,
    but a signed-in patient or doctor should keep the app shell they see on /home —
    not the marketing header, announcement band, and footer.
  */
  if (session && (role === 'patient' || role === 'doctor')) {
    const current = await loadCurrentUser();
    if (current) {
      return <AppShell current={current}>{children}</AppShell>;
    }
  }

  return <PublicMarketingLayout session={session}>{children}</PublicMarketingLayout>;
}

async function PublicMarketingLayout({
  children,
  session,
}: {
  children: React.ReactNode;
  session: Awaited<ReturnType<typeof readSession>>;
}): Promise<React.ReactElement> {
  const tNav = await getTranslations('nav');
  const tHome = await getTranslations('home');

  const announcements = [
    { icon: Truck, label: tHome('announcementDelivery') },
    { icon: ShieldCheck, label: tHome('announcementSecure') },
    { icon: Leaf, label: tHome('announcementNatural') },
  ];

  const navLinks = [
    { href: '/', label: tNav('home') },
    { href: '/doctors', label: tNav('findDoctor'), testId: 'nav-public-doctors' },
    { href: '/cmes', label: tNav('cmes'), testId: 'nav-public-cmes' },
    { href: '/elibrary', label: tNav('elibrary'), testId: 'nav-public-elibrary' },
    { href: '/store', label: tNav('store'), testId: 'nav-public-store' },
    { href: '/#how-it-works', label: tNav('howItWorks') },
  ];

  return (
    <div className="landing-theme flex min-h-screen flex-col bg-dg-surface">
      {/*
        The announcement band. Not sticky — it says three things that are true of the
        whole service, and a permanent strip of them above a sticky header is 40px of
        every screen given to copy nobody reads twice.
      */}
      <div className="landing-announcement">
        <div className="dg-shell flex flex-wrap items-center justify-center gap-x-10 gap-y-2 py-2.5">
          {announcements.map((item, index) => (
            <span
              key={item.label}
              /*
                One line on a phone, three on a desktop. Wrapped, these three claims
                took 168px off the top of a 844px viewport — a quarter of the first
                screen spent on copy nobody reads twice — and they pushed the hero
                headline below the fold. The other two are still in the footer and in
                the service row.
              */
              className={`items-center gap-2 ${index === 0 ? 'inline-flex' : 'hidden sm:inline-flex'}`}
            >
              <item.icon className="h-3.5 w-3.5 opacity-80" aria-hidden="true" strokeWidth={1.5} />
              {item.label}
            </span>
          ))}
        </div>
      </div>

      {/* `sticky` is itself a positioned value, so this element is what the mobile
          panel's `absolute … top-full` hangs from — see `MobileNav`. */}
      <header className="landing-header sticky top-0 z-[var(--dg-z-sticky)] border-b border-dg-border-subtle">
        <nav
          aria-label={tNav('primary')}
          className="dg-shell grid grid-cols-[auto_1fr_auto] items-center gap-4 py-4 md:py-5"
        >
          <BrandLogo href="/" size="sm" className="md:hidden" priority />
          <BrandLogo href="/" size="md" className="hidden md:inline-flex" priority />

          <div className="hidden items-center justify-center gap-x-9 md:flex">
            {navLinks.map((item) => (
              <PublicLink key={item.href} href={item.href} label={item.label} testId={item.testId} />
            ))}
          </div>

          <div className="flex items-center justify-end gap-1 md:gap-3">
            {session ? (
              <Link
                href="/profile"
                data-testid="nav-public-account"
                className="landing-outline-btn hidden min-h-touch px-5 md:inline-flex"
              >
                {tNav('profile')}
              </Link>
            ) : (
              <>
                <Link
                  href="/register?as=practitioner"
                  data-testid="nav-public-practitioners"
                  className="hidden text-sm font-medium text-dg-text-muted underline-offset-4 hover:text-dg-ink-900 hover:underline md:inline"
                >
                  {tNav('forPractitioners')}
                </Link>
                <Link
                  href="/login"
                  data-testid="nav-public-signin"
                  className="landing-outline-btn hidden min-h-touch px-5 md:inline-flex"
                >
                  {tNav('signIn')}
                </Link>
              </>
            )}

            <MobileNav
              label={tNav('primary')}
              links={[
                ...navLinks,
                ...(session
                  ? [{ href: '/profile', label: tNav('profile'), testId: 'nav-public-account-sm' }]
                  : [
                      { href: '/register?as=practitioner', label: tNav('forPractitioners'), testId: 'nav-public-practitioners-sm' },
                      { href: '/login', label: tNav('signIn'), testId: 'nav-public-signin-sm' },
                    ]),
              ]}
            />
          </div>
        </nav>
      </header>

      <div className="flex-1">{children}</div>

      {/* The service row. Ivory between two dark bands, which is what keeps the closing
          section and the footer from reading as one continuous green block. */}
      <div className="landing-service-bar bg-dg-surface py-12">
        <div className="dg-shell grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <ServiceItem icon={Truck} label={tHome('serviceDelivery')} />
          <ServiceItem icon={CreditCard} label={tHome('servicePayment')} />
          <ServiceItem icon={Package} label={tHome('serviceRecords')} />
          <ServiceItem icon={Headphones} label={tHome('serviceSupport')} />
        </div>
      </div>

      <SiteFooter />
    </div>
  );
}

function PublicLink({
  href,
  label,
  testId,
}: {
  href: string;
  label: string;
  testId?: string;
}): React.ReactElement {
  return (
    <Link
      href={href}
      data-testid={testId}
      className="landing-nav-link rounded-sm px-1 py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dg-border-focus"
    >
      {label}
    </Link>
  );
}

function ServiceItem({
  icon: Icon,
  label,
}: {
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  label: string;
}): React.ReactElement {
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <Icon className="h-7 w-7 text-dg-saffron-600" strokeWidth={1.2} aria-hidden="true" />
      <p className="text-xs uppercase tracking-[0.14em] text-dg-text-muted">{label}</p>
    </div>
  );
}
