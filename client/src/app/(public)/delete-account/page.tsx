import { getTranslations } from 'next-intl/server';

import { LegalPage } from '@/components/legal-page';

export default async function DeleteAccountPage(): Promise<React.ReactElement> {
  const t = await getTranslations('legal.deleteAccount');
  return (
    <LegalPage heading={t('heading')} intro={t('intro')} headingTestId="delete-account-heading">
      <p>{t('p1')}</p>
      <p>{t('p2')}</p>
      <p>{t('p3')}</p>
    </LegalPage>
  );
}
