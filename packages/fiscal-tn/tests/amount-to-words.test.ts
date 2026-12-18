import { describe, expect, it } from "vitest";
import { amountToWordsTnd, FiscalCalculationError } from "../src/index.js";

describe("amountToWordsTnd", () => {
  describe("French (fr)", () => {
    it("formats zero", () => {
      expect(amountToWordsTnd(0, "fr")).toBe("Zéro dinar");
    });

    it("formats singular dinar and singular millime", () => {
      expect(amountToWordsTnd(1000, "fr")).toBe("Un dinar");
      expect(amountToWordsTnd(1, "fr")).toBe("Un millime");
      expect(amountToWordsTnd(1001, "fr")).toBe("Un dinar et un millime");
    });

    it("formats standard multi-term amounts with French grammar rules", () => {
      expect(amountToWordsTnd(1_250_500, "fr")).toBe(
        "Mille deux cent cinquante dinars et cinq cents millimes"
      );
      expect(amountToWordsTnd(80_000, "fr")).toBe("Quatre-vingts dinars");
      expect(amountToWordsTnd(80_081, "fr")).toBe(
        "Quatre-vingts dinars et quatre-vingt-un millimes"
      );
      expect(amountToWordsTnd(200_000, "fr")).toBe("Deux cents dinars");
      expect(amountToWordsTnd(201_000, "fr")).toBe("Deux cent un dinars");
      expect(amountToWordsTnd(71_000, "fr")).toBe("Soixante et onze dinars");
      expect(amountToWordsTnd(1_000_000_000, "fr")).toBe("Un million de dinars");
    });

    it("accepts BigInt values", () => {
      expect(amountToWordsTnd(217_342n, "fr")).toBe(
        "Deux cent dix-sept dinars et trois cent quarante-deux millimes"
      );
    });
  });

  describe("Arabic (ar)", () => {
    it("formats zero", () => {
      expect(amountToWordsTnd(0, "ar")).toBe("صفر دينار");
    });

    it("formats singular, dual, and plural dinars and millimes", () => {
      expect(amountToWordsTnd(1000, "ar")).toBe("دينار واحد");
      expect(amountToWordsTnd(2000, "ar")).toBe("ديناران");
      expect(amountToWordsTnd(5000, "ar")).toBe("خمسة دنانير");
      expect(amountToWordsTnd(15000, "ar")).toBe("خمسة عشر ديناراً");
      expect(amountToWordsTnd(1, "ar")).toBe("مليم واحد");
      expect(amountToWordsTnd(2, "ar")).toBe("مليمان");
      expect(amountToWordsTnd(5, "ar")).toBe("خمسة مليمات");
    });

    it("formats 1250.500 TND accurately in Arabic", () => {
      expect(amountToWordsTnd(1_250_500, "ar")).toBe(
        "ألف ومئتان وخمسون ديناراً وخمسمئة مليم"
      );
    });
  });

  describe("Validation", () => {
    it("rejects negative or non-integer values", () => {
      expect(() => amountToWordsTnd(-1, "fr")).toThrow(FiscalCalculationError);
      expect(() => amountToWordsTnd(12.5, "fr")).toThrow(FiscalCalculationError);
      expect(() => amountToWordsTnd(-5n, "ar")).toThrow(FiscalCalculationError);
    });
  });
});
