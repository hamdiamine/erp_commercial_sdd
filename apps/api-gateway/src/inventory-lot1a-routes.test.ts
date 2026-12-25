import { describe, expect, it } from "vitest";
import { resolveRoute } from "./route-policy.js";

const SAMPLE_ID = "11111111-1111-4111-8111-111111111111";

describe("api-gateway Lot 1A route policy (Suppliers, Warehouses, Stock)", () => {
  it("routes supplier endpoints to commercial-service with exact RBAC permissions", () => {
    expect(resolveRoute("GET", "/api/referentials/suppliers")).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["referentials:read", "suppliers:manage", "purchasing:read"]
      }
    });
    expect(resolveRoute("POST", "/api/referentials/suppliers")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["suppliers:manage"] }
    });
    expect(resolveRoute("PATCH", `/api/referentials/suppliers/${SAMPLE_ID}`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["suppliers:manage"] }
    });
    expect(resolveRoute("PATCH", `/api/referentials/suppliers/${SAMPLE_ID}/status`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["suppliers:manage"] }
    });
  });

  it("routes warehouse & stock endpoints to commercial-service with exact RBAC permissions", () => {
    expect(resolveRoute("GET", "/api/inventory/warehouses")).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["inventory:read", "warehouse:manage", "sales:read", "purchasing:read", "stock:adjust"]
      }
    });
    expect(resolveRoute("POST", "/api/inventory/warehouses")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["warehouse:manage"] }
    });
    expect(resolveRoute("PATCH", `/api/inventory/warehouses/${SAMPLE_ID}/set-default`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["warehouse:manage"] }
    });
    expect(resolveRoute("GET", "/api/inventory/stock")).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["inventory:read", "sales:read", "purchasing:read", "stock:adjust"]
      }
    });
    expect(resolveRoute("GET", "/api/inventory/movements")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["inventory:read", "stock:adjust"] }
    });
    expect(resolveRoute("POST", "/api/inventory/movements/manual")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["stock:adjust"] }
    });
    expect(resolveRoute("POST", `/api/inventory/movements/${SAMPLE_ID}/reverse`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["stock:adjust"] }
    });
  });
});
