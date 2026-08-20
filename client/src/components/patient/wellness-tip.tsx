import { Leaf } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

/**
 * A static wellness nudge on the patient home — not personalised AI advice.
 * Copy is general Ayurvedic hygiene, kept short so the dashboard stays scannable.
 */
export async function WellnessTip(): Promise<React.ReactElement> {
  const t = await getTranslations('patientDashboard');

  return (
    <aside
      className="landing-card flex h-full flex-col overflow-hidden border-dg-tulsi-200"
      data-testid="wellness-tip"
      aria-label={t('wellnessHeading')}
    >
      <div className="flex items-center gap-2 border-b border-dg-tulsi-100 bg-dg-tulsi-50 px-4 py-3">
        <Leaf className="h-4 w-4 text-dg-tulsi-700" aria-hidden="true" strokeWidth={1.5} />
        <h2 className="text-sm font-semibold text-dg-tulsi-900">{t('wellnessHeading')}</h2>
      </div>
      <div className="flex flex-1 flex-col gap-4 p-4">
        <p className="text-sm leading-relaxed text-dg-text-muted">{t('wellnessBody')}</p>
        <WellnessIllustration />
      </div>
    </aside>
  );
}

function WellnessIllustration(): React.ReactElement {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 80"
      className="mx-auto mt-auto h-16 w-24 text-dg-tulsi-600"
      xmlns="http://www.w3.org/2000/svg"
    >
      <ellipse cx="60" cy="68" rx="28" ry="4" fill="currentColor" opacity="0.12" />
      <path
        d="M44 62h32c2 0 4-2 4-4V28c0-2-2-4-4-4H44c-2 0-4 2-4 4v30c0 2 2 4 4 4Z"
        fill="var(--dg-manuscript-50)"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M52 24c0-4 3-8 8-8s8 4 8 8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="60" cy="42" r="10" fill="var(--dg-saffron-200)" opacity="0.85" />
      <path
        d="M56 38c2 2 6 2 8 0M58 44c1.5 1 4 1 5.5 0"
        stroke="var(--dg-saffron-600)"
        strokeWidth="1"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M78 34c4-2 8 0 10 4"
        stroke="var(--dg-tulsi-500)"
        strokeWidth="1.5"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}
