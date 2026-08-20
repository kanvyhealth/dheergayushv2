'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import type { LandingBanner } from '@dheergayush/client-ts';

/** How long each banner holds before the carousel advances. */
const ROTATE_MS = 7_000;

/**
 * Admin-scheduled campaign banners, at the top of the landing page.
 *
 * The server has already decided which of these are live — active, started, not
 * expired — so this component only decides how to show them. That split matters: a
 * client-side date comparison would use the visitor's clock, and somebody with a wrong
 * system time would see an expired sale.
 *
 * One banner renders as a static strip. More than one rotates, with manual controls and
 * a pause on hover, because an offer that slides away while somebody is reading it is
 * worse than no offer. Rotation stops entirely under `prefers-reduced-motion` — the
 * dots still work, so nothing becomes unreachable.
 */
export function BannerStrip({ banners }: { banners: LandingBanner[] }): React.ReactElement | null {
  const [index, setIndex] = React.useState(0);
  const [paused, setPaused] = React.useState(false);

  const count = banners.length;

  React.useEffect(() => {
    if (count <= 1 || paused) return;

    // Read inside the effect rather than during render: a media query evaluated while
    // rendering differs between the server and the browser, and a hydration mismatch
    // silently removes every event handler on the page.
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const timer = setInterval(() => setIndex((current) => (current + 1) % count), ROTATE_MS);
    return () => clearInterval(timer);
  }, [count, paused]);

  if (count === 0) return null;

  const banner = banners[Math.min(index, count - 1)] as LandingBanner;

  return (
    <section
      aria-label="Offers"
      data-testid="landing-banners"
      className="border-b border-dg-border-subtle bg-dg-clay-50"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="dg-shell flex flex-col items-center gap-4 py-4 md:flex-row md:py-5">
        {banner.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- admin-supplied source: a signed URL that expires, or an arbitrary host. next/image needs every host in remotePatterns at build time and proxies through the optimiser, neither of which works here.
          <img
            src={banner.imageUrl}
            alt={banner.imageAlt ?? ''}
            className="h-20 w-full rounded-lg object-cover md:h-16 md:w-28"
          />
        ) : null}

        <div className="min-w-0 flex-1 text-center md:text-start" aria-live="polite">
          <p className="font-display text-lg text-dg-ink-900" data-testid="banner-title">
            {banner.title}
          </p>
          {banner.subtitle ? (
            <p className="mt-0.5 text-sm text-dg-text-muted">{banner.subtitle}</p>
          ) : null}
          {banner.description ? (
            <p className="mt-1 text-sm text-dg-text-muted">{banner.description}</p>
          ) : null}
        </div>

        <div className="flex items-center gap-3">
          {banner.ctaLabel && banner.ctaHref ? (
            <Link
              href={banner.ctaHref}
              data-testid="banner-cta"
              className="landing-solid-btn min-h-touch shrink-0 px-6"
            >
              {banner.ctaLabel}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : null}

          {count > 1 ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous offer"
                onClick={() => setIndex((current) => (current - 1 + count) % count)}
                className="inline-flex h-touch w-touch items-center justify-center rounded-full border border-dg-border-subtle bg-white text-dg-text-muted"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
              </button>

              <span className="flex gap-1" role="tablist" aria-label="Offers">
                {banners.map((entry, position) => (
                  <button
                    key={entry.id}
                    type="button"
                    role="tab"
                    aria-selected={position === index}
                    aria-label={entry.title}
                    onClick={() => setIndex(position)}
                    className={
                      position === index
                        ? 'h-2 w-6 rounded-full bg-dg-saffron-600'
                        : 'h-2 w-2 rounded-full bg-dg-clay-300'
                    }
                  />
                ))}
              </span>

              <button
                type="button"
                aria-label="Next offer"
                onClick={() => setIndex((current) => (current + 1) % count)}
                className="inline-flex h-touch w-touch items-center justify-center rounded-full border border-dg-border-subtle bg-white text-dg-text-muted"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
