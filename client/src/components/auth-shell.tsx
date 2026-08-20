import { BadgeCheck, Leaf, ShieldCheck } from 'lucide-react';

import { BrandLogo } from '@/components/brand-logo';
import { Mandala } from '@/components/landing/mandala';

/**
 * The frame the sign-in and registration screens share.
 *
 * They were a glass panel floating on a field of drifting orbs — a treatment built for
 * the dark theme, and on ivory a translucent card over a blurred stain reads as an
 * unfinished page. This is a split instead: the brand holds the left half on deep green,
 * the form gets a plain white card on the right, and below `lg` the green panel drops
 * away entirely rather than stacking a decorative block above the only control on the
 * screen.
 *
 * The reassurance marks are on the green side deliberately. Somebody handing a health
 * platform their mobile number wants to see who is asking before they type it, and that
 * is a different job from the form's own labels.
 */
export function AuthShell({
  heading,
  children,
  footNote,
  panelHeading,
  panelBody,
  marks,
  wide = false,
}: {
  heading: string;
  children: React.ReactNode;
  /** The emergency notice. Sits under the card, outside it. */
  footNote: string;
  panelHeading: string;
  panelBody: string;
  marks: string[];
  /**
   * Wider form column for dense screens (practitioner registration). Keeps the
   * patient/login card narrow; only the long forms need the extra width.
   */
  wide?: boolean;
}): React.ReactElement {
  const markIcons = [BadgeCheck, ShieldCheck, Leaf];

  return (
    <main
      id="main"
      className={
        wide
          ? 'grid min-h-dvh lg:grid-cols-[0.85fr_1.15fr]'
          : 'grid min-h-dvh lg:h-dvh lg:grid-cols-[1.1fr_1fr] lg:overflow-hidden'
      }
    >
      {/* ── Brand panel ─────────────────────────────────────────────── */}
      <section className="landing-strip relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-10 xl:p-16">
        <Mandala
          className="landing-mandala landing-mandala-inverse absolute -right-32 top-1/4 h-[32rem] w-[32rem]"
          petals={12}
          rings={4}
        />

        <BrandLogo href="/" size="lg" tone="inverse" className="relative w-fit" />

        <div className="relative max-w-md">
          <h2 className="font-display text-[clamp(1.75rem,2.6vw,2.75rem)] leading-[1.1] text-dg-manuscript-50">
            {panelHeading}
          </h2>
          <p className="mt-5 text-sm leading-relaxed text-dg-manuscript-200">{panelBody}</p>
        </div>

        <ul className="relative flex flex-col gap-4">
          {marks.map((mark, index) => {
            const Icon = markIcons[index % markIcons.length] as React.ComponentType<
              React.SVGProps<SVGSVGElement>
            >;
            return (
              <li key={mark} className="flex items-center gap-3 text-sm text-dg-manuscript-200">
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                {mark}
              </li>
            );
          })}
        </ul>
      </section>

      {/* ── Form ────────────────────────────────────────────────────── */}
      <section
        className={
          wide
            ? 'flex min-h-dvh items-start justify-center bg-dg-surface px-5 py-8 md:px-8 lg:items-center lg:overflow-y-auto lg:py-8'
            : 'flex min-h-dvh items-center justify-center bg-dg-surface px-5 py-8 md:px-10 lg:h-dvh lg:overflow-y-auto lg:py-6'
        }
      >
        <div className={wide ? 'w-full max-w-3xl' : 'w-full max-w-md'}>
          {/* The brand, for the viewport where the green panel is not rendered. */}
          <BrandLogo href="/" size="md" className="mb-6 lg:hidden" />

          <div className="border border-dg-border-subtle bg-dg-surface-raised p-5 shadow-[var(--dg-shadow-md)] md:p-7">
            <h1 className="font-display text-[1.75rem] leading-tight text-dg-ink-900 md:text-3xl">
              {heading}
            </h1>
            <span aria-hidden="true" className="mt-3 mb-5 block h-px w-12 bg-dg-copper-400" />

            {children}
          </div>

          {/*
            Telemedicine Practice Guidelines 2020. The full disclaimer belongs in the
            booking flow, where a patient is minutes from a consultation; here it is the
            short form, because somebody in an emergency must not spend it reading a
            sign-in screen.
          */}
          <p className="mt-5 text-center text-xs leading-relaxed text-dg-text-muted md:text-sm" data-testid="emergency-note">
            {footNote}
          </p>
        </div>
      </section>
    </main>
  );
}
