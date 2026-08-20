import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import type {
  AdherenceSummary,
  DoseLog,
  MedicineReminder,
  Prescription,
} from '@dheergayush/client-ts';

import { ApiError, userApi } from '@/lib/session';
import { RemindersClient } from './reminders-client';

/**
 * Medicine reminders, the doses they produce, and how much of the course was taken.
 *
 * One route rather than three. "Due today" is the section a patient opens the app for,
 * the reminder list is what they manage occasionally, and adherence is a card — splitting
 * them would add two nav entries for one feature and make the daily task the hardest to
 * reach.
 */
export const dynamic = 'force-dynamic';

interface RemindersData {
  reminders: MedicineReminder[];
  doses: DoseLog[];
  adherence: AdherenceSummary;
  prescriptions: Prescription[];
}

async function load(): Promise<RemindersData | null> {
  const api = await userApi();
  if (!api) return null;

  try {
    const init = { init: { cache: 'no-store' as const } };

    // Doses from yesterday morning, so "due today" survives a patient in a zone behind
    // the server's and still shows what they missed last night.
    const from = new Date(Date.now() - 36 * 60 * 60 * 1000).toISOString();

    const [reminders, doses, adherence, prescriptions] = await Promise.all([
      api.listMyMedicineReminders({ limit: 50 }, init),
      api.listMyDoses({ from, limit: 50 }, init),
      api.getMyAdherence({}, init),
      /*
        The prescriptions are here to populate the "set a reminder" picker. A failure to
        load them must not take the whole screen down — the patient can still see and act
        on the doses they already have, which is what they came for.
      */
      api.listMyPrescriptions({ limit: 20 }, init).catch(() => ({ data: [] as Prescription[] })),
    ]);

    return {
      reminders: reminders.data,
      doses: doses.data,
      adherence,
      prescriptions: prescriptions.data,
    };
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return null;
    throw error;
  }
}

export default async function RemindersPage(): Promise<React.ReactElement> {
  const t = await getTranslations('reminders');
  const data = await load();

  if (!data) redirect('/login?next=/reminders');

  return (
    <main id="main" className="dg-shell py-12">
      <h1
        className="font-display text-[clamp(1.75rem,3vw,2.5rem)] leading-tight text-dg-ink-900"
        data-testid="reminders-heading"
      >
        {t('heading')}
      </h1>
      <span aria-hidden="true" className="mt-4 block h-px w-12 bg-dg-copper-400" />
      <p className="mt-4 max-w-2xl text-sm text-dg-text-muted">{t('intro')}</p>

      <RemindersClient
        reminders={data.reminders}
        doses={data.doses}
        adherence={data.adherence}
        prescriptions={data.prescriptions}
      />
    </main>
  );
}
