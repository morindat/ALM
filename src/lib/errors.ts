export type AppErrorCode =
  | "VALIDATION"
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "AUTH_REQUIRED"
  | "CONFLICT"
  | "BOOK_AVAILABLE"
  | "BOOK_WITHDRAWN"
  | "HOLD_EXISTS"
  | "HOLD_RESERVED"
  | "COPY_NOT_AVAILABLE"
  | "ALREADY_BORROWED"
  | "QUEUE_AHEAD"
  | "NO_COPY_AVAILABLE"
  | "LOAN_LIMIT"
  | "FINES_DUE"
  | "OVERDUE"
  | "HOLDS_PENDING"
  | "ISBN_DUPLICATE"
  | "ISBN_INVALID"
  | "LIST_ACCESS"
  | "EMPTY_LIST"
  | "INTERNAL";

const STATUS_BY_CODE: Partial<Record<AppErrorCode, number>> = {
  VALIDATION: 400,
  AUTH_REQUIRED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  LIST_ACCESS: 404,
  ISBN_DUPLICATE: 409,
  CONFLICT: 409,
  BOOK_AVAILABLE: 409,
  BOOK_WITHDRAWN: 409,
  HOLD_EXISTS: 409,
  HOLD_RESERVED: 409,
  COPY_NOT_AVAILABLE: 409,
  ALREADY_BORROWED: 409,
  QUEUE_AHEAD: 409,
  NO_COPY_AVAILABLE: 409,
  LOAN_LIMIT: 409,
  FINES_DUE: 409,
  OVERDUE: 409,
  HOLDS_PENDING: 409,
  EMPTY_LIST: 400,
  ISBN_INVALID: 400,
  INTERNAL: 500,
};

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(code: AppErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = STATUS_BY_CODE[code] ?? 400;
    this.details = details;
  }
}

export const validationError = (message: string, details?: Record<string, unknown>) =>
  new AppError("VALIDATION", message, details);

export const notFoundError = (message = "That record is not available.") =>
  new AppError("NOT_FOUND", message);

export const forbiddenError = (message = "You do not have permission to do that.") =>
  new AppError("FORBIDDEN", message);

export const conflictError = (
  code: AppErrorCode,
  message: string,
  details?: Record<string, unknown>,
) => new AppError(code, message, details);

export interface UserFacingError {
  message: string;
  code: AppErrorCode;
  details?: Record<string, unknown>;
}

export function toUserFacingError(error: unknown): UserFacingError {
  if (error instanceof AppError) {
    return { message: error.message, code: error.code, details: error.details };
  }
  console.error("[unhandled]", error);
  return {
    message: "Something went wrong on our side. Please try again.",
    code: "INTERNAL",
  };
}
