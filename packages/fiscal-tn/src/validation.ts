import { FiscalCalculationError } from "./errors.js";
import type { IsoDateString } from "./types.js";

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MAX_BASIS_POINTS = 10_000;

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE_REGEX.exec(value);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12) {
    return false;
  }

  const daysInMonth = [
    31,
    isLeapYear(year) ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31
  ];

  const maxDay = daysInMonth[month - 1];
  return maxDay !== undefined && day >= 1 && day <= maxDay;
}

export function assertIsoDate(value: IsoDateString, field: string): void {
  if (typeof value !== "string" || !isValidIsoDate(value)) {
    throw new FiscalCalculationError(
      "INVALID_DATE",
      `Invalid ISO calendar date for ${field}: "${String(value)}"`,
      { field, value }
    );
  }
}

export function assertMillimes(value: number, field: string): bigint {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new FiscalCalculationError(
      "INVALID_MILLIMES",
      `Invalid millimes integer for ${field}: ${String(value)}`,
      { field, value }
    );
  }
  return BigInt(value);
}

export function assertBasisPoints(value: number, field: string): bigint {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > MAX_BASIS_POINTS
  ) {
    throw new FiscalCalculationError(
      "INVALID_BASIS_POINTS",
      `Invalid basis points rate for ${field}: ${String(value)}`,
      { field, value }
    );
  }
  return BigInt(value);
}
