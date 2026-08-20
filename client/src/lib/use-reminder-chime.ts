'use client';

import * as React from 'react';

/**
 * A gentle repeating chime while a medicine reminder modal is open.
 *
 * Synthesised like the doctor ringtone — no asset to bundle — and stopped the moment
 * the patient dismisses the alert rather than playing out a loop.
 */
const PATTERN_MS = 2_800;

export function useReminderChime(active: boolean): void {
  const contextRef = React.useRef<AudioContext | null>(null);

  React.useEffect(() => {
    if (!active) return;

    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    const context = contextRef.current ?? new AudioContext();
    contextRef.current = context;

    const chime = (): void => {
      if (cancelled || context.state === 'closed') return;

      void context.resume().catch(() => undefined);

      // Three soft bells — distinct from the doctor's two-tone ring.
      for (const [index, at] of [0, 0.35, 0.7].entries()) {
        const oscillator = context.createOscillator();
        const gain = context.createGain();

        oscillator.type = 'sine';
        oscillator.frequency.value = index === 1 ? 784 : 880;

        gain.gain.setValueAtTime(0, context.currentTime + at);
        gain.gain.linearRampToValueAtTime(0.14, context.currentTime + at + 0.02);
        gain.gain.linearRampToValueAtTime(0, context.currentTime + at + 0.28);

        oscillator.connect(gain).connect(context.destination);
        oscillator.start(context.currentTime + at);
        oscillator.stop(context.currentTime + at + 0.3);
      }
    };

    chime();
    timer = setInterval(chime, PATTERN_MS);

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [active]);

  React.useEffect(() => {
    return () => {
      void contextRef.current?.close().catch(() => undefined);
      contextRef.current = null;
    };
  }, []);
}
