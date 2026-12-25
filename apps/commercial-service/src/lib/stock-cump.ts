/**
 * Pure BigInt arithmetic helper for Tunisian stock valuation (CUMP) & quantities.
 * - Quantities: Decimal(12, 3) represented internally as integer thousandths (1.000 = 1000n)
 * - Amounts/Costs: Decimal(15, 3) represented internally as integer millimes (1.000 TND = 1000n)
 * - Rounding: Half-Up to the nearest millime / thousandth (zero binary float arithmetic).
 */

const SCALE = 1000n;
const DECIMAL_3_REGEX = /^(-?)(\d+)(?:\.(\d{1,3}))?$/;

export function parseScaled3(value: string): bigint {
  const trimmed = value.trim();
  const match = DECIMAL_3_REGEX.exec(trimmed);
  if (!match) {
    throw new Error(`Invalid 3-decimal value: "${value}"`);
  }
  const sign = match[1] === "-" ? -1n : 1n;
  const intPart = BigInt(match[2] ?? "0");
  const fracPart = BigInt((match[3] ?? "").padEnd(3, "0"));
  return sign * (intPart * SCALE + fracPart);
}

export function formatScaled3(scaled: bigint): string {
  const negative = scaled < 0n;
  const abs = negative ? -scaled : scaled;
  const intPart = abs / SCALE;
  const fracPart = (abs % SCALE).toString().padStart(3, "0");
  return `${negative ? "-" : ""}${intPart.toString()}.${fracPart}`;
}

/**
 * Exact Half-Up integer division: round(numerator / denominator) where denominator > 0n.
 * For negative numerators, rounds away from zero at exact half.
 */
export function halfUpDiv(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) {
    throw new Error("Denominator must be strictly positive");
  }
  if (numerator >= 0n) {
    return (numerator * 2n + denominator) / (denominator * 2n);
  }
  const abs = -numerator;
  return -((abs * 2n + denominator) / (denominator * 2n));
}

/**
 * Calculates total value in millimes for (quantity * unitCost):
 * qtyScaled (thousandths) * unitCostScaled (millimes) / 1000n with Half-Up rounding.
 */
export function calculateValueMillimes(qtyScaled: bigint, unitCostMillimes: bigint): bigint {
  return halfUpDiv(qtyScaled * unitCostMillimes, SCALE);
}

/**
 * Calculates total value formatted as TND string ("0.000").
 */
export function calculateValueTnd(qtyStr: string, unitCostTndStr: string): string {
  const qty = parseScaled3(qtyStr);
  const unitCost = parseScaled3(unitCostTndStr);
  return formatScaled3(calculateValueMillimes(qty, unitCost));
}

/**
 * RG-STK-03: Exact CUMP formula on stock entry.
 * S_base = max(0, stockBefore)
 * CUMP_new = ((S_base * CUMP_before) + (qtyIn * unitCostIn)) / (S_base + qtyIn)
 * Rounded Half-Up to the nearest millime.
 */
export function calculateNewCumpMillimes(params: {
  stockBeforeScaled: bigint;
  cumpBeforeMillimes: bigint;
  qtyInScaled: bigint;
  unitCostInMillimes: bigint;
}): bigint {
  const { stockBeforeScaled, cumpBeforeMillimes, qtyInScaled, unitCostInMillimes } = params;
  if (qtyInScaled <= 0n) {
    throw new Error("Entry quantity must be strictly positive");
  }
  if (unitCostInMillimes < 0n) {
    throw new Error("Unit cost cannot be negative");
  }

  const baseStock = stockBeforeScaled > 0n ? stockBeforeScaled : 0n;
  if (baseStock === 0n) {
    return unitCostInMillimes;
  }

  const numerator = baseStock * cumpBeforeMillimes + qtyInScaled * unitCostInMillimes;
  const denominator = baseStock + qtyInScaled;
  return halfUpDiv(numerator, denominator);
}

export function calculateNewCumpTnd(params: {
  stockBefore: string;
  cumpBeforeTnd: string;
  qtyIn: string;
  unitCostInTnd: string;
}): string {
  const result = calculateNewCumpMillimes({
    stockBeforeScaled: parseScaled3(params.stockBefore),
    cumpBeforeMillimes: parseScaled3(params.cumpBeforeTnd),
    qtyInScaled: parseScaled3(params.qtyIn),
    unitCostInMillimes: parseScaled3(params.unitCostInTnd)
  });
  return formatScaled3(result);
}

export function normalizeDecimal3(raw: string): string {
  return formatScaled3(parseScaled3(raw));
}
