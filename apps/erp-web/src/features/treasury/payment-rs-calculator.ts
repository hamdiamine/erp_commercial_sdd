import { halfUpDiv } from "@repo/fiscal-tn";

export function parseTndToMillimes(raw: string): bigint {
  const cleaned = raw.replace(",", ".").trim();
  if (!cleaned || !/^\d+(\.\d{0,3})?$/.test(cleaned)) return 0n;
  const [i = "0", f = ""] = cleaned.split(".");
  return BigInt(i) * 1000n + BigInt(f.padEnd(3, "0").slice(0, 3));
}

export function millimesToTnd(m: bigint): string {
  const neg = m < 0n;
  const abs = neg ? -m : m;
  return `${neg ? "-" : ""}${(abs / 1000n).toString()}.${(abs % 1000n).toString().padStart(3, "0")}`;
}

export function parsePctToBps(raw: string): bigint {
  const cleaned = raw.replace(",", ".").trim();
  if (!cleaned || !/^\d{1,3}(\.\d{0,2})?$/.test(cleaned)) return 0n;
  const [i = "0", f = ""] = cleaned.split(".");
  return BigInt(i) * 100n + BigInt(f.padEnd(2, "0").slice(0, 2));
}

export function sumAmountsMapMillimes(map: Record<string, string>): bigint {
  return Object.values(map).reduce((sum, v) => sum + parseTndToMillimes(v), 0n);
}

/**
 * Computes Withholding Tax (RS) strictly from the invoice allocation base (`baseRsMillimes`)
 * using exact BigInt Half-Up rounding to the millime.
 * Never derives RS from `montantEncaisse`.
 */
export function computeAutoRsMillimes(
  baseRsMillimes: bigint,
  tauxRsPct: string,
  applyRs: boolean
): bigint {
  if (!applyRs || baseRsMillimes <= 0n) return 0n;
  const bps = parsePctToBps(tauxRsPct);
  if (bps <= 0n) return 0n;
  return halfUpDiv(baseRsMillimes * bps, 10_000n);
}

/**
 * Computes the suggested collected amount:
 * (baseRsMillimes - rsMillimes) + totalRegularizedMillimes
 */
export function computeSuggestedEncaisseMillimes(
  baseRsMillimes: bigint,
  rsMillimes: bigint,
  totalRegularizedMillimes: bigint
): bigint {
  const netInvoices = baseRsMillimes > rsMillimes ? baseRsMillimes - rsMillimes : 0n;
  return netInvoices + totalRegularizedMillimes;
}

export interface PaymentCascadeInput {
  allocationsMap: Record<string, string>;
  regularizationsMap: Record<string, string>;
  applyRs: boolean;
  tauxRsPct: string;
  manualRsOverride?: string | null;
  currentMontantEncaisse: string;
}

export interface PaymentCascadeResult {
  baseRsMillimes: bigint;
  totalRegularizedMillimes: bigint;
  rsMillimes: bigint;
  effectiveApplyRs: boolean;
  isRsLockedByPureRegularization: boolean;
  montantAssietteTnd: string;
  montantRsTnd: string;
  montantEncaisseTnd: string;
}

export function computePaymentCascade(input: PaymentCascadeInput): PaymentCascadeResult {
  const baseRsMillimes = sumAmountsMapMillimes(input.allocationsMap);
  const totalRegularizedMillimes = sumAmountsMapMillimes(input.regularizationsMap);
  const isRsLockedByPureRegularization = totalRegularizedMillimes > 0n && baseRsMillimes === 0n;
  const effectiveApplyRs = input.applyRs && !isRsLockedByPureRegularization;

  let rsMillimes = 0n;
  let montantRsTnd = "0.000";

  if (effectiveApplyRs) {
    if (input.manualRsOverride !== undefined && input.manualRsOverride !== null) {
      rsMillimes = parseTndToMillimes(input.manualRsOverride);
      montantRsTnd = input.manualRsOverride;
    } else {
      rsMillimes = computeAutoRsMillimes(baseRsMillimes, input.tauxRsPct, true);
      montantRsTnd = millimesToTnd(rsMillimes);
    }
  }

  const hasSelections = baseRsMillimes > 0n || totalRegularizedMillimes > 0n;
  const montantEncaisseTnd = hasSelections
    ? millimesToTnd(
        computeSuggestedEncaisseMillimes(baseRsMillimes, rsMillimes, totalRegularizedMillimes)
      )
    : input.currentMontantEncaisse;

  return {
    baseRsMillimes,
    totalRegularizedMillimes,
    rsMillimes,
    effectiveApplyRs,
    isRsLockedByPureRegularization,
    montantAssietteTnd: millimesToTnd(baseRsMillimes),
    montantRsTnd,
    montantEncaisseTnd
  };
}
