import { ArgumentsHost, HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
import type { PinoLogger } from 'nestjs-pino';
import { describe, expect, it, vi } from 'vitest';

import { AllExceptionsFilter } from './all-exceptions.filter';
import { AppException, ErrorCode } from './errors';

function makeHost(): {
  host: ArgumentsHost;
  status: ReturnType<typeof vi.fn>;
  json: ReturnType<typeof vi.fn>;
} {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ path: '/v1/anything' }),
    }),
  } as unknown as ArgumentsHost;

  return { host, status, json };
}

function makeFilter(): AllExceptionsFilter {
  const logger = {
    setContext: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
  } as unknown as PinoLogger;

  return new AllExceptionsFilter(logger);
}

describe('AllExceptionsFilter', () => {
  it('maps a Nest exception to { error: { code, message } }', () => {
    const { host, status, json } = makeHost();
    makeFilter().catch(new NotFoundException('Consultation not found'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    expect(json).toHaveBeenCalledWith({
      error: { code: ErrorCode.NOT_FOUND, message: 'Consultation not found' },
    });
  });

  it('preserves an explicit code from AppException', () => {
    const { host, status, json } = makeHost();
    makeFilter().catch(
      new AppException('ALREADY_TIMED_OUT', 'This call already timed out.', HttpStatus.CONFLICT),
      host,
    );

    expect(status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(json.mock.calls[0]?.[0]).toEqual({
      error: { code: 'ALREADY_TIMED_OUT', message: 'This call already timed out.' },
    });
  });

  it('surfaces ValidationPipe’s message array as details', () => {
    const { host, json } = makeHost();
    makeFilter().catch(
      new HttpException(
        { message: ['symptoms should not be empty'], statusCode: 400 },
        HttpStatus.BAD_REQUEST,
      ),
      host,
    );

    expect(json.mock.calls[0]?.[0]).toEqual({
      error: {
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Request validation failed',
        details: ['symptoms should not be empty'],
      },
    });
  });

  it('does not echo the request URL back in a 404 message', () => {
    // Nest's router produces "Cannot GET /v1/x?phone=+91...". That message reaches both
    // the response body and the log line, so a phone number in a query string would be
    // logged verbatim — CLAUDE.md rule 8.
    const { host, json } = makeHost();
    makeFilter().catch(
      new NotFoundException('Cannot GET /v1/nope?phone=%2B919876543210'),
      host,
    );

    const body = json.mock.calls[0]?.[0] as { error: { code: string; message: string } };
    expect(body.error.code).toBe(ErrorCode.NOT_FOUND);
    expect(body.error.message).toBe('Route not found.');
    expect(body.error.message).not.toContain('919876543210');
  });

  it('turns an unknown throw into a 500 that leaks nothing', () => {
    const { host, status, json } = makeHost();
    makeFilter().catch(new Error('mongodb://user:hunter2@cluster/db timed out'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    const body = json.mock.calls[0]?.[0] as { error: { code: string; message: string } };
    expect(body.error.code).toBe(ErrorCode.INTERNAL_ERROR);
    expect(body.error.message).not.toContain('hunter2');
  });
});
