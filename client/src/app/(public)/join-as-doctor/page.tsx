import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Stethoscope } from 'lucide-react';

import { LegalPage } from '@/components/legal-page';
import { ORGANISATION } from '@/lib/site';

export default async function JoinAsDoctorPage(): Promise<React.ReactElement> {
  const t = await getTranslations('legal.joinDoctor');
  const href = `mailto:${ORGANISATION.supportEmail}?subject=${encodeURIComponent(t('mailSubject'))}`;

  return (
    <LegalPage heading={t('heading')} intro={t('intro')} headingTestId="join-doctor-heading">
      <p>{t('p1')}</p>
      <Link href={href} className="landing-solid-btn mt-2 w-fit px-5" data-testid="join-doctor-email">
        <Stethoscope className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
        {t('cta')}
      </Link>
    </LegalPage>
  );
}
