import { redirect } from 'next/navigation';
import type { DoctorAvailability } from '@dheergayush/client-ts';

import { ApiError, userApi } from '@/lib/session';
import { AvailabilityEditor } from './availability-editor';

export const dynamic = 'force-dynamic';

async function load(): Promise<DoctorAvailability | null | 'forbidden'> {
  const api = await userApi();
  if (!api) return null;

  try {
    return await api.getMyAvailability({ init: { cache: 'no-store' } });
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 403 || error.status === 404) return 'forbidden';
      if (error.status === 401) return null;
    }
    throw error;
  }
}

export default async function AvailabilityPage(): Promise<React.ReactElement> {
  const availability = await load();

  if (availability === null) redirect('/login?next=/doctor/availability');
  if (availability === 'forbidden') redirect('/profile');

  return (
    <main id="main" className="min-h-screen bg-dg-surface-sunken">
      <AvailabilityEditor initial={availability} />
    </main>
  );
}
