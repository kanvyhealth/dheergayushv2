/**
 * Where the site lives, and the facts about the business that structured data needs.
 *
 * One module rather than an env read at each call site: `sitemap.ts`, `robots.ts`,
 * `metadataBase` and every JSON-LD block have to agree on the origin, and three of them
 * silently produce nonsense when they do not — a sitemap of `localhost` URLs submitted
 * to Search Console, canonical tags pointing at the wrong host, structured data a
 * validator rejects.
 */

/**
 * The public origin, no trailing slash.
 *
 * Falls back to localhost so `pnpm dev` and the e2e suite work unconfigured. In
 * production the variable is set; the consequence of forgetting is visible immediately
 * in `/sitemap.xml`, which is why this is a fallback rather than a hard failure.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'
).replace(/\/+$/, '');

export function absolute(path: string): string {
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

/**
 * The legal entity, for `Organization` structured data.
 *
 * A health platform is one of the categories where search engines look for a real
 * organisation behind the pages, and where a patient reasonably wants to know who they
 * are handing symptoms to.
 */
export const ORGANISATION = {
  legalName: 'DHEERGAYUSH INDIA PRIVATE LIMITED',
  name: 'Dheergayush',
  url: SITE_URL,
  description:
    'Ayurvedic telemedicine and pharmacy. Video consultations with certified Vaidyas, ' +
    'digital prescriptions, and authentic Ayurvedic medicines delivered across India.',
  areaServed: 'IN',
  registeredAddress:
    '21-8-89, Revenue Ward 46, Satyanarayanapuram, Vijayawada Urban, Krishna District – 520011, Andhra Pradesh, India.',
  supportEmail: 'support@dheergayush.net',
  supportPhone: '+91 7842736777',
  supportPhoneDisplay: '7842736777',
} as const;

/**
 * Emits a JSON-LD block.
 *
 * `dangerouslySetInnerHTML` is unavoidable for `application/ld+json` — React escapes
 * text children, and an escaped `&` or `<` makes the JSON unparseable to a crawler. The
 * `<` is replaced instead, which is the injection that actually matters here: a product
 * name containing `</script>` would otherwise close the tag and run whatever followed.
 */
export function jsonLd(data: Record<string, unknown>): {
  type: 'application/ld+json';
  html: { __html: string };
} {
  return {
    type: 'application/ld+json',
    html: { __html: JSON.stringify(data).replace(/</g, '\\u003c') },
  };
}
