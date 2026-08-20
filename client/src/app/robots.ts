import type { MetadataRoute } from 'next';

import { absolute, SITE_URL } from '@/lib/site';

/**
 * `robots.txt` (phase 10, task 18).
 *
 * The disallow list is the interesting half. Everything under it is either **private
 * health data** or a page that is meaningless without a session, and neither should be
 * crawled — not because a crawler could read them (they are all behind auth) but because
 * a crawler that keeps requesting them fills the error log with 401s and, worse, any URL
 * that ever leaks into a referrer or a shared screenshot becomes an indexed path that
 * says a consultation exists.
 *
 * `/api/` is excluded because Next's route handlers here are the auth callbacks; there
 * is nothing there to index and a crawler hitting a sign-out route is a real nuisance.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/consultations/',
          '/prescriptions/',
          '/reports/',
          '/orders/',
          '/cart',
          '/checkout',
          '/profile',
          '/notifications',
          '/admin/',
          '/doctor/',
          '/sign-in',
        ],
      },
    ],
    sitemap: absolute('/sitemap.xml'),
    host: SITE_URL,
  };
}
