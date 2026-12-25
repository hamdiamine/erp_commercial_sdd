import { describe, expect, it } from "vitest";
import { resolveRoute } from "./route-policy.js";

const SAMPLE_ID = "11111111-1111-4111-8111-111111111111";

describe("API Gateway Route Policy — Client 360°", () => {
  it("routes GET /api/clients/:id/dashboard to commercial with read permissions", () => {
    const resolved = resolveRoute("GET", `/api/clients/${SAMPLE_ID}/dashboard?dateFrom=2026-01-01`);
    expect(resolved).not.toBeNull();
    expect(resolved?.target).toBe("commercial");
    expect(resolved?.access).toEqual({
      kind: "permissions",
      anyOf: [
        "referentials:read",
        "customers:manage",
        "sales:read",
        "sales.invoices.read",
        "treasury:read"
      ]
    });
  });

  it("routes GET /api/clients/:id/statement to commercial with statement read permissions", () => {
    const resolved = resolveRoute("GET", `/api/clients/${SAMPLE_ID}/statement?page=1&limit=50`);
    expect(resolved).not.toBeNull();
    expect(resolved?.target).toBe("commercial");
    expect(resolved?.access).toEqual({
      kind: "permissions",
      anyOf: [
        "referentials:read",
        "customers:manage",
        "sales:read",
        "sales.invoices.read",
        "treasury:read",
        "payment:create",
        "payment:allocate"
      ]
    });
  });

  it("routes GET /api/clients/:id/statement/pdf to commercial with statement read permissions", () => {
    const resolved = resolveRoute(
      "GET",
      `/api/clients/${SAMPLE_ID}/statement/pdf?dateFrom=2026-01-01&lang=fr`
    );
    expect(resolved).not.toBeNull();
    expect(resolved?.target).toBe("commercial");
    expect(resolved?.access).toEqual({
      kind: "permissions",
      anyOf: [
        "referentials:read",
        "customers:manage",
        "sales:read",
        "sales.invoices.read",
        "treasury:read",
        "payment:create",
        "payment:allocate"
      ]
    });
  });

  it("routes GET /api/clients/:id/analytics to commercial with read permissions", () => {
    const resolved = resolveRoute(
      "GET",
      `/api/clients/${SAMPLE_ID}/analytics?period=12m&topLimit=10`
    );
    expect(resolved).not.toBeNull();
    expect(resolved?.target).toBe("commercial");
    expect(resolved?.access).toEqual({
      kind: "permissions",
      anyOf: [
        "referentials:read",
        "customers:manage",
        "sales:read",
        "sales.invoices.read",
        "treasury:read"
      ]
    });
  });
});
