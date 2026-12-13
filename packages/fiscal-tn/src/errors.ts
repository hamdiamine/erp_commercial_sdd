export type FiscalErrorCode =
  | "UNSUPPORTED_CURRENCY"
  | "EMPTY_LINES"
  | "DUPLICATE_LINE_ID"
  | "INVALID_DATE"
  | "INVALID_SUSPENSION_CERT"
  | "INVALID_QUANTITY"
  | "INVALID_MILLIMES"
  | "INVALID_BASIS_POINTS"
  | "DISCOUNT_EXCEEDS_GROSS"
  | "MISSING_CREDIT_NOTE_OPTIONS"
  | "UNEXPECTED_CREDIT_NOTE_OPTIONS";

export class FiscalCalculationError extends Error {
  public readonly code: FiscalErrorCode;
  public readonly details?: Record<string, unknown> | undefined;

  public constructor(
    code: FiscalErrorCode,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "FiscalCalculationError";
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
