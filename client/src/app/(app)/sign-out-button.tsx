'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@dheergayush/ui';

import { signOutAction } from '../(auth)/login/actions';

/**
 * Sign out.
 *
 * A form posting to a server action rather than a fetch: the action revokes the
 * refresh token server-side and deletes the httpOnly cookie, neither of which the
 * browser can do on its own — which is the whole point of the cookie being httpOnly.
 */
export function SignOutButton(): React.ReactElement {
  const t = useTranslations('nav');
  const [pending, startTransition] = React.useTransition();

  return (
    <Button
      variant="ghost"
      size="sm"
      loading={pending}
      data-testid="sign-out"
      onClick={() => startTransition(() => void signOutAction())}
    >
      {t('signOut')}
    </Button>
  );
}
