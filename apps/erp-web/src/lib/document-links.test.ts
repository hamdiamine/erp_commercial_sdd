import { describe, expect, it } from "vitest";
import {
  canAccessDocumentLink,
  DOCUMENT_LINK_REGISTRY,
  getDocumentLinkUrl,
  getDocumentStatusBadgeVariant,
  isCancelledRelation,
  type DocumentLinkType
} from "./document-links.js";

describe("document-links registry, URL mapping, RBAC degradation & sensitive statuses", () => {
  it("maps every docType to its exact route or deep-link URL", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    expect(getDocumentLinkUrl("QUOTE", id)).toBe(`/sales/quotes/${id}`);
    expect(getDocumentLinkUrl("ORDER", id)).toBe(`/sales/orders/${id}`);
    expect(getDocumentLinkUrl("DELIVERY_NOTE", id)).toBe(`/sales/delivery-notes/${id}`);
    expect(getDocumentLinkUrl("INVOICE", id)).toBe(`/sales/invoices/${id}`);
    expect(getDocumentLinkUrl("CREDIT_NOTE", id)).toBe(`/sales/credit-notes/${id}`);
    expect(getDocumentLinkUrl("PAYMENT", id)).toBe(`/treasury/payments/${id}`);
    expect(getDocumentLinkUrl("REMITTANCE", id)).toBe(`/treasury/remittances/${id}`);
    expect(getDocumentLinkUrl("CLIENT", id)).toBe(`/clients/${id}`);
    expect(getDocumentLinkUrl("STOCK_TRANSFER", id)).toBe(`/stock/transfers/${id}`);
    expect(getDocumentLinkUrl("STOCK_INVENTORY", id)).toBe(`/stock/inventories/${id}`);
    expect(getDocumentLinkUrl("BANK_ACCOUNT", id)).toBe(`/treasury/accounts?selectedId=${id}`);
  });

  it("enforces RBAC degradation when user lacks target read permissions", () => {
    const salesOnlyPerms = new Set(["sales:read"]);
    const hasAnySalesOnly = (codes: readonly string[]) =>
      codes.some((c) => salesOnlyPerms.has(c));

    // Sales user can open sales documents
    expect(canAccessDocumentLink("QUOTE", hasAnySalesOnly)).toBe(true);
    expect(canAccessDocumentLink("ORDER", hasAnySalesOnly)).toBe(true);
    expect(canAccessDocumentLink("DELIVERY_NOTE", hasAnySalesOnly)).toBe(true);
    expect(canAccessDocumentLink("INVOICE", hasAnySalesOnly)).toBe(true);
    expect(canAccessDocumentLink("CREDIT_NOTE", hasAnySalesOnly)).toBe(true);

    // Sales-only user degrades cleanly to non-clickable for treasury & client/bank targets
    expect(canAccessDocumentLink("PAYMENT", hasAnySalesOnly)).toBe(false);
    expect(canAccessDocumentLink("REMITTANCE", hasAnySalesOnly)).toBe(false);
    expect(canAccessDocumentLink("CLIENT", hasAnySalesOnly)).toBe(false);
    expect(canAccessDocumentLink("BANK_ACCOUNT", hasAnySalesOnly)).toBe(false);

    // Treasury-only user can open payments, remittances & bank accounts, not invoices
    const treasuryOnlyPerms = new Set(["treasury:read"]);
    const hasAnyTreasuryOnly = (codes: readonly string[]) =>
      codes.some((c) => treasuryOnlyPerms.has(c));

    expect(canAccessDocumentLink("PAYMENT", hasAnyTreasuryOnly)).toBe(true);
    expect(canAccessDocumentLink("REMITTANCE", hasAnyTreasuryOnly)).toBe(true);
    expect(canAccessDocumentLink("BANK_ACCOUNT", hasAnyTreasuryOnly)).toBe(true);
    expect(canAccessDocumentLink("INVOICE", hasAnyTreasuryOnly)).toBe(false);
  });

  it("distinguishes sensitive states (ANNULE, IMPAYE, REGULARISE, REOUVERTE)", () => {
    expect(isCancelledRelation("ANNULE")).toBe(true);
    expect(isCancelledRelation("ACTIF")).toBe(false);
    expect(isCancelledRelation("REOUVERTE")).toBe(false);

    expect(getDocumentStatusBadgeVariant("IMPAYE")).toBe("danger");
    expect(getDocumentStatusBadgeVariant("ANNULE")).toBe("danger");
    expect(getDocumentStatusBadgeVariant("REGULARISE")).toBe("info");
    expect(getDocumentStatusBadgeVariant("REOUVERTE")).toBe("info");
    expect(getDocumentStatusBadgeVariant("ENCAISSE")).toBe("success");
    expect(getDocumentStatusBadgeVariant("VALIDEE")).toBe("success");
  });

  it("registers i18n label keys and icons for all 9 document types", () => {
    const allTypes: DocumentLinkType[] = [
      "QUOTE",
      "ORDER",
      "DELIVERY_NOTE",
      "INVOICE",
      "CREDIT_NOTE",
      "PAYMENT",
      "REMITTANCE",
      "CLIENT",
      "BANK_ACCOUNT"
    ];
    for (const docType of allTypes) {
      const cfg = DOCUMENT_LINK_REGISTRY[docType];
      expect(cfg.docType).toBe(docType);
      expect(cfg.labelKey).toBe(`common:linkedDocuments.types.${docType}`);
      expect(cfg.readPermissionsAnyOf.length).toBeGreaterThan(0);
      expect(cfg.icon).toBeDefined();
    }
  });
});
