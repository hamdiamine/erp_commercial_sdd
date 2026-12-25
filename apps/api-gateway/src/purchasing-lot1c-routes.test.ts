import { describe, expect, it } from "vitest";
import { resolveRoute } from "./route-policy.js";

const SAMPLE_ID = "11111111-1111-4111-8111-111111111111";

describe("api-gateway Lot 1C route policy (Purchasing: BC, BR, Invoices, Credit Notes)", () => {
  it("routes purchase order endpoints with exact RBAC permissions", () => {
    expect(resolveRoute("GET", "/api/purchasing/orders")).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["purchasing:read", "purchase_order:create", "purchase_order:validate"]
      }
    });
    expect(resolveRoute("POST", "/api/purchasing/orders")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["purchase_order:create"] }
    });
    expect(resolveRoute("PATCH", `/api/purchasing/orders/${SAMPLE_ID}`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["purchase_order:create"] }
    });
    expect(resolveRoute("POST", `/api/purchasing/orders/${SAMPLE_ID}/validate`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["purchase_order:validate"] }
    });
    expect(resolveRoute("POST", `/api/purchasing/orders/${SAMPLE_ID}/close`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["purchase_order:create"] }
    });
    expect(resolveRoute("POST", `/api/purchasing/orders/${SAMPLE_ID}/cancel`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["purchase_order:create"] }
    });
  });

  it("routes goods receipt endpoints with exact RBAC permissions", () => {
    expect(resolveRoute("GET", "/api/purchasing/receipts")).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["purchasing:read", "goods_receipt:create", "goods_receipt:validate"]
      }
    });
    expect(resolveRoute("POST", "/api/purchasing/receipts")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["goods_receipt:create"] }
    });
    expect(resolveRoute("POST", `/api/purchasing/receipts/${SAMPLE_ID}/validate`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["goods_receipt:validate"] }
    });
    expect(resolveRoute("POST", `/api/purchasing/receipts/${SAMPLE_ID}/cancel`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["goods_receipt:create"] }
    });
  });

  it("routes supplier invoice endpoints with exact RBAC permissions", () => {
    expect(resolveRoute("GET", "/api/purchasing/invoices")).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["purchasing:read", "supplier_invoice:create", "supplier_invoice:validate"]
      }
    });
    expect(resolveRoute("POST", "/api/purchasing/invoices")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["supplier_invoice:create"] }
    });
    expect(resolveRoute("POST", `/api/purchasing/invoices/${SAMPLE_ID}/validate`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["supplier_invoice:validate"] }
    });
    expect(resolveRoute("POST", `/api/purchasing/invoices/${SAMPLE_ID}/cancel`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["supplier_invoice:create"] }
    });
  });

  it("routes supplier credit note endpoints with exact RBAC permissions", () => {
    expect(resolveRoute("GET", "/api/purchasing/credit-notes")).toEqual({
      target: "commercial",
      access: {
        kind: "permissions",
        anyOf: ["purchasing:read", "supplier_credit_note:create", "supplier_credit_note:validate"]
      }
    });
    expect(resolveRoute("POST", "/api/purchasing/credit-notes")).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["supplier_credit_note:create"] }
    });
    expect(resolveRoute("POST", `/api/purchasing/credit-notes/${SAMPLE_ID}/validate`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["supplier_credit_note:validate"] }
    });
    expect(resolveRoute("POST", `/api/purchasing/credit-notes/${SAMPLE_ID}/cancel`)).toEqual({
      target: "commercial",
      access: { kind: "permissions", anyOf: ["supplier_credit_note:create"] }
    });
  });
});
