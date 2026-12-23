import { describe, expect, it } from "vitest";
import {
  computeAutoRsMillimes,
  computePaymentCascade,
  millimesToTnd,
  parseTndToMillimes,
  type InvoiceFiscalBasis
} from "./payment-rs-calculator.js";

/**
 * Facture type :
 * - 1 000,000 HT
 * - 190,000 TVA (19%)
 * - 1 190,000 TTC hors timbre
 * - 1,000 Timbre fiscal
 * - 1 191,000 Net à payer
 */
const SAMPLE_INVOICE: InvoiceFiscalBasis = {
  id: "inv-type",
  montant_ht: "1000.000",
  timbre_fiscal: "1.000",
  total_ttc_hors_timbre_tnd: "1190.000",
  net_a_payer_ttc: "1191.000"
};

describe("payment-rs-calculator", () => {
  describe("Scénario 1 : Paiement total (1 191,000 TND) — RS 1%", () => {
    it("RS_ASSIETTE_DEFAUT = TTC hors timbre -> Base RS 1 190,000, RS 11,900, Encaissé 1 179,100, reliquat 0,000", () => {
      const res = computePaymentCascade({
        allocationsMap: { [SAMPLE_INVOICE.id]: "1191.000" },
        regularizationsMap: {},
        invoices: [SAMPLE_INVOICE],
        assietteType: "TTC",
        applyRs: true,
        tauxRsPct: "1.00",
        currentMontantEncaisse: ""
      });

      expect(res.montantAssietteTnd).toBe("1190.000");
      expect(res.montantRsTnd).toBe("11.900");
      expect(res.montantEncaisseTnd).toBe("1179.100");

      const totalImpute = parseTndToMillimes(res.montantEncaisseTnd) + res.rsMillimes;
      expect(millimesToTnd(totalImpute)).toBe("1191.000");
      const reliquat = parseTndToMillimes(SAMPLE_INVOICE.net_a_payer_ttc) - totalImpute;
      expect(millimesToTnd(reliquat)).toBe("0.000");
    });

    it("RS_ASSIETTE_DEFAUT = HT -> Base RS 1 000,000, RS 10,000, Encaissé 1 181,000, reliquat 0,000", () => {
      const res = computePaymentCascade({
        allocationsMap: { [SAMPLE_INVOICE.id]: "1191.000" },
        regularizationsMap: {},
        invoices: [SAMPLE_INVOICE],
        assietteType: "HT",
        applyRs: true,
        tauxRsPct: "1.00",
        currentMontantEncaisse: ""
      });

      expect(res.montantAssietteTnd).toBe("1000.000");
      expect(res.montantRsTnd).toBe("10.000");
      expect(res.montantEncaisseTnd).toBe("1181.000");

      const totalImpute = parseTndToMillimes(res.montantEncaisseTnd) + res.rsMillimes;
      expect(millimesToTnd(totalImpute)).toBe("1191.000");
      const reliquat = parseTndToMillimes(SAMPLE_INVOICE.net_a_payer_ttc) - totalImpute;
      expect(millimesToTnd(reliquat)).toBe("0.000");
    });
  });

  describe("Scénario 2 : Règlement du solde (691,000 TND) après 1er paiement 500,000 sans RS — Assiette RS restante", () => {
    const INVOICE_AFTER_NO_RS_TRANCHE: InvoiceFiscalBasis = {
      ...SAMPLE_INVOICE,
      base_rs_deja_retenue_tnd: "0.000"
    };

    it("RS_ASSIETTE_DEFAUT = TTC hors timbre -> Base RS 1 190,000, RS 11,900, Encaissé 679,100, Total imputé 691,000 (reliquat 0,000)", () => {
      const res = computePaymentCascade({
        allocationsMap: { [INVOICE_AFTER_NO_RS_TRANCHE.id]: "691.000" },
        regularizationsMap: {},
        invoices: [INVOICE_AFTER_NO_RS_TRANCHE],
        assietteType: "TTC",
        applyRs: true,
        tauxRsPct: "1.00",
        currentMontantEncaisse: ""
      });

      expect(res.montantAssietteTnd).toBe("1190.000");
      expect(res.montantRsTnd).toBe("11.900");
      expect(res.montantEncaisseTnd).toBe("679.100");

      const totalImpute = parseTndToMillimes(res.montantEncaisseTnd) + res.rsMillimes;
      expect(millimesToTnd(totalImpute)).toBe("691.000");
      const reliquat = parseTndToMillimes("691.000") - totalImpute;
      expect(millimesToTnd(reliquat)).toBe("0.000");
    });

    it("RS_ASSIETTE_DEFAUT = HT -> Base RS 1 000,000, RS 10,000, Encaissé 681,000, Total imputé 691,000 (reliquat 0,000)", () => {
      const res = computePaymentCascade({
        allocationsMap: { [INVOICE_AFTER_NO_RS_TRANCHE.id]: "691.000" },
        regularizationsMap: {},
        invoices: [INVOICE_AFTER_NO_RS_TRANCHE],
        assietteType: "HT",
        applyRs: true,
        tauxRsPct: "1.00",
        currentMontantEncaisse: ""
      });

      expect(res.montantAssietteTnd).toBe("1000.000");
      expect(res.montantRsTnd).toBe("10.000");
      expect(res.montantEncaisseTnd).toBe("681.000");

      const totalImpute = parseTndToMillimes(res.montantEncaisseTnd) + res.rsMillimes;
      expect(millimesToTnd(totalImpute)).toBe("691.000");
      const reliquat = parseTndToMillimes("691.000") - totalImpute;
      expect(millimesToTnd(reliquat)).toBe("0.000");
    });

    it("Assiette RS partiellement déjà retenue (500,000) -> Base RS restante = 1 190,000 - 500,000 = 690,000 (TTC) et 1 000,000 - 500,000 = 500,000 (HT)", () => {
      const invoicePartialBase: InvoiceFiscalBasis = {
        ...SAMPLE_INVOICE,
        base_rs_deja_retenue_tnd: "500.000"
      };

      const resTtc = computePaymentCascade({
        allocationsMap: { [invoicePartialBase.id]: "691.000" },
        regularizationsMap: {},
        invoices: [invoicePartialBase],
        assietteType: "TTC",
        applyRs: true,
        tauxRsPct: "1.00",
        currentMontantEncaisse: ""
      });

      expect(resTtc.montantAssietteTnd).toBe("690.000");
      expect(resTtc.montantRsTnd).toBe("6.900");
      expect(resTtc.montantEncaisseTnd).toBe("684.100");
      expect(millimesToTnd(parseTndToMillimes(resTtc.montantEncaisseTnd) + resTtc.rsMillimes)).toBe(
        "691.000"
      );

      const resHt = computePaymentCascade({
        allocationsMap: { [invoicePartialBase.id]: "691.000" },
        regularizationsMap: {},
        invoices: [invoicePartialBase],
        assietteType: "HT",
        applyRs: true,
        tauxRsPct: "1.00",
        currentMontantEncaisse: ""
      });

      expect(resHt.montantAssietteTnd).toBe("500.000");
      expect(resHt.montantRsTnd).toBe("5.000");
      expect(resHt.montantEncaisseTnd).toBe("686.000");
      expect(millimesToTnd(parseTndToMillimes(resHt.montantEncaisseTnd) + resHt.rsMillimes)).toBe(
        "691.000"
      );
    });

    it("Assiette RS intégralement déjà retenue (1 190,000) -> anti-double RS : Base RS = 0,000, RS = 0,000, Encaissé = 691,000", () => {
      const invoiceFullyWithheld: InvoiceFiscalBasis = {
        ...SAMPLE_INVOICE,
        base_rs_deja_retenue_tnd: "1190.000"
      };

      const res = computePaymentCascade({
        allocationsMap: { [invoiceFullyWithheld.id]: "691.000" },
        regularizationsMap: {},
        invoices: [invoiceFullyWithheld],
        assietteType: "TTC",
        applyRs: true,
        tauxRsPct: "1.00",
        currentMontantEncaisse: ""
      });

      expect(res.montantAssietteTnd).toBe("0.000");
      expect(res.montantRsTnd).toBe("0.000");
      expect(res.montantEncaisseTnd).toBe("691.000");
    });
  });

  describe("Scénario 3 : Règlement mixte (Facture + Pièce impayée 500,000 TND)", () => {
    it("Exclut la pièce impayée de baseRsTnd et l'ajoute intégralement à montantEncaisseTnd", () => {
      const res = computePaymentCascade({
        allocationsMap: { [SAMPLE_INVOICE.id]: "1191.000" },
        regularizationsMap: { "bounced-1": "500.000" },
        invoices: [SAMPLE_INVOICE],
        assietteType: "TTC",
        applyRs: true,
        tauxRsPct: "1.00",
        currentMontantEncaisse: ""
      });

      expect(res.isRsLockedByPureRegularization).toBe(false);
      expect(res.montantAssietteTnd).toBe("1190.000");
      expect(res.montantRsTnd).toBe("11.900");
      // (1191.000 - 11.900) + 500.000 = 1679.100
      expect(res.montantEncaisseTnd).toBe("1679.100");

      const totalAvailable = parseTndToMillimes(res.montantEncaisseTnd) + res.rsMillimes;
      expect(millimesToTnd(totalAvailable)).toBe("1691.000");
    });
  });

  describe("Scénario 4 : Saisie manuelle RS (0,000 sur tranche 1 puis 11,900 sur solde final)", () => {
    it("Conserve RS = 0,000 sur la 1re tranche et RS = 11,900 sur le solde sans écrasement", () => {
      const t1 = computePaymentCascade({
        allocationsMap: { [SAMPLE_INVOICE.id]: "500.000" },
        regularizationsMap: {},
        invoices: [SAMPLE_INVOICE],
        assietteType: "TTC",
        applyRs: true,
        tauxRsPct: "1.00",
        manualRsOverride: "0.000",
        currentMontantEncaisse: "495.004"
      });

      expect(t1.montantRsTnd).toBe("0.000");
      expect(t1.rsMillimes).toBe(0n);
      expect(t1.montantEncaisseTnd).toBe("500.000");

      const t2 = computePaymentCascade({
        allocationsMap: { [SAMPLE_INVOICE.id]: "691.000" },
        regularizationsMap: {},
        invoices: [SAMPLE_INVOICE],
        assietteType: "TTC",
        applyRs: true,
        tauxRsPct: "1.00",
        manualRsOverride: "11.900",
        currentMontantEncaisse: "684.096"
      });

      expect(t2.montantRsTnd).toBe("11.900");
      expect(t2.rsMillimes).toBe(11_900n);
      expect(t2.montantEncaisseTnd).toBe("679.100");
      expect(millimesToTnd(parseTndToMillimes(t2.montantEncaisseTnd) + t2.rsMillimes)).toBe(
        "691.000"
      );
    });
  });

  it("Cas avance sans facture : RS reste à 0,000 (jamais calculée sur montantEncaisse)", () => {
    const res = computePaymentCascade({
      allocationsMap: {},
      regularizationsMap: {},
      invoices: [SAMPLE_INVOICE],
      assietteType: "TTC",
      applyRs: true,
      tauxRsPct: "1.00",
      currentMontantEncaisse: "990.000"
    });

    expect(res.baseRsMillimes).toBe(0n);
    expect(res.montantRsTnd).toBe("0.000");
    expect(res.montantEncaisseTnd).toBe("990.000");
  });

  it("Cas régularisation pure (pièce impayée seule) : RS verrouillée à 0,000", () => {
    const res = computePaymentCascade({
      allocationsMap: {},
      regularizationsMap: { "bounced-1": "500.000" },
      invoices: [SAMPLE_INVOICE],
      assietteType: "TTC",
      applyRs: true,
      tauxRsPct: "1.00",
      currentMontantEncaisse: ""
    });

    expect(res.isRsLockedByPureRegularization).toBe(true);
    expect(res.effectiveApplyRs).toBe(false);
    expect(res.montantRsTnd).toBe("0.000");
    expect(res.montantEncaisseTnd).toBe("500.000");
  });

  it("Arrondi Half-Up au millime sur taux 1.50% et assiette 333.333 TND", () => {
    // 333333 * 150 / 10000 = 4999.995 -> Half-Up = 5000 millimes (5.000 TND)
    expect(millimesToTnd(computeAutoRsMillimes(333_333n, "1.50", true))).toBe("5.000");
  });
});
