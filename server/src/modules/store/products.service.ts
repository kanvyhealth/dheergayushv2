import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import type {
  FacetEntry,
  ProductInput,
  Product as ProductDto,
  ProductCategory,
  ProductSort,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { UploadsService } from '../uploads/uploads.service';
import { Product, type ProductDocument } from './product.schema';

export interface CatalogueQuery {
  page?: number;
  limit?: number;
  category?: ProductCategory;
  subcategory?: string;
  brand?: string;
  q?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: ProductSort;
}

/**
 * The catalogue.
 *
 * Everything here is a **public read**, which shapes two decisions:
 *
 * 1. **`isActive: true` is applied in one place** — `activeFilter()` — and every query
 *    goes through it. A delisted product that leaks into one listing is a product
 *    somebody can still order.
 * 2. **Nothing here reads a cart or a user.** The catalogue is the same for everyone,
 *    which is what makes it cacheable and what lets Next render it with
 *    `revalidate: 300`. Personalisation would quietly make every page uncacheable.
 */
@Injectable()
export class ProductsService {
  constructor(
    @InjectModel(Product.name) private readonly products: Model<Product>,
    private readonly uploads: UploadsService,
  ) {}

  async search(
    query: CatalogueQuery,
  ): Promise<{ data: ProductDto[]; total: number; page: number; limit: number }> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(60, Math.max(1, query.limit ?? 24));

    const filter = this.buildFilter(query);
    const sort = buildSort(query.sort, Boolean(query.q));

    const [total, rows] = await Promise.all([
      this.products.countDocuments(filter),
      this.products
        .find(filter, query.q ? { score: { $meta: 'textScore' } } : {})
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    return { data: await this.toDtos(rows), total, page, limit };
  }

  async bySlug(slug: string): Promise<ProductDto> {
    const product = await this.products.findOne({ slug, ...this.activeFilter() });
    if (!product) throw new AppException(ErrorCode.NOT_FOUND, 'No such product.', 404);

    return (await this.toDtos([product]))[0] as ProductDto;
  }

  /** Used by the cart and checkout, which need the live row rather than a DTO. */
  async rawByIds(ids: Types.ObjectId[]): Promise<Map<string, ProductDocument>> {
    if (ids.length === 0) return new Map();

    const rows = await this.products.find({ _id: { $in: ids } });
    return new Map(rows.map((row) => [row._id.toString(), row]));
  }

  /**
   * Brand facets with counts (task 4).
   *
   * Counted over **active products only**, so a facet never promises results a filter
   * cannot deliver — "Kottakkal (12)" leading to an empty page is worse than no facet.
   */
  async brandFacets(): Promise<FacetEntry[]> {
    return this.facetsOn('$brand');
  }

  async categoryFacets(): Promise<FacetEntry[]> {
    return this.facetsOn('$category');
  }

  private async facetsOn(field: string): Promise<FacetEntry[]> {
    const rows = await this.products.aggregate<{ _id: string; count: number }>([
      { $match: this.activeFilter() },
      { $group: { _id: field, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]);

    return rows
      .filter((row) => typeof row._id === 'string' && row._id.length > 0)
      .map((row) => ({ value: row._id, count: row.count }));
  }

  private buildFilter(query: CatalogueQuery): FilterQuery<Product> {
    const filter: FilterQuery<Product> = this.activeFilter();

    if (query.category) filter.category = query.category;
    if (query.subcategory) filter.subcategory = query.subcategory;
    if (query.brand) filter.brand = query.brand;
    if (query.q) filter.$text = { $search: query.q };

    /*
      Price range, in paise.

      Both bounds are inclusive and they are combined into one `$and`-free object
      rather than two separate `price` keys — the second key would overwrite the first
      and `minPrice` would silently do nothing.
    */
    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      filter.price = {
        ...(query.minPrice !== undefined ? { $gte: query.minPrice } : {}),
        ...(query.maxPrice !== undefined ? { $lte: query.maxPrice } : {}),
      };
    }

    return filter;
  }

  /** The one definition of "a customer can see this". */
  private activeFilter(): FilterQuery<Product> {
    return { isActive: true };
  }

  /**
   * Images become signed URLs.
   *
   * The bucket is private — the same one holding medical reports — so a product image
   * needs a URL too. They are longer-lived than a report's: an image is not
   * confidential, it is only in a private bucket because the bucket is private, and a
   * two-minute URL would expire while somebody reads the page.
   */
  // ------------------------------------------------------------------ admin --

  /**
   * The admin catalogue view.
   *
   * **Not filtered by `isActive`**, unlike every public read. Delisted products are
   * exactly what an admin needs to see — to relist them, and to notice that something
   * was delisted by accident.
   *
   * `lowStock` compares against each product's own `lowStockThreshold` rather than a
   * global number, because a fast-moving churna and a rarely-ordered taila do not run
   * low at the same count. `$expr` is what lets one field be compared to another.
   */
  async adminList(query: {
    page?: number;
    limit?: number;
    q?: string;
    lowStock?: boolean;
  }): Promise<{ data: ProductDto[]; total: number; page: number; limit: number }> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 25));

    const filter: FilterQuery<Product> = {
      ...(query.q ? { $text: { $search: query.q } } : {}),
      ...(query.lowStock ? { $expr: { $lte: ['$stock', '$lowStockThreshold'] } } : {}),
    };

    const [total, rows] = await Promise.all([
      this.products.countDocuments(filter),
      this.products
        .find(filter)
        .sort({ name: 1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    return { data: await this.toDtos(rows), total, page, limit };
  }

  /** How many products are at or below their own threshold. The dashboard tile. */
  async lowStockCount(): Promise<number> {
    return this.products.countDocuments({
      isActive: true,
      $expr: { $lte: ['$stock', '$lowStockThreshold'] },
    });
  }

  async adminCreate(input: ProductInput): Promise<ProductDto> {
    try {
      const created = await this.products.create({
        ...normalise(input),
        slug: await this.uniqueSlug(slugify(input.name)),
        // Stock is never set by the product form. It moves through `adjustStock`, which
        // is audited with a reason — a create that silently set 200 units would be an
        // inventory change with no record of who decided it.
        stock: 0,
      });

      return (await this.toDtos([created]))[0] as ProductDto;
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'A product with that SKU already exists.',
          409,
        );
      }

      throw error;
    }
  }

  /**
   * The slug is **not** regenerated on rename.
   *
   * Changing it breaks every shared link, every search result and every sitemap entry
   * pointing at the old one. A slug that no longer exactly matches a corrected product
   * name is a much smaller problem than a catalogue full of 404s.
   */
  async adminUpdate(productId: string, input: ProductInput): Promise<ProductDto> {
    const product = await this.requireById(productId);

    Object.assign(product, normalise(input));

    try {
      await product.save();
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new AppException(ErrorCode.CONFLICT, 'A product with that SKU already exists.', 409);
      }

      throw error;
    }

    return (await this.toDtos([product]))[0] as ProductDto;
  }

  /**
   * Delisting, not deletion.
   *
   * A product that has been ordered is referenced by every order containing it and by
   * the invoices already issued against them. Removing the row would leave those orders
   * pointing at nothing. `isActive: false` takes it out of every public read —
   * `activeFilter()` is applied in one place, so there is nowhere it can leak back in.
   */
  async adminDelist(productId: string): Promise<void> {
    const product = await this.requireById(productId);
    product.isActive = false;
    await product.save();
  }

  /**
   * A signed stock adjustment.
   *
   * `$inc` guarded on the result staying non-negative, for the same reason checkout is:
   * a read-then-write here races with a checkout committing stock, and the loser
   * silently resurrects units that have already been sold.
   */
  async adjustStock(productId: string, delta: number): Promise<ProductDto> {
    if (!Number.isInteger(delta) || delta === 0) {
      throw new AppException(
        ErrorCode.BAD_REQUEST,
        'A stock adjustment must be a non-zero whole number.',
        400,
      );
    }

    if (!Types.ObjectId.isValid(productId)) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such product.', 404);
    }

    const filter: FilterQuery<Product> =
      delta < 0
        ? { _id: new Types.ObjectId(productId), stock: { $gte: -delta } }
        : { _id: new Types.ObjectId(productId) };

    const updated = await this.products.findOneAndUpdate(
      filter,
      { $inc: { stock: delta } },
      { new: true },
    );

    if (!updated) {
      // Either no such product, or the decrement would have gone negative. Distinguish
      // them, because "you cannot remove 10 units when 3 are on hand" is actionable and
      // "not found" is not. `requireById` throws the 404 if that is what happened.
      await this.requireById(productId);

      throw new AppException(
        ErrorCode.CONFLICT,
        'That would take stock below zero. Check the current count and try again.',
        409,
      );
    }

    return (await this.toDtos([updated]))[0] as ProductDto;
  }

  async requireById(productId: string): Promise<ProductDocument> {
    if (!Types.ObjectId.isValid(productId)) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such product.', 404);
    }

    const product = await this.products.findById(productId);
    if (!product) throw new AppException(ErrorCode.NOT_FOUND, 'No such product.', 404);

    return product;
  }

  /**
   * A slug that is not already taken.
   *
   * Two products called "Triphala Churna" from different brands is normal in an
   * Ayurvedic catalogue, and the second one must not 500 on a duplicate key. A numeric
   * suffix rather than a random string, so the URL stays readable.
   */
  private async uniqueSlug(base: string): Promise<string> {
    for (let suffix = 0; suffix < 50; suffix += 1) {
      const candidate = suffix === 0 ? base : base + '-' + String(suffix + 1);
      const taken = await this.products.exists({ slug: candidate });
      if (!taken) return candidate;
    }

    throw new AppException(
      ErrorCode.CONFLICT,
      'Too many products share that name. Please make it more specific.',
      409,
    );
  }

  /** One definition of "key or URL", shared with every other module that stores one. */
  private async resolveImageUrl(key: string): Promise<string | null> {
    return this.uploads.resolveUrl(key, 3_600);
  }

  private async toDtos(rows: ProductDocument[]): Promise<ProductDto[]> {
    const keys = [...new Set(rows.flatMap((row) => row.images))];

    const urls = new Map(
      await Promise.all(
        keys.map(async (key) => [key, await this.resolveImageUrl(key)] as const),
      ),
    );

    return rows.map((row) => ({
      id: row._id.toString(),
      slug: row.slug,
      name: row.name,
      brand: row.brand,
      category: row.category,
      subcategory: row.subcategory,
      sku: row.sku,
      form: row.form,
      description: row.description,
      indications: row.indications,
      ingredients: row.ingredients,
      mrp: row.mrp,
      price: row.price,
      gstRate: row.gstRate,
      hsnCode: row.hsnCode,
      // The real number, not a masked "in stock / out of stock".
      //
      // It leaks sales velocity to anyone who polls, which is a real but small cost
      // for a pharmacy. Masking it would cost more: the admin catalogue reads through
      // this same mapper, and an endpoint that returns a different `stock` depending
      // on who asks is a field nobody can trust. "Only 2 left" is also useful and
      // honest when it is true.
      stock: row.stock,
      images: row.images.map((key) => urls.get(key) ?? null).filter((url): url is string => Boolean(url)),
      requiresPrescription: row.requiresPrescription,
      isActive: row.isActive,
      rating: { average: row.rating.average, count: row.rating.count },
    }));
  }
}

/**
 * Sort order.
 *
 * `relevance` only means anything when there is a search term — MongoDB has no text
 * score without `$text`, and asking for one throws. With no query it falls back to
 * newest, which is the sensible default for a browse page.
 */
function buildSort(
  sort: ProductSort | undefined,
  hasQuery: boolean,
): Record<string, 1 | -1 | { $meta: 'textScore' }> {
  switch (sort) {
    case 'price_asc':
      return { price: 1, _id: 1 };
    case 'price_desc':
      return { price: -1, _id: 1 };
    case 'rating':
      return { 'rating.average': -1, 'rating.count': -1, _id: 1 };
    case 'newest':
      return { createdAt: -1, _id: 1 };
    case 'relevance':
    default:
      return hasQuery ? { score: { $meta: 'textScore' }, _id: 1 } : { createdAt: -1, _id: 1 };
  }
}

/**
 * Trims and defaults the writable fields.
 *
 * Listed explicitly rather than spread, so a field added to `ProductInput` cannot reach
 * the document without somebody deciding it should. `stock` in particular is writable on
 * the schema and must never be settable from this form.
 */
function normalise(input: ProductInput): Record<string, unknown> {
  return {
    name: input.name.trim(),
    brand: input.brand.trim(),
    category: input.category,
    subcategory: input.subcategory?.trim() || null,
    sku: input.sku.trim().toUpperCase(),
    form: input.form,
    description: input.description?.trim() ?? '',
    indications: (input.indications ?? []).map((entry) => entry.trim()).filter(Boolean),
    ingredients: (input.ingredients ?? []).map((entry) => entry.trim()).filter(Boolean),
    mrp: input.mrp,
    price: input.price,
    gstRate: input.gstRate,
    hsnCode: input.hsnCode?.trim() || null,
    lowStockThreshold: input.lowStockThreshold ?? 5,
    images: input.images ?? [],
    requiresPrescription: input.requiresPrescription ?? false,
    isActive: input.isActive ?? true,
  };
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    // Diacritics stripped, so a transliteration carrying marks and one without produce
    // the same slug rather than two URLs for one product.
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;
}
