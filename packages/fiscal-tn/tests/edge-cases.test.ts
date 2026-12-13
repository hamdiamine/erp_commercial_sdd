import { describe, expect, it } from "vitest";
import {
  calculateDocumentTotals,
  FiscalCalculationError,
  halfUpDiv,
  halfUpMillimes,
  toMilliQuantity,
  type FiscalDocumentInput,
  type FiscalErrorCode
} from "../src/index.js";

function createBaseInvoice(
  overrides: Partial<FiscalDocumentInput> = {}
): FiscalDocumentInput {
  return {
    document_type: "INVOICE",
    document_date: "2026-06-15",
    tenant_config: {
      currency: "TND",
      fodec_rate_bps: 100,
      stamp_duty_millimes: 1000
    },
    customer: {
      fodec_exempt: false,
      stamp_duty_exempt: false,
      vat_suspension: null
    },
    lines: [
      {
        line_id: "L1",
        quantity: "1",
        unit_price_ht_millimes: 100000,
        fodec_applicable: false,
        vat_code: "TVA_19",
        vat_rate_bps: 1900
      }
    ],
    ...overrides
  };
}

function expectFiscalError(fn: () => unknown, expectedCode: FiscalErrorCode): void {
  try {
    fn();
    expect.fail(`Expected FiscalCalculationError(${expectedCode}) to be thrown`);
  } catch (error) {
    expect(error).toBeInstanceOf(FiscalCalculationError);
    expect((error as FiscalCalculationError).code).toBe(expectedCode);
  }
}

describe("@repo/fiscal-tn — Arrondi Half-Up et quantités décimales", () => {
  it("arrondit exactement selon Half-Up sur x.4, x.5 et x.6 millimes", () => {
    expect(halfUpDiv(124n, 10n)).toBe(12n);
    expect(halfUpDiv(125n, 10n)).toBe(13n);
    expect(halfUpDiv(126n, 10n)).toBe(13n);
    expect(halfUpDiv(5n, 10n)).toBe(1n);
    expect(halfUpDiv(0n, 10n)).toBe(0n);
    expect(halfUpDiv(-124n, 10n)).toBe(-12n);
    expect(halfUpDiv(-125n, 10n)).toBe(-13n);
    expect(halfUpDiv(-126n, 10n)).toBe(-13n);
  });

  it("halfUpMillimes retourne un entier sûr et rejette un dénominateur <= 0 ou un dépassement", () => {
    expect(halfUpMillimes(125n, 10n)).toBe(13);
    expect(halfUpMillimes(10050n * 500n, 10_000n)).toBe(503);
    expect(() => halfUpDiv(10n, 0n)).toThrow();
    expect(() => halfUpDiv(10n, -5n)).toThrow();
    expectFiscalError(
      () => halfUpMillimes(BigInt(Number.MAX_SAFE_INTEGER) + 1n, 1n),
      "INVALID_MILLIMES"
    );
  });

  it("convertit exactement les quantités décimales jusqu'à 3 décimales sans flottants", () => {
    expect(toMilliQuantity("3")).toBe(3000n);
    expect(toMilliQuantity("2.5")).toBe(2500n);
    expect(toMilliQuantity("2.35")).toBe(2350n);
    expect(toMilliQuantity("2.333")).toBe(2333n);
    expect(toMilliQuantity("0.001")).toBe(1n);
  });

  it("rejette les quantités invalides ou nulles", () => {
    for (const invalidQty of ["0", "0.000", "-1", "1.2345", "1.", ".5", " 2", "abc", ""]) {
      expectFiscalError(() => toMilliQuantity(invalidQty), "INVALID_QUANTITY");
    }
  });

  it("calcule exactement une quantité décimale à x.5 millime (0.005 x 100 = 0.5 -> 1)", () => {
    const result = calculateDocumentTotals(
      createBaseInvoice({
        lines: [
          {
            line_id: "L1",
            quantity: "0.005",
            unit_price_ht_millimes: 100,
            fodec_applicable: false,
            vat_code: "TVA_0",
            vat_rate_bps: 0
          }
        ]
      })
    );

    expect(result.lines[0]?.gross_ht_millimes).toBe(1);
    expect(result.totals.total_net_ht_millimes).toBe(1);
    expect(result.totals.total_ttc_millimes).toBe(1001);
  });
});

describe("@repo/fiscal-tn — Suspension TVA, dates et avoirs", () => {
  it("évalue NOT_YET_VALID lorsque document_date < valid_from et conserve les références", () => {
    const result = calculateDocumentTotals(
      createBaseInvoice({
        document_date: "2026-01-01",
        customer: {
          fodec_exempt: false,
          stamp_duty_exempt: false,
          vat_suspension: {
            certificate_number: "ATT-2026-999",
            valid_from: "2026-02-01",
            valid_until: "2026-12-31"
          }
        }
      })
    );

    expect(result.vat_suspension).toEqual({
      applied: false,
      reason: "NOT_YET_VALID",
      certificate_number: "ATT-2026-999",
      purchase_order_ref: null
    });
    expect(result.totals.total_vat_millimes).toBe(19000);
    expect(result.totals.total_suspended_vat_millimes).toBe(0);
  });

  it("applique la suspension sur la borne exacte valid_from et accepte le 29 février bissextile", () => {
    const result = calculateDocumentTotals(
      createBaseInvoice({
        document_date: "2024-02-29",
        customer: {
          fodec_exempt: false,
          stamp_duty_exempt: true,
          vat_suspension: {
            certificate_number: "ATT-2024-001",
            valid_from: "2024-02-29",
            valid_until: "2024-12-31"
          }
        }
      })
    );

    expect(result.vat_suspension.applied).toBe(true);
    expect(result.vat_suspension.reason).toBe("VALID");
    expect(result.stamp_duty_applied).toBe(false);
    expect(result.totals.total_vat_millimes).toBe(0);
    expect(result.totals.total_suspended_vat_millimes).toBe(19000);
    expect(result.totals.total_ttc_millimes).toBe(100000);
  });

  it("respecte l'override explicite refund_stamp_duty sur les avoirs", () => {
    const partialWithStamp = calculateDocumentTotals(
      createBaseInvoice({
        document_type: "CREDIT_NOTE",
        credit_note_options: {
          credit_note_type: "PARTIAL",
          original_stamp_duty_charged: true,
          refund_stamp_duty: true
        }
      })
    );
    expect(partialWithStamp.accounting_sign).toBe(-1);
    expect(partialWithStamp.stamp_duty_applied).toBe(true);
    expect(partialWithStamp.totals.stamp_duty_millimes).toBe(1000);

    const fullWithoutStamp = calculateDocumentTotals(
      createBaseInvoice({
        document_type: "CREDIT_NOTE",
        credit_note_options: {
          credit_note_type: "FULL",
          original_stamp_duty_charged: true,
          refund_stamp_duty: false
        }
      })
    );
    expect(fullWithoutStamp.stamp_duty_applied).toBe(false);
    expect(fullWithoutStamp.totals.stamp_duty_millimes).toBe(0);
  });
});

describe("@repo/fiscal-tn — Validation déterministe (FiscalCalculationError)", () => {
  it("rejette une devise autre que TND (UNSUPPORTED_CURRENCY)", () => {
    const input = createBaseInvoice();
    const invalid = {
      ...input,
      tenant_config: { ...input.tenant_config, currency: "EUR" as "TND" }
    };
    expectFiscalError(() => calculateDocumentTotals(invalid), "UNSUPPORTED_CURRENCY");
  });

  it("rejette un document sans ligne (EMPTY_LINES)", () => {
    expectFiscalError(
      () => calculateDocumentTotals(createBaseInvoice({ lines: [] })),
      "EMPTY_LINES"
    );
  });

  it("rejette deux lignes partageant le même line_id (DUPLICATE_LINE_ID)", () => {
    const line = createBaseInvoice().lines[0]!;
    expectFiscalError(
      () => calculateDocumentTotals(createBaseInvoice({ lines: [line, line] })),
      "DUPLICATE_LINE_ID"
    );
  });

  it("rejette les dates invalides (INVALID_DATE)", () => {
    for (const badDate of ["2026-02-29", "2026-02-30", "2026-13-01", "2026-00-10", "15-06-2026"]) {
      expectFiscalError(
        () => calculateDocumentTotals(createBaseInvoice({ document_date: badDate })),
        "INVALID_DATE"
      );
    }
  });

  it("rejette une attestation vide ou avec valid_from > valid_until (INVALID_SUSPENSION_CERT)", () => {
    expectFiscalError(
      () =>
        calculateDocumentTotals(
          createBaseInvoice({
            customer: {
              fodec_exempt: false,
              stamp_duty_exempt: false,
              vat_suspension: {
                certificate_number: "   ",
                valid_from: "2026-01-01",
                valid_until: "2026-12-31"
              }
            }
          })
        ),
      "INVALID_SUSPENSION_CERT"
    );

    expectFiscalError(
      () =>
        calculateDocumentTotals(
          createBaseInvoice({
            customer: {
              fodec_exempt: false,
              stamp_duty_exempt: false,
              vat_suspension: {
                certificate_number: "ATT-2026-01",
                valid_from: "2026-07-01",
                valid_until: "2026-06-30"
              }
            }
          })
        ),
      "INVALID_SUSPENSION_CERT"
    );
  });

  it("rejette les taux négatifs, > 10000 ou flottants (INVALID_BASIS_POINTS)", () => {
    const baseLine = createBaseInvoice().lines[0]!;
    expectFiscalError(
      () =>
        calculateDocumentTotals(
          createBaseInvoice({
            lines: [{ ...baseLine, vat_rate_bps: -100 }]
          })
        ),
      "INVALID_BASIS_POINTS"
    );
    expectFiscalError(
      () =>
        calculateDocumentTotals(
          createBaseInvoice({
            lines: [{ ...baseLine, vat_rate_bps: 10001 }]
          })
        ),
      "INVALID_BASIS_POINTS"
    );
    expectFiscalError(
      () =>
        calculateDocumentTotals(
          createBaseInvoice({
            tenant_config: {
              currency: "TND",
              fodec_rate_bps: 100.5,
              stamp_duty_millimes: 1000
            }
          })
        ),
      "INVALID_BASIS_POINTS"
    );
  });

  it("rejette les montants négatifs ou flottants (INVALID_MILLIMES)", () => {
    const baseLine = createBaseInvoice().lines[0]!;
    expectFiscalError(
      () =>
        calculateDocumentTotals(
          createBaseInvoice({
            lines: [{ ...baseLine, unit_price_ht_millimes: -1 }]
          })
        ),
      "INVALID_MILLIMES"
    );
    expectFiscalError(
      () =>
        calculateDocumentTotals(
          createBaseInvoice({
            lines: [{ ...baseLine, unit_price_ht_millimes: 100.5 }]
          })
        ),
      "INVALID_MILLIMES"
    );
  });

  it("rejette une remise fixe supérieure au HT brut (DISCOUNT_EXCEEDS_GROSS)", () => {
    const baseLine = createBaseInvoice().lines[0]!;
    expectFiscalError(
      () =>
        calculateDocumentTotals(
          createBaseInvoice({
            lines: [
              {
                ...baseLine,
                unit_price_ht_millimes: 10000,
                discount: { type: "FIXED", value: 10001 }
              }
            ]
          })
        ),
      "DISCOUNT_EXCEEDS_GROSS"
    );
  });

  it("rejette l'absence ou la présence inattendue de credit_note_options", () => {
    expectFiscalError(
      () =>
        calculateDocumentTotals(
          createBaseInvoice({ document_type: "CREDIT_NOTE" })
        ),
      "MISSING_CREDIT_NOTE_OPTIONS"
    );

    expectFiscalError(
      () =>
        calculateDocumentTotals(
          createBaseInvoice({
            document_type: "INVOICE",
            credit_note_options: {
              credit_note_type: "FULL",
              original_stamp_duty_charged: true
            }
          })
        ),
      "UNEXPECTED_CREDIT_NOTE_OPTIONS"
    );
  });
});
