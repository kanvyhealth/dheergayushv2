import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';

import { AppException } from './errors';
import { MongoSanitizeMiddleware } from './mongo-sanitize.middleware';

/**
 * The injection cases are written as the URLs an attacker would actually send, parsed
 * the way Express parses them. A test written against a hand-built object would pass
 * while the real parser produced something else.
 */

const middleware = new MongoSanitizeMiddleware();

function run(parts: {
  query?: unknown;
  params?: unknown;
  body?: unknown;
}): { passed: boolean; error?: AppException } {
  const next = vi.fn() as unknown as NextFunction;
  const request = {
    query: parts.query ?? {},
    params: parts.params ?? {},
    body: parts.body,
  } as unknown as Request;

  try {
    middleware.use(request, {} as Response, next);
  } catch (error) {
    return { passed: false, error: error as AppException };
  }

  return { passed: (next as unknown as ReturnType<typeof vi.fn>).mock.calls.length === 1 };
}

describe('the NoSQL injection guard', () => {
  describe('query strings', () => {
    it('lets an ordinary catalogue query through', () => {
      // ?category=churna&q=triphala&page=2&minPrice=0
      expect(
        run({ query: { category: 'churna', q: 'triphala', page: '2', minPrice: '0' } }).passed,
      ).toBe(true);
    });

    it('refuses ?category[$ne]=x', () => {
      // What Express hands the controller for that URL.
      const result = run({ query: { category: { $ne: 'churna' } } });

      expect(result.passed).toBe(false);
      expect(result.error?.getStatus()).toBe(400);
    });

    it('refuses a $regex smuggled into the search box', () => {
      // ?q[$regex]=.*  — the one that reads the whole collection.
      expect(run({ query: { q: { $regex: '.*' } } }).passed).toBe(false);
    });

    it('refuses ?verificationStatus[$ne]=verified on the admin list', () => {
      expect(run({ query: { verificationStatus: { $ne: 'verified' } } }).passed).toBe(false);
    });

    it('refuses a repeated parameter', () => {
      // ?status=paid&status=refunded arrives as an array; no controller reads one.
      expect(run({ query: { status: ['paid', 'refunded'] } }).passed).toBe(false);
    });

    it('refuses a bare $ key', () => {
      expect(run({ query: { $where: 'this.price < 1' } }).passed).toBe(false);
    });

    it('names the offending parameter, since the key is not a secret', () => {
      const result = run({ query: { brand: { $gt: '' } } });

      expect(JSON.stringify(result.error?.getResponse())).toContain('brand');
    });
  });

  describe('path parameters', () => {
    it('lets an id through', () => {
      expect(run({ params: { orderId: '6a7415b1702acc511d7a8dc8' } }).passed).toBe(true);
    });

    it('refuses an object', () => {
      expect(run({ params: { orderId: { $ne: null } } }).passed).toBe(false);
    });
  });

  describe('bodies', () => {
    it('allows the nesting a real DTO has', () => {
      // A checkout body: nested address, an array of items. Nothing about this shape
      // is suspicious, and a guard that refused it would be turned off within a day.
      expect(
        run({
          body: {
            addressId: '6a7415b1702acc511d7a8dc8',
            items: [{ productId: 'p1', quantity: 2 }],
            address: { line1: '14 Mangalath Lane', pincode: '682036' },
          },
        }).passed,
      ).toBe(true);
    });

    it('allows a Razorpay webhook payload', () => {
      expect(
        run({
          body: {
            event: 'payment.captured',
            payload: { payment: { entity: { id: 'pay_x', amount: 50_000, notes: {} } } },
          },
        }).passed,
      ).toBe(true);
    });

    it('refuses an operator key at the top level', () => {
      expect(run({ body: { $where: '1 == 1' } }).passed).toBe(false);
    });

    it('refuses an operator key nested inside', () => {
      expect(run({ body: { filter: { phone: { $ne: null } } } }).passed).toBe(false);
    });

    it('refuses an operator key inside an array element', () => {
      expect(run({ body: { items: [{ productId: { $ne: '' } }] } }).passed).toBe(false);
    });

    it('allows a dotted key, which is not the same attack', () => {
      // Dot paths only bite inside an update document, and nothing here builds one
      // from a request key. Refusing them would risk rejecting a third-party webhook.
      expect(run({ body: { 'x.y': 1 } }).passed).toBe(true);
    });

    it('refuses a body nested past the depth cap', () => {
      let deep: unknown = 'end';
      for (let i = 0; i < 20; i += 1) deep = { next: deep };

      expect(run({ body: deep }).passed).toBe(false);
    });

    it('ignores a body that is not an object', () => {
      // GET requests, and anything the parser left undefined.
      expect(run({ body: undefined }).passed).toBe(true);
      expect(run({ body: 'raw text' }).passed).toBe(true);
    });
  });
});
