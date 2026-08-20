'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { ClipboardList, Loader2, UserRound } from 'lucide-react';
import type { Consultation, PatientContext } from '@dheergayush/client-ts';

import { PatientContextPanel, PatientFileLink } from '@/components/clinical/patient-context-panel';
import { patientContextAction } from '../../clinical-actions';
import { CallStage } from './call-stage';
import { ClinicalPanel } from './clinical-panel';

type Side = 'patient' | 'clinical';

/**
 * The Vaidya's working surface during a consultation.
 *
 * Before this, a doctor on a call saw a video element with the clinical form stacked
 * underneath it and no patient information at all — to check what they had prescribed
 * last month they had to leave the call. The layout that fixes it is the whole feature:
 *
 * ```
 * ≥1280   [ patient context ][      video      ][ notes / prescription ]
 * 768–1279          video on top, the two panels as a tab strip below
 * <768              video pinned, full-width tab sheet, one tap between panels
 * ```
 *
 * **The video element is mounted exactly once and never moved.** Agora plays into a DOM
 * node; re-parenting that node tears the video element out and the stream goes black.
 * So the responsive layout is done entirely with CSS on the surrounding grid, and the
 * narrow-screen tabs switch the *panels* — never the call. A practitioner reading a
 * history on a phone is still in the consultation.
 */
export function ConsultationWorkspace({
  consultation,
  agoraConfigured,
  onChanged,
}: {
  consultation: Consultation;
  agoraConfigured: boolean;
  onChanged: (next: Consultation) => void;
}): React.ReactElement {
  const t = useTranslations('workspace');

  const [side, setSide] = React.useState<Side>('patient');
  const [context, setContext] = React.useState<PatientContext | null>(null);
  const [contextError, setContextError] = React.useState(false);

  const consultationId = consultation.id;

  React.useEffect(() => {
    let cancelled = false;

    void (async () => {
      /*
        A server action can fail two ways — a returned failure, or a throw at the
        transport layer — and only handling the first leaves an unhandled rejection and
        a panel stuck on a spinner. That cost an hour in phase 7.
      */
      let result: Awaited<ReturnType<typeof patientContextAction>>;

      try {
        result = await patientContextAction(consultationId);
      } catch {
        if (!cancelled) setContextError(true);
        return;
      }

      if (cancelled) return;

      if (result.ok) setContext(result.data);
      else setContextError(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [consultationId]);

  return (
    <div className="mt-6" data-testid="consultation-workspace">
      {/*
        One grid, three regions. The video cell keeps its place in the DOM at every
        breakpoint; only the surrounding columns change.
      */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,20rem)_minmax(0,1fr)_minmax(0,22rem)]">
        {/* Patient context — a column on wide screens, a tab panel below that. */}
        <aside
          className={`order-2 min-h-0 rounded-xl border border-dg-border-subtle bg-white xl:order-1 xl:max-h-[42rem] ${
            side === 'patient' ? '' : 'hidden xl:block'
          }`}
          aria-label={t('patientPanel')}
        >
          {context ? (
            <>
              <PatientContextPanel context={context} />
              <div className="border-t border-dg-border-subtle px-4 py-3">
                <PatientFileLink patientId={context.patient.patientId} />
              </div>
            </>
          ) : contextError ? (
            <p className="px-4 py-6 text-sm text-dg-text-muted" data-testid="patient-context-error">
              {t('patientUnavailable')}
            </p>
          ) : (
            <p
              className="flex items-center gap-2 px-4 py-6 text-sm text-dg-text-muted"
              data-testid="patient-context-loading"
            >
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" strokeWidth={1.5} />
              {t('patientLoading')}
            </p>
          )}
        </aside>

        {/* The call. Always mounted, never re-parented. */}
        <div className="order-1 min-w-0 xl:order-2">
          <CallStage
            consultation={consultation}
            role="doctor"
            agoraConfigured={agoraConfigured}
            onChanged={onChanged}
          />

          {/* The narrow-screen switch. Hidden once both panels fit side by side. */}
          <div
            role="tablist"
            aria-label={t('panels')}
            className="mt-4 flex gap-1 border-b border-dg-border-subtle xl:hidden"
          >
            <PanelTab
              active={side === 'patient'}
              onClick={() => setSide('patient')}
              icon={UserRound}
              label={t('patientPanel')}
              testId="workspace-tab-patient"
            />
            <PanelTab
              active={side === 'clinical'}
              onClick={() => setSide('clinical')}
              icon={ClipboardList}
              label={t('clinicalPanel')}
              testId="workspace-tab-clinical"
            />
          </div>
        </div>

        {/* Notes and the prescription. */}
        <aside
          className={`order-3 min-w-0 ${side === 'clinical' ? '' : 'hidden xl:block'}`}
          aria-label={t('clinicalPanel')}
        >
          <ClinicalPanel consultation={consultation} layout="column" />
        </aside>
      </div>
    </div>
  );
}

function PanelTab({
  active,
  onClick,
  icon: Icon,
  label,
  testId,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  label: string;
  testId: string;
}): React.ReactElement {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      data-testid={testId}
      className={
        active
          ? 'inline-flex min-h-touch items-center gap-2 border-b-2 border-dg-saffron-600 px-4 py-2 text-sm font-medium text-dg-ink-900'
          : 'inline-flex min-h-touch items-center gap-2 border-b-2 border-transparent px-4 py-2 text-sm text-dg-text-muted hover:text-dg-text'
      }
    >
      <Icon className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
      {label}
    </button>
  );
}
