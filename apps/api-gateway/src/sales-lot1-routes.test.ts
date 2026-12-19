import { describe, expect, it } from "vitest";
import { resolveRoute } from "./route-policy.js";

const SAMPLE_UUID = "11111111-1111-4111-8111-111111111111";

describe("API Gateway — Sales Flow Lot 1 Route Policy & RBAC", () => {
  it("routes /api/sales/pricing/resolve to commercial with sales:read / quote:create", () => {
    const resolved = resolveRoute("POST", "/api/sales/pricing/resolve");
    expect(resolved).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["sales:read", "quote:create"] }
    });
  });

  it("enforces granular RBAC permissions on /api/sales/quotes/* endpoints", () => {
    expect(resolveRoute("GET", "/api/sales/quotes?statut=EN_COURS")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["sales:read", "quote:create", "quote:validate"] }
    });

    expect(resolveRoute("POST", "/api/sales/quotes")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["quote:create"] }
    });

    expect(resolveRoute("PATCH", `/api/sales/quotes/${SAMPLE_UUID}`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["quote:create"] }
    });

    expect(resolveRoute("POST", `/api/sales/quotes/${SAMPLE_UUID}/submit`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["quote:create"] }
    });

    expect(resolveRoute("POST", `/api/sales/quotes/${SAMPLE_UUID}/validate`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["quote:validate"] }
    });

    expect(resolveRoute("POST", `/api/sales/quotes/${SAMPLE_UUID}/reject`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["quote:validate"] }
    });

    expect(resolveRoute("POST", `/api/sales/quotes/${SAMPLE_UUID}/revise`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["quote:create"] }
    });

    expect(resolveRoute("POST", `/api/sales/quotes/${SAMPLE_UUID}/unlock-expired`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["sales.quotes.unlock_expired"] }
    });

    expect(resolveRoute("GET", `/api/sales/quotes/${SAMPLE_UUID}/pdf?lang=fr`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["sales:read", "quote:create", "quote:validate"] }
    });
  });
});
