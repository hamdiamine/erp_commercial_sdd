import { describe, expect, it } from "vitest";
import { resolveRoute } from "./route-policy.js";

const SAMPLE_UUID = "11111111-1111-4111-8111-111111111111";

describe("api-gateway route policy — Lot 5 (Customer Categories & Customers)", () => {
  it("routes customer-categories endpoints to commercial-service with proper RBAC", () => {
    expect(resolveRoute("GET", "/api/referentials/customer-categories")).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["referentials:read", "customers:manage", "price_lists:manage"]
      }
    });
    expect(resolveRoute("GET", `/api/referentials/customer-categories/${SAMPLE_UUID}`)).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["referentials:read", "customers:manage", "price_lists:manage"]
      }
    });
    expect(resolveRoute("POST", "/api/referentials/customer-categories")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["customers:manage"] }
    });
    expect(resolveRoute("PATCH", `/api/referentials/customer-categories/${SAMPLE_UUID}`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["customers:manage"] }
    });
    expect(
      resolveRoute("PATCH", `/api/referentials/customer-categories/${SAMPLE_UUID}/status`)
    ).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["customers:manage"] }
    });
  });

  it("routes customers endpoints to commercial-service with proper RBAC", () => {
    expect(resolveRoute("GET", "/api/referentials/customers?page=1&limit=20")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["referentials:read", "customers:manage", "sales:read"] }
    });
    expect(resolveRoute("GET", `/api/referentials/customers/${SAMPLE_UUID}`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["referentials:read", "customers:manage", "sales:read"] }
    });
    expect(resolveRoute("POST", "/api/referentials/customers")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["customers:manage"] }
    });
    expect(resolveRoute("PATCH", `/api/referentials/customers/${SAMPLE_UUID}`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["customers:manage"] }
    });
    expect(resolveRoute("PATCH", `/api/referentials/customers/${SAMPLE_UUID}/status`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["customers:manage"] }
    });
  });
});
