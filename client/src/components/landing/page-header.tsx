import { Mandala } from './mandala';
import { SectionEyebrow } from './section-eyebrow';

/**
 * The header band every public page opens with.
 *
 * This replaced `HeroBackdrop` — two drifting blurred orbs and a grid, which was built
 * for the dark theme. On ivory the orbs read as a stain rather than as light, and the
 * pattern is the generic glowing-gradient hero this redesign is specifically not. The
 * band that replaced it is the same device the landing page uses between sections: a
 * warm ground, a mandala watermark, a copper eyebrow rule and a serif heading.
 *
 * It is also cheaper — one static SVG against three blurred, animated layers.
 */
export function PageHeader({
  eyebrow,
  heading,
  intro,
  children,
  headingTestId,
}: {
  eyebrow?: string;
  heading: string;
  intro?: string;
  /** Breadcrumbs, filters summary, or anything else that belongs under the intro. */
  children?: React.ReactNode;
  headingTestId?: string;
}): React.ReactElement {
  return (
    <section className="relative overflow-hidden border-b border-dg-border-subtle bg-dg-surface-sunken">
      <Mandala
        className="landing-mandala absolute -right-16 -top-16 hidden h-[14rem] w-[14rem] opacity-60 lg:block"
        petals={10}
        rings={3}
      />

      <div className="dg-shell relative py-6 md:py-7">
        {eyebrow ? <SectionEyebrow>{eyebrow}</SectionEyebrow> : null}

        <h1
          data-testid={headingTestId}
          className="font-display mt-2 max-w-3xl text-[clamp(1.625rem,2.8vw,2.25rem)] leading-[1.1] text-dg-ink-900"
        >
          {heading}
        </h1>

        {intro ? (
          <p className="dg-measure mt-2 max-w-xl text-sm leading-relaxed text-dg-text-muted">
            {intro}
          </p>
        ) : null}

        {children ? <div className="mt-4">{children}</div> : null}
      </div>
    </section>
  );
}
