import { getTranslations } from 'next-intl/server';

import { AuthShell } from '@/components/auth-shell';
import { safeNextPath } from '@/lib/routes';
import { RegisterForm } from './register-form';

export const dynamic = 'force-dynamic';

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<React.ReactElement> {
  const t = await getTranslations('register');
  const params = await searchParams;
  const raw = params['next'];
  const as = params['as'];
  const audience = as === 'practitioner' ? 'practitioner' : 'patient';

  return (
    <AuthShell
      heading={audience === 'practitioner' ? t('practitionerPageHeading') : t('pageHeading')}
      footNote={t('emergencyNote')}
      panelHeading={t('panelHeading')}
      panelBody={t('panelBody')}
      marks={[t('markRegistered'), t('markSecure'), t('markAuthentic')]}
      wide={audience === 'practitioner'}
    >
      <RegisterForm
        nextPath={safeNextPath(typeof raw === 'string' ? raw : null)}
        audience={audience}
      />
    </AuthShell>
  );
}
