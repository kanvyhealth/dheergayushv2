import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { PinoLogger } from 'nestjs-pino';

import { ErrorCode, type ErrorBody, defaultCodeForStatus } from './errors';

/**
 * Every failure leaves the API as `{ error: { code, message, details? } }`.
 * Registered globally in main.ts, so there is no path that returns Nest's default
 * `{ statusCode, message, error }` shape — the clients would not understand it.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly logger: PinoLogger) {
    this.logger.setContext(AllExceptionsFilter.name);
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const { status, body } = this.toErrorBody(exception);

    // 5xx is our bug; 4xx is the caller's. Only the former deserves error level.
    // The logger deep-redacts, so an exception carrying PII is safe here.
    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        { err: exception, path: request.path, code: body.error.code },
        'unhandled exception',
      );
    } else {
      this.logger.warn({ path: request.path, code: body.error.code }, body.error.message);
    }

    response.status(status).json(body);
  }

  /**
   * Nest's router answers an unmatched route with `Cannot GET /v1/x?phone=+91...`,
   * echoing the raw URL — query string included — into both the response body and this
   * filter's log line. A phone number or a pincode in a query parameter would then be
   * logged verbatim, which CLAUDE.md rule 8 forbids. The structured `path` field is
   * already query-free, so nothing useful is lost by replacing the text.
   */
  private sanitiseMessage(message: string): string {
    return /^Cannot [A-Z]+ \//.test(message) ? 'Route not found.' : message;
  }

  private toErrorBody(exception: unknown): { status: number; body: ErrorBody } {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const payload = exception.getResponse();

      // AppException and anything else throwing an object payload.
      if (typeof payload === 'object' && payload !== null) {
        const p = payload as Record<string, unknown>;

        // Nest's validation pipes signal field-level failures with an array in
        // `message`. The phase-2 ZodValidationPipe follows the same convention, so the
        // per-field issues land in `details` where a client can render them.
        const isValidationFailure = Array.isArray(p['message']);
        const details = p['details'] ?? (isValidationFailure ? p['message'] : undefined);

        const message = isValidationFailure
          ? 'Request validation failed'
          : this.sanitiseMessage(
              typeof p['message'] === 'string' ? p['message'] : exception.message,
            );

        const code =
          typeof p['code'] === 'string'
            ? p['code']
            : isValidationFailure
              ? ErrorCode.VALIDATION_FAILED
              : defaultCodeForStatus(status);

        return {
          status,
          body: {
            error: {
              code,
              message,
              ...(details === undefined ? {} : { details }),
            },
          },
        };
      }

      return {
        status,
        body: {
          error: {
            code: defaultCodeForStatus(status),
            message: this.sanitiseMessage(
              typeof payload === 'string' ? payload : exception.message,
            ),
          },
        },
      };
    }

    // Unknown throw. Never leak the internal message — it can contain a connection
    // string, a stack path, or patient data. The real detail went to the log above.
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: {
        error: {
          code: defaultCodeForStatus(HttpStatus.INTERNAL_SERVER_ERROR),
          message: 'An unexpected error occurred.',
        },
      },
    };
  }
}
