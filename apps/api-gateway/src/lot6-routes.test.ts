import { describe, expect, it } from "vitest";
import { resolveRoute } from "./route-policy.js";

const SAMPLE_UUID = "11111111-1111-4111-8111-111111111111";

describe("api-gateway route policy — Lot 6 (Price Lists & Penalty Formulas)", () => {
  it("routes price-lists endpoints to commercial-service with proper RBAC", () => {
    expect(resolveRoute("GET", "/api/referentials/price-lists")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["referentials:read", "price_lists:manage"] }
    });
    expect(resolveRoute("GET", `/api/referentials/price-lists/${SAMPLE_UUID}`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["referentials:read", "price_lists:manage"] }
    });
    expect(resolveRoute("POST", "/api/referentials/price-lists")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["price_lists:manage"] }
    });
    expect(resolveRoute("PATCH", `/api/referentials/price-lists/${SAMPLE_UUID}`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["price_lists:manage"] }
    });
    expect(resolveRoute("POST", `/api/referentials/price-lists/${SAMPLE_UUID}/activate`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["price_lists:manage"] }
    });
    expect(resolveRoute("POST", `/api/referentials/price-lists/${SAMPLE_UUID}/archive`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["price_lists:manage"] }
    });
    expect(resolveRoute("POST", `/api/referentials/price-lists/${SAMPLE_UUID}/duplicate`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["price_lists:manage"] }
    });
    expect(resolveRoute("POST", "/api/referentials/price-lists/resolve")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["referentials:read", "price_lists:manage"] }
    });
    expect(resolveRoute("GET", "/api/referentials/pricing/available-articles")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["referentials:read", "price_lists:manage"] }
    });
    expect(resolveRoute("POST", "/api/referentials/pricing/available-articles")).toBeNull();
  });

  it("routes penalty-formulas endpoints to commercial-service with proper RBAC", () => {
    expect(resolveRoute("GET", "/api/referentials/penalty-formulas")).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: [
          "referentials:read",
          "penalty_formulas:manage",
          "sales:read",
          "order:create",
          "sales.orders.read",
          "sales.orders.write"
        ]
      }
    });
    expect(resolveRoute("GET", `/api/referentials/penalty-formulas/${SAMPLE_UUID}`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["referentials:read", "penalty_formulas:manage"] }
    });
    expect(resolveRoute("POST", "/api/referentials/penalty-formulas")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["penalty_formulas:manage"] }
    });
    expect(resolveRoute("PATCH", `/api/referentials/penalty-formulas/${SAMPLE_UUID}`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["penalty_formulas:manage"] }
    });
    expect(
      resolveRoute("PATCH", `/api/referentials/penalty-formulas/${SAMPLE_UUID}/status`)
    ).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["penalty_formulas:manage"] }
    });
    expect(resolveRoute("POST", "/api/referentials/penalty-formulas/simulate")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["referentials:read", "penalty_formulas:manage"] }
    });
  });
});
