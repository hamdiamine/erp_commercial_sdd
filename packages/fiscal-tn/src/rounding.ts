import { FiscalCalculationError } from "./errors.js";
import type { DecimalQuantityString, Millimes } from "./types.js";

const MAX_SAFE_MILLIMES = BigInt(Number.MAX_SAFE_INTEGER);
const QUANTITY_REGEX = /^(\d+)(?:\.(\d{1,3}))?$/;

export function halfUpDiv(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) {
    throw new RangeError("Denominator must be strictly positive");
  }
  if (numerator >= 0n) {
    return (numerator * 2n + denominator) / (2n * denominator);
  }
  const abs = -numerator;
  return -((abs * 2n + denominator) / (2n * denominator));
}

export function toSafeMillimes(value: bigint, field = "amount"): Millimes {
  if (value < 0n || value > MAX_SAFE_MILLIMES) {
    throw new FiscalCalculationError(
      "INVALID_MILLIMES",
      `Millimes value out of safe non-negative integer range for ${field}`,
      { field, value: value.toString() }
    );
  }
  return Number(value);
}

export function halfUpMillimes(numerator: bigint, denominator: bigint): Millimes {
  const rounded = halfUpDiv(numerator, denominator);
  return toSafeMillimes(rounded, "halfUpMillimes");
}

export function toMilliQuantity(quantity: DecimalQuantityString): bigint {
  if (typeof quantity !== "string") {
    throw new FiscalCalculationError(
      "INVALID_QUANTITY",
      "Quantity must be a decimal string",
      { quantity }
    );
  }

  const match = QUANTITY_REGEX.exec(quantity);
  if (!match) {
    throw new FiscalCalculationError(
      "INVALID_QUANTITY",
      `Invalid decimal quantity format: "${quantity}"`,
      { quantity }
    );
  }

  const intPart = match[1]!;
  const fracPart = (match[2] ?? "").padEnd(3, "0");
  const milli = BigInt(intPart) * 1000n + BigInt(fracPart);

  if (milli <= 0n) {
    throw new FiscalCalculationError(
      "INVALID_QUANTITY",
      `Quantity must be strictly positive: "${quantity}"`,
      { quantity }
    );
  }

  return milli;
}
