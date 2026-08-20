import { notFound } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Badge } from '@dheergayush/ui';
import type { Product } from '@dheergayush/client-ts';

import { ApiError, anonymousApi } from '@/lib/session';
import { ProductImage } from '@/components/store/product-image';
import { absolute, jsonLd } from '@/lib/site';
import { AddToCart } from './add-to-cart';

/**
 * The product detail page.
 *
 * Server-rendered like the listing, and for the same reason — a PDP is the page that
 * ranks for "avipattikara churna", and a client-rendered one ranks for nothing.
 *
 * The **price shown here is a catalogue price, cached for five minutes.** What a
 * customer is actually charged is read live at the cart and again at checkout, so this
 * page can be briefly stale without ever being the number on an invoice. That
 * separation is what lets the page be cached at all.
 */
export const revalidate = 300;

const CACHED = { init: { next: { revalidate: 300 } } };

async function load(slug: string): Promise<Product | null> {
  try {
    return await anonymousApi().getPublicProduct({ slug }, CACHED);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/** Real metadata, because the point of server rendering this is to be found. */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const product = await load((await params).slug);
  if (!product) return { title: 'Not found' };

  return {
    title: `${product.name} — ${product.brand} | Dheergayush`,
    description: (product.description ?? '').slice(0, 160),
  };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<React.ReactElement> {
  const t = await getTranslations('store');
  const product = await load((await params).slug);

  if (!product) notFound();

  const structuredData = jsonLd({
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    ...(product.description ? { description: product.description } : {}),
    brand: { '@type': 'Brand', name: product.brand },
    category: product.category,
    url: absolute(`/store/${product.slug}`),
    offers: {
      '@type': 'Offer',
      // schema.org wants a decimal string in the currency's major unit. Everything
      // internal is paise (rule 5), so the conversion happens here, at the boundary,
      // and nowhere else — a float in the money path is the thing that rule forbids.
      price: (product.price / 100).toFixed(2),
      priceCurrency: 'INR',
      availability:
        product.stock > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      url: absolute(`/store/${product.slug}`),
    },
  });

  /*
    Two columns from `md` up: the media plate on the left, everything a buyer decides on
    the right. It was one narrow column, which put the price, the prescription gate and
    the add-to-basket button below a fold on a laptop — the three things this page exists
    to show.
  */
  return (
    <main id="main" className="dg-shell grid gap-10 py-12 md:grid-cols-2 md:gap-16 md:py-16 lg:gap-24">
      {/*
        Structured data (phase 10, task 18). A pharmacy listing without price and
        availability markup is a listing search results show without either.
      */}
      <script type={structuredData.type} dangerouslySetInnerHTML={structuredData.html} />

      <div className="md:sticky md:top-28 md:self-start">
        <Link
          href="/store"
          className="landing-arrow-link mb-7 text-dg-text-muted hover:text-dg-ink-900"
        >
          {t('backToStore')}
        </Link>

        <div className="landing-card-media relative aspect-square w-full overflow-hidden rounded-2xl border border-dg-border-subtle">
          <ProductImage
            slug={product.slug}
            images={product.images ?? []}
            sizes="(max-width: 768px) 100vw, 50vw"
            className="object-contain object-center p-4 md:p-8"
            placeholderClassName="h-56 w-56 lg:h-72 lg:w-72"
          />
        </div>
      </div>

      <div className="max-w-xl">
        <p className="text-xs uppercase tracking-[0.18em] text-dg-copper-700">{product.brand}</p>
        <h1
          className="font-display mt-4 text-[clamp(1.875rem,3.5vw,2.75rem)] leading-[1.1] text-dg-ink-900"
          data-testid="product-name"
        >
          {product.name}
        </h1>

        <div className="mt-6 flex flex-wrap items-baseline gap-3 border-y border-dg-border-subtle py-5">
          <span className="font-display text-3xl text-dg-tulsi-800" data-testid="pdp-price">
            ₹{(product.price / 100).toFixed(0)}
          </span>
          {product.mrp > product.price ? (
            <span className="text-dg-text-muted line-through">
              ₹{(product.mrp / 100).toFixed(0)}
            </span>
          ) : null}
          <span className="text-xs text-dg-text-muted">{t('inclusiveOfGst')}</span>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
        <Badge tone="neutral">{t(`categories.${product.category}`)}</Badge>
        <Badge tone="neutral">{product.form}</Badge>
        {product.requiresPrescription ? (
          <span data-testid="pdp-prescription-badge">
            <Badge tone="warning">{t('prescriptionOnly')}</Badge>
          </span>
        ) : null}
          {product.stock <= 0 ? (
            <span data-testid="pdp-out-of-stock">
              <Badge tone="neutral">{t('outOfStock')}</Badge>
            </span>
          ) : null}
        </div>

        {product.description ? (
          <p className="mt-6 leading-relaxed text-dg-text" data-testid="pdp-description">
            {product.description}
          </p>
        ) : null}

        {product.requiresPrescription ? (
        /*
          Said before the button, not after a failed checkout. A customer who learns at
          the payment screen that they cannot buy this has wasted the whole flow — and
          the gate is enforced server-side regardless, so saying so early costs nothing.
        */
          <p
            className="mt-5 border-l-2 border-dg-copper-500 bg-dg-surface-sunken px-4 py-3 text-sm text-dg-text"
            data-testid="pdp-prescription-note"
          >
            {t('prescriptionNote')}
          </p>
        ) : null}

        <div className="mt-7">
          <AddToCart productId={product.id} disabled={product.stock <= 0} />
        </div>

        {(product.indications ?? []).length > 0 ? (
          <section className="mt-10 border-t border-dg-border-subtle pt-6">
            <h2 className="text-xs font-medium uppercase tracking-[0.18em] text-dg-ink-900">
              {t('indications')}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-dg-text">
              {(product.indications ?? []).join(', ')}
            </p>
          </section>
        ) : null}

        {(product.ingredients ?? []).length > 0 ? (
          <section className="mt-8 border-t border-dg-border-subtle pt-6">
            <h2 className="text-xs font-medium uppercase tracking-[0.18em] text-dg-ink-900">
              {t('ingredients')}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-dg-text">
              {(product.ingredients ?? []).join(', ')}
            </p>
          </section>
        ) : null}

        <dl className="mt-10 grid gap-3 border-t border-dg-border-subtle pt-6 text-sm sm:grid-cols-2">
          <div className="flex justify-between gap-4">
            <dt className="text-dg-text-muted">{t('sku')}</dt>
            <dd className="text-dg-text">{product.sku}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-dg-text-muted">{t('hsn')}</dt>
            <dd className="text-dg-text" data-testid="pdp-hsn">
              {product.hsnCode}
            </dd>
          </div>
        </dl>
      </div>
    </main>
  );
}
