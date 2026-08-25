import Link from 'next/link';
import type { ComponentType, ReactElement, ReactNode, SVGProps } from 'react';
import { getTranslations } from 'next-intl/server';
import { Building2, Headphones, Link2, Phone, Stethoscope } from 'lucide-react';

import { anonymousApi } from '@/lib/session';
import { ORGANISATION } from '@/lib/site';

const LEGAL_LINKS = [
  { href: '/privacy', key: 'privacy' },
  { href: '/terms', key: 'terms' },
  { href: '/refund-policy', key: 'refund' },
  { href: '/delete-account', key: 'deleteAccount' },
  { href: '/support', key: 'support' },
  { href: '/contact', key: 'contact' },
] as const;

export async function SiteFooter(): Promise<ReactElement> {
  const t = await getTranslations('companyFooter');
  const contacts = await loadSupportContacts();

  return (
    <footer className="landing-footer" data-testid="site-footer">
      <div className="dg-shell grid gap-5 py-10 md:grid-cols-3 md:py-12">
        <FooterCard
          icon={Building2}
          title={t('companyHeading')}
          testId="footer-company"
        >
          <p className="font-medium text-dg-ink-900">{ORGANISATION.legalName}</p>
          <p className="mt-2 leading-relaxed text-dg-text-muted">{ORGANISATION.registeredAddress}</p>
        </FooterCard>

        <FooterCard icon={Headphones} title={t('supportHeading')} testId="footer-support">
          <p>
            {t('supportEmailLabel')}{' '}
            <a
              href={`mailto:${contacts.email}`}
              className="text-dg-saffron-600 underline-offset-4 hover:underline"
            >
              {contacts.email}
            </a>
          </p>
          <p className="mt-2">
            {t('supportPhoneLabel')}{' '}
            <a
              href={`tel:${contacts.phone.replace(/\s+/g, '')}`}
              className="text-dg-saffron-600 underline-offset-4 hover:underline"
            >
              {contacts.phone}
            </a>
          </p>
        </FooterCard>

        <FooterCard icon={Link2} title={t('linksHeading')} testId="footer-links">
          <nav aria-label={t('linksHeading')} className="flex flex-col gap-2">
            {LEGAL_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="w-fit text-dg-text transition-colors hover:text-dg-saffron-600"
              >
                {t(`links.${item.key}`)}
              </Link>
            ))}
          </nav>
        </FooterCard>
      </div>

      <div className="dg-shell pb-10">
        <div className="flex flex-col items-start justify-between gap-5 rounded-2xl border border-dg-border-subtle bg-dg-manuscript-100 px-5 py-6 md:flex-row md:items-center md:px-8">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-dg-saffron-100">
              <Stethoscope className="h-5 w-5 text-dg-saffron-600" aria-hidden="true" strokeWidth={1.5} />
            </span>
            <div>
              <p className="font-display text-lg text-dg-ink-900">{t('joinHeading')}</p>
              <p className="mt-1 max-w-xl text-sm leading-relaxed text-dg-text-muted">
                {t('joinBody')}
              </p>
            </div>
          </div>
          <Link href="/join-as-doctor" className="landing-primary-btn shrink-0 px-5" data-testid="footer-doctor-join">
            <Stethoscope className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
            {t('joinCta')}
          </Link>
        </div>
      </div>

      <div className="border-t border-dg-border-subtle">
        <div className="dg-shell flex flex-col gap-4 py-6">
          <nav
            aria-label={t('legalNav')}
            className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-dg-text-muted"
          >
            {LEGAL_LINKS.map((item) => (
              <Link key={item.href} href={item.href} className="hover:text-dg-saffron-600">
                {t(`links.${item.key}`)}
              </Link>
            ))}
          </nav>
          <p className="text-xs text-dg-text-muted">
            © {new Date().getFullYear()} {ORGANISATION.legalName}. {t('rights')}
          </p>
        </div>
      </div>

      <div className="bg-dg-manuscript-50 text-dg-ink-900">
        <div
          className="dg-shell flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm"
          data-testid="footer-support-bar"
        >
          <Phone className="h-4 w-4 text-dg-saffron-600" aria-hidden="true" strokeWidth={1.5} />
          <span>
            {t('supportHeading')} · {ORGANISATION.supportPhoneDisplay}
          </span>
          <span aria-hidden="true" className="text-dg-text-muted">
            •
          </span>
          <a href={`mailto:${contacts.email}`} className="hover:underline">
            {contacts.email}
          </a>
        </div>
      </div>
    </footer>
  );
}

function FooterCard({
  icon: Icon,
  title,
  testId,
  children,
}: {
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  title: string;
  testId: string;
  children: ReactNode;
}): ReactElement {
  return (
    <section
      data-testid={testId}
      className="rounded-2xl border border-dg-border-subtle bg-dg-manuscript-100 p-5 text-sm text-dg-text-muted md:p-6"
    >
      <div className="mb-4 flex items-center gap-2">
        <Icon className="h-5 w-5 text-dg-saffron-600" aria-hidden="true" strokeWidth={1.5} />
        <h2 className="font-display text-lg text-dg-ink-900">{title}</h2>
      </div>
      {children}
    </section>
  );
}

async function loadSupportContacts(): Promise<{ email: string; phone: string }> {
  try {
    const settings = await anonymousApi().getPublicSettings({
      init: { next: { revalidate: 60 } },
    });
    return { email: settings.supportEmail, phone: settings.supportPhone };
  } catch {
    return { email: ORGANISATION.supportEmail, phone: ORGANISATION.supportPhone };
  }
}
