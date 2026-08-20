/**
 * Catalogue fixtures for `pnpm seed` plus the v1 medicine export.
 *
 * ⚠ **GST rates and HSN codes remain placeholders** until confirmed with whoever
 * handles the filings — see `PLACEHOLDER_GST_RATE` and `PLACEHOLDER_HSN`.
 *
 * Product data comes from `scripts/data/medicine-catalog.json` (the v1 export).
 * Thirty pinned fixtures stay for Playwright (`triphala-churna`, prescription gates,
 * low-stock cases). Everything else is imported from the export.
 */

import { loadCatalogProducts } from './load-catalog-products';

/** 12% is the common rate for Ayurvedic medicaments — unverified. */
export const PLACEHOLDER_GST_RATE = 12;

/** 3004.90 is the usual heading for medicaments — unverified. */
export const PLACEHOLDER_HSN = '30049011';

export interface SeedProduct {
  slug: string;
  name: string;
  brand: string;
  category: 'classical' | 'patent' | 'rasaushadha' | 'organic' | 'wellness';
  subcategory: string | null;
  sku: string;
  form: 'churna' | 'kashaya' | 'taila' | 'ghrita' | 'vati' | 'bhasma' | 'lehya' | 'other';
  description: string;
  indications: string[];
  ingredients: string[];
  mrp: number;
  price: number;
  stock: number;
  requiresPrescription: boolean;
  /** R2 object keys or absolute URLs (Cloudinary from the v1 export). */
  images?: string[];
}

/**
 * Category blurbs.
 *
 * Placeholders. The phase file asks for the v1 wording because a practitioner wrote it;
 * these are here so the UI has something to render, and they should be replaced rather
 * than edited.
 */
export const CATEGORY_DESCRIPTIONS: Record<SeedProduct['category'], string> = {
  classical: 'Formulations prepared to the classical Ayurvedic texts.',
  patent: 'Proprietary preparations from established Ayurvedic manufacturers.',
  rasaushadha: 'Mineral and herbo-mineral preparations. Dispensed on prescription.',
  organic: 'Certified organic single herbs and preparations.',
  wellness: 'Daily-use preparations for general wellbeing.',
};

/** Paise. */
const rupees = (amount: number): number => Math.round(amount * 100);

export const E2E_FIXTURE_PRODUCTS: SeedProduct[] = [
  // ---------------------------------------------------------------- classical --
  {
    slug: 'avipattikara-churna',
    name: 'Avipattikara Churna',
    brand: 'Kottakkal Arya Vaidya Sala',
    category: 'classical',
    subcategory: 'Digestive',
    sku: 'KAV-AVI-100',
    form: 'churna',
    description: 'A classical powder preparation used in Ayurvedic practice for digestive complaints.',
    indications: ['acidity', 'indigestion', 'constipation'],
    ingredients: ['Shunthi', 'Maricha', 'Pippali', 'Haritaki', 'Vibhitaki', 'Amalaki'],
    mrp: rupees(185),
    price: rupees(166),
    stock: 40,
    requiresPrescription: false,
  },
  {
    slug: 'triphala-churna',
    name: 'Triphala Churna',
    brand: 'Kottakkal Arya Vaidya Sala',
    category: 'classical',
    subcategory: 'Digestive',
    sku: 'KAV-TRI-100',
    form: 'churna',
    description: 'The classical three-fruit powder.',
    indications: ['constipation', 'digestion', 'eye health'],
    ingredients: ['Haritaki', 'Vibhitaki', 'Amalaki'],
    mrp: rupees(140),
    price: rupees(126),
    stock: 60,
    requiresPrescription: false,
  },
  {
    slug: 'dashamoolarishta',
    name: 'Dashamoolarishta',
    brand: 'Kottakkal Arya Vaidya Sala',
    category: 'classical',
    subcategory: 'Postnatal',
    sku: 'KAV-DAS-450',
    form: 'other',
    description: 'A classical fermented preparation of the ten roots.',
    indications: ['postnatal care', 'fatigue', 'general debility'],
    ingredients: ['Dashamoola', 'Jaggery', 'Dhataki'],
    mrp: rupees(230),
    price: rupees(207),
    stock: 25,
    requiresPrescription: false,
  },
  {
    slug: 'ksheerabala-taila-101',
    name: 'Ksheerabala Taila 101',
    brand: 'Kottakkal Arya Vaidya Sala',
    category: 'classical',
    subcategory: 'Neuromuscular',
    sku: 'KAV-KSH-10',
    form: 'taila',
    description: 'A classical medicated oil in a milk and Bala base.',
    indications: ['joint pain', 'neuromuscular complaints'],
    ingredients: ['Bala', 'Cow milk', 'Sesame oil'],
    mrp: rupees(410),
    price: rupees(389),
    stock: 12,
    requiresPrescription: true,
  },
  {
    slug: 'brahmi-ghrita',
    name: 'Brahmi Ghrita',
    brand: 'Nagarjuna',
    category: 'classical',
    subcategory: 'Nervine',
    sku: 'NAG-BRG-150',
    form: 'ghrita',
    description: 'A classical medicated ghee preparation with Brahmi.',
    indications: ['memory', 'concentration', 'sleep'],
    ingredients: ['Brahmi', 'Cow ghee', 'Vacha', 'Shankhapushpi'],
    mrp: rupees(520),
    price: rupees(468),
    stock: 8,
    requiresPrescription: true,
  },
  {
    slug: 'chyawanprash-classic',
    name: 'Chyawanprash',
    brand: 'Nagarjuna',
    category: 'classical',
    subcategory: 'Rasayana',
    sku: 'NAG-CHY-500',
    form: 'lehya',
    description: 'The classical Amalaki-based rasayana.',
    indications: ['immunity', 'general debility', 'respiratory health'],
    ingredients: ['Amalaki', 'Ghee', 'Honey', 'Dashamoola'],
    mrp: rupees(395),
    price: rupees(355),
    stock: 55,
    requiresPrescription: false,
  },
  {
    slug: 'punarnavasavam',
    name: 'Punarnavasavam',
    brand: 'Kottakkal Arya Vaidya Sala',
    category: 'classical',
    subcategory: 'Urinary',
    sku: 'KAV-PUN-450',
    form: 'other',
    description: 'A classical fermented preparation with Punarnava.',
    indications: ['fluid retention', 'urinary complaints'],
    ingredients: ['Punarnava', 'Jaggery', 'Dhataki'],
    mrp: rupees(225),
    price: rupees(202),
    stock: 30,
    requiresPrescription: false,
  },
  {
    slug: 'sitopaladi-churna',
    name: 'Sitopaladi Churna',
    brand: 'Baidyanath',
    category: 'classical',
    subcategory: 'Respiratory',
    sku: 'BAI-SIT-060',
    form: 'churna',
    description: 'A classical powder for respiratory complaints.',
    indications: ['cough', 'cold', 'throat irritation'],
    ingredients: ['Sita', 'Vamshalochana', 'Pippali', 'Ela', 'Twak'],
    mrp: rupees(120),
    price: rupees(108),
    stock: 70,
    requiresPrescription: false,
  },
  {
    slug: 'dhanwantharam-kashayam',
    name: 'Dhanwantharam Kashayam',
    brand: 'Kottakkal Arya Vaidya Sala',
    category: 'classical',
    subcategory: 'Neuromuscular',
    sku: 'KAV-DHK-200',
    form: 'kashaya',
    description: 'A classical decoction preparation.',
    indications: ['postnatal care', 'joint pain', 'neuromuscular complaints'],
    ingredients: ['Dashamoola', 'Bala', 'Ashwagandha'],
    mrp: rupees(275),
    price: rupees(248),
    stock: 18,
    requiresPrescription: true,
  },
  {
    slug: 'kaishora-guggulu',
    name: 'Kaishora Guggulu',
    brand: 'Baidyanath',
    category: 'classical',
    subcategory: 'Metabolic',
    sku: 'BAI-KAG-080',
    form: 'vati',
    description: 'A classical Guggulu tablet preparation.',
    indications: ['skin complaints', 'joint discomfort'],
    ingredients: ['Guggulu', 'Triphala', 'Guduchi', 'Trikatu'],
    mrp: rupees(190),
    price: rupees(171),
    stock: 22,
    requiresPrescription: true,
  },

  // ------------------------------------------------------------------- patent --
  {
    slug: 'liv-support-tablets',
    name: 'Liv Support Tablets',
    brand: 'Himalaya Wellness',
    category: 'patent',
    subcategory: 'Liver',
    sku: 'HIM-LIV-060',
    form: 'vati',
    description: 'A proprietary preparation for liver support.',
    indications: ['liver support', 'appetite'],
    ingredients: ['Bhumyamalaki', 'Kasani', 'Kakamachi'],
    mrp: rupees(165),
    price: rupees(149),
    stock: 48,
    requiresPrescription: false,
  },
  {
    slug: 'joint-care-oil',
    name: 'Joint Care Oil',
    brand: 'Himalaya Wellness',
    category: 'patent',
    subcategory: 'Musculoskeletal',
    sku: 'HIM-JCO-100',
    form: 'taila',
    description: 'A proprietary external oil for joints and muscles.',
    indications: ['joint pain', 'muscle stiffness'],
    ingredients: ['Nirgundi', 'Rasna', 'Devadaru'],
    mrp: rupees(210),
    price: rupees(189),
    stock: 35,
    requiresPrescription: false,
  },
  {
    slug: 'gastro-relief-syrup',
    name: 'Gastro Relief Syrup',
    brand: 'Charak',
    category: 'patent',
    subcategory: 'Digestive',
    sku: 'CHA-GRS-200',
    form: 'other',
    description: 'A proprietary syrup for digestive comfort.',
    indications: ['acidity', 'bloating'],
    ingredients: ['Yashtimadhu', 'Shatavari', 'Amalaki'],
    mrp: rupees(180),
    price: rupees(162),
    stock: 0,
    requiresPrescription: false,
  },
  {
    slug: 'stress-calm-tablets',
    name: 'Stress Calm Tablets',
    brand: 'Charak',
    category: 'patent',
    subcategory: 'Nervine',
    sku: 'CHA-STC-060',
    form: 'vati',
    description: 'A proprietary preparation for occasional stress.',
    indications: ['stress', 'sleep'],
    ingredients: ['Ashwagandha', 'Jatamansi', 'Brahmi'],
    mrp: rupees(240),
    price: rupees(216),
    stock: 27,
    requiresPrescription: false,
  },
  {
    slug: 'respiratory-syrup',
    name: 'Respiratory Syrup',
    brand: 'Baidyanath',
    category: 'patent',
    subcategory: 'Respiratory',
    sku: 'BAI-RES-200',
    form: 'other',
    description: 'A proprietary syrup for cough and throat comfort.',
    indications: ['cough', 'throat irritation'],
    ingredients: ['Tulsi', 'Vasa', 'Yashtimadhu'],
    mrp: rupees(155),
    price: rupees(140),
    stock: 44,
    requiresPrescription: false,
  },
  {
    slug: 'diabetic-care-tablets',
    name: 'Glyco Balance Tablets',
    brand: 'Himalaya Wellness',
    category: 'patent',
    subcategory: 'Metabolic',
    sku: 'HIM-GLB-060',
    form: 'vati',
    description: 'A proprietary preparation used alongside medical advice.',
    indications: ['blood sugar support'],
    ingredients: ['Meshashringi', 'Karavellaka', 'Jambu'],
    mrp: rupees(320),
    price: rupees(288),
    stock: 15,
    requiresPrescription: true,
  },

  // -------------------------------------------------------------- rasaushadha --
  {
    slug: 'abhrak-bhasma',
    name: 'Abhrak Bhasma',
    brand: 'Baidyanath',
    category: 'rasaushadha',
    subcategory: 'Bhasma',
    sku: 'BAI-ABH-010',
    form: 'bhasma',
    description: 'A classical herbo-mineral preparation. Dispensed on prescription only.',
    indications: ['respiratory support', 'general debility'],
    ingredients: ['Abhraka', 'Herbal decoctions'],
    mrp: rupees(480),
    price: rupees(456),
    stock: 6,
    requiresPrescription: true,
  },
  {
    slug: 'swarna-makshika-bhasma',
    name: 'Swarna Makshika Bhasma',
    brand: 'Baidyanath',
    category: 'rasaushadha',
    subcategory: 'Bhasma',
    sku: 'BAI-SWM-005',
    form: 'bhasma',
    description: 'A classical herbo-mineral preparation. Dispensed on prescription only.',
    indications: ['anaemia', 'general debility'],
    ingredients: ['Swarna Makshika', 'Herbal decoctions'],
    mrp: rupees(650),
    price: rupees(617),
    stock: 4,
    requiresPrescription: true,
  },
  {
    slug: 'arogyavardhini-vati',
    name: 'Arogyavardhini Vati',
    brand: 'Baidyanath',
    category: 'rasaushadha',
    subcategory: 'Vati',
    sku: 'BAI-ARV-080',
    form: 'vati',
    description: 'A classical herbo-mineral tablet. Dispensed on prescription only.',
    indications: ['liver support', 'skin complaints'],
    ingredients: ['Kutki', 'Shilajit', 'Guggulu', 'Triphala'],
    mrp: rupees(215),
    price: rupees(204),
    stock: 11,
    requiresPrescription: true,
  },
  {
    slug: 'praval-pishti',
    name: 'Praval Pishti',
    brand: 'Nagarjuna',
    category: 'rasaushadha',
    subcategory: 'Pishti',
    sku: 'NAG-PRP-010',
    form: 'bhasma',
    description: 'A classical mineral preparation. Dispensed on prescription only.',
    indications: ['acidity', 'calcium support'],
    ingredients: ['Praval', 'Rose water'],
    mrp: rupees(390),
    price: rupees(370),
    stock: 9,
    requiresPrescription: true,
  },

  // ------------------------------------------------------------------ organic --
  {
    slug: 'organic-ashwagandha-powder',
    name: 'Organic Ashwagandha Powder',
    brand: 'Dheergayush Organics',
    category: 'organic',
    subcategory: 'Single herb',
    sku: 'DGO-ASH-100',
    form: 'churna',
    description: 'Certified organic Ashwagandha root powder.',
    indications: ['stress', 'stamina', 'sleep'],
    ingredients: ['Withania somnifera root'],
    mrp: rupees(290),
    price: rupees(261),
    stock: 65,
    requiresPrescription: false,
  },
  {
    slug: 'organic-turmeric-powder',
    name: 'Organic Turmeric Powder',
    brand: 'Dheergayush Organics',
    category: 'organic',
    subcategory: 'Single herb',
    sku: 'DGO-TUR-200',
    form: 'churna',
    description: 'Certified organic Haridra powder.',
    indications: ['inflammation', 'skin health'],
    ingredients: ['Curcuma longa rhizome'],
    mrp: rupees(180),
    price: rupees(162),
    stock: 80,
    requiresPrescription: false,
  },
  {
    slug: 'organic-brahmi-powder',
    name: 'Organic Brahmi Powder',
    brand: 'Dheergayush Organics',
    category: 'organic',
    subcategory: 'Single herb',
    sku: 'DGO-BRA-100',
    form: 'churna',
    description: 'Certified organic Brahmi leaf powder.',
    indications: ['memory', 'concentration'],
    ingredients: ['Bacopa monnieri leaf'],
    mrp: rupees(240),
    price: rupees(216),
    stock: 38,
    requiresPrescription: false,
  },
  {
    slug: 'organic-cold-pressed-sesame-oil',
    name: 'Organic Cold-Pressed Sesame Oil',
    brand: 'Dheergayush Organics',
    category: 'organic',
    subcategory: 'Oil',
    sku: 'DGO-SES-500',
    form: 'taila',
    description: 'Certified organic cold-pressed sesame oil for abhyanga.',
    indications: ['massage', 'dry skin'],
    ingredients: ['Sesamum indicum seed oil'],
    mrp: rupees(430),
    price: rupees(387),
    stock: 20,
    requiresPrescription: false,
  },
  {
    slug: 'organic-amla-powder',
    name: 'Organic Amla Powder',
    brand: 'Dheergayush Organics',
    category: 'organic',
    subcategory: 'Single herb',
    sku: 'DGO-AML-200',
    form: 'churna',
    description: 'Certified organic Amalaki fruit powder.',
    indications: ['immunity', 'hair health', 'digestion'],
    ingredients: ['Phyllanthus emblica fruit'],
    mrp: rupees(195),
    price: rupees(176),
    stock: 52,
    requiresPrescription: false,
  },
  {
    slug: 'organic-neem-powder',
    name: 'Organic Neem Powder',
    brand: 'Dheergayush Organics',
    category: 'organic',
    subcategory: 'Single herb',
    sku: 'DGO-NEE-100',
    form: 'churna',
    description: 'Certified organic Nimba leaf powder.',
    indications: ['skin health', 'oral care'],
    ingredients: ['Azadirachta indica leaf'],
    mrp: rupees(160),
    price: rupees(144),
    stock: 41,
    requiresPrescription: false,
  },

  // ----------------------------------------------------------------- wellness --
  {
    slug: 'daily-immunity-kashayam',
    name: 'Daily Immunity Kashayam',
    brand: 'Dheergayush',
    category: 'wellness',
    subcategory: 'Daily',
    sku: 'DGW-IMM-200',
    form: 'kashaya',
    description: 'A daily-use decoction for general wellbeing.',
    indications: ['immunity', 'seasonal wellness'],
    ingredients: ['Tulsi', 'Guduchi', 'Shunthi'],
    mrp: rupees(250),
    price: rupees(225),
    stock: 33,
    requiresPrescription: false,
  },
  {
    slug: 'sleep-well-tablets',
    name: 'Sleep Well Tablets',
    brand: 'Dheergayush',
    category: 'wellness',
    subcategory: 'Daily',
    sku: 'DGW-SLP-060',
    form: 'vati',
    description: 'A daily-use preparation for restful sleep.',
    indications: ['sleep', 'restlessness'],
    ingredients: ['Jatamansi', 'Tagara', 'Ashwagandha'],
    mrp: rupees(275),
    price: rupees(248),
    stock: 29,
    requiresPrescription: false,
  },
  {
    slug: 'hair-care-taila',
    name: 'Hair Care Taila',
    brand: 'Dheergayush',
    category: 'wellness',
    subcategory: 'Personal care',
    sku: 'DGW-HAI-200',
    form: 'taila',
    description: 'A daily-use hair oil.',
    indications: ['hair fall', 'scalp health'],
    ingredients: ['Bhringaraj', 'Amla', 'Coconut oil'],
    mrp: rupees(320),
    price: rupees(288),
    stock: 46,
    requiresPrescription: false,
  },
  {
    slug: 'digestive-wellness-lehya',
    name: 'Digestive Wellness Lehya',
    brand: 'Dheergayush',
    category: 'wellness',
    subcategory: 'Daily',
    sku: 'DGW-DIG-250',
    form: 'lehya',
    description: 'A daily-use preparation for digestive comfort.',
    indications: ['digestion', 'appetite'],
    ingredients: ['Trikatu', 'Jaggery', 'Ghee'],
    mrp: rupees(285),
    price: rupees(257),
    stock: 2,
    requiresPrescription: false,
  },
];

/** @deprecated Use {@link loadSeedProducts} — kept for tests that import the fixture set. */
export const SEED_PRODUCTS = E2E_FIXTURE_PRODUCTS;

function normalizeProductName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Copies a Cloudinary URL from the v1 export when a fixture shares the same name. */
function attachCatalogImages(
  fixtures: SeedProduct[],
  catalog: SeedProduct[],
): SeedProduct[] {
  const withImages = catalog.filter((product) => product.images?.[0]);

  return fixtures.map((fixture) => {
    if (fixture.images?.length) return fixture;

    const needle = normalizeProductName(fixture.name);
    const match = withImages.find((product) => {
      const haystack = normalizeProductName(product.name);
      return haystack.includes(needle) || needle.includes(haystack);
    });

    if (!match?.images?.[0]) return fixture;

    return { ...fixture, images: [match.images[0]] };
  });
}

/**
 * The full catalogue for `pnpm seed`: v1 export plus pinned fixtures.
 *
 * Fixtures keep stable slugs (`triphala-churna`, `arogyavardhini-vati`, …) that the
 * Playwright suite asserts against. Everything else comes from `medicine-catalog.json`.
 */
export function loadSeedProducts(): SeedProduct[] {
  const catalog = loadCatalogProducts();
  const fixtureSlugs = new Set(E2E_FIXTURE_PRODUCTS.map((product) => product.slug));
  const catalogOnly = catalog.filter((product) => !fixtureSlugs.has(product.slug));
  const fixtures = attachCatalogImages(E2E_FIXTURE_PRODUCTS, catalog);

  return [...fixtures, ...catalogOnly];
}
