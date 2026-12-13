import { FiscalCalculationError } from "./errors.js";
import { halfUpDiv, toMilliQuantity, toSafeMillimes } from "./rounding.js";
import type {
  FiscalDocumentInput,
  FiscalDocumentResult,
  FiscalLineResult,
  VatBreakdownItem,
  VatSuspensionResult
} from "./types.js";
import { assertBasisPoints, assertIsoDate, assertMillimes } from "./validation.js";

const MILLI_SCALE = 1000n;
const BPS_SCALE = 10_000n;

interface VatGroupAccumulator {
  vat_code: string;
  theoretical_vat_rate_bps: bigint;
  effective_vat_rate_bps: bigint;
  vat_base_millimes: bigint;
}

function evaluateVatSuspension(input: FiscalDocumentInput): VatSuspensionResult {
  const suspension = input.customer.vat_suspension;
  if (!suspension) {
    return {
      applied: false,
      reason: "NONE",
      certificate_number: null,
      purchase_order_ref: null
    };
  }

  assertIsoDate(suspension.valid_from, "customer.vat_suspension.valid_from");
  assertIsoDate(suspension.valid_until, "customer.vat_suspension.valid_until");

  if (
    suspension.certificate_number.trim().length === 0 ||
    suspension.valid_from > suspension.valid_until
  ) {
    throw new FiscalCalculationError(
      "INVALID_SUSPENSION_CERT",
      "Invalid VAT suspension certificate: empty number or valid_from > valid_until",
      {
        certificate_number: suspension.certificate_number,
        valid_from: suspension.valid_from,
        valid_until: suspension.valid_until
      }
    );
  }

  const purchaseOrderRef = suspension.purchase_order_ref ?? null;

  if (input.document_date < suspension.valid_from) {
    return {
      applied: false,
      reason: "NOT_YET_VALID",
      certificate_number: suspension.certificate_number,
      purchase_order_ref: purchaseOrderRef
    };
  }

  if (input.document_date > suspension.valid_until) {
    return {
      applied: false,
      reason: "EXPIRED",
      certificate_number: suspension.certificate_number,
      purchase_order_ref: purchaseOrderRef
    };
  }

  return {
    applied: true,
    reason: "VALID",
    certificate_number: suspension.certificate_number,
    purchase_order_ref: purchaseOrderRef
  };
}

function resolveStampDuty(
  input: FiscalDocumentInput,
  tenantStampDuty: bigint
): { applied: boolean; amount: bigint } {
  switch (input.document_type) {
    case "QUOTE":
    case "DELIVERY_NOTE":
      return { applied: false, amount: 0n };
    case "INVOICE": {
      const applied = !input.customer.stamp_duty_exempt && tenantStampDuty > 0n;
      return { applied, amount: applied ? tenantStampDuty : 0n };
    }
    case "CREDIT_NOTE": {
      const options = input.credit_note_options;
      if (!options) {
        throw new FiscalCalculationError(
          "MISSING_CREDIT_NOTE_OPTIONS",
          "credit_note_options is required for CREDIT_NOTE documents"
        );
      }
      const effectiveRefund =
        options.refund_stamp_duty !== undefined
          ? options.refund_stamp_duty
          : options.credit_note_type === "FULL" &&
            options.original_stamp_duty_charged;

      const applied = effectiveRefund && tenantStampDuty > 0n;
      return { applied, amount: applied ? tenantStampDuty : 0n };
    }
  }
}

export function calculateDocumentTotals(
  input: FiscalDocumentInput
): FiscalDocumentResult {
  if (input.tenant_config.currency !== "TND") {
    throw new FiscalCalculationError(
      "UNSUPPORTED_CURRENCY",
      `Unsupported currency: "${String(input.tenant_config.currency)}". Only "TND" is supported in V1.`,
      { currency: input.tenant_config.currency }
    );
  }

  assertIsoDate(input.document_date, "document_date");

  const tenantFodecRateBps = assertBasisPoints(
    input.tenant_config.fodec_rate_bps,
    "tenant_config.fodec_rate_bps"
  );
  const tenantStampDuty = assertMillimes(
    input.tenant_config.stamp_duty_millimes,
    "tenant_config.stamp_duty_millimes"
  );

  if (input.document_type === "CREDIT_NOTE" && !input.credit_note_options) {
    throw new FiscalCalculationError(
      "MISSING_CREDIT_NOTE_OPTIONS",
      "credit_note_options is required when document_type is CREDIT_NOTE"
    );
  }

  if (
    input.document_type !== "CREDIT_NOTE" &&
    input.credit_note_options !== undefined
  ) {
    throw new FiscalCalculationError(
      "UNEXPECTED_CREDIT_NOTE_OPTIONS",
      "credit_note_options is only allowed when document_type is CREDIT_NOTE",
      { document_type: input.document_type }
    );
  }

  if (input.lines.length === 0) {
    throw new FiscalCalculationError(
      "EMPTY_LINES",
      "Document must contain at least one line"
    );
  }

  const vatSuspension = evaluateVatSuspension(input);

  const seenLineIds = new Set<string>();
  const lineResults: FiscalLineResult[] = [];
  const vatGroups = new Map<string, VatGroupAccumulator>();

  let totalGrossHt = 0n;
  let totalDiscount = 0n;
  let totalNetHt = 0n;
  let totalFodec = 0n;

  for (const line of input.lines) {
    if (seenLineIds.has(line.line_id)) {
      throw new FiscalCalculationError(
        "DUPLICATE_LINE_ID",
        `Duplicate line_id: "${line.line_id}"`,
        { line_id: line.line_id }
      );
    }
    seenLineIds.add(line.line_id);

    const qtyMilli = toMilliQuantity(line.quantity);
    const unitPrice = assertMillimes(
      line.unit_price_ht_millimes,
      `lines[${line.line_id}].unit_price_ht_millimes`
    );
    const theoreticalVatRateBps = assertBasisPoints(
      line.vat_rate_bps,
      `lines[${line.line_id}].vat_rate_bps`
    );

    const grossHt = halfUpDiv(qtyMilli * unitPrice, MILLI_SCALE);

    let discount = 0n;
    if (line.discount && line.discount.type !== "NONE") {
      if (line.discount.type === "PERCENT") {
        const discountRateBps = assertBasisPoints(
          line.discount.value,
          `lines[${line.line_id}].discount.value`
        );
        discount = halfUpDiv(grossHt * discountRateBps, BPS_SCALE);
      } else if (line.discount.type === "FIXED") {
        const fixedDiscount = assertMillimes(
          line.discount.value,
          `lines[${line.line_id}].discount.value`
        );
        if (fixedDiscount > grossHt) {
          throw new FiscalCalculationError(
            "DISCOUNT_EXCEEDS_GROSS",
            `Fixed discount (${fixedDiscount.toString()}) exceeds gross HT (${grossHt.toString()}) on line "${line.line_id}"`,
            {
              line_id: line.line_id,
              discount: fixedDiscount.toString(),
              gross_ht_millimes: grossHt.toString()
            }
          );
        }
        discount = fixedDiscount;
      }
    }

    const netHt = grossHt - discount;

    const fodecApplied =
      line.fodec_applicable &&
      !input.customer.fodec_exempt &&
      tenantFodecRateBps > 0n;
    const effectiveFodecRateBps = fodecApplied ? tenantFodecRateBps : 0n;
    const fodec = fodecApplied
      ? halfUpDiv(netHt * tenantFodecRateBps, BPS_SCALE)
      : 0n;

    const vatBase = netHt + fodec;
    const effectiveVatRateBps = vatSuspension.applied
      ? 0n
      : theoreticalVatRateBps;

    const lineVat = halfUpDiv(vatBase * effectiveVatRateBps, BPS_SCALE);
    const theoreticalLineVat = halfUpDiv(
      vatBase * theoreticalVatRateBps,
      BPS_SCALE
    );
    const lineTtc = vatBase + lineVat;

    lineResults.push({
      line_id: line.line_id,
      quantity: line.quantity,
      unit_price_ht_millimes: toSafeMillimes(unitPrice, "unit_price_ht_millimes"),
      gross_ht_millimes: toSafeMillimes(grossHt, "gross_ht_millimes"),
      discount_millimes: toSafeMillimes(discount, "discount_millimes"),
      net_ht_millimes: toSafeMillimes(netHt, "net_ht_millimes"),
      fodec_applied: fodecApplied,
      fodec_rate_bps: Number(effectiveFodecRateBps),
      fodec_millimes: toSafeMillimes(fodec, "fodec_millimes"),
      vat_base_millimes: toSafeMillimes(vatBase, "vat_base_millimes"),
      vat_code: line.vat_code,
      theoretical_vat_rate_bps: Number(theoreticalVatRateBps),
      effective_vat_rate_bps: Number(effectiveVatRateBps),
      line_vat_millimes: toSafeMillimes(lineVat, "line_vat_millimes"),
      theoretical_line_vat_millimes: toSafeMillimes(
        theoreticalLineVat,
        "theoretical_line_vat_millimes"
      ),
      line_ttc_millimes: toSafeMillimes(lineTtc, "line_ttc_millimes")
    });

    totalGrossHt += grossHt;
    totalDiscount += discount;
    totalNetHt += netHt;
    totalFodec += fodec;

    const groupKey = `${line.vat_code}\0${theoreticalVatRateBps.toString()}\0${effectiveVatRateBps.toString()}`;
    const existingGroup = vatGroups.get(groupKey);
    if (existingGroup) {
      existingGroup.vat_base_millimes += vatBase;
    } else {
      vatGroups.set(groupKey, {
        vat_code: line.vat_code,
        theoretical_vat_rate_bps: theoreticalVatRateBps,
        effective_vat_rate_bps: effectiveVatRateBps,
        vat_base_millimes: vatBase
      });
    }
  }

  const sortedGroups = Array.from(vatGroups.values()).sort((a, b) => {
    if (a.effective_vat_rate_bps !== b.effective_vat_rate_bps) {
      return a.effective_vat_rate_bps > b.effective_vat_rate_bps ? -1 : 1;
    }
    if (a.theoretical_vat_rate_bps !== b.theoretical_vat_rate_bps) {
      return a.theoretical_vat_rate_bps > b.theoretical_vat_rate_bps ? -1 : 1;
    }
    if (a.vat_code < b.vat_code) {
      return -1;
    }
    if (a.vat_code > b.vat_code) {
      return 1;
    }
    return 0;
  });

  let totalVat = 0n;
  let totalTheoreticalVat = 0n;

  const vatBreakdown: VatBreakdownItem[] = sortedGroups.map((group) => {
    const groupVat = halfUpDiv(
      group.vat_base_millimes * group.effective_vat_rate_bps,
      BPS_SCALE
    );
    const groupTheoreticalVat = halfUpDiv(
      group.vat_base_millimes * group.theoretical_vat_rate_bps,
      BPS_SCALE
    );

    totalVat += groupVat;
    totalTheoreticalVat += groupTheoreticalVat;

    return {
      vat_code: group.vat_code,
      theoretical_vat_rate_bps: Number(group.theoretical_vat_rate_bps),
      effective_vat_rate_bps: Number(group.effective_vat_rate_bps),
      vat_base_millimes: toSafeMillimes(
        group.vat_base_millimes,
        "vat_breakdown.vat_base_millimes"
      ),
      vat_millimes: toSafeMillimes(groupVat, "vat_breakdown.vat_millimes"),
      theoretical_vat_millimes: toSafeMillimes(
        groupTheoreticalVat,
        "vat_breakdown.theoretical_vat_millimes"
      )
    };
  });

  const totalVatBase = totalNetHt + totalFodec;
  const totalSuspendedVat = totalTheoreticalVat - totalVat;
  const stampDuty = resolveStampDuty(input, tenantStampDuty);
  const totalTtc = totalNetHt + totalFodec + totalVat + stampDuty.amount;

  return {
    document_type: input.document_type,
    document_date: input.document_date,
    currency: "TND",
    accounting_sign: input.document_type === "CREDIT_NOTE" ? -1 : 1,
    vat_suspension: vatSuspension,
    stamp_duty_applied: stampDuty.applied,
    lines: lineResults,
    vat_breakdown: vatBreakdown,
    totals: {
      total_gross_ht_millimes: toSafeMillimes(
        totalGrossHt,
        "total_gross_ht_millimes"
      ),
      total_discount_millimes: toSafeMillimes(
        totalDiscount,
        "total_discount_millimes"
      ),
      total_net_ht_millimes: toSafeMillimes(totalNetHt, "total_net_ht_millimes"),
      total_fodec_millimes: toSafeMillimes(totalFodec, "total_fodec_millimes"),
      total_vat_base_millimes: toSafeMillimes(
        totalVatBase,
        "total_vat_base_millimes"
      ),
      total_vat_millimes: toSafeMillimes(totalVat, "total_vat_millimes"),
      total_theoretical_vat_millimes: toSafeMillimes(
        totalTheoreticalVat,
        "total_theoretical_vat_millimes"
      ),
      total_suspended_vat_millimes: toSafeMillimes(
        totalSuspendedVat,
        "total_suspended_vat_millimes"
      ),
      stamp_duty_millimes: toSafeMillimes(
        stampDuty.amount,
        "stamp_duty_millimes"
      ),
      total_ttc_millimes: toSafeMillimes(totalTtc, "total_ttc_millimes")
    }
  };
}
