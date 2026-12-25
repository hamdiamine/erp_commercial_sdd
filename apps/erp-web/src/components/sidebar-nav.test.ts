import { describe, expect, it } from "vitest";
import {
  SIDEBAR_NAV_ENTRIES,
  filterNavEntriesByPermissions,
  findActiveNavContext,
  isNavItemActive,
  type NavGroupItem
} from "./sidebar-nav.js";

describe("sidebar-nav RBAC filtering & active group resolution", () => {
  it("hides both Security and Settings parent groups when user has no matching permissions", () => {
    const visible = filterNavEntriesByPermissions(SIDEBAR_NAV_ENTRIES, new Set());
    expect(visible).toHaveLength(1);
    expect(visible[0]?.kind).toBe("item");
    if (visible[0]?.kind === "item") {
      expect(visible[0].to).toBe("/");
    }
  });

  it("shows Security parent group with only authorized children and hides Settings", () => {
    const visible = filterNavEntriesByPermissions(
      SIDEBAR_NAV_ENTRIES,
      new Set(["users:manage"])
    );
    const groups = visible.filter((entry): entry is NavGroupItem => entry.kind === "group");
    expect(groups.map((g) => g.id)).toEqual(["security"]);
    expect(groups[0]?.children.map((c) => c.to)).toEqual(["/settings/users"]);
  });

  it("shows Settings parent group with only authorized children and hides Security", () => {
    const visible = filterNavEntriesByPermissions(
      SIDEBAR_NAV_ENTRIES,
      new Set(["vocabularies:manage"])
    );
    const groups = visible.filter((entry): entry is NavGroupItem => entry.kind === "group");
    expect(groups.map((g) => g.id)).toEqual(["settings"]);
    expect(groups[0]?.children.map((c) => c.to)).toEqual(["/referentials/vocabularies"]);
  });

  it("grants all Settings items when user has referentials:read", () => {
    const visible = filterNavEntriesByPermissions(
      SIDEBAR_NAV_ENTRIES,
      new Set(["referentials:read"])
    );
    const settingsGroup = visible.find(
      (entry): entry is NavGroupItem => entry.kind === "group" && entry.id === "settings"
    );
    expect(settingsGroup?.children.map((c) => c.to)).toEqual([
      "/referentials/parameters",
      "/referentials/vocabularies",
      "/referentials/sectors",
      "/referentials/vat",
      "/referentials/catalog",
      "/referentials/characteristic-profiles",
      "/referentials/pricing",
      "/referentials/payment-terms",
      "/referentials/reasons-dunning",
      "/referentials/customer-categories",
      "/referentials/clients",
      "/referentials/suppliers",
      "/referentials/price-lists",
      "/referentials/penalty-formulas"
    ]);
  });

  it("shows Purchasing parent group and its 4 workspaces when user has menu:purchasing and purchasing:read", () => {
    const visible = filterNavEntriesByPermissions(
      SIDEBAR_NAV_ENTRIES,
      new Set(["menu:purchasing", "purchasing:read"])
    );
    const purchasingGroup = visible.find(
      (entry): entry is NavGroupItem => entry.kind === "group" && entry.id === "purchasing"
    );
    expect(purchasingGroup?.children.map((c) => c.to)).toEqual([
      "/purchases/orders",
      "/purchases/receipts",
      "/purchases/invoices",
      "/purchases/credit-notes"
    ]);
  });

  it("shows all groups and children for a full admin permission set", () => {
    const visible = filterNavEntriesByPermissions(
      SIDEBAR_NAV_ENTRIES,
      new Set([
        "tenant:settings",
        "fiscal_years:manage",
        "users:manage",
        "roles:manage",
        "parameters:manage",
        "vocabularies:manage",
        "sectors:manage"
      ])
    );
    const groups = visible.filter((entry): entry is NavGroupItem => entry.kind === "group");
    expect(groups.map((g) => g.id)).toEqual(["security", "settings"]);
    expect(groups[0]?.children.map((c) => c.to)).toEqual([
      "/settings/company",
      "/settings/users",
      "/settings/roles"
    ]);
    expect(groups[1]?.children.map((c) => c.to)).toEqual([
      "/referentials/parameters",
      "/referentials/vocabularies",
      "/referentials/sectors"
    ]);
  });

  it("detects active parent group on direct deep-link navigation", () => {
    const securityContext = findActiveNavContext(SIDEBAR_NAV_ENTRIES, "/settings/users");
    expect(securityContext?.group?.id).toBe("security");
    expect(securityContext?.item.to).toBe("/settings/users");

    const settingsContext = findActiveNavContext(
      SIDEBAR_NAV_ENTRIES,
      "/referentials/vocabularies"
    );
    expect(settingsContext?.group?.id).toBe("settings");
    expect(settingsContext?.item.to).toBe("/referentials/vocabularies");

    const customersContext = findActiveNavContext(
      SIDEBAR_NAV_ENTRIES,
      "/referentials/clients"
    );
    expect(customersContext?.group?.id).toBe("settings");
    expect(customersContext?.item.to).toBe("/referentials/clients");

    const client360DirectoryContext = findActiveNavContext(SIDEBAR_NAV_ENTRIES, "/clients");
    expect(client360DirectoryContext?.group?.id).toBe("sales");
    expect(client360DirectoryContext?.item.to).toBe("/clients");

    const client360Context = findActiveNavContext(
      SIDEBAR_NAV_ENTRIES,
      "/clients/11111111-1111-4111-8111-111111111111"
    );
    expect(client360Context?.group?.id).toBe("sales");
    expect(client360Context?.item.to).toBe("/clients");

    const clientEditContext = findActiveNavContext(
      SIDEBAR_NAV_ENTRIES,
      "/referentials/clients/11111111-1111-4111-8111-111111111111/edit"
    );
    expect(clientEditContext?.group?.id).toBe("settings");
    expect(clientEditContext?.item.to).toBe("/referentials/clients");

    const homeContext = findActiveNavContext(SIDEBAR_NAV_ENTRIES, "/");
    expect(homeContext?.group).toBeNull();
    expect(homeContext?.item.to).toBe("/");
  });

  it("matches exact and nested child routes without false prefix matches", () => {
    expect(isNavItemActive("/", "/")).toBe(true);
    expect(isNavItemActive("/", "/settings/users")).toBe(false);
    expect(isNavItemActive("/referentials/vocabularies", "/referentials/vocabularies")).toBe(true);
    expect(isNavItemActive("/referentials/vocabularies", "/referentials/vocabularies/123")).toBe(
      true
    );
    expect(
      isNavItemActive("/referentials/vocabularies", "/referentials/vocabularies-extra")
    ).toBe(false);
  });
});
