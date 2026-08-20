import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import type { PublicDoctorDetail } from '@dheergayush/client-ts';

import { ApiError, NetworkError, serverApi } from '@/lib/api';
import { BookingForm } from './booking-form';

export const dynamic = 'force-dynamic';

async function loadDoctor(
  doctorId: string,
): Promise<PublicDoctorDetail | null | 'unreachable'> {
  try {
    return await serverApi().getPublicDoctor({ doctorId }, { init: { cache: 'no-store' } });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    if (error instanceof NetworkError) return 'unreachable';
    throw error;
  }
}

export default async function BookPage({
  params,
}: {
  params: Promise<{ doctorId: string }>;
}): Promise<React.ReactElement> {
  const t = await getTranslations('booking');
  const { doctorId } = await params;
  const detail = await loadDoctor(doctorId);

  if (detail === 'unreachable') {
    return (
      <main id="main" className="dg-shell-narrow py-12">
        <h1 className="font-display text-3xl text-dg-text">{t('unreachableHeading')}</h1>
        <p role="alert" className="mt-3 text-sm text-dg-text-muted" data-testid="booking-unreachable">
          {t('unreachable')}
        </p>
      </main>
    );
  }

  if (!detail) notFound();

  return (
    <main id="main" className="dg-shell-narrow py-12">
      <h1 className="font-display text-3xl text-dg-text">
        {t('heading', { name: detail.doctor.name })}
      </h1>
      {/*
        The registration number again, in the booking flow itself. The guidelines want
        it in front of the patient *before* the consultation, and a patient who arrived
        from a search result may never have opened the full profile.
      */}
      <p className="mt-2 text-sm text-dg-text-muted" data-testid="booking-registration">
        {t('registration', { number: detail.doctor.registrationNumber })}
      </p>

      <BookingForm detail={detail} />
    </main>
  );
}
