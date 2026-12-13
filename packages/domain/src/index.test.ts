import { describe, expect, it } from "vitest";
import { DOMAIN_CURRENCY, DOMAIN_DECIMAL_SCALE, getDomainMetadata } from "./index.js";

describe("@repo/domain smoke test", () => {
  it("exposes TND currency and 3-decimal millime scale", () => {
    expect(getDomainMetadata()).toEqual({
      currency: DOMAIN_CURRENCY,
      decimalScale: DOMAIN_DECIMAL_SCALE
    });
    expect(DOMAIN_CURRENCY).toBe("TND");
    expect(DOMAIN_DECIMAL_SCALE).toBe(3);
  });
});
