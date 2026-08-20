import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { SeedProduct } from './seed-products';

interface CatalogWeight {
  value: number;
  unit: string;
  price: number;
  pack_label: string;
  variant_id: string;
}

interface CatalogMedicine {
  _id: string;
  name: string;
  description?: string;
  category?: string;
  brand?: string;
  weights?: CatalogWeight[];
  imageUrl?: string;
}

interface CatalogBrand {
  name: string;
  medicines?: CatalogMedicine[];
}

const CATEGORY_MAP: Record<string, SeedProduct['category']> = {
  'Ayurvedic Medicines': 'patent',
  'Personal and Beauty Care': 'wellness',
  'Organic Foods': 'organic',
  'Dairy Products': 'organic',
  'Yoga and Meditation Accessories': 'wellness',
};

/** Maps v1 category labels onto the five v2 catalogue categories. */
function mapCategory(raw: string | undefined): SeedProduct['category'] {
  if (!raw) return 'wellness';
  return CATEGORY_MAP[raw] ?? 'wellness';
}

/** Best-effort form from the product title — good enough for filters and display. */
function inferForm(name: string): SeedProduct['form'] {
  const lower = name.toLowerCase();

  if (/\b(churna|choorna|choornam|powder|granules)\b/.test(lower)) return 'churna';
  if (/\b(vati|tablet|capsule|caps|tabs?)\b/.test(lower)) return 'vati';
  if (/\b(taila|tel|oil)\b/.test(lower)) return 'taila';
  if (/\b(ghrita|ghee|ghritam|ghee)\b/.test(lower)) return 'ghrita';
  if (/\b(kashaya|kwath|kwatha|arishta|asava|syrup|juice)\b/.test(lower)) return 'kashaya';
  if (/\b(bhasma|rasaushadha)\b/.test(lower)) return 'bhasma';
  if (/\b(lehyam|lehya|avaleha)\b/.test(lower)) return 'lehya';

  return 'other';
}

function slugify(name: string, id: string): string {
  const base = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 72);

  return `${base}-${id.slice(-8)}`;
}

/** The cheapest weight row is the entry SKU — what "from ₹X" would show. */
function pickVariant(weights: CatalogWeight[]): CatalogWeight {
  if (weights.length === 0) {
    return { value: 1, unit: 'unit', price: 0, pack_label: '1', variant_id: '0' };
  }

  return weights.reduce((min, row) => (row.price < min.price ? row : min), weights[0] as CatalogWeight);
}

/** Paise, integer — the v1 export stores rupees as whole numbers. */
function toPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

/**
 * Reads `scripts/data/medicine-catalog.json` — the v1 medicine export — and returns
 * products shaped for `pnpm seed`.
 */
export function loadCatalogProducts(catalogPath?: string): SeedProduct[] {
  const path = catalogPath ?? join(__dirname, 'data', 'medicine-catalog.json');

  if (!existsSync(path)) {
    throw new Error(
      `Catalog not found at ${path}. Place medicine-catalog.json in scripts/data/ first.`,
    );
  }

  const brands = JSON.parse(readFileSync(path, 'utf8')) as CatalogBrand[];
  const products: SeedProduct[] = [];
  const usedSlugs = new Set<string>();

  for (const brand of brands) {
    for (const medicine of brand.medicines ?? []) {
      const variant = pickVariant(medicine.weights ?? []);
      const price = toPaise(variant.price);

      let slug = slugify(medicine.name, medicine._id);
      let suffix = 0;
      while (usedSlugs.has(slug)) {
        suffix += 1;
        slug = `${slugify(medicine.name, medicine._id)}-${suffix}`;
      }
      usedSlugs.add(slug);

      const form = inferForm(medicine.name);

      products.push({
        slug,
        name: medicine.name.trim(),
        brand: (medicine.brand ?? brand.name).trim(),
        category: mapCategory(medicine.category),
        subcategory: medicine.category?.trim() ?? null,
        sku: `V1-${medicine._id}`,
        form,
        description: (medicine.description ?? '').trim().slice(0, 8000),
        indications: [],
        ingredients: [],
        mrp: price,
        price,
        stock: 25,
        requiresPrescription: form === 'bhasma',
        images: medicine.imageUrl ? [medicine.imageUrl] : [],
      });
    }
  }

  return products;
}
