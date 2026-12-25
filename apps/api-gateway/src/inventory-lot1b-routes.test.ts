import { describe, expect, it } from "vitest";
import { resolveRoute } from "./route-policy.js";

const SAMPLE_ID = "11111111-1111-4111-8111-111111111111";

describe("api-gateway Lot 1B route policy (Transfers, Inventories, Closings)", () => {
  it("routes stock transfer endpoints to commercial-service with exact RBAC permissions", () => {
    expect(resolveRoute("GET", "/api/inventory/transfers")).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["inventory:read", "stock_transfer:create", "stock_transfer:validate"]
      }
    });
    expect(resolveRoute("POST", "/api/inventory/transfers")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["stock_transfer:create"] }
    });
    expect(resolveRoute("GET", `/api/inventory/transfers/${SAMPLE_ID}`)).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["inventory:read", "stock_transfer:create", "stock_transfer:validate"]
      }
    });
    expect(resolveRoute("PATCH", `/api/inventory/transfers/${SAMPLE_ID}`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["stock_transfer:create"] }
    });
    expect(resolveRoute("POST", `/api/inventory/transfers/${SAMPLE_ID}/validate`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["stock_transfer:validate"] }
    });
    expect(resolveRoute("POST", `/api/inventory/transfers/${SAMPLE_ID}/cancel`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["stock_transfer:create"] }
    });
  });

  it("routes stock inventory endpoints to commercial-service with exact RBAC permissions", () => {
    expect(resolveRoute("GET", "/api/inventory/inventories")).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["inventory:read", "stock_inventory:create", "stock_inventory:validate"]
      }
    });
    expect(resolveRoute("POST", "/api/inventory/inventories")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["stock_inventory:create"] }
    });
    expect(resolveRoute("PATCH", `/api/inventory/inventories/${SAMPLE_ID}/counts`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["stock_inventory:create"] }
    });
    expect(resolveRoute("POST", `/api/inventory/inventories/${SAMPLE_ID}/validate`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["stock_inventory:validate"] }
    });
    expect(resolveRoute("POST", `/api/inventory/inventories/${SAMPLE_ID}/cancel`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["stock_inventory:create"] }
    });
  });

  it("routes stock fiscal year closing endpoints to commercial-service with exact RBAC permissions", () => {
    expect(resolveRoute("GET", "/api/inventory/closings")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["inventory:read", "stock:close_period"] }
    });
    expect(resolveRoute("GET", "/api/inventory/closings/2026")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["inventory:read", "stock:close_period"] }
    });
    expect(resolveRoute("POST", "/api/inventory/closings")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["stock:close_period"] }
    });
  });
});
