import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { PRODUCT_CATEGORY_VALUES, PRODUCT_FORM_VALUES } from '@dheergayush/contracts';
import type { ProductCategory, ProductForm } from '@dheergayush/contracts';

export type ProductDocument = HydratedDocument<Product>;

@Schema({ _id: false })
export class ProductRating {
  @Prop({ type: Number, required: true, default: 0 })
  average!: number;

  @Prop({ type: Number, required: true, default: 0 })
  count!: number;
}

export const ProductRatingSchema = SchemaFactory.createForClass(ProductRating);

/**
 * A catalogue item (docs/data-model.md, `products`).
 *
 * **Every money field is paise, integer** (rule 5). `mrp` is what the pack is printed
 * with and `price` is what we charge; both are stored, because a discount that cannot
 * show the crossed-out price is not a discount a customer believes.
 *
 * `gstRate` and `hsnCode` live **per product**, not as a platform constant. Ayurvedic
 * preparations do not all attract the same rate, and a single hardcoded value would be
 * a filing error repeated across every line of every invoice. Neither has a default:
 * a product without them cannot be created, which is deliberate — an invoice with a
 * guessed tax rate is worse than a product that will not save.
 */
@Schema({ timestamps: true, collection: 'products' })
export class Product {
  @Prop({ type: String, required: true, unique: true, index: true })
  slug!: string;

  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: String, required: true, index: true })
  brand!: string;

  @Prop({ type: String, required: true, enum: PRODUCT_CATEGORY_VALUES, index: true })
  category!: ProductCategory;

  @Prop({ type: String, default: null, index: true })
  subcategory!: string | null;

  @Prop({ type: String, required: true, unique: true })
  sku!: string;

  @Prop({ type: String, required: true, enum: PRODUCT_FORM_VALUES })
  form!: ProductForm;

  @Prop({ type: String, default: '' })
  description!: string;

  @Prop({ type: [String], default: [] })
  indications!: string[];

  @Prop({ type: [String], default: [] })
  ingredients!: string[];

  /** Printed on the pack. Paise. */
  @Prop({ type: Number, required: true })
  mrp!: number;

  /** What we charge. Paise. */
  @Prop({ type: Number, required: true })
  price!: number;

  /** Per cent — 5, 12 or 18. Required: see the note above. */
  @Prop({ type: Number, required: true })
  gstRate!: number;

  /** Required on a GST invoice. Required here for the same reason. */
  @Prop({ type: String, required: true })
  hsnCode!: string;

  /**
   * Units on hand.
   *
   * Only ever changed by `$inc` guarded on `stock >= quantity`, inside the transaction
   * that confirms an order. A read-then-write would let two checkouts of the last unit
   * both succeed — the failure mode CLAUDE.md names sixth.
   */
  @Prop({ type: Number, required: true, default: 0 })
  stock!: number;

  @Prop({ type: Number, required: true, default: 5 })
  lowStockThreshold!: number;

  /** Object keys, not URLs — the same rule as reports and prescriptions. */
  @Prop({ type: [String], default: [] })
  images!: string[];

  /**
   * Schedule H / prescription-only.
   *
   * Enforced at **checkout**, never merely hidden in the UI (task 7). A product that is
   * only hidden is a product any client can still put in a cart.
   */
  @Prop({ type: Boolean, required: true, default: false })
  requiresPrescription!: boolean;

  @Prop({ type: Boolean, required: true, default: true, index: true })
  isActive!: boolean;

  @Prop({ type: ProductRatingSchema, default: () => ({ average: 0, count: 0 }) })
  rating!: ProductRating;
}

export const ProductSchema = SchemaFactory.createForClass(Product);

/**
 * The search index (task 1).
 *
 * Weighted, because a match on the product's own name means far more than a match
 * buried in an ingredient list — searching "ashwagandha" should surface Ashwagandha
 * Churna before every compound that happens to contain it.
 */
ProductSchema.index(
  { name: 'text', brand: 'text', indications: 'text', ingredients: 'text' },
  {
    name: 'product_search',
    weights: { name: 10, brand: 5, indications: 3, ingredients: 1 },
  },
);

/** The listing's default query: active products in a category, cheapest first. */
ProductSchema.index({ isActive: 1, category: 1, price: 1 });

/** The brand facet, and the brand filter. */
ProductSchema.index({ isActive: 1, brand: 1 });

/** "What is running out" — the admin's restock list in phase 10. */
ProductSchema.index({ isActive: 1, stock: 1 });
