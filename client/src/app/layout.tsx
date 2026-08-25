import '@dheergayush/tokens/generated/tokens.css';
/*
  `marketing.css` before `globals.css`, and the order is load-bearing.

  Tailwind emits its utilities as plain rules in source order rather than as real
  cascade layers, so whichever stylesheet comes last wins a tie on specificity. With
  marketing.css last, `.landing-outline-btn { display: inline-flex }` beat Tailwind's
  `hidden` — the desktop-only sign-in button rendered on a 390px phone and wrapped onto
  two lines. Component classes first, utilities last, is the precedence a utility
  framework is supposed to have.
*/
import './marketing.css';
import './globals.css';

import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages, getTranslations } from 'next-intl/server';

import { ORGANISATION, SITE_URL, jsonLd } from '@/lib/site';
import { NavigationFeedback } from '@/components/navigation-feedback';
import { fontVariables } from './fonts';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('app');

  return {
    /*
      Without this, every relative URL Next generates — canonical tags, Open Graph
      images — resolves against the request host. Behind a proxy that is the internal
      hostname, and the canonical tag then points somewhere that does not exist.
    */
    metadataBase: new URL(SITE_URL),
    title: t('name'),
    description: t('tagline'),
    openGraph: {
      images: [{ url: '/brand/logo.png', width: 1024, height: 244, alt: 'DHEERGAYUSH' }],
    },
  };
}

export const viewport: Viewport = {
  /*
    Official brand orange — matches the logo and the saffron token. Paints the mobile
    browser chrome; the page surface itself stays ivory via `--dg-surface`.
    `colorScheme: 'light'` tells the browser not to apply OS dark-mode chrome to the app.
  */
  themeColor: '#F26727',
  colorScheme: 'light',
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>): Promise<React.ReactElement> {
  const locale = await getLocale();
  const messages = await getMessages();
  const t = await getTranslations('nav');

  const organisation = jsonLd({
    '@context': 'https://schema.org',
    '@type': 'MedicalOrganization',
    ...ORGANISATION,
  });

  return (
    /*
      No `data-theme`. The Ayurvedic redesign is one light system end to end — public
      marketing, the patient app and admin all paint from the `:root` block in
      `packages/tokens/generated/tokens.css`.

      The dark block is still generated and still contrast-tested; nothing activates it.
      Stamping `data-theme="dark"` back onto this element is all it would take, which is
      why it was left in the token package rather than deleted.
    */
    // `lang` drives the script-specific font rules in globals.css as well as screen
    // reader pronunciation, so it is read from next-intl rather than hardcoded.
    <html lang={locale} className={fontVariables} style={{ colorScheme: 'light' }}>
      <body className="bg-dg-surface text-dg-text antialiased" style={{ colorScheme: 'light' }}>
        {/*
          Who is behind the site (task 18). On a health platform this is the block that
          establishes there is a real registered company taking the consultations, which
          matters both to search engines and to the patient reading the page.
        */}
        <script type={organisation.type} dangerouslySetInnerHTML={organisation.html} />

        <NextIntlClientProvider messages={messages}>
          <Suspense fallback={null}>
            <NavigationFeedback />
          </Suspense>
          {/*
            First focusable element on every page. Without it, a keyboard user has to
            tab through the whole header on each navigation.
          */}
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[var(--dg-z-toast)] focus:rounded-md focus:bg-dg-surface-raised focus:px-4 focus:py-3 focus:text-dg-text focus:outline focus:outline-2 focus:outline-dg-border-focus"
          >
            {t('skipToContent')}
          </a>

          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
