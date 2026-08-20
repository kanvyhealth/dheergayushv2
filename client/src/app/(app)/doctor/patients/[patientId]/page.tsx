import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, UserRound } from 'lucide-react';
import type { PatientContext } from '@dheergayush/client-ts';

import { PatientContextPanel } from '@/components/clinical/patient-context-panel';
import { PageHeader, Panel } from '@/components/ui/primitives';
import { ApiError, userApi } from '@/lib/session';

export const dynamic = 'force-dynamic';

async function load(patientId: string): Promise<PatientContext | null | 'gone'> {
  const api = await userApi();
  if (!api) return null;

  try {
    return await api.getMyPatientContext({ patientId }, { init: { cache: 'no-store' } });
  } catch (error) {
    if (error instanceof ApiError) {
      // 404 covers both "no such patient" and "you have never treated them". The API
      // refuses to distinguish them, because a 403 would confirm the id belongs to
      // somebody — which turns this route into a directory of the platform's patients.
      if (error.status === 404 || error.status === 403) return 'gone';
      if (error.status === 401) return null;
    }
    throw error;
  }
}

/**
 * One patient's file.
 *
 * The same panel the practitioner sees beside a live call, given room to breathe. It is
 * one component rather than two so the two views cannot drift — what a Vaidya reads
 * before a consultation and during it should be the same record.
 */
export default async function DoctorPatientPage({
  params,
}: {
  params: Promise<{ patientId: string }>;
}): Promise<React.ReactElement> {
  const { patientId } = await params;
  const context = await load(patientId);

  if (context === null) redirect(`/login?next=/doctor/patients/${patientId}`);
  if (context === 'gone') notFound();

  return (
    <main id="main" className="min-h-screen bg-dg-surface-sunken">
      <div className="dg-shell space-y-5 py-6 md:py-8">
        <Link
          href="/doctor/patients"
          className="inline-flex items-center gap-1.5 text-sm text-dg-text-muted underline-offset-4 hover:text-dg-text hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
          All patients
        </Link>

        <PageHeader
          icon={UserRound}
          eyebrow="Patient file"
          title={context.patient.name}
          description={`${context.totals.consultations} consultation${
            context.totals.consultations === 1 ? '' : 's'
          } on the platform, ${context.totals.withMe} with you.`}
          testId="patient-file-heading"
          actions={
            context.consultations[0] ? (
              <Link
                href={`/consultations/${context.consultations[0].id}`}
                className="landing-outline-btn min-h-touch px-5"
                data-testid="open-last-consultation"
              >
                Open last consultation
              </Link>
            ) : null
          }
        />

        <Panel className="min-h-[32rem]">
          <PatientContextPanel context={context} />
        </Panel>
      </div>
    </main>
  );
}
