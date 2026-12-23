import { describe, expect, it } from "vitest";
import { resolveRoute } from "./route-policy.js";

const ID = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";

describe("API Gateway Route Policy — Treasury & Payments Lot 1", () => {
  it("routes treasury accounts endpoints to commercial service with proper RBAC", () => {
    expect(resolveRoute("GET", "/api/treasury/accounts")).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["treasury:read", "treasury:accounts_manage", "payment:create", "remittance:manage", "payment:clear_bounce"]
      }
    });
    expect(resolveRoute("POST", "/api/treasury/accounts")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["treasury:accounts_manage"] }
    });
    expect(resolveRoute("GET", `/api/treasury/accounts/${ID}`)).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["treasury:read", "treasury:accounts_manage", "payment:create"]
      }
    });
    expect(resolveRoute("PATCH", `/api/treasury/accounts/${ID}`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["treasury:accounts_manage"] }
    });
    expect(resolveRoute("PATCH", `/api/treasury/accounts/${ID}/status`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["treasury:accounts_manage"] }
    });
    expect(resolveRoute("GET", `/api/treasury/accounts/${ID}/movements?page=1&limit=20`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["treasury:read", "treasury:accounts_manage"] }
    });
  });

  it("routes payments endpoints to commercial service with proper RBAC", () => {
    expect(resolveRoute("GET", "/api/payments?statut=ENCAISSE")).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["treasury:read", "payment:create", "payment:allocate", "payment:cancel", "payment:clear_bounce", "remittance:manage"]
      }
    });
    expect(resolveRoute("POST", "/api/payments")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["payment:create"] }
    });
    expect(resolveRoute("GET", `/api/payments/customers/${ID}/unpaid-invoices`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["treasury:read", "payment:create", "payment:allocate"] }
    });
    expect(resolveRoute("GET", `/api/payments/${ID}`)).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["treasury:read", "payment:create", "payment:allocate", "payment:cancel", "payment:clear_bounce", "remittance:manage", "withholding_tax:cancel"]
      }
    });
    expect(resolveRoute("POST", `/api/payments/${ID}/allocations`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["payment:allocate"] }
    });
    expect(resolveRoute("DELETE", `/api/payments/${ID}/allocations/${ID2}`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["payment:allocate"] }
    });
    expect(resolveRoute("PATCH", `/api/payments/${ID}/withholding-certificate`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["payment:create"] }
    });
    expect(resolveRoute("POST", `/api/payments/${ID}/cancel`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["payment:cancel"] }
    });
    expect(resolveRoute("GET", `/api/payments/${ID}/receipt-pdf?lang=fr`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["treasury:read", "payment:create", "payment:allocate"] }
    });
  });
});
