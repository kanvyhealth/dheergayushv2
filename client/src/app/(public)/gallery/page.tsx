import { palette, scales } from '@dheergayush/tokens';
import { getTranslations } from 'next-intl/server';

import { GalleryBody } from './gallery-client';

/**
 * The component gallery.
 *
 * Every screen in the product inherits from these primitives, so this page is both
 * the reference for a human and the surface the phase-2 verification drives: it reads
 * `--dg-saffron` out of a real browser, confirms Fraunces and Inter actually loaded,
 * runs an axe scan, and tabs through every interactive element checking the focus
 * ring is visible.
 */
const STOPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const;

export default async function GalleryPage(): Promise<React.ReactElement> {
  const t = await getTranslations('gallery');

  return (
    <main id="main" className="dg-shell py-16">
      <h1 className="font-display text-4xl text-dg-text">{t('heading')}</h1>
      <p className="mt-3 max-w-2xl text-dg-text-muted">{t('intro')}</p>

      <section aria-labelledby="palette-heading" className="mt-12">
        <h2 id="palette-heading" className="font-display text-2xl text-dg-text">
          {t('tokensHeading')}
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-dg-text-muted">{t('tokensIntro')}</p>

        <div className="mt-4 flex flex-col gap-4">
          {Object.entries(palette).map(([name, base]) => (
            <div key={name} data-testid={`palette-${name}`} data-base={base}>
              <div className="flex items-baseline justify-between">
                <h3 className="text-sm font-semibold text-dg-text">{name}</h3>
                <code className="font-mono text-xs text-dg-text-muted">{base}</code>
              </div>

              <div className="mt-1 flex overflow-hidden rounded-md border border-dg-border">
                {STOPS.map((stop) => {
                  const hex = scales[name as keyof typeof scales][stop];
                  return (
                    <div
                      key={stop}
                      // The value comes from the token package, so this is a token
                      // reference rather than a hardcoded hex — the one place an
                      // inline style is the honest way to render a swatch.
                      style={{ backgroundColor: `var(--dg-${name}-${stop})` }}
                      className="h-10 flex-1"
                      title={`--dg-${name}-${stop}: ${hex}`}
                    >
                      <span className="sr-only">{`${name} ${stop} ${hex}`}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      <GalleryBody />
    </main>
  );
}
