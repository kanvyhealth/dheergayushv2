import { getTranslations } from 'next-intl/server';

import { AuthShell } from '@/components/auth-shell';
import { safeNextPath } from '@/lib/routes';
import { LoginForm } from './login-form';

/**
 * The sign-in screen.
 *
 * Rendered dynamically because the middleware redirects a signed-in visitor away from
 * it; a statically prerendered variant would be served from the cache before the
 * middleware got a say on some deployments.
 */
export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<React.ReactElement> {
  const t = await getTranslations('login');
  const params = await searchParams;
  const raw = params['next'];

  return (
    <AuthShell
      heading={t('heading')}
      footNote={t('emergencyNote')}
      panelHeading={t('panelHeading')}
      panelBody={t('panelBody')}
      marks={[t('markRegistered'), t('markSecure'), t('markAuthentic')]}
    >
      <LoginForm
        nextPath={safeNextPath(typeof raw === 'string' ? raw : null)}
        showDemoLogin={
          process.env.NODE_ENV === 'development' || process.env.SHOW_DEMO_LOGIN === 'true'
        }
      />
    </AuthShell>
  );
}
