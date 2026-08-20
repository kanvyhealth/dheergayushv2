'use client';

import * as React from 'react';

/**
 * Ringtone, desktop notification and the spoken alert (task 14).
 *
 * All three fire off *a consultation id*, not off a socket event. A ring recovered by
 * polling after the socket dropped has to alert exactly as loudly as one that arrived
 * instantly — a doctor cannot be expected to know which mechanism found it, and the
 * whole point of the phase is that they always find out.
 *
 * **The ringtone is synthesised, not a file.** Two reasons. It needs no asset, no
 * bundling and no cache header; and a WebAudio oscillator can be started and stopped
 * precisely, so a ring that is answered stops immediately rather than playing out the
 * rest of a loop over the start of the consultation.
 */

export interface RingAlert {
  soundOn: boolean;
  toggleSound: () => void;
  canAskForNotifications: boolean;
  askForNotifications: () => Promise<void>;
}

/** A two-tone pattern, roughly the Indian landline cadence: 0.4s on, 0.2s off, twice. */
const PATTERN_MS = 2_400;

export function useRingAlert(
  consultationId: string | null,
  copy: { spoken: string; notificationTitle: string; notificationBody: string },
): RingAlert {
  const [soundOn, setSoundOn] = React.useState(true);
  const [permission, setPermission] = React.useState<NotificationPermission | 'unsupported'>(
    'unsupported',
  );

  const contextRef = React.useRef<AudioContext | null>(null);
  // Which consultation we have already announced. Without this, every poll that
  // re-renders the panel would speak over the previous announcement.
  const announced = React.useRef<string | null>(null);

  React.useEffect(() => {
    setPermission(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
  }, []);

  // ------------------------------------------------------------------ the tone --

  React.useEffect(() => {
    if (!consultationId || !soundOn) return;

    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    const context = contextRef.current ?? new AudioContext();
    contextRef.current = context;

    const chime = (): void => {
      if (cancelled || context.state === 'closed') return;

      // Resumed on every ring: a context created before any user gesture starts
      // suspended, and stays that way until the doctor interacts with the page.
      void context.resume().catch(() => undefined);

      for (const [index, at] of [0, 0.6].entries()) {
        const oscillator = context.createOscillator();
        const gain = context.createGain();

        oscillator.type = 'sine';
        oscillator.frequency.value = index === 0 ? 660 : 520;

        // Ramped rather than switched. A square-edged gain change is an audible click,
        // and a clicking ringtone reads as a broken page.
        gain.gain.setValueAtTime(0, context.currentTime + at);
        gain.gain.linearRampToValueAtTime(0.18, context.currentTime + at + 0.03);
        gain.gain.linearRampToValueAtTime(0, context.currentTime + at + 0.4);

        oscillator.connect(gain).connect(context.destination);
        oscillator.start(context.currentTime + at);
        oscillator.stop(context.currentTime + at + 0.42);
      }
    };

    chime();
    timer = setInterval(chime, PATTERN_MS);

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [consultationId, soundOn]);

  // ------------------------------------------- the notification and the voice --

  React.useEffect(() => {
    if (!consultationId || announced.current === consultationId) return;
    announced.current = consultationId;

    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification(copy.notificationTitle, {
          body: copy.notificationBody,
          // Collapses onto itself, so a doctor away from their desk for a minute comes
          // back to one notification rather than twenty.
          tag: 'dheergayush-ring',
          requireInteraction: true,
        });
      } catch {
        // Some browsers throw here when the page is not in a service-worker context.
        // A missing notification is not worth breaking the panel over.
      }
    }

    // The v1 spoken alert, kept because doctors relied on it: it reaches somebody who
    // is across the room and not looking at the screen.
    if (typeof speechSynthesis !== 'undefined') {
      try {
        const utterance = new SpeechSynthesisUtterance(copy.spoken);
        utterance.rate = 0.95;
        speechSynthesis.speak(utterance);
      } catch {
        // Speech synthesis is unavailable in some hardened browsers and in headless
        // Chromium. The ringtone and the notification still fired.
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consultationId]);

  // Reset once nobody is calling, so the *next* ring announces again.
  React.useEffect(() => {
    if (!consultationId) announced.current = null;
  }, [consultationId]);

  React.useEffect(() => {
    return () => {
      void contextRef.current?.close().catch(() => undefined);
      contextRef.current = null;
    };
  }, []);

  const askForNotifications = React.useCallback(async (): Promise<void> => {
    if (typeof Notification === 'undefined') return;
    setPermission(await Notification.requestPermission());
  }, []);

  return {
    soundOn,
    toggleSound: () => setSoundOn((on) => !on),
    canAskForNotifications: permission === 'default',
    askForNotifications,
  };
}
