export type Millimes = number;
export type BasisPoints = number;
export type DecimalQuantityString = string;
export type IsoDateString = string;

export type DocumentType = "QUOTE" | "DELIVERY_NOTE" | "INVOICE" | "CREDIT_NOTE";
export type CreditNoteType = "FULL" | "PARTIAL";
export type DiscountType = "NONE" | "PERCENT" | "FIXED";
export type VatSuspensionReason = "NONE" | "VALID" | "EXPIRED" | "NOT_YET_VALID";

export interface VatSuspensionInput {
  certificate_number: string;
  purchase_order_ref?: string | undefined;
  valid_from: IsoDateString;
  valid_until: IsoDateString;
}

export interface CustomerFiscalProfileInput {
  fodec_exempt: boolean;
  stamp_duty_exempt: boolean;
  vat_suspension?: VatSuspensionInput | null | undefined;
}

export interface TenantFiscalConfigInput {
  currency: "TND";
  fodec_rate_bps: BasisPoints;
  stamp_duty_millimes: Millimes;
}

export interface LineDiscountInput {
  type: DiscountType;
  value: number;
}

export interface FiscalLineInput {
  line_id: string;
  quantity: DecimalQuantityString;
  unit_price_ht_millimes: Millimes;
  discount?: LineDiscountInput | undefined;
  fodec_applicable: boolean;
  vat_code: string;
  vat_rate_bps: BasisPoints;
}

export interface CreditNoteOptionsInput {
  credit_note_type: CreditNoteType;
  original_stamp_duty_charged: boolean;
  refund_stamp_duty?: boolean | undefined;
}

export interface FiscalDocumentInput {
  document_type: DocumentType;
  document_date: IsoDateString;
  tenant_config: TenantFiscalConfigInput;
  customer: CustomerFiscalProfileInput;
  credit_note_options?: CreditNoteOptionsInput | undefined;
  lines: readonly FiscalLineInput[];
}

export interface FiscalLineResult {
  line_id: string;
  quantity: DecimalQuantityString;
  unit_price_ht_millimes: Millimes;
  gross_ht_millimes: Millimes;
  discount_millimes: Millimes;
  net_ht_millimes: Millimes;
  fodec_applied: boolean;
  fodec_rate_bps: BasisPoints;
  fodec_millimes: Millimes;
  vat_base_millimes: Millimes;
  vat_code: string;
  theoretical_vat_rate_bps: BasisPoints;
  effective_vat_rate_bps: BasisPoints;
  line_vat_millimes: Millimes;
  theoretical_line_vat_millimes: Millimes;
  line_ttc_millimes: Millimes;
}

export interface VatBreakdownItem {
  vat_code: string;
  theoretical_vat_rate_bps: BasisPoints;
  effective_vat_rate_bps: BasisPoints;
  vat_base_millimes: Millimes;
  vat_millimes: Millimes;
  theoretical_vat_millimes: Millimes;
}

export interface VatSuspensionResult {
  applied: boolean;
  reason: VatSuspensionReason;
  certificate_number: string | null;
  purchase_order_ref: string | null;
}

export interface FiscalDocumentTotals {
  total_gross_ht_millimes: Millimes;
  total_discount_millimes: Millimes;
  total_net_ht_millimes: Millimes;
  total_fodec_millimes: Millimes;
  total_vat_base_millimes: Millimes;
  total_vat_millimes: Millimes;
  total_theoretical_vat_millimes: Millimes;
  total_suspended_vat_millimes: Millimes;
  stamp_duty_millimes: Millimes;
  total_ttc_millimes: Millimes;
}

export interface FiscalDocumentResult {
  document_type: DocumentType;
  document_date: IsoDateString;
  currency: "TND";
  accounting_sign: 1 | -1;
  vat_suspension: VatSuspensionResult;
  stamp_duty_applied: boolean;
  lines: FiscalLineResult[];
  vat_breakdown: VatBreakdownItem[];
  totals: FiscalDocumentTotals;
}

export type TaxCalculationInput = FiscalDocumentInput;
export type TaxCalculationResult = FiscalDocumentResult;
