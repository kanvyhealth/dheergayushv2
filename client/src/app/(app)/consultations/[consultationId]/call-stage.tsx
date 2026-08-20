'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@dheergayush/ui';
import { SHARED_CONSTANTS, type Consultation, type JoinResponse } from '@dheergayush/client-ts';

import { useAgoraCall } from '@/lib/use-agora-call';
import {
  completeConsultationAction,
  heartbeatConsultationAction,
  joinConsultationAction,
  leaveConsultationAction,
  reportCallFailureAction,
} from './actions';

/**
 * The call itself.
 *
 * Three things are kept apart on purpose, because conflating them is how a call ends
 * for the wrong reason:
 *
 * 1. **Joining** is a REST transition (`accepted → in_call`) and it happens whether or
 *    not Agora is reachable. The consultation is a record of what happened; it does not
 *    depend on a media server being configured.
 * 2. **The media session** is Agora, and it is attempted only when an app id is
 *    configured. Without one this renders an explicit notice rather than a spinner that
 *    never resolves — the same honesty as the payment sandbox notice.
 * 3. **Ending** is the doctor pressing a button, behind a confirmation. A dropped
 *    network is not an ending; that is what the server's grace window is for.
 */
export function CallStage({
  consultation,
  role,
  agoraConfigured,
  onChanged,
}: {
  consultation: Consultation;
  role: 'patient' | 'doctor' | 'admin';
  agoraConfigured: boolean;
  onChanged: (next: Consultation) => void;
}): React.ReactElement {
  const t = useTranslations('call');

  const [credentials, setCredentials] = React.useState<JoinResponse | null>(null);
  const [joinError, setJoinError] = React.useState(false);
  const [confirmingEnd, setConfirmingEnd] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [swapped, setSwapped] = React.useState(false);

  const consultationId = consultation.id;

  // ------------------------------------------------------------------ joining --

  React.useEffect(() => {
    let cancelled = false;

    void (async () => {
      /*
        The `catch` is not belt and braces — a server action can fail at the transport
        layer as well as return a failure, and the two arrive differently. An API error
        comes back as `result.ok === false`; a dropped connection mid-action makes the
        call *throw*. Without this the throw was an unhandled rejection and the screen
        sat on an empty stage with nothing to explain it, which is the exact moment a
        patient needs the support number.
      */
      let result: Awaited<ReturnType<typeof joinConsultationAction>>;

      try {
        result = await joinConsultationAction(consultationId);
      } catch {
        if (!cancelled) setJoinError(true);
        return;
      }

      if (cancelled) return;

      if (!result.ok) {
        setJoinError(true);
        return;
      }

      setCredentials(result.data);
      // The join moved the consultation to `in_call`. Tell the parent rather than
      // waiting for the next poll, so the screen does not lag its own action.
      onChanged({ ...consultation, status: 'in_call' });
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consultationId]);

  // --------------------------------------------------------------- the media --

  const call = useAgoraCall(
    agoraConfigured && credentials
      ? {
          appId: credentials.appId,
          channel: credentials.channel,
          token: credentials.token,
          uid: credentials.uid,
        }
      : null,
  );

  // ------------------------------------------------------------- the liveness --

  /*
    The heartbeat. Failures are ignored on purpose: the server needs **both** sides
    silent for CALL_GRACE_MS before it ends anything, so a handful of missed beats
    during a network dip is exactly the case the grace window exists to absorb.
  */
  React.useEffect(() => {
    if (!credentials) return;

    const beat = (): void => void heartbeatConsultationAction(consultationId);

    beat();
    const timer = setInterval(beat, SHARED_CONSTANTS.CALL_HEARTBEAT_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [credentials, consultationId]);

  /*
    Say goodbye on the way out. Best effort — a closed tab may never run this, which is
    precisely why the server does not depend on it and sweeps on silence instead.
  */
  React.useEffect(() => {
    return () => {
      void leaveConsultationAction(consultationId);
    };
  }, [consultationId]);

  // --------------------------------------------------- a genuine video failure --

  /*
    A rejected token is not something the patient can retry, and it means a paid
    consultation cannot happen — so it is reported, which moves the consultation to
    `failed` and refunds it. `join_failed` from a refused camera permission is
    deliberately **not** reported: nothing is wrong with the consultation.
  */
  const reported = React.useRef(false);

  React.useEffect(() => {
    if (call.failure !== 'token_error' || reported.current) return;

    reported.current = true;
    void reportCallFailureAction(consultationId, 'token_error').then((result) => {
      if (result.ok) onChanged(result.data);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call.failure, consultationId]);

  // ------------------------------------------------------------------ the UI --

  async function endCall(): Promise<void> {
    setBusy(true);
    try {
      const result = await completeConsultationAction(consultationId);
      if (result.ok) onChanged(result.data);
    } finally {
      setBusy(false);
      setConfirmingEnd(false);
    }
  }

  if (joinError) {
    return <CallProblem testId="call-join-error" message={t('errors.join')} />;
  }

  return (
    <section
      data-testid="call-stage"
      data-phase={call.phase}
      data-remote={call.hasRemote ? 'yes' : 'no'}
      className="mt-6"
    >
      <div className="relative overflow-hidden rounded-lg bg-dg-surface-sunken">
        {/*
          Two fixed containers, swapped by CSS rather than by re-parenting. Agora plays
          into a DOM node; moving that node between parents tears the video element out
          and the stream goes black for a second on every swap.
        */}
        <div
          data-testid="call-main"
          className={swapped ? MAIN_HIDDEN : MAIN_SHOWN}
          ref={call.remoteRef}
        />
        <div
          data-testid="call-self"
          className={swapped ? MAIN_SHOWN : SELF_SHOWN}
          ref={call.localRef}
        />

        {!call.hasRemote && call.phase === 'connected' ? (
          <p data-testid="call-waiting-peer" className="absolute inset-0 grid place-items-center text-sm text-dg-text-muted">
            {t('waitingForPeer', { name: consultation.snapshot.doctorName })}
          </p>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          data-testid="toggle-mic"
          aria-pressed={!call.micOn}
          onClick={() => void call.toggleMic()}
        >
          {call.micOn ? t('muteMic') : t('unmuteMic')}
        </Button>

        <Button
          variant="secondary"
          data-testid="toggle-camera"
          aria-pressed={!call.cameraOn}
          onClick={() => void call.toggleCamera()}
        >
          {call.cameraOn ? t('stopCamera') : t('startCamera')}
        </Button>

        <Button variant="ghost" data-testid="swap-views" onClick={() => setSwapped((v) => !v)}>
          {t('swapViews')}
        </Button>

        <span data-testid="call-timer" className="ml-auto tabular-nums text-sm text-dg-text-muted">
          <ElapsedTimer since={consultation.timestamps.joinedAt ?? null} />
        </span>

        <span
          data-testid="call-quality"
          data-quality={call.quality}
          className="text-sm text-dg-text-muted"
        >
          {t(`quality.${qualityBand(call.quality)}`)}
        </span>
      </div>

      {call.autoplayBlocked ? (
        /*
          The browser refused to start audio without a gesture. Without this button the
          call looks connected and is silent, and nothing on screen explains why — the
          patient concludes the doctor is not talking.
        */
        <div className="mt-4">
          <Button data-testid="unblock-audio" onClick={call.unblockAudio}>
            {t('enableSound')}
          </Button>
        </div>
      ) : null}

      {call.cameraUnavailable && call.phase === 'connected' ? (
        <p
          data-testid="camera-unavailable"
          className="mt-4 rounded-md border border-dg-border-subtle bg-dg-surface-sunken px-3 py-2 text-sm text-dg-text-muted"
        >
          {t('cameraUnavailable')}
        </p>
      ) : null}

      {!agoraConfigured ? (
        <p data-testid="video-not-configured" className="mt-4 text-sm text-dg-text-muted">
          {t('notConfigured')}
        </p>
      ) : null}

      {call.failure ? <CallProblem testId="call-failure" message={t(`errors.${call.failure}`)} /> : null}

      {role === 'doctor' ? (
        <div className="mt-6">
          {confirmingEnd ? (
            <div
              role="group"
              aria-label={t('confirmEndLabel')}
              data-testid="confirm-end"
              className="rounded-md border border-dg-border-subtle p-4"
            >
              <p className="text-sm text-dg-text">{t('confirmEnd')}</p>
              <div className="mt-3 flex gap-3">
                <Button loading={busy} data-testid="confirm-end-yes" onClick={() => void endCall()}>
                  {t('confirmEndYes')}
                </Button>
                <Button
                  variant="ghost"
                  data-testid="confirm-end-no"
                  onClick={() => setConfirmingEnd(false)}
                >
                  {t('confirmEndNo')}
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="danger" data-testid="end-call" onClick={() => setConfirmingEnd(true)}>
              {t('endCall')}
            </Button>
          )}
        </div>
      ) : null}
    </section>
  );
}

/** Failure copy always names a human route out (task 15). */
function CallProblem({ testId, message }: { testId: string; message: string }): React.ReactElement {
  const t = useTranslations('call');

  return (
    <div role="alert" data-testid={testId} className="mt-4 rounded-md border border-dg-danger p-4">
      <p className="text-sm font-medium text-dg-danger">{message}</p>
      <p className="mt-2 text-sm text-dg-text-muted" data-testid="support-contact">
        {t('support')}
      </p>
    </div>
  );
}

/**
 * Time since the call connected.
 *
 * Counted from the server's `joinedAt`, not from when this component mounted. A patient
 * who refreshes mid-call must not see the timer restart — it is the length of the
 * consultation, not the age of a React tree.
 */
function ElapsedTimer({ since }: { since: string | null }): React.ReactElement {
  /*
    `Date.now()` cannot be read during render.

    This component is server-rendered and then hydrated, so a clock read on the server
    and again in the browser produces two different strings — and React treats a text
    mismatch as a **failed hydration of the whole tree**. It recovers by re-rendering
    client-side, but in the window before that the page has no event handlers attached
    at all: buttons do nothing, and a file input never fires `change`.

    That is exactly how it was found — the phase-7 upload test set a file on the input
    and nothing happened, with a hydration error in the console and no clue in the UI.
    Rendering a placeholder until mounted makes the first client render identical to
    the server's.
  */
  const [now, setNow] = React.useState<number | null>(null);

  React.useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);

  if (!since || now === null) return <>00:00</>;

  const seconds = Math.max(0, Math.floor((now - new Date(since).getTime()) / 1000));
  const minutes = Math.floor(seconds / 60);

  return (
    <>
      {String(minutes).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}
    </>
  );
}

/** Agora's 0–6 scale, collapsed to something worth showing a patient. */
function qualityBand(quality: number): 'unknown' | 'good' | 'fair' | 'poor' {
  if (quality === 0) return 'unknown';
  if (quality <= 2) return 'good';
  if (quality <= 4) return 'fair';
  return 'poor';
}

const MAIN_SHOWN = 'aspect-video w-full bg-black';
const MAIN_HIDDEN = 'absolute bottom-3 right-3 z-10 h-28 w-40 overflow-hidden rounded-md bg-black';
const SELF_SHOWN = 'absolute bottom-3 right-3 z-10 h-28 w-40 overflow-hidden rounded-md bg-black';
