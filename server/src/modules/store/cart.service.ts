import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { Cart as CartDto, CartItem as CartItemDto } from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { PrescriptionsService } from '../clinical/prescriptions.service';
import { UploadsService } from '../uploads/uploads.service';
import { Cart, type CartDocument } from './cart.schema';
import { ProductsService } from './products.service';
import type { ProductDocument } from './product.schema';

/**
 * The cart.
 *
 * **Every price on it is read live, every time.** Nothing on the stored cart is a
 * price — see `cart.schema.ts` — so `priced()` joins the stored `(productId, quantity)`
 * pairs against the catalogue on each render. A cart left open for a week shows this
 * week's prices, and there is no code path that could show last week's, because last
 * week's was never written down.
 *
 * The same pass decides two other things a client must not decide for itself: whether
 * a line is in stock, and whether a prescription-gated line is covered by a valid
 * prescription. Both are advisory here and **enforced again at checkout** — a flag in
 * a JSON response is a hint to the UI, never a control.
 */
@Injectable()
export class CartService {
  constructor(
    @InjectModel(Cart.name) private readonly carts: Model<Cart>,
    private readonly products: ProductsService,
    private readonly prescriptions: PrescriptionsService,
    private readonly uploads: UploadsService,
  ) {}

  async get(userId: Types.ObjectId): Promise<CartDto> {
    return this.priced(await this.load(userId));
  }

  /**
   * Adds to the cart, or increases what is already there.
   *
   * Adding the same product twice is an increase, not a second line. Two lines for one
   * product would each be checked against stock separately, and a customer could get
   * past a stock check by adding a thing twice.
   */
  async addItem(
    userId: Types.ObjectId,
    productId: string,
    quantity: number,
  ): Promise<CartDto> {
    const product = await this.requireBuyable(productId);
    const cart = await this.load(userId);

    const existing = cart.items.find((item) => item.productId.equals(product._id));

    if (existing) {
      existing.quantity = clampQuantity(existing.quantity + quantity);
    } else {
      cart.items.push({
        productId: product._id,
        quantity: clampQuantity(quantity),
        addedAt: new Date(),
      });
    }

    await cart.save();
    return this.priced(cart);
  }

  async setQuantity(
    userId: Types.ObjectId,
    productId: string,
    quantity: number,
  ): Promise<CartDto> {
    const cart = await this.load(userId);
    const item = cart.items.find((entry) => entry.productId.toString() === productId);

    if (!item) throw new AppException(ErrorCode.NOT_FOUND, 'That item is not in your cart.', 404);

    item.quantity = clampQuantity(quantity);
    await cart.save();

    return this.priced(cart);
  }

  async removeItem(userId: Types.ObjectId, productId: string): Promise<CartDto> {
    const cart = await this.load(userId);
    cart.items = cart.items.filter((item) => item.productId.toString() !== productId);

    await cart.save();
    return this.priced(cart);
  }

  /** Emptied after a successful checkout, in the same transaction as the order. */
  async clear(userId: Types.ObjectId): Promise<void> {
    await this.carts.updateOne({ userId }, { $set: { items: [], prescriptionId: null } });
  }

  /**
   * Pushes catalogue medicines from a prescription into the cart (phase 7, task 13).
   *
   * The cart remembers **which** prescription, so the gate at checkout has something to
   * check. Whether that prescription is still current is not remembered — it is read
   * at checkout, because a correction issued in the meantime supersedes it.
   */
  async fillFromPrescription(
    userId: Types.ObjectId,
    prescriptionId: string,
    lines: { productId: Types.ObjectId; quantity: number }[],
  ): Promise<CartDto> {
    const cart = await this.load(userId);

    for (const line of lines) {
      const existing = cart.items.find((item) => item.productId.equals(line.productId));

      if (existing) {
        // Not increased. A doctor prescribing what is already in the basket means the
        // patient should have one course of it, not two.
        existing.quantity = clampQuantity(Math.max(existing.quantity, line.quantity));
      } else {
        cart.items.push({
          productId: line.productId,
          quantity: clampQuantity(line.quantity),
          addedAt: new Date(),
        });
      }
    }

    cart.prescriptionId = new Types.ObjectId(prescriptionId);
    await cart.save();

    return this.priced(cart);
  }

  /** The stored cart, created empty on first touch. */
  async load(userId: Types.ObjectId): Promise<CartDocument> {
    // Upsert, for the same reason as the settings document: two concurrent "add to
    // cart" clicks would otherwise both find nothing and both insert, and the unique
    // index on `userId` would fail one of them.
    return this.carts.findOneAndUpdate(
      { userId },
      { $setOnInsert: { userId } },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );
  }

  /**
   * Joins the cart against today's catalogue.
   *
   * Also used by checkout, so the quote and the basket can never disagree about a
   * price — they are the same function.
   */
  async priced(cart: CartDocument): Promise<CartDto> {
    const products = await this.products.rawByIds(cart.items.map((item) => item.productId));

    // Which of the gated products this cart's prescription actually covers.
    const covered = await this.coveredProductIds(cart);

    const items: CartItemDto[] = [];

    for (const item of cart.items) {
      const product = products.get(item.productId.toString());

      // Delisted or deleted since it was added. Dropped from the view rather than
      // shown as a broken line — and left on the stored cart, because a product can
      // come back and silently discarding somebody's basket is worse.
      if (!product || !product.isActive) continue;

      items.push({
        productId: product._id.toString(),
        name: product.name,
        slug: product.slug,
        image: await this.firstImage(product),
        quantity: item.quantity,
        // Live. Not stored anywhere on the cart.
        unitPrice: product.price,
        lineTotal: product.price * item.quantity,
        gstRate: product.gstRate,
        inStock: product.stock >= item.quantity,
        requiresPrescription: product.requiresPrescription,
        prescriptionSatisfied: !product.requiresPrescription || covered.has(product._id.toString()),
      });
    }

    return {
      items,
      subtotal: items.reduce((total, item) => total + item.lineTotal, 0),
      ...(cart.prescriptionId ? { prescriptionId: cart.prescriptionId.toString() } : {}),
      updatedAt: (cart.get('updatedAt') as Date).toISOString(),
    };
  }

  /**
   * The product ids this cart's prescription covers, if it is still valid.
   *
   * Three things have to hold, and all three are read now rather than remembered:
   * the prescription exists, the caller may read it, and **it has not been
   * superseded**. A correction issued after the doctor filled the cart replaces the
   * original, and dispensing against the replaced one is dispensing the wrong dose.
   */
  private async coveredProductIds(cart: CartDocument): Promise<Set<string>> {
    if (!cart.prescriptionId) return new Set();

    try {
      const lines = await this.prescriptions.catalogueMedicines(cart.prescriptionId.toString(), {
        userId: cart.userId,
        role: 'patient',
      });

      const superseded = await this.prescriptions.isSuperseded(cart.prescriptionId);
      if (superseded) return new Set();

      return new Set(lines.map((line) => line.productId.toString()));
    } catch {
      // Not readable by this user, or gone. Covers nothing — the same answer as no
      // prescription at all, and checkout will say so.
      return new Set();
    }
  }

  private async firstImage(product: ProductDocument): Promise<string | null> {
    const key = product.images[0];
    if (!key) return null;

    return this.uploads.signedReadUrl(key, 3_600).catch(() => null);
  }

  private async requireBuyable(productId: string): Promise<ProductDocument> {
    if (!Types.ObjectId.isValid(productId)) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such product.', 404);
    }

    const products = await this.products.rawByIds([new Types.ObjectId(productId)]);
    const product = products.get(productId);

    if (!product || !product.isActive) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such product.', 404);
    }

    return product;
  }
}

/**
 * 1 to 99.
 *
 * The contract caps it, and so does this: a client sending 10,000 of something is
 * either a bug or somebody probing what the stock check does with a large number.
 */
function clampQuantity(quantity: number): number {
  return Math.min(99, Math.max(1, Math.floor(quantity)));
}
