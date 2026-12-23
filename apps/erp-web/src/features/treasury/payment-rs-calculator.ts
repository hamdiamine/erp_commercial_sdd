import { halfUpDiv } from "@repo/fiscal-tn";
import type { WithholdingTaxBase } from "./types.js";

export interface InvoiceFiscalBasis {
  id: string;
  montant_ht: string;
  timbre_fiscal?: string;
  total_ttc_hors_timbre_tnd?: string;
  net_a_payer_ttc: string;
  base_rs_deja_retenue_tnd?: string;
}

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
 * Resolves the full-invoice RS fiscal base (`assietteTotaleFacture`) in millimes
 * according to the tenant `RS_ASSIETTE_DEFAUT` setting:
 * - "TTC": TTC excluding stamp duty (`total_ttc_hors_timbre_tnd` = `net_a_payer_ttc - timbre_fiscal`)
 * - "HT": Net HT (`montant_ht`)
 */
export function computeInvoiceRsAssietteMillimes(
  invoice: InvoiceFiscalBasis,
  assietteType: WithholdingTaxBase
): bigint {
  if (assietteType === "HT") {
    return parseTndToMillimes(invoice.montant_ht);
  }
  if (invoice.total_ttc_hors_timbre_tnd !== undefined) {
    return parseTndToMillimes(invoice.total_ttc_hors_timbre_tnd);
  }
  const netAPayer = parseTndToMillimes(invoice.net_a_payer_ttc);
  const timbre = parseTndToMillimes(invoice.timbre_fiscal ?? "0.000");
  return netAPayer > timbre ? netAPayer - timbre : 0n;
}

/**
 * Computes the remaining RS fiscal base (`baseRsRestanteFacture`) for a single invoice
 * strictly according to the "Assiette RS restante de la facture" rule:
 *   `max(0, assietteTotaleFacture - base_rs_deja_retenue_tnd)`
 * Never prorates by `montantImpute`, `reliquat_tnd`, or `montantEncaisse`.
 */
export function computeInvoiceRemainingRsBaseMillimes(
  invoice: InvoiceFiscalBasis,
  assietteType: WithholdingTaxBase
): bigint {
  const assietteTotaleMillimes = computeInvoiceRsAssietteMillimes(invoice, assietteType);
  if (assietteTotaleMillimes <= 0n) return 0n;
  const dejaRetenueMillimes = parseTndToMillimes(invoice.base_rs_deja_retenue_tnd ?? "0.000");
  return assietteTotaleMillimes > dejaRetenueMillimes
    ? assietteTotaleMillimes - dejaRetenueMillimes
    : 0n;
}

/**
 * Computes the RS base contribution for a selected invoice line:
 * - If `montantImputeMillimes <= 0` or invoice is missing: `0n`
 * - Otherwise: full remaining RS base of the invoice (`max(0, assietteTotale - baseRsDejaRetenue)`),
 *   independent of partial payment amount or remaining balance (`reliquat_tnd`).
 */
export function computeInvoiceLineBaseRsMillimes(
  montantImputeMillimes: bigint,
  invoice: InvoiceFiscalBasis | undefined,
  assietteType: WithholdingTaxBase
): bigint {
  if (montantImputeMillimes <= 0n || !invoice) return 0n;
  return computeInvoiceRemainingRsBaseMillimes(invoice, assietteType);
}

/**
 * Aggregates `baseRsTnd` strictly over selected invoices (bounced-piece regularizations are excluded).
 */
export function computeTotalBaseRsMillimes(
  allocationsMap: Record<string, string>,
  invoices: readonly InvoiceFiscalBasis[] | ReadonlyMap<string, InvoiceFiscalBasis>,
  assietteType: WithholdingTaxBase
): bigint {
  const byId: ReadonlyMap<string, InvoiceFiscalBasis> = Array.isArray(invoices)
    ? new Map(invoices.map((inv: InvoiceFiscalBasis) => [inv.id, inv] as const))
    : (invoices as ReadonlyMap<string, InvoiceFiscalBasis>);

  let total = 0n;
  for (const [invoiceId, rawAmount] of Object.entries(allocationsMap)) {
    const imputed = parseTndToMillimes(rawAmount);
    if (imputed <= 0n) continue;
    total += computeInvoiceLineBaseRsMillimes(imputed, byId.get(invoiceId), assietteType);
  }
  return total;
}

/**
 * Computes Withholding Tax (RS) strictly from the fiscal base (`baseRsMillimes`)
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
 * (SUM(factures.montantImpute) - montantRsTnd) + SUM(regularisations.montantImpute)
 */
export function computeSuggestedEncaisseMillimes(
  totalAllocatedInvoicesMillimes: bigint,
  rsMillimes: bigint,
  totalRegularizedMillimes: bigint
): bigint {
  const netInvoices =
    totalAllocatedInvoicesMillimes > rsMillimes
      ? totalAllocatedInvoicesMillimes - rsMillimes
      : 0n;
  return netInvoices + totalRegularizedMillimes;
}

export interface PaymentCascadeInput {
  allocationsMap: Record<string, string>;
  regularizationsMap: Record<string, string>;
  invoices?: readonly InvoiceFiscalBasis[];
  assietteType?: WithholdingTaxBase;
  applyRs: boolean;
  tauxRsPct: string;
  manualRsOverride?: string | null;
  currentMontantEncaisse: string;
}

export interface PaymentCascadeResult {
  totalAllocatedInvoicesMillimes: bigint;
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
  const assietteType: WithholdingTaxBase = input.assietteType ?? "TTC";
  const totalAllocatedInvoicesMillimes = sumAmountsMapMillimes(input.allocationsMap);
  const totalRegularizedMillimes = sumAmountsMapMillimes(input.regularizationsMap);
  const baseRsMillimes = input.invoices
    ? computeTotalBaseRsMillimes(input.allocationsMap, input.invoices, assietteType)
    : 0n;

  const isRsLockedByPureRegularization =
    totalRegularizedMillimes > 0n && totalAllocatedInvoicesMillimes === 0n;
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

  const hasSelections = totalAllocatedInvoicesMillimes > 0n || totalRegularizedMillimes > 0n;
  const montantEncaisseTnd = hasSelections
    ? millimesToTnd(
        computeSuggestedEncaisseMillimes(
          totalAllocatedInvoicesMillimes,
          rsMillimes,
          totalRegularizedMillimes
        )
      )
    : input.currentMontantEncaisse;

  return {
    totalAllocatedInvoicesMillimes,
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
