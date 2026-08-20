import { getRequestConfig } from 'next-intl/server';

/**
 * next-intl request configuration.
 *
 * The UI is English-only in v1, so there is no locale segment in the URL and no
 * negotiation — `en` is returned unconditionally. The point of wiring next-intl now
 * is the discipline it enforces: from this phase on, every user-facing string lives
 * in `messages/en.json` rather than inline in a component (spec Section 5). That
 * makes multilingual in v2 a translation job instead of a refactor of every screen.
 *
 * When a second locale lands, this is where negotiation goes, and `SUPPORTED_LOCALES`
 * is what the middleware will read.
 */
export const SUPPORTED_LOCALES = ['en'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'en';

/** Every timestamp the API returns is UTC; patients read them in this zone. */
export const APP_TIME_ZONE = 'Asia/Kolkata';

export default getRequestConfig(async () => {
  const locale = DEFAULT_LOCALE;

  return {
    locale,
    timeZone: APP_TIME_ZONE,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
