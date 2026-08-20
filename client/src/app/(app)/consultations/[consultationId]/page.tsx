import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import type { Consultation } from '@dheergayush/client-ts';

import { ApiError, userApi } from '@/lib/session';
import { ConsultationStatus } from './consultation-status';

export const dynamic = 'force-dynamic';

async function load(consultationId: string): Promise<Consultation | null | 'gone'> {
  const api = await userApi();
  if (!api) return null;

  try {
    return await api.getConsultation({ consultationId }, { init: { cache: 'no-store' } });
  } catch (error) {
    // 404 covers both "no such consultation" and "not yours" — the API refuses to
    // distinguish them, because a 403 would confirm the id exists.
    if (error instanceof ApiError && error.status === 404) return 'gone';
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

/**
 * Which side of the call the viewer is on.
 *
 * Read from `/auth/me` rather than inferred by comparing ids: a consultation carries a
 * doctor *profile* id, and the session carries a user id, so the comparison would need
 * a second lookup anyway. An admin is a party to the consultation and is neither side —
 * they watch, and the doctor-only controls stay hidden.
 */
async function loadRole(): Promise<'patient' | 'doctor' | 'admin'> {
  const api = await userApi();
  if (!api) return 'patient';

  try {
    return (await api.getCurrentUser({ init: { cache: 'no-store' } })).user.role;
  } catch {
    // The layout above has already established there is a session. A failure here is
    // transient, and defaulting to `patient` hides controls rather than exposing them.
    return 'patient';
  }
}

export default async function ConsultationPage({
  params,
}: {
  params: Promise<{ consultationId: string }>;
}): Promise<React.ReactElement> {
  const t = await getTranslations('consultation');
  const { consultationId } = await params;
  const [consultation, role] = await Promise.all([load(consultationId), loadRole()]);

  if (consultation === null) redirect(`/login?next=/consultations/${consultationId}`);
  if (consultation === 'gone') notFound();

  return (
    <main id="main" className="dg-shell py-12">
      <h1 className="font-display text-3xl text-dg-text">{t('heading')}</h1>

      <ConsultationStatus
        initial={consultation}
        // Which side of the call this is. Read from the session rather than inferred
        // from the consultation, because an admin is a party to it and is neither.
        role={role}
        /*
          Whether a media session can connect at all. Without an Agora app id the join
          still happens — it is the state transition the consultation record depends on
          — but no RTC connection is attempted and the screen says so, rather than
          spinning on a handshake that cannot complete.
        */
        agoraConfigured={Boolean(process.env.NEXT_PUBLIC_AGORA_APP_ID)}
      />
    </main>
  );
}
