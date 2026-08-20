import type { MetadataRoute } from 'next';

import { anonymousApi } from '@/lib/session';
import { absolute } from '@/lib/site';

/**
 * `sitemap.xml` (phase 10, task 18).
 *
 * Generated from the API rather than written by hand, so a product added in the admin
 * screen is crawlable without anybody remembering this file exists.
 *
 * **Regenerated hourly, not per request.** A crawler hitting an uncached sitemap makes
 * the API page through the whole catalogue on demand, which is a self-inflicted load
 * spike triggered by someone else's schedule.
 *
 * **A failed fetch yields the static pages, not a 500.** An empty or missing sitemap is
 * read by a crawler as "this site has nothing", and that state can persist for weeks
 * after the underlying outage is over. The static half is always correct and always
 * available, so it is what the failure falls back to.
 */
export const revalidate = 3600;

const STATIC_PAGES: { path: string; priority: number; changeFrequency: Frequency }[] = [
  { path: '/', priority: 1, changeFrequency: 'weekly' },
  { path: '/doctors', priority: 0.9, changeFrequency: 'daily' },
  { path: '/cmes', priority: 0.85, changeFrequency: 'weekly' },
  { path: '/elibrary', priority: 0.85, changeFrequency: 'weekly' },
  { path: '/store', priority: 0.9, changeFrequency: 'daily' },
  { path: '/privacy', priority: 0.4, changeFrequency: 'yearly' },
  { path: '/terms', priority: 0.4, changeFrequency: 'yearly' },
  { path: '/refund-policy', priority: 0.4, changeFrequency: 'yearly' },
  { path: '/delete-account', priority: 0.4, changeFrequency: 'yearly' },
  { path: '/support', priority: 0.5, changeFrequency: 'yearly' },
  { path: '/contact', priority: 0.5, changeFrequency: 'yearly' },
  { path: '/join-as-doctor', priority: 0.6, changeFrequency: 'monthly' },
];

type Frequency = NonNullable<MetadataRoute.Sitemap[number]['changeFrequency']>;

/** How many pages of each listing to walk. 20 × 50 is 1000 URLs of each kind. */
const MAX_PAGES = 20;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  const entries: MetadataRoute.Sitemap = STATIC_PAGES.map((page) => ({
    url: absolute(page.path),
    lastModified: now,
    changeFrequency: page.changeFrequency,
    priority: page.priority,
  }));

  const [products, doctors] = await Promise.all([productUrls(), doctorUrls()]);

  return [...entries, ...products, ...doctors];
}

async function productUrls(): Promise<MetadataRoute.Sitemap> {
  const api = anonymousApi();
  const urls: MetadataRoute.Sitemap = [];

  try {
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const result = await api.listPublicProducts({ page, limit: 50 });

      for (const product of result.data) {
        urls.push({
          url: absolute(`/store/${product.slug}`),
          changeFrequency: 'weekly',
          priority: 0.7,
        });
      }

      if (urls.length >= result.meta.total || result.data.length === 0) break;
    }
  } catch {
    // See the note on the default export: static pages beat no sitemap.
    return urls;
  }

  return urls;
}

async function doctorUrls(): Promise<MetadataRoute.Sitemap> {
  const api = anonymousApi();
  const urls: MetadataRoute.Sitemap = [];

  try {
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const result = await api.listPublicDoctors({ page, limit: 50 });

      for (const doctor of result.data) {
        urls.push({
          url: absolute(`/doctors/${doctor.id}`),
          changeFrequency: 'weekly',
          priority: 0.8,
        });
      }

      if (urls.length >= result.meta.total || result.data.length === 0) break;
    }
  } catch {
    return urls;
  }

  return urls;
}
