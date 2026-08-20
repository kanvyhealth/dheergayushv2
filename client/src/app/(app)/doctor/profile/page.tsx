import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Stethoscope } from 'lucide-react';
import type { DoctorProfile, DoctorProfileChange } from '@dheergayush/client-ts';

import { ApiError, userApi } from '@/lib/session';
import { PracticeForm } from './practice-form';

export const dynamic = 'force-dynamic';

interface PracticePage {
  profile: DoctorProfile;
  pendingChange: DoctorProfileChange | null;
}

async function load(): Promise<PracticePage | null | 'forbidden'> {
  const api = await userApi();
  if (!api) return null;

  try {
    const init = { init: { cache: 'no-store' as const } };

    const [profile, changes] = await Promise.all([
      api.getMyDoctorProfile(init),
      api.listMyProfileChanges({ limit: 5 }, init),
    ]);

    return {
      profile,
      // The open request, if there is one. At most one can exist — a unique partial
      // index on the API side guarantees it — so `find` rather than a list.
      pendingChange: changes.data.find((change) => change.status === 'pending') ?? null,
    };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 403 || error.status === 404) return 'forbidden';
      if (error.status === 401) return null;
    }
    throw error;
  }
}

export default async function DoctorProfileEditPage(): Promise<React.ReactElement> {
  const t = await getTranslations('doctorPractice');
  const result = await load();

  if (result === null) redirect('/login?next=/doctor/profile');
  if (result === 'forbidden') redirect('/profile');

  const { profile, pendingChange } = result;

  return (
    <main id="main" className="min-h-screen bg-dg-surface-sunken">
      <div className="dg-shell py-6 md:py-8">
        <div className="flex items-start gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-dg-saffron-100 bg-dg-clay-50">
            <Stethoscope
              className="h-6 w-6 text-dg-saffron-600"
              aria-hidden="true"
              strokeWidth={1.5}
            />
          </span>
          <div className="min-w-0 pt-1">
            <h1
              className="font-display text-[clamp(1.75rem,2.8vw,2.375rem)] leading-tight text-dg-ink-900"
              data-testid="practice-heading"
            >
              {t('heading')}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-dg-text-muted md:text-base">{t('intro')}</p>
          </div>
        </div>

        <div className="mt-6 md:mt-8">
          <PracticeForm profile={profile} pendingChange={pendingChange} />
        </div>
      </div>
    </main>
  );
}
