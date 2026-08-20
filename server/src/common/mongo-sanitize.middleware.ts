import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

import { AppException, ErrorCode } from './errors';

/**
 * NoSQL injection guards (phase 10, task 11).
 *
 * The vector is not exotic. Express parses `?category[$ne]=x` into
 * `{ category: { $ne: 'x' } }` — an **object**, where the controller's signature says
 * `Record<string, string | undefined>`. TypeScript believes the annotation, the value
 * flows into a Mongoose filter, and `$ne` runs as an operator. `?q[$regex]=.*` is the
 * same trick against the catalogue search, and `?verificationStatus[$ne]=verified`
 * against the admin doctor list.
 *
 * Zod covers request **bodies** already. It does not cover query strings, which reach
 * the controllers as a raw record, and that is exactly where the untrusted filter input
 * is.
 *
 * Two rules, applied differently to the two sources:
 *
 * - **Query and route params must be scalars.** Every controller in this codebase reads
 *   them as strings; none takes a repeated or bracketed parameter. So anything that
 *   arrives as an object or array is either an attack or a client bug, and both deserve
 *   a 400 rather than a query built from a shape nobody designed for.
 *
 * - **Bodies may nest, but no key may begin with `$`.** Nesting is legitimate — an
 *   address, a list of medicines, a Razorpay payload. A `$`-prefixed key is not: no DTO
 *   in `packages/contracts` has one, and neither does anything Razorpay or a courier
 *   sends.
 *
 * **Rejecting, not stripping.** `express-mongo-sanitize`'s default is to delete the
 * offending key, which turns "give me products where category is not X" into "give me
 * all products" — the attacker gets a different answer, we log a 200, and nobody finds
 * out. A 400 is visible to us and useless to them.
 *
 * Dotted keys are deliberately **not** rejected in bodies. Dot-path injection only bites
 * when a key from the request is spliced into an update document, which nothing here
 * does; rejecting them would risk refusing a third-party webhook forever over a
 * theoretical problem, and a Razorpay webhook we permanently refuse is unpaid orders.
 */
@Injectable()
export class MongoSanitizeMiddleware implements NestMiddleware {
  use(request: Request, _response: Response, next: NextFunction): void {
    assertScalarRecord(request.query, 'query');
    assertScalarRecord(request.params, 'path');
    assertNoOperators(request.body, 0);

    next();
  }
}

function reject(message: string): never {
  throw new AppException(ErrorCode.BAD_REQUEST, message, 400);
}

/** Query and path parameters: flat, and every value a string. */
function assertScalarRecord(source: unknown, label: string): void {
  if (source === null || typeof source !== 'object') return;

  for (const [key, value] of Object.entries(source as Record<string, unknown>)) {
    if (key.startsWith('$')) {
      reject(`Invalid ${label} parameter.`);
    }

    if (value !== undefined && typeof value !== 'string') {
      // Covers both `?a[$ne]=b` (object) and `?a=1&a=2` (array). Naming the parameter
      // is safe — the key is not the secret — and saves a support round trip.
      reject(`The ${label} parameter "${key}" must be a single value.`);
    }
  }
}

/**
 * Bodies: any depth, no operator keys.
 *
 * The depth cap is the same reasoning as the log redactor's — a body nested past this
 * is not one of ours, and an unbounded walk over attacker-supplied JSON is its own
 * denial of service.
 */
const MAX_DEPTH = 12;

function assertNoOperators(value: unknown, depth: number): void {
  if (value === null || typeof value !== 'object') return;
  if (depth >= MAX_DEPTH) reject('Request body is nested too deeply.');

  if (Array.isArray(value)) {
    for (const item of value) assertNoOperators(item, depth + 1);
    return;
  }

  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (key.startsWith('$')) {
      reject('Request contains a disallowed field name.');
    }

    assertNoOperators(child, depth + 1);
  }
}
