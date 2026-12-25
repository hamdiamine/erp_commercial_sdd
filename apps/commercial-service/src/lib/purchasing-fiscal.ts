import {
  calculateDocumentTotals,
  type CustomerFiscalProfileInput,
  type DocumentType,
  type FiscalLineInput,
  type VatBreakdownItem
} from "@repo/domain";
import type {
  LineDiscountType,
  SupplierVatRegime
} from "../generated/prisma/index.js";
import { AppError } from "./errors.js";
import { formatScaled3, halfUpDiv, parseScaled3 } from "./stock-cump.js";

export interface PurchasingFiscalLineInput {
  lineId: string;
  quantite: string;
  prixUnitaireHt: string;
  discountType: LineDiscountType;
  tauxRemisePct: string;
  remiseFixeTnd: string;
  soumisFodec: boolean;
  tvaCode: string;
  tauxTvaPct: string;
}

export interface PurchasingFiscalParams {
  fodecRateBps: number;
  stampDutyMillimes: number;
}

export interface PurchasingComputedLine {
  lineId: string;
  taux_tva_theorique: string;
  taux_tva_effectif: string;
  brut_ht: string;
  montant_remise: string;
  net_ht: string;
  cout_unitaire_net_ht_tnd: string;
  montant_fodec: string;
  base_tva: string;
  montant_tva: string;
  montant_ttc: string;
}

export interface PurchasingComputedDocument {
  accounting_sign: 1 | -1;
  vat_suspension_applied: boolean;
  timbre_fiscal_applique: boolean;
  timbre_fiscal: string;
  total_brut_ht: string;
  total_remise: string;
  total_net_ht: string;
  total_fodec: string;
  total_base_tva: string;
  total_tva: string;
  total_tva_suspendue: string;
  total_ttc: string;
  net_a_payer_ttc: string;
  vat_breakdown: VatBreakdownItem[];
  lines: PurchasingComputedLine[];
}

export const DEFAULT_PURCHASING_FISCAL_PARAMS: PurchasingFiscalParams = {
  fodecRateBps: 100, // 1.00%
  stampDutyMillimes: 1000 // 1.000 TND
};

export function percentStringToBps(value: string | number): number {
  const str = typeof value === "number" ? value.toFixed(2) : value.trim();
  const [intPart = "0", fracPart = ""] = str.split(".");
  const padded = fracPart.padEnd(2, "0").slice(0, 2);
  return Number(BigInt(intPart) * 100n + BigInt(padded));
}

export function bpsToPercentString(bps: number): string {
  const whole = Math.floor(bps / 100);
  const frac = bps % 100;
  return `${String(whole)}.${String(frac).padStart(2, "0")}`;
}

export function millimesToTndString(millimes: number): string {
  return formatScaled3(BigInt(millimes));
}

export function parseIsoDateStrict(isoDate: string, errorCode = "ERR-ACH-INVALID-DATE"): Date {
  const [yStr, mStr, dStr] = isoDate.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    throw new AppError(400, errorCode, `Invalid ISO date: ${isoDate}`);
  }
  return dt;
}

export function formatIsoDateOnlyStrict(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDaysUtc(date: Date, days: number): Date {
  const result = new Date(date.getTime());
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

export function assertVatSuspensionReferences(params: {
  vatSuspensionApplied: boolean;
  certNumber: string | null | undefined;
  poRef?: string | null | undefined;
}): void {
  if (!params.vatSuspensionApplied) {
    return;
  }
  if (!params.certNumber || params.certNumber.trim().length === 0) {
    throw new AppError(
      400,
      "ERR-ACH-VAT-SUSPENSION-REFS-REQUIRED",
      "VAT suspension certificate reference is required when VAT suspension is applied",
      [{ field: "vat_suspension_cert_number", reason: "required" }]
    );
  }
}

export function calculatePurchasingDocumentFiscal(input: {
  documentType: DocumentType;
  documentDateIso: string;
  supplierVatRegime: SupplierVatRegime;
  vatSuspensionApplied: boolean;
  vatSuspensionCertNumber?: string | null | undefined;
  vatSuspensionPoRef?: string | null | undefined;
  applyStampDuty: boolean;
  fiscalParams?: PurchasingFiscalParams;
  lines: readonly PurchasingFiscalLineInput[];
}): PurchasingComputedDocument {
  const fiscalParams = input.fiscalParams ?? DEFAULT_PURCHASING_FISCAL_PARAMS;

  const isNonAssujetti = input.supplierVatRegime === "NON_ASSUJETTI";
  const applySuspension = input.vatSuspensionApplied && !isNonAssujetti;

  const profile: CustomerFiscalProfileInput = {
    fodec_exempt: false,
    stamp_duty_exempt: !input.applyStampDuty,
    vat_suspension: applySuspension
      ? {
          certificate_number: input.vatSuspensionCertNumber?.trim() || "PENDING-DRAFT",
          purchase_order_ref: input.vatSuspensionPoRef?.trim() || undefined,
          valid_from: input.documentDateIso,
          valid_until: input.documentDateIso
        }
      : null
  };

  const fiscalLines: FiscalLineInput[] = input.lines.map((line) => {
    const unitPriceMillimes = Number(parseScaled3(line.prixUnitaireHt));
    const discount =
      line.discountType === "PERCENT"
        ? { type: "PERCENT" as const, value: percentStringToBps(line.tauxRemisePct) }
        : line.discountType === "FIXED"
          ? { type: "FIXED" as const, value: Number(parseScaled3(line.remiseFixeTnd)) }
          : { type: "NONE" as const, value: 0 };

    return {
      line_id: line.lineId,
      quantity: formatScaled3(parseScaled3(line.quantite)),
      unit_price_ht_millimes: unitPriceMillimes,
      discount,
      fodec_applicable: line.soumisFodec,
      vat_code: line.tvaCode,
      vat_rate_bps: isNonAssujetti ? 0 : percentStringToBps(line.tauxTvaPct)
    };
  });

  const computed = calculateDocumentTotals({
    document_type: input.documentType,
    document_date: input.documentDateIso,
    tenant_config: {
      currency: "TND",
      fodec_rate_bps: fiscalParams.fodecRateBps,
      stamp_duty_millimes: fiscalParams.stampDutyMillimes
    },
    customer: profile,
    ...(input.documentType === "CREDIT_NOTE"
      ? {
          credit_note_options: {
            credit_note_type: "PARTIAL" as const,
            original_stamp_duty_charged: input.applyStampDuty,
            refund_stamp_duty: input.applyStampDuty
          }
        }
      : {}),
    lines: fiscalLines
  });

  const computedLines: PurchasingComputedLine[] = computed.lines.map((cl) => {
    const qtyScaled = parseScaled3(cl.quantity);
    const netHtMillimes = BigInt(cl.net_ht_millimes);
    const unitNetCostMillimes =
      qtyScaled > 0n ? halfUpDiv(netHtMillimes * 1000n, qtyScaled) : 0n;

    return {
      lineId: cl.line_id,
      taux_tva_theorique: bpsToPercentString(cl.theoretical_vat_rate_bps),
      taux_tva_effectif: bpsToPercentString(cl.effective_vat_rate_bps),
      brut_ht: millimesToTndString(cl.gross_ht_millimes),
      montant_remise: millimesToTndString(cl.discount_millimes),
      net_ht: millimesToTndString(cl.net_ht_millimes),
      cout_unitaire_net_ht_tnd: formatScaled3(unitNetCostMillimes),
      montant_fodec: millimesToTndString(cl.fodec_millimes),
      base_tva: millimesToTndString(cl.vat_base_millimes),
      montant_tva: millimesToTndString(cl.line_vat_millimes),
      montant_ttc: millimesToTndString(cl.line_ttc_millimes)
    };
  });

  return {
    accounting_sign: computed.accounting_sign,
    vat_suspension_applied: applySuspension,
    timbre_fiscal_applique: computed.stamp_duty_applied,
    timbre_fiscal: millimesToTndString(computed.totals.stamp_duty_millimes),
    total_brut_ht: millimesToTndString(computed.totals.total_gross_ht_millimes),
    total_remise: millimesToTndString(computed.totals.total_discount_millimes),
    total_net_ht: millimesToTndString(computed.totals.total_net_ht_millimes),
    total_fodec: millimesToTndString(computed.totals.total_fodec_millimes),
    total_base_tva: millimesToTndString(computed.totals.total_vat_base_millimes),
    total_tva: millimesToTndString(computed.totals.total_vat_millimes),
    total_tva_suspendue: millimesToTndString(computed.totals.total_suspended_vat_millimes),
    total_ttc: millimesToTndString(computed.totals.total_ttc_millimes),
    net_a_payer_ttc: millimesToTndString(computed.totals.total_ttc_millimes),
    vat_breakdown: computed.vat_breakdown,
    lines: computedLines
  };
}

export function buildSupplierSnapshot(supplier: {
  id: string;
  code: string;
  raison_sociale: string;
  matricule_fiscal: string | null;
  registre_rne: string | null;
  categorie_fournisseur: string;
  regime_tva: SupplierVatRegime;
  delai_paiement_jours: number;
  devise_defaut: string;
  email: string | null;
  telephone: string | null;
  adresse: string | null;
}): Record<string, unknown> {
  return {
    id: supplier.id,
    code: supplier.code,
    raison_sociale: supplier.raison_sociale,
    matricule_fiscal: supplier.matricule_fiscal,
    registre_rne: supplier.registre_rne,
    categorie_fournisseur: supplier.categorie_fournisseur,
    regime_tva: supplier.regime_tva,
    delai_paiement_jours: supplier.delai_paiement_jours,
    devise_defaut: supplier.devise_defaut,
    email: supplier.email,
    telephone: supplier.telephone,
    adresse: supplier.adresse
  };
}
