import { describe, expect, it } from "vitest";
import { resolveRoute } from "./route-policy.js";

const ID = "11111111-1111-4111-8111-111111111111";

describe("API Gateway Route Policy — Treasury & Payments Lot 2", () => {
  it("routes portfolio and remittances endpoints to commercial service with proper RBAC", () => {
    expect(resolveRoute("GET", "/api/treasury/remittances/portfolio?statut=EN_PORTEFEUILLE")).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["treasury:read", "remittance:manage", "payment:clear_bounce", "payment:create"]
      }
    });
    expect(resolveRoute("GET", "/api/treasury/remittances")).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["treasury:read", "remittance:manage", "payment:clear_bounce"]
      }
    });
    expect(resolveRoute("POST", "/api/treasury/remittances")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["remittance:manage"] }
    });
    expect(resolveRoute("PATCH", `/api/treasury/remittances/${ID}`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["remittance:manage"] }
    });
    expect(resolveRoute("DELETE", `/api/treasury/remittances/${ID}`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["remittance:manage"] }
    });
    expect(resolveRoute("POST", `/api/treasury/remittances/${ID}/submit`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["remittance:manage"] }
    });
    expect(resolveRoute("POST", `/api/treasury/remittances/${ID}/revert-to-draft`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["remittance:manage"] }
    });
    expect(resolveRoute("POST", `/api/treasury/remittances/${ID}/clear-batch`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["payment:clear_bounce"] }
    });
    expect(resolveRoute("GET", `/api/treasury/remittances/${ID}/pdf?lang=fr`)).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["treasury:read", "remittance:manage", "payment:clear_bounce"]
      }
    });
  });

  it("routes Lot 2 payment actions (clear, bounce, regularizations, withholding cancel) with proper RBAC", () => {
    expect(resolveRoute("POST", `/api/payments/${ID}/clear`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["payment:clear_bounce"] }
    });
    expect(resolveRoute("POST", `/api/payments/${ID}/bounce`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["payment:clear_bounce"] }
    });
    expect(resolveRoute("POST", `/api/payments/${ID}/regularizations`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["payment:allocate"] }
    });
    expect(resolveRoute("POST", `/api/payments/${ID}/withholding-tax/cancel`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["withholding_tax:cancel"] }
    });
  });
});
