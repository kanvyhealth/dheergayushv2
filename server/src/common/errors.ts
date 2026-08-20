import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Stable error codes. Clients switch on `code`, never on `message`
 * (docs/api-contract.md, Conventions). A message may be reworded freely;
 * a code is part of the contract and changing one is a breaking change.
 *
 * Later phases add their own codes here — e.g. ALREADY_TIMED_OUT, ALREADY_ACCEPTED.
 */
export const ErrorCode = {
  BAD_REQUEST: 'BAD_REQUEST',
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RATE_LIMITED: 'RATE_LIMITED',
  DEPENDENCY_UNAVAILABLE: 'DEPENDENCY_UNAVAILABLE',
  /**
   * A state machine refused a move. Distinct from CONFLICT because a client can act
   * on it — it means "not from here", and the details name where "here" is.
   */
  INVALID_TRANSITION: 'INVALID_TRANSITION',
  /** The free follow-up plan is spent or expired. */
  PLAN_EXHAUSTED: 'PLAN_EXHAUSTED',
  /**
   * Somebody else bought the last one.
   *
   * Distinct from CONFLICT so a client can act on it: the right response is to show
   * *which* lines went, not to retry the whole checkout. `details.products` names them.
   */
  OUT_OF_STOCK: 'OUT_OF_STOCK',
  /**
   * A prescription-only medicine with no current prescription behind it.
   *
   * Its own code because the remedy is specific and nothing else will do — book a
   * consultation. `details.products` names the medicines so the UI need not guess.
   */
  PRESCRIPTION_REQUIRED: 'PRESCRIPTION_REQUIRED',
  /** A refund already exists for this consultation. Raised by the unique index. */
  ALREADY_REFUNDED: 'ALREADY_REFUNDED',
  /**
   * The patient already holds the maximum number of active medicine reminders.
   *
   * Its own code because the remedy is specific and nothing else will do — stop or
   * finish one first — and a bare 422 leaves the UI unable to say which. `details.limit`
   * and `details.active` carry the numbers so the copy need not hardcode them.
   */
  REMINDER_LIMIT_REACHED: 'REMINDER_LIMIT_REACHED',
  /** Declared in the contract, not built yet. Distinct from NOT_FOUND on purpose. */
  NOT_IMPLEMENTED: 'NOT_IMPLEMENTED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

/** The one wire shape for every failure. */
export interface ErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

/**
 * Throw this when you want to choose the code explicitly. Plain Nest exceptions
 * still work — the filter maps their status to a sensible default code.
 */
export class AppException extends HttpException {
  constructor(
    readonly code: ErrorCode | string,
    message: string,
    status: HttpStatus = HttpStatus.BAD_REQUEST,
    readonly details?: unknown,
  ) {
    super({ code, message, details }, status);
  }
}

const STATUS_TO_CODE: Readonly<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: ErrorCode.BAD_REQUEST,
  [HttpStatus.UNAUTHORIZED]: ErrorCode.UNAUTHORIZED,
  [HttpStatus.FORBIDDEN]: ErrorCode.FORBIDDEN,
  [HttpStatus.NOT_FOUND]: ErrorCode.NOT_FOUND,
  [HttpStatus.CONFLICT]: ErrorCode.CONFLICT,
  [HttpStatus.UNPROCESSABLE_ENTITY]: ErrorCode.VALIDATION_FAILED,
  [HttpStatus.TOO_MANY_REQUESTS]: ErrorCode.RATE_LIMITED,
  [HttpStatus.SERVICE_UNAVAILABLE]: ErrorCode.DEPENDENCY_UNAVAILABLE,
  [HttpStatus.NOT_IMPLEMENTED]: ErrorCode.NOT_IMPLEMENTED,
};

export function defaultCodeForStatus(status: number): ErrorCode {
  return STATUS_TO_CODE[status] ?? ErrorCode.INTERNAL_ERROR;
}
