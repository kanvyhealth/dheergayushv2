'use client';

import * as React from 'react';
import type {
  IAgoraRTCClient,
  IAgoraRTCRemoteUser,
  ICameraVideoTrack,
  IMicrophoneAudioTrack,
} from 'agora-rtc-sdk-ng';

/**
 * The Agora RTC session, as a hook.
 *
 * Everything the SDK touches is behind this file. The reason is not tidiness — it is
 * that `agora-rtc-sdk-ng` reaches for `window` and `navigator` at import time, so it
 * cannot be imported at module scope in an app that server-renders. It is loaded with a
 * dynamic `import()` inside the effect, which also keeps ~600kB out of the bundle of
 * every page that is not a call.
 */

export type CallPhase =
  | 'idle'
  | 'requesting_media'
  | 'connecting'
  | 'connected'
  | 'failed';

/** Maps onto `ConsultationFailureReason` so a failure can be reported as-is. */
export type CallFailure = 'token_error' | 'join_failed' | 'no_peer' | null;

export interface CallState {
  phase: CallPhase;
  failure: CallFailure;
  /** The other party is publishing. Until this is true the call is one-sided. */
  hasRemote: boolean;
  micOn: boolean;
  cameraOn: boolean;
  /** True when the call connected without a camera track. */
  cameraUnavailable: boolean;
  /** 0 unknown, 1 excellent … 6 down. Agora's own scale, uplink and downlink merged. */
  quality: number;
  /** True when the browser refused to start audio without a gesture. */
  autoplayBlocked: boolean;
}

export interface CallCredentials {
  appId: string;
  channel: string;
  token: string;
  uid: number;
}

export interface CallHandle extends CallState {
  localRef: React.RefObject<HTMLDivElement | null>;
  remoteRef: React.RefObject<HTMLDivElement | null>;
  toggleMic: () => Promise<void>;
  toggleCamera: () => Promise<void>;
  /** Retries audio playback after the user has interacted with the page. */
  unblockAudio: () => void;
}

const INITIAL: CallState = {
  phase: 'idle',
  failure: null,
  hasRemote: false,
  micOn: true,
  cameraOn: true,
  cameraUnavailable: false,
  quality: 0,
  autoplayBlocked: false,
};

/**
 * Joins `credentials.channel` for as long as the component is mounted.
 *
 * Pass `null` to stay out of the call — that is the state the page is in before the
 * consultation is joinable, and before an app id is configured at all.
 */
export function useAgoraCall(credentials: CallCredentials | null): CallHandle {
  const [state, setState] = React.useState<CallState>(INITIAL);

  const localRef = React.useRef<HTMLDivElement | null>(null);
  const remoteRef = React.useRef<HTMLDivElement | null>(null);

  const clientRef = React.useRef<IAgoraRTCClient | null>(null);
  const micRef = React.useRef<IMicrophoneAudioTrack | null>(null);
  const cameraRef = React.useRef<ICameraVideoTrack | null>(null);

  const patch = React.useCallback(
    (next: Partial<CallState>) => setState((current) => ({ ...current, ...next })),
    [],
  );

  const key = credentials
    ? `${credentials.appId}|${credentials.channel}|${credentials.uid}|${credentials.token}`
    : '';

  React.useEffect(() => {
    if (!credentials || !credentials.appId || !credentials.token) return;

    let cancelled = false;

    // Declared here so cleanup can reach them even if the async body is abandoned
    // partway through — a half-joined call that is never left holds the camera on.
    let client: IAgoraRTCClient | null = null;
    let mic: IMicrophoneAudioTrack | null = null;
    let camera: ICameraVideoTrack | null = null;

    async function connect(): Promise<void> {
      const { default: AgoraRTC } = await import('agora-rtc-sdk-ng');
      if (cancelled) return;

      // The SDK logs a great deal at info level, including channel names and uids.
      AgoraRTC.setLogLevel(3);

      /*
        Autoplay policy. A browser will not start audio without a user gesture, and
        Agora surfaces that here rather than throwing — so without this handler the
        call connects, the remote video plays, and the patient hears nothing with no
        indication why. The button the flag raises is the gesture.
      */
      AgoraRTC.onAutoplayFailed = (): void => {
        if (!cancelled) patch({ autoplayBlocked: true });
      };

      client = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
      clientRef.current = client;

      client.on('user-published', (user, mediaType) => {
        void (async () => {
          await client?.subscribe(user, mediaType);
          if (cancelled) return;

          if (mediaType === 'video' && remoteRef.current) {
            user.videoTrack?.play(remoteRef.current);
          }
          if (mediaType === 'audio') {
            user.audioTrack?.play();
          }

          patch({ hasRemote: true });
        })();
      });

      client.on('user-unpublished', (_user: IAgoraRTCRemoteUser) => {
        // Not a failure. The peer muted their camera, or their network dipped — the
        // grace window on the server is what decides whether the call is over.
        patch({ hasRemote: (client?.remoteUsers.length ?? 0) > 0 });
      });

      client.on('user-left', () => {
        patch({ hasRemote: (client?.remoteUsers.length ?? 0) > 0 });
      });

      client.on('network-quality', (stats) => {
        // The worse of the two directions. A perfect downlink is no comfort to
        // somebody whose uplink is dropping every other frame.
        patch({ quality: Math.max(stats.uplinkNetworkQuality, stats.downlinkNetworkQuality) });
      });

      patch({ phase: 'requesting_media', failure: null });

      try {
        mic = await AgoraRTC.createMicrophoneAudioTrack();
      } catch {
        // No microphone means no call. A missing camera is handled below — audio-only
        // telemedicine is still useful.
        if (!cancelled) patch({ phase: 'failed', failure: 'join_failed' });
        return;
      }

      try {
        camera = await AgoraRTC.createCameraVideoTrack();
      } catch {
        // Camera held by another app, disabled in Windows privacy settings, or absent.
        // Continue with audio rather than failing a consultation the server already
        // marked `in_call`.
        camera = null;
        if (!cancelled) patch({ cameraOn: false, cameraUnavailable: true });
      }

      if (cancelled) {
        mic?.close();
        camera?.close();
        return;
      }

      micRef.current = mic;
      cameraRef.current = camera;

      if (camera && localRef.current) camera.play(localRef.current);

      patch({ phase: 'connecting' });

      try {
        await client.join(
          credentials!.appId,
          credentials!.channel,
          credentials!.token,
          credentials!.uid,
        );
        await client.publish(camera ? [mic, camera] : [mic]);
      } catch (error) {
        if (cancelled) return;

        // Agora's token errors are worth separating: a rejected token is a server-side
        // problem the patient can do nothing about and which owes them a refund, while
        // a failed join may be a network they can retry.
        const failure = isTokenError(error) ? 'token_error' : 'join_failed';
        patch({ phase: 'failed', failure });
        return;
      }

      if (!cancelled) patch({ phase: 'connected' });
    }

    void connect();

    return () => {
      cancelled = true;

      // Order matters: unpublish before closing, or the SDK logs an error and the
      // camera light can stay on until the tab is closed.
      void (async () => {
        try {
          if (client && (mic || camera)) {
            await client.unpublish([mic, camera].filter(Boolean) as never);
          }
        } catch {
          // Leaving a channel that already dropped is not worth surfacing.
        }

        mic?.close();
        camera?.close();
        await client?.leave().catch(() => undefined);
      })();

      clientRef.current = null;
      micRef.current = null;
      cameraRef.current = null;
      setState(INITIAL);
    };
    // `key` collapses the credential object so a re-render with an equal-but-new object
    // does not tear the call down and rebuild it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, patch]);

  const toggleMic = React.useCallback(async (): Promise<void> => {
    const track = micRef.current;
    if (!track) return;

    const next = !track.enabled;
    await track.setEnabled(next);
    setState((current) => ({ ...current, micOn: next }));
  }, []);

  const toggleCamera = React.useCallback(async (): Promise<void> => {
    let track = cameraRef.current;
    const client = clientRef.current;

    if (!track) {
      if (!client) return;

      try {
        const { default: AgoraRTC } = await import('agora-rtc-sdk-ng');
        track = await AgoraRTC.createCameraVideoTrack();
        cameraRef.current = track;
        if (localRef.current) track.play(localRef.current);
        await client.publish([track]);
        setState((current) => ({
          ...current,
          cameraOn: true,
          cameraUnavailable: false,
        }));
        return;
      } catch {
        setState((current) => ({ ...current, cameraUnavailable: true, cameraOn: false }));
        return;
      }
    }

    const next = !track.enabled;
    await track.setEnabled(next);
    setState((current) => ({ ...current, cameraOn: next }));
  }, []);

  const unblockAudio = React.useCallback((): void => {
    for (const user of clientRef.current?.remoteUsers ?? []) {
      user.audioTrack?.play();
    }
    setState((current) => ({ ...current, autoplayBlocked: false }));
  }, []);

  return { ...state, localRef, remoteRef, toggleMic, toggleCamera, unblockAudio };
}

/**
 * Whether Agora rejected the token itself.
 *
 * Matched on the code, never the message — the same rule the API applies to its own
 * errors. `CAN_NOT_GET_GATEWAY_SERVER` is what a dynamic-key project returns for an
 * invalid or expired token, which is the shape of every sandbox token this build mints.
 */
function isTokenError(error: unknown): boolean {
  const code = (error as { code?: unknown }).code;
  return (
    typeof code === 'string' &&
    ['CAN_NOT_GET_GATEWAY_SERVER', 'INVALID_PARAMS', 'OPERATION_ABORTED'].includes(code)
  );
}
