import { describe, expect, it } from "vitest";
import {
  calculateDocumentTotals,
  DOMAIN_CURRENCY,
  DOMAIN_DECIMAL_SCALE,
  getDomainMetadata,
  halfUpMillimes
} from "./index.js";

describe("@repo/domain smoke test", () => {
  it("exposes TND currency and 3-decimal millime scale", () => {
    expect(getDomainMetadata()).toEqual({
      currency: DOMAIN_CURRENCY,
      decimalScale: DOMAIN_DECIMAL_SCALE
    });
    expect(DOMAIN_CURRENCY).toBe("TND");
    expect(DOMAIN_DECIMAL_SCALE).toBe(3);
  });

  it("re-exports @repo/fiscal-tn engine and rounding helpers", () => {
    expect(typeof calculateDocumentTotals).toBe("function");
    expect(halfUpMillimes(125n, 10n)).toBe(13);
  });
});
