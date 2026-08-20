import { Body, Param, Query } from '@nestjs/common';
import type { ZodType } from 'zod';

import { ZodValidationPipe } from './zod-validation.pipe';

/**
 * `@ZodBody(schema)`, `@ZodQuery(schema)`, `@ZodParam('id', schema)`.
 *
 * Thin wrappers so a controller reads as one line per parameter and nobody is tempted
 * to skip validation because the pipe construction is noisy. The schema always comes
 * from `@dheergayush/contracts/schemas` — generated from the OpenAPI spec, never
 * hand-written next to the controller.
 */
export function ZodBody<T>(schema: ZodType<T>): ParameterDecorator {
  return Body(new ZodValidationPipe(schema));
}

export function ZodQuery<T>(schema: ZodType<T>): ParameterDecorator {
  return Query(new ZodValidationPipe(schema));
}

export function ZodParam<T>(name: string, schema: ZodType<T>): ParameterDecorator {
  return Param(name, new ZodValidationPipe(schema));
}
