import { getTranslations } from 'next-intl/server';

import { LegalPage } from '@/components/legal-page';

export default async function TermsPage(): Promise<React.ReactElement> {
  const t = await getTranslations('legal.terms');
  return (
    <LegalPage heading={t('heading')} intro={t('intro')} headingTestId="terms-heading">
      <p>{t('p1')}</p>
      <p>{t('p2')}</p>
      <p>{t('p3')}</p>
    </LegalPage>
  );
}
