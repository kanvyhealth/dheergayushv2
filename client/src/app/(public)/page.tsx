import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Badge } from '@dheergayush/ui';
import type { FacetEntry, Product, ProductCategory, ProductSort } from '@dheergayush/client-ts';

import { PageHeader } from '@/components/landing/page-header';
import { ProductImage } from '@/components/store/product-image';
import { anonymousApi } from '@/lib/session';

/**
 * The catalogue listing.
 *
 * **Server-rendered, and that is the whole point of the page** (task 5). v1 renders its
 * catalogue in the browser, so a crawler sees an empty shell and none of it is
 * indexable — for a pharmacy, that is most of the traffic. The phase-8 spec fetches
 * this URL with no browser at all and asserts product names are in the bytes, which is
 * the only form of the check a refactor to a client-side fetch cannot quietly pass.
 *
 * `revalidate: 300` because a catalogue changes when somebody edits it, not per
 * request. Prices are the one thing that must never be stale, and they are not: the
 * **cart** re-reads them live on every render, so a five-minute-old listing can show a
 * price that is no longer charged but cannot cause one to be charged.
 *
 * **The filters are links, not client state.** Every combination is a real URL that can
 * be shared, bookmarked and crawled, and the back button works for free — the same
 * decision as the doctor search in phase 4.
 */
export const revalidate = 300;

interface Search {
  category?: string;
  brand?: string;
  q?: string;
  sort?: string;
  maxPrice?: string;
}

const CACHED = { init: { next: { revalidate: 300 } } };

async function load(search: Search): Promise<{
  products: Product[];
  total: number;
  categories: FacetEntry[];
  brands: FacetEntry[];
}> {
  const api = anonymousApi();

  const [listing, categories, brands] = await Promise.all([
    api.listPublicProducts(
      {
        limit: 24,
        ...(search.category ? { category: search.category as ProductCategory } : {}),
        ...(search.brand ? { brand: search.brand } : {}),
        ...(search.q ? { q: search.q } : {}),
        ...(search.sort ? { sort: search.sort as ProductSort } : {}),
        ...(search.maxPrice ? { maxPrice: Number(search.maxPrice) } : {}),
      },
      CACHED,
    ),
    api.listCategories(CACHED),
    api.listBrands(CACHED),
  ]);

  return {
    products: listing.data,
    total: listing.meta.total,
    categories: categories.data,
    brands: brands.data,
  };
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
      <section className="border-b border-dg-border-subtle bg-dg-ink-900 text-dg-manuscript-50">
        <div className="dg-shell grid items-center gap-12 py-16 md:grid-cols-[1.05fr_0.95fr] md:py-24">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-dg-copper-300">{t('eyebrow')}</p>
            <h1 className="font-display mt-5 max-w-3xl text-5xl leading-[0.98] md:text-7xl">{t('heading')} <span className="text-dg-copper-300">{t('headingAccent')}</span></h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-dg-manuscript-200">{t('intro')}</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/doctors" className="landing-primary-btn min-h-touch px-6">{t('primaryCta')} <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
              <Link href="/store" className="landing-outline-btn min-h-touch border-dg-manuscript-200/40 px-6 text-dg-manuscript-50">{t('secondaryCta')}</Link>
            </div>
            <div className="mt-12 grid gap-4 border-t border-dg-manuscript-200/20 pt-5 text-sm text-dg-manuscript-200 sm:grid-cols-3">
              {[t('heroFeatureNatural'), t('heroFeatureBalance'), t('heroFeatureEfficient')].map((item) => <span key={item} className="flex items-center gap-2"><Check className="h-4 w-4 text-dg-copper-300" />{item}</span>)}
            </div>
          </div>
          <HeroVideo />
        </div>
      </section>

      <section className="bg-dg-surface py-16 md:py-24">
        <div className="dg-shell">
          <p className="text-xs uppercase tracking-[0.2em] text-dg-tulsi-700">{t('featuresEyebrow')}</p>
          <h2 className="font-display mt-4 max-w-2xl text-4xl leading-tight text-dg-ink-900 md:text-5xl">{t('featuresHeading')}</h2>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {features.map(([kind, title, body], index) => <article key={kind} className="landing-card overflow-hidden"><div className="bg-dg-tulsi-900 px-6 pt-6"><RemedyVisual kind={kind} tone="inverse" className="mx-auto h-36 w-36" /></div><div className="p-6"><p className="text-xs uppercase tracking-[0.16em] text-dg-text-muted">0{index + 1}</p><h3 className="font-display mt-3 text-2xl text-dg-ink-900">{title}</h3><p className="mt-3 leading-7 text-dg-text-muted">{body}</p></div></article>)}
          </div>
        </div>
      </section>

      <section className="border-y border-dg-border-subtle bg-dg-manuscript-100 py-16 md:py-24"><div className="dg-shell grid items-center gap-12 md:grid-cols-2"><AboutVisual /><div><p className="text-xs uppercase tracking-[0.2em] text-dg-tulsi-700">{t('aboutEyebrow')}</p><h2 className="font-display mt-4 text-4xl leading-tight text-dg-ink-900 md:text-5xl">{t('aboutHeading')}</h2><p className="mt-6 max-w-xl text-lg leading-8 text-dg-text-muted">{t('aboutBody')}</p><Link href="/doctors" className="mt-8 inline-flex items-center gap-2 text-sm font-medium text-dg-tulsi-800 underline underline-offset-4">{t('aboutCta')} <ArrowRight className="h-4 w-4" /></Link></div></div></section>

      <section id="how-it-works" className="bg-dg-tulsi-900 py-16 text-dg-manuscript-50 md:py-24"><div className="dg-shell"><p className="text-xs uppercase tracking-[0.2em] text-dg-copper-300">{t('stepsEyebrow')}</p><h2 className="font-display mt-4 text-4xl md:text-5xl">{t('stepsHeading')}</h2><div className="mt-12 grid gap-8 md:grid-cols-3">{steps.map(([title, body], index) => <div key={title} className="border-t border-dg-manuscript-200/30 pt-5"><div className="flex items-center gap-3 text-dg-copper-300"><Circle className="h-4 w-4 fill-current" /><span className="text-xs uppercase tracking-[0.16em]">0{index + 1}</span></div><h3 className="font-display mt-5 text-2xl">{title}</h3><p className="mt-3 leading-7 text-dg-manuscript-200">{body}</p></div>)}</div></div></section>

      <section className="bg-dg-copper-400 py-14 text-center text-dg-ink-900 md:py-20"><div className="dg-shell"><p className="text-xs uppercase tracking-[0.2em]">{t('closingEyebrow')}</p><h2 className="font-display mx-auto mt-4 max-w-2xl text-4xl leading-tight md:text-5xl">{t('closingHeading')}</h2><p className="mt-4 text-lg">{t('closingBody')}</p><Link href="/doctors" className="landing-dark-btn mt-8 min-h-touch px-6">{t('primaryCta')} <ArrowRight className="h-4 w-4" /></Link></div></section>
    </main>
  );
}
}

export default async function StorePage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}): Promise<React.ReactElement> {
  const t = await getTranslations('store');
  const search = await searchParams;
  const { products, total, categories, brands } = await load(search);

  return (
    <main id="main">
      <PageHeader
        eyebrow={t('eyebrow')}
        heading={t('heading')}
        intro={t('intro')}
        headingTestId="store-heading"
      />

      <div className="dg-shell grid gap-8 py-5 md:grid-cols-[15rem_1fr] md:py-6">
        <aside aria-label={t('filtersLabel')} data-testid="store-filters">
          <FacetGroup
            label={t('category')}
            param="category"
            entries={categories}
            active={search.category}
            search={search}
            translateValue={(value) => t(`categories.${value}`)}
          />
          <FacetGroup
            label={t('brand')}
            param="brand"
            entries={brands}
            active={search.brand}
            search={search}
          />

          {Object.keys(search).length > 0 ? (
            <Link
              href="/store"
              data-testid="clear-filters"
              className="mt-4 inline-block text-sm text-dg-text underline underline-offset-4"
            >
              {t('clearFilters')}
            </Link>
          ) : null}
        </aside>

        <section>
          <p className="text-sm text-dg-text-muted" data-testid="result-count">
            {t('resultCount', { count: total })}
          </p>

          {products.length === 0 ? (
            <div className="mt-6 rounded-md border border-dg-border-subtle p-6" data-testid="store-empty">
              <p className="text-dg-text">{t('empty.heading')}</p>
              <p className="mt-1 text-sm text-dg-text-muted">{t('empty.body')}</p>
            </div>
          ) : (
            <ul
              className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
              data-testid="product-grid"
            >
              {products.map((product) => (
                <li key={product.id}>
                  <Link
                    href={`/store/${product.slug}`}
                    data-testid="product-card"
                    data-slug={product.slug}
                    className="landing-card flex h-full flex-col overflow-hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dg-border-focus"
                  >
                    <span className="landing-card-media relative block aspect-[4/5] w-full shrink-0 overflow-hidden sm:aspect-square">
                      <ProductImage
                        slug={product.slug}
                        images={product.images ?? []}
                        sizes="(max-width: 640px) 50vw, (max-width: 1280px) 33vw, 25vw"
                        className="object-contain object-center p-2 sm:p-3 scale-[1.12]"
                      />
                    </span>

                    <span className="flex flex-1 flex-col p-5">
                      <span className="text-xs uppercase tracking-[0.14em] text-dg-text-muted">
                        {product.brand}
                      </span>
                      <span className="font-display mt-2 text-lg leading-snug text-dg-ink-900">
                        {product.name}
                      </span>

                      <span className="mt-4 flex flex-wrap items-baseline gap-2">
                        <span className="text-lg text-dg-tulsi-800" data-testid="product-price">
                          ₹{(product.price / 100).toFixed(0)}
                        </span>
                        {product.mrp > product.price ? (
                          <span className="text-sm text-dg-text-muted line-through">
                            ₹{(product.mrp / 100).toFixed(0)}
                          </span>
                        ) : null}
                      </span>

                      <span className="mt-4 flex flex-wrap gap-2">
                        {product.requiresPrescription ? (
                          <Badge tone="warning">{t('prescriptionOnly')}</Badge>
                        ) : null}
                        {product.stock <= 0 ? (
                          <Badge tone="neutral">{t('outOfStock')}</Badge>
                        ) : null}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}

/**
 * One facet group, rendered as links.
 *
 * Clicking a value that is already active removes it, so the same control both applies
 * and clears a filter — and both states are still a plain URL.
 */
function FacetGroup({
  label,
  param,
  entries,
  active,
  search,
  translateValue,
}: {
  label: string;
  param: keyof Search;
  entries: FacetEntry[];
  active: string | undefined;
  search: Search;
  translateValue?: (value: string) => string;
}): React.ReactElement {
  return (
    <div className="mb-8 border-b border-dg-border-subtle pb-6 last:border-b-0">
      <h2 className="text-xs font-medium uppercase tracking-[0.18em] text-dg-ink-900">{label}</h2>
      <ul className="mt-4 grid gap-1">
        {entries.map((entry) => {
          const isActive = active === entry.value;
          const next = { ...search, [param]: isActive ? undefined : entry.value };
          const query = new URLSearchParams(
            Object.entries(next).filter(([, value]) => Boolean(value)) as [string, string][],
          ).toString();

          return (
            <li key={entry.value}>
              <Link
                href={query ? `/store?${query}` : '/store'}
                // `aria-current`, not `aria-pressed` — see the note in doctor-filters.tsx.
                aria-current={isActive ? 'true' : undefined}
                data-testid={`facet-${param}`}
                data-value={entry.value}
                className={`block border-l-2 py-1.5 pl-3 text-sm transition-colors ${
                  isActive
                    ? 'border-dg-tulsi-800 font-medium text-dg-tulsi-800'
                    : 'border-transparent text-dg-text-muted hover:border-dg-clay-300 hover:text-dg-ink-900'
                }`}
              >
                {translateValue ? translateValue(entry.value) : entry.value} ({entry.count})
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
