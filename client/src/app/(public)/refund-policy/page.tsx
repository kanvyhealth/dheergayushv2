import { getTranslations } from 'next-intl/server';

import { LegalPage } from '@/components/legal-page';

export default async function RefundPolicyPage(): Promise<React.ReactElement> {
  const t = await getTranslations('legal.refund');
  return (
    <LegalPage heading={t('heading')} intro={t('intro')} headingTestId="refund-heading">
      <p>{t('p1')}</p>
      <p>{t('p2')}</p>
      <p>{t('p3')}</p>
    </LegalPage>
  );
}
