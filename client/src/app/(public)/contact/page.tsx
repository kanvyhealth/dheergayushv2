import { getTranslations } from 'next-intl/server';

import { LegalPage } from '@/components/legal-page';

export default async function ContactPage(): Promise<React.ReactElement> {
  const t = await getTranslations('legal.contact');
  return (
    <LegalPage heading={t('heading')} intro={t('intro')} headingTestId="contact-heading">
      <p>{t('p1')}</p>
    </LegalPage>
  );
}
