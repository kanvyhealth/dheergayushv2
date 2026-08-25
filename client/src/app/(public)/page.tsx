import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { ArrowRight, Check, Circle } from 'lucide-react';

import { AboutVisual } from '@/components/landing/about-visual';
import { HeroVideo } from '@/components/landing/hero-video';
import { RemedyVisual } from '@/components/landing/remedy-visual';

/**
 * Public marketing home.
 *
 * Light brand palette only — ivory surface, saffron accents, tulsi for secondary
 * emphasis. No dark-theme bands; OS dark mode must not flip this page either
 * (`color-scheme: light` on `.landing-theme` and the root viewport).
 *
 * Server-rendered so crawlers see the pitch without running JS. The store catalogue
 * lives at `/store` — this page only links there.
 */
export default async function HomePage(): Promise<React.ReactElement> {
  const t = await getTranslations('home');
  const features = [
    ['consultation', t('featureConsultTitle'), t('featureConsultBody')],
    ['prescription', t('featurePrescriptionTitle'), t('featurePrescriptionBody')],
    ['medicine', t('featurePharmacyTitle'), t('featurePharmacyBody')],
  ] as const;
  const steps = [
    [t('stepOneTitle'), t('stepOneBody')],
    [t('stepTwoTitle'), t('stepTwoBody')],
    [t('stepThreeTitle'), t('stepThreeBody')],
  ];

  return (
    <main id="main">
      <section className="border-b border-dg-border-subtle bg-dg-surface text-dg-ink-900">
        <div className="dg-shell grid items-center gap-12 py-16 md:grid-cols-[1.05fr_0.95fr] md:py-24">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-dg-saffron-600">{t('eyebrow')}</p>
            <h1
              data-testid="hero-headline"
              className="font-display mt-5 max-w-3xl text-5xl leading-[0.98] text-dg-ink-900 md:text-7xl"
            >
              {t('heading')}{' '}
              <span className="text-dg-saffron-600">{t('headingAccent')}</span>
            </h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-dg-text-muted">{t('intro')}</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/doctors" className="landing-primary-btn min-h-touch px-6">
                {t('primaryCta')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link href="/store" className="landing-outline-btn min-h-touch px-6">
                {t('secondaryCta')}
              </Link>
            </div>
            <div className="mt-12 grid gap-4 border-t border-dg-border-subtle pt-5 text-sm text-dg-text-muted sm:grid-cols-3">
              {[t('heroFeatureNatural'), t('heroFeatureBalance'), t('heroFeatureEfficient')].map(
                (item) => (
                  <span key={item} className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-dg-saffron-600" aria-hidden="true" />
                    {item}
                  </span>
                ),
              )}
            </div>
          </div>
          <HeroVideo />
        </div>
      </section>

      <section className="bg-dg-manuscript-100 py-16 md:py-24">
        <div className="dg-shell">
          <p className="text-xs uppercase tracking-[0.2em] text-dg-tulsi-700">{t('featuresEyebrow')}</p>
          <h2 className="font-display mt-4 max-w-2xl text-4xl leading-tight text-dg-ink-900 md:text-5xl">
            {t('featuresHeading')}
          </h2>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {features.map(([kind, title, body], index) => (
              <article key={kind} className="landing-card overflow-hidden">
                <div className="bg-dg-saffron-50 px-6 pt-6">
                  <RemedyVisual kind={kind} className="mx-auto h-36 w-36" />
                </div>
                <div className="p-6">
                  <p className="text-xs uppercase tracking-[0.16em] text-dg-text-muted">
                    0{index + 1}
                  </p>
                  <h3 className="font-display mt-3 text-2xl text-dg-ink-900">{title}</h3>
                  <p className="mt-3 leading-7 text-dg-text-muted">{body}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="border-y border-dg-border-subtle bg-dg-surface py-16 md:py-24">
        <div className="dg-shell grid items-center gap-12 md:grid-cols-2">
          <AboutVisual />
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-dg-tulsi-700">{t('aboutEyebrow')}</p>
            <h2 className="font-display mt-4 text-4xl leading-tight text-dg-ink-900 md:text-5xl">
              {t('aboutHeading')}
            </h2>
            <p className="mt-6 max-w-xl text-lg leading-8 text-dg-text-muted">{t('aboutBody')}</p>
            <Link
              href="/doctors"
              className="mt-8 inline-flex items-center gap-2 text-sm font-medium text-dg-tulsi-800 underline underline-offset-4"
            >
              {t('aboutCta')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="bg-dg-manuscript-100 py-16 text-dg-ink-900 md:py-24">
        <div className="dg-shell">
          <p className="text-xs uppercase tracking-[0.2em] text-dg-saffron-600">{t('stepsEyebrow')}</p>
          <h2 className="font-display mt-4 text-4xl md:text-5xl">{t('stepsHeading')}</h2>
          <div className="mt-12 grid gap-8 md:grid-cols-3">
            {steps.map(([title, body], index) => (
              <div key={title} className="border-t border-dg-border-subtle pt-5">
                <div className="flex items-center gap-3 text-dg-saffron-600">
                  <Circle className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span className="text-xs uppercase tracking-[0.16em]">0{index + 1}</span>
                </div>
                <h3 className="font-display mt-5 text-2xl text-dg-ink-900">{title}</h3>
                <p className="mt-3 leading-7 text-dg-text-muted">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-dg-saffron-500 py-14 text-center text-white md:py-20">
        <div className="dg-shell">
          <p className="text-xs uppercase tracking-[0.2em] text-white/90">{t('closingEyebrow')}</p>
          <h2 className="font-display mx-auto mt-4 max-w-2xl text-4xl leading-tight md:text-5xl">
            {t('closingHeading')}
          </h2>
          <p className="mt-4 text-lg text-white/95">{t('closingBody')}</p>
          <Link
            href="/doctors"
            className="landing-outline-btn mt-8 min-h-touch border-white/70 px-6 text-white hover:bg-white/10"
          >
            {t('primaryCta')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </main>
  );
}
