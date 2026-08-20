import { Megaphone } from 'lucide-react';
import type { LandingBannerList } from '@dheergayush/client-ts';

import { DateText, EmptyState, PageHeader, Panel, Pill } from '@/components/ui/primitives';
import { withFreshSession } from '@/lib/session';
import { BannerEditor } from './banner-editor';

export const dynamic = 'force-dynamic';

/**
 * Promotional banners on the landing page.
 *
 * The point of this screen is that promotional content stops being hardcoded in the
 * frontend. A festival sale, a health campaign, a consultation offer — each is a row
 * here with a schedule, and the landing page renders whatever is live at the moment
 * somebody visits.
 *
 * **`live` is computed, never stored.** The list shows every banner including expired
 * and paused ones — an admin needs to see what *was* scheduled, not only what is
 * showing — and the flag beside each says which is which. A stored "is live" boolean
 * would need a sweeper and would be wrong between sweeps, which for a sale means
 * advertising an offer that has ended.
 */
export default async function AdminBannersPage(): Promise<React.ReactElement> {
  const banners = (await withFreshSession((api) =>
    api.adminListBanners({ limit: 50 }, { init: { cache: 'no-store' } }),
  )) as LandingBannerList;

  const live = banners.data.filter((banner) => banner.live);

  return (
    <main id="main" className="dg-shell space-y-5 py-6 md:space-y-6 md:py-8">
      <PageHeader
        icon={Megaphone}
        eyebrow="Public site"
        title="Banners"
        description="Campaign banners on the landing page. Scheduled in Indian time; the site shows whatever is live right now."
        testId="banners-heading"
        actions={
          <Pill tone={live.length > 0 ? 'success' : 'neutral'} testId="banners-live-count">
            {live.length} live now
          </Pill>
        }
      />

      <Panel title="New banner" testId="banner-create">
        <BannerEditor mode="create" />
      </Panel>

      {banners.data.length === 0 ? (
        <Panel>
          <EmptyState
            icon={Megaphone}
            title="No banners yet"
            description="Create one above. Until then the landing page shows its built-in content only."
            testId="banners-empty"
          />
        </Panel>
      ) : (
        <div className="grid gap-4">
          {banners.data.map((banner) => (
            <Panel key={banner.id} testId={`banner-${banner.id}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-display text-lg text-dg-ink-900">{banner.title}</p>
                  {banner.subtitle ? (
                    <p className="mt-0.5 text-sm text-dg-text-muted">{banner.subtitle}</p>
                  ) : null}
                  <p className="mt-1 text-xs text-dg-text-muted">
                    <DateText iso={banner.startsAt} withTime /> –{' '}
                    {banner.endsAt ? <DateText iso={banner.endsAt} withTime /> : 'no end date'} ·
                    priority {banner.priority}
                  </p>
                </div>

                <div className="flex flex-col items-end gap-1.5">
                  <span data-testid={`banner-live-${banner.id}`}>
                    <Pill tone={banner.live ? 'success' : 'neutral'}>
                      {banner.live ? 'Live now' : bannerReason(banner)}
                    </Pill>
                  </span>
                  {!banner.isActive ? <Pill tone="warning">Paused</Pill> : null}
                </div>
              </div>

              {banner.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- admin-supplied source: a signed URL that expires, or an arbitrary host. next/image needs every host in remotePatterns at build time and proxies through the optimiser, neither of which works here.
                <img
                  src={banner.imageUrl}
                  alt={banner.imageAlt ?? ''}
                  className="mt-3 h-32 w-full rounded-lg object-cover"
                />
              ) : null}

              <div className="mt-4 border-t border-dg-border-subtle pt-4">
                <BannerEditor mode="edit" banner={banner} />
              </div>
            </Panel>
          ))}
        </div>
      )}
    </main>
  );
}

/** Why a banner is not showing — the question an admin actually has. */
function bannerReason(banner: { isActive: boolean; startsAt: string; endsAt?: string | null }): string {
  if (!banner.isActive) return 'Paused';
  if (new Date(banner.startsAt) > new Date()) return 'Scheduled';
  if (banner.endsAt && new Date(banner.endsAt) < new Date()) return 'Expired';
  return 'Not showing';
}
