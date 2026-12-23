import { describe, expect, it } from "vitest";
import {
  computeAutoRsMillimes,
  computePaymentCascade,
  millimesToTnd,
  parseTndToMillimes
} from "./payment-rs-calculator.js";

describe("payment-rs-calculator", () => {
  it("Cas 1 : Facture 1 000,000 TND + RS 1% -> Base RS 1 000,000, RS 10,000, Encaissé 990,000, reliquat 0,000", () => {
    const res = computePaymentCascade({
      allocationsMap: { "inv-1": "1000.000" },
      regularizationsMap: {},
      applyRs: true,
      tauxRsPct: "1.00",
      currentMontantEncaisse: ""
    });

    expect(res.montantAssietteTnd).toBe("1000.000");
    expect(res.montantRsTnd).toBe("10.000");
    expect(res.montantEncaisseTnd).toBe("990.000");

    const totalAvailable =
      parseTndToMillimes(res.montantEncaisseTnd) + res.rsMillimes;
    expect(millimesToTnd(totalAvailable)).toBe("1000.000");
    expect(totalAvailable - res.baseRsMillimes).toBe(0n);
  });

  it("Cas 2 : Mixte Facture 1 000,000 TND + Pièce impayée 500,000 TND + RS 1% -> impayé exclu de la base RS", () => {
    const res = computePaymentCascade({
      allocationsMap: { "inv-1": "1000.000" },
      regularizationsMap: { "bounced-1": "500.000" },
      applyRs: true,
      tauxRsPct: "1.00",
      currentMontantEncaisse: ""
    });

    expect(res.isRsLockedByPureRegularization).toBe(false);
    expect(res.montantAssietteTnd).toBe("1000.000");
    expect(res.montantRsTnd).toBe("10.000");
    expect(res.montantEncaisseTnd).toBe("1490.000");

    const totalAvailable =
      parseTndToMillimes(res.montantEncaisseTnd) + res.rsMillimes;
    expect(millimesToTnd(totalAvailable)).toBe("1500.000");
  });

  it("Cas 3 : Modification manuelle de la RS (9,990 TND hors timbre) respectée sans écrasement", () => {
    const res = computePaymentCascade({
      allocationsMap: { "inv-1": "1000.000" },
      regularizationsMap: {},
      applyRs: true,
      tauxRsPct: "1.00",
      manualRsOverride: "9.990",
      currentMontantEncaisse: "990.000"
    });

    expect(res.montantAssietteTnd).toBe("1000.000");
    expect(res.montantRsTnd).toBe("9.990");
    expect(res.montantEncaisseTnd).toBe("990.010");

    const totalAvailable =
      parseTndToMillimes(res.montantEncaisseTnd) + res.rsMillimes;
    expect(millimesToTnd(totalAvailable)).toBe("1000.000");
  });

  it("Cas avance sans facture : RS reste à 0,000 (jamais calculée sur montantEncaisse)", () => {
    const res = computePaymentCascade({
      allocationsMap: {},
      regularizationsMap: {},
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
