export type RouteAccess =
  | { kind: "public" }
  | { kind: "authenticated" }
  | { kind: "permissions"; anyOf: readonly string[] };

export type UpstreamTarget = "auth" | "commercial";

export interface ResolvedRoute {
  access: RouteAccess;
  target: UpstreamTarget;
}

interface RouteRule {
  method: string;
  pattern: RegExp;
  access: RouteAccess;
  target: UpstreamTarget;
}

const UUID_SEG = "[0-9a-fA-F-]{36}";

const ROUTE_RULES: readonly RouteRule[] = [
  // Public auth endpoints
  { method: "POST", pattern: /^\/api\/auth\/login$/, access: { kind: "public" }, target: "auth" },
  { method: "POST", pattern: /^\/api\/auth\/refresh$/, access: { kind: "public" }, target: "auth" },
  { method: "POST", pattern: /^\/api\/auth\/logout$/, access: { kind: "public" }, target: "auth" },

  // Authenticated-only (no specific RBAC permission required)
  { method: "GET", pattern: /^\/api\/auth\/me$/, access: { kind: "authenticated" }, target: "auth" },
  { method: "GET", pattern: /^\/api\/tenants\/current$/, access: { kind: "authenticated" }, target: "auth" },
  { method: "GET", pattern: /^\/api\/fiscal-years$/, access: { kind: "authenticated" }, target: "auth" },

  // Tenant & Fiscal Years
  {
    method: "PATCH",
    pattern: /^\/api\/tenants\/current$/,
    access: { kind: "permissions", anyOf: ["tenant:settings"] },
    target: "auth"
  },
  {
    method: "POST",
    pattern: /^\/api\/fiscal-years$/,
    access: { kind: "permissions", anyOf: ["fiscal_years:manage"] },
    target: "auth"
  },

  // Users
  {
    method: "GET",
    pattern: /^\/api\/users$/,
    access: { kind: "permissions", anyOf: ["users:manage"] },
    target: "auth"
  },
  {
    method: "POST",
    pattern: /^\/api\/users$/,
    access: { kind: "permissions", anyOf: ["users:manage"] },
    target: "auth"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/users/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["users:manage"] },
    target: "auth"
  },
  {
    method: "PUT",
    pattern: new RegExp(`^/api/users/${UUID_SEG}/roles$`),
    access: { kind: "permissions", anyOf: ["users:manage"] },
    target: "auth"
  },

  // Permissions catalog
  {
    method: "GET",
    pattern: /^\/api\/permissions$/,
    access: { kind: "permissions", anyOf: ["roles:manage"] },
    target: "auth"
  },

  // Roles
  {
    method: "GET",
    pattern: /^\/api\/roles$/,
    access: { kind: "permissions", anyOf: ["roles:manage", "users:manage"] },
    target: "auth"
  },
  {
    method: "POST",
    pattern: /^\/api\/roles$/,
    access: { kind: "permissions", anyOf: ["roles:manage"] },
    target: "auth"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/roles/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["roles:manage", "users:manage"] },
    target: "auth"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/roles/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["roles:manage"] },
    target: "auth"
  },
  {
    method: "PUT",
    pattern: new RegExp(`^/api/roles/${UUID_SEG}/permissions$`),
    access: { kind: "permissions", anyOf: ["roles:manage"] },
    target: "auth"
  },
  {
    method: "DELETE",
    pattern: new RegExp(`^/api/roles/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["roles:manage"] },
    target: "auth"
  },

  // ==========================================================================
  // Commercial Service — Referentials Lot 1 (Parameters & Vocabularies)
  // ==========================================================================
  {
    method: "GET",
    pattern: /^\/api\/referentials\/parameters$/,
    access: {
      kind: "permissions",
      anyOf: [
        "referentials:read",
        "parameters:manage",
        "sales:read",
        "sales.delivery_notes.read",
        "sales.delivery_notes.write",
        "delivery_note:create",
        "sales.invoices.read",
        "sales.invoices.write",
        "sales.credit_notes.read",
        "sales.credit_notes.write",
        "credit_note:create",
        "treasury:read",
        "payment:create",
        "purchasing:read",
        "purchase_order:create",
        "goods_receipt:create",
        "supplier_invoice:create",
        "supplier_credit_note:create"
      ]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/referentials/parameters/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["referentials:read", "parameters:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/parameters/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["parameters:manage"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: /^\/api\/referentials\/vocabulary-types$/,
    access: {
      kind: "permissions",
      anyOf: [
        "referentials:read",
        "vocabularies:manage",
        "sectors:manage",
        "products:manage",
        "referentials.characteristic_profiles.read",
        "referentials.characteristic_profiles.write"
      ]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: /^\/api\/referentials\/vocabularies$/,
    access: {
      kind: "permissions",
      anyOf: [
        "referentials:read",
        "vocabularies:manage",
        "sectors:manage",
        "products:manage",
        "referentials.characteristic_profiles.read",
        "referentials.characteristic_profiles.write"
      ]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/referentials/vocabularies/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["referentials:read", "vocabularies:manage"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/referentials/vocabularies/${UUID_SEG}/children$`),
    access: {
      kind: "permissions",
      anyOf: [
        "referentials:read",
        "vocabularies:manage",
        "products:manage",
        "referentials.characteristic_profiles.read",
        "referentials.characteristic_profiles.write"
      ]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/referentials\/vocabularies$/,
    access: { kind: "permissions", anyOf: ["vocabularies:manage"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/referentials/vocabularies/${UUID_SEG}/children$`),
    access: { kind: "permissions", anyOf: ["vocabularies:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/vocabularies/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["vocabularies:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/vocabularies/${UUID_SEG}/status$`),
    access: { kind: "permissions", anyOf: ["vocabularies:manage"] },
    target: "commercial"
  },
  {
    method: "DELETE",
    pattern: new RegExp(`^/api/referentials/vocabularies/${UUID_SEG}/children/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["vocabularies:manage"] },
    target: "commercial"
  },

  // ==========================================================================
  // Commercial Service — Referentials Lot 2 (Sectors & Regional Directions)
  // ==========================================================================
  {
    method: "GET",
    pattern: /^\/api\/referentials\/sectors$/,
    access: {
      kind: "permissions",
      anyOf: ["referentials:read", "sectors:manage", "price_lists:manage", "customers:manage"]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: /^\/api\/referentials\/sectors\/tree$/,
    access: { kind: "permissions", anyOf: ["referentials:read", "sectors:manage"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/referentials/sectors/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["referentials:read", "sectors:manage"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/referentials\/sectors$/,
    access: { kind: "permissions", anyOf: ["sectors:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/sectors/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["sectors:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/sectors/${UUID_SEG}/status$`),
    access: { kind: "permissions", anyOf: ["sectors:manage"] },
    target: "commercial"
  },

  // ==========================================================================
  // Commercial Service — Referentials Lot 3A (VAT / ref_tva)
  // ==========================================================================
  {
    method: "GET",
    pattern: /^\/api\/referentials\/vat$/,
    access: {
      kind: "permissions",
      anyOf: [
        "referentials:read",
        "taxes:manage",
        "products:manage",
        "price_lists:manage",
        "sales:read",
        "sales.delivery_notes.read",
        "sales.delivery_notes.write",
        "delivery_note:create",
        "sales.invoices.read",
        "sales.invoices.write",
        "sales.credit_notes.read",
        "sales.credit_notes.write",
        "credit_note:create",
        "purchasing:read",
        "purchase_order:create",
        "goods_receipt:create",
        "supplier_invoice:create",
        "supplier_credit_note:create"
      ]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/referentials/vat/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["referentials:read", "taxes:manage", "products:manage", "price_lists:manage"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/referentials\/vat$/,
    access: { kind: "permissions", anyOf: ["taxes:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/vat/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["taxes:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/vat/${UUID_SEG}/status$`),
    access: { kind: "permissions", anyOf: ["taxes:manage"] },
    target: "commercial"
  },

  // ==========================================================================
  // Commercial Service — Referentials Lot 3 (Catalog: Families, Sub-Families, Items)
  // ==========================================================================
  {
    method: "GET",
    pattern: /^\/api\/referentials\/catalog\/tree$/,
    access: { kind: "permissions", anyOf: ["referentials:read", "products:manage"] },
    target: "commercial"
  },
  // Families
  {
    method: "GET",
    pattern: /^\/api\/referentials\/catalog\/families$/,
    access: { kind: "permissions", anyOf: ["referentials:read", "products:manage", "price_lists:manage"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/referentials/catalog/families/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["referentials:read", "products:manage"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/referentials\/catalog\/families$/,
    access: { kind: "permissions", anyOf: ["products:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/catalog/families/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["products:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/catalog/families/${UUID_SEG}/status$`),
    access: { kind: "permissions", anyOf: ["products:manage"] },
    target: "commercial"
  },
  // Sub-Families
  {
    method: "GET",
    pattern: /^\/api\/referentials\/catalog\/sub-families$/,
    access: { kind: "permissions", anyOf: ["referentials:read", "products:manage"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/referentials/catalog/sub-families/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["referentials:read", "products:manage"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/referentials\/catalog\/sub-families$/,
    access: { kind: "permissions", anyOf: ["products:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/catalog/sub-families/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["products:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/catalog/sub-families/${UUID_SEG}/status$`),
    access: { kind: "permissions", anyOf: ["products:manage"] },
    target: "commercial"
  },
  // Items
  {
    method: "GET",
    pattern: /^\/api\/referentials\/catalog\/items$/,
    access: {
      kind: "permissions",
      anyOf: [
        "referentials:read",
        "products:manage",
        "price_lists:manage",
        "sales:read",
        "sales.invoices.read",
        "sales.invoices.write",
        "inventory:read",
        "stock:adjust",
        "purchasing:read",
        "purchase_order:create",
        "goods_receipt:create",
        "supplier_invoice:create",
        "supplier_credit_note:create"
      ]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/referentials/catalog/items/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["referentials:read", "products:manage"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/referentials\/catalog\/items$/,
    access: { kind: "permissions", anyOf: ["products:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/catalog/items/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["products:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/catalog/items/${UUID_SEG}/status$`),
    access: { kind: "permissions", anyOf: ["products:manage"] },
    target: "commercial"
  },

  // ==========================================================================
  // Commercial Service — Referentials Lot 3C (Characteristic Profiles)
  // ==========================================================================
  {
    method: "GET",
    pattern: /^\/api\/referentials\/characteristic-profiles$/,
    access: {
      kind: "permissions",
      anyOf: [
        "referentials:read",
        "products:manage",
        "referentials.characteristic_profiles.read",
        "referentials.characteristic_profiles.write"
      ]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: /^\/api\/referentials\/characteristic-profiles\/resolve$/,
    access: {
      kind: "permissions",
      anyOf: [
        "referentials:read",
        "products:manage",
        "referentials.characteristic_profiles.read",
        "referentials.characteristic_profiles.write"
      ]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/referentials/characteristic-profiles/${UUID_SEG}$`),
    access: {
      kind: "permissions",
      anyOf: [
        "referentials:read",
        "products:manage",
        "referentials.characteristic_profiles.read",
        "referentials.characteristic_profiles.write"
      ]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/referentials\/characteristic-profiles$/,
    access: {
      kind: "permissions",
      anyOf: ["products:manage", "referentials.characteristic_profiles.write"]
    },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/characteristic-profiles/${UUID_SEG}$`),
    access: {
      kind: "permissions",
      anyOf: ["products:manage", "referentials.characteristic_profiles.write"]
    },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/characteristic-profiles/${UUID_SEG}/status$`),
    access: {
      kind: "permissions",
      anyOf: ["products:manage", "referentials.characteristic_profiles.write"]
    },
    target: "commercial"
  },

  // ==========================================================================
  // Commercial Service — Referentials Lot 3B (Pricing & Periods)
  // ==========================================================================
  {
    method: "GET",
    pattern: /^\/api\/referentials\/pricing$/,
    access: { kind: "permissions", anyOf: ["referentials:read", "price_lists:manage"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: /^\/api\/referentials\/pricing\/available-articles$/,
    access: { kind: "permissions", anyOf: ["referentials:read", "price_lists:manage"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/referentials/pricing/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["referentials:read", "price_lists:manage"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/referentials\/pricing$/,
    access: { kind: "permissions", anyOf: ["price_lists:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/pricing/${UUID_SEG}/status$`),
    access: { kind: "permissions", anyOf: ["price_lists:manage"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/referentials/pricing/${UUID_SEG}/periods$`),
    access: { kind: "permissions", anyOf: ["referentials:read", "price_lists:manage"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/referentials/pricing/${UUID_SEG}/periods$`),
    access: { kind: "permissions", anyOf: ["price_lists:manage"] },
    target: "commercial"
  },

  // ==========================================================================
  // Commercial Service — Referentials Lot 4 (Payment Terms & Reasons/Dunning)
  // ==========================================================================
  {
    method: "GET",
    pattern: /^\/api\/referentials\/payment-terms$/,
    access: {
      kind: "permissions",
      anyOf: ["referentials:read", "payment_terms:manage", "customers:manage", "sales:read", "sales.invoices.read", "sales.invoices.write"]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/referentials/payment-terms/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["referentials:read", "payment_terms:manage"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/referentials\/payment-terms$/,
    access: { kind: "permissions", anyOf: ["payment_terms:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/payment-terms/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["payment_terms:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/payment-terms/${UUID_SEG}/status$`),
    access: { kind: "permissions", anyOf: ["payment_terms:manage"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: /^\/api\/referentials\/reasons-dunning$/,
    access: {
      kind: "permissions",
      anyOf: [
        "referentials:read",
        "reasons_dunning:manage",
        "customers:manage",
        "sales:read",
        "quote:validate",
        "sales.credit_notes.read",
        "sales.credit_notes.write",
        "credit_note:create"
      ]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/referentials/reasons-dunning/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["referentials:read", "reasons_dunning:manage"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/referentials\/reasons-dunning$/,
    access: { kind: "permissions", anyOf: ["reasons_dunning:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/reasons-dunning/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["reasons_dunning:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/reasons-dunning/${UUID_SEG}/status$`),
    access: { kind: "permissions", anyOf: ["reasons_dunning:manage"] },
    target: "commercial"
  },

  // ==========================================================================
  // Commercial Service — Referentials Lot 5 (Customer Categories & Customers)
  // ==========================================================================
  {
    method: "GET",
    pattern: /^\/api\/referentials\/customer-categories$/,
    access: {
      kind: "permissions",
      anyOf: ["referentials:read", "customers:manage", "price_lists:manage"]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/referentials/customer-categories/${UUID_SEG}$`),
    access: {
      kind: "permissions",
      anyOf: ["referentials:read", "customers:manage", "price_lists:manage"]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/referentials\/customer-categories$/,
    access: { kind: "permissions", anyOf: ["customers:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/customer-categories/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["customers:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/customer-categories/${UUID_SEG}/status$`),
    access: { kind: "permissions", anyOf: ["customers:manage"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: /^\/api\/referentials\/customers$/,
    access: {
      kind: "permissions",
      anyOf: [
        "referentials:read",
        "customers:manage",
        "sales:read",
        "sales.delivery_notes.read",
        "sales.delivery_notes.write",
        "delivery_note:create",
        "sales.invoices.read",
        "sales.invoices.write",
        "sales.credit_notes.read",
        "sales.credit_notes.write",
        "credit_note:create",
        "treasury:read",
        "payment:create",
        "payment:allocate"
      ]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/referentials/customers/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["referentials:read", "customers:manage", "sales:read", "sales.invoices.read", "sales.invoices.write"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/referentials\/customers$/,
    access: { kind: "permissions", anyOf: ["customers:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/customers/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["customers:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/customers/${UUID_SEG}/status$`),
    access: { kind: "permissions", anyOf: ["customers:manage"] },
    target: "commercial"
  },
  // Commercial Service — Client 360° Dashboard & Statement
  {
    method: "GET",
    pattern: new RegExp(`^/api/clients/${UUID_SEG}/dashboard$`),
    access: {
      kind: "permissions",
      anyOf: [
        "referentials:read",
        "customers:manage",
        "sales:read",
        "sales.invoices.read",
        "treasury:read"
      ]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/clients/${UUID_SEG}/statement$`),
    access: {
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
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/clients/${UUID_SEG}/statement/pdf$`),
    access: {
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
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/clients/${UUID_SEG}/analytics$`),
    access: {
      kind: "permissions",
      anyOf: [
        "referentials:read",
        "customers:manage",
        "sales:read",
        "sales.invoices.read",
        "treasury:read"
      ]
    },
    target: "commercial"
  },

  // ==========================================================================
  // Commercial Service — Referentials Lot 6 (Price Lists & Penalty Formulas)
  // ==========================================================================
  {
    method: "GET",
    pattern: /^\/api\/referentials\/price-lists$/,
    access: { kind: "permissions", anyOf: ["referentials:read", "price_lists:manage"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/referentials/price-lists/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["referentials:read", "price_lists:manage"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/referentials\/price-lists$/,
    access: { kind: "permissions", anyOf: ["price_lists:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/price-lists/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["price_lists:manage"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/referentials/price-lists/${UUID_SEG}/activate$`),
    access: { kind: "permissions", anyOf: ["price_lists:manage"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/referentials/price-lists/${UUID_SEG}/archive$`),
    access: { kind: "permissions", anyOf: ["price_lists:manage"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/referentials/price-lists/${UUID_SEG}/duplicate$`),
    access: { kind: "permissions", anyOf: ["price_lists:manage"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/referentials\/price-lists\/resolve$/,
    access: { kind: "permissions", anyOf: ["referentials:read", "price_lists:manage"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: /^\/api\/referentials\/penalty-formulas$/,
    access: {
      kind: "permissions",
      anyOf: [
        "referentials:read",
        "penalty_formulas:manage",
        "sales:read",
        "order:create",
        "sales.orders.read",
        "sales.orders.write",
        "invoice:create",
        "sales.invoices.read",
        "sales.invoices.write"
      ]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/referentials/penalty-formulas/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["referentials:read", "penalty_formulas:manage"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/referentials\/penalty-formulas$/,
    access: { kind: "permissions", anyOf: ["penalty_formulas:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/penalty-formulas/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["penalty_formulas:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/penalty-formulas/${UUID_SEG}/status$`),
    access: { kind: "permissions", anyOf: ["penalty_formulas:manage"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/referentials\/penalty-formulas\/simulate$/,
    access: { kind: "permissions", anyOf: ["referentials:read", "penalty_formulas:manage"] },
    target: "commercial"
  },

  // ==========================================================================
  // Commercial Service — Sales Flow Lot 1 (Pricing Resolution & Quotes)
  // ==========================================================================
  {
    method: "POST",
    pattern: /^\/api\/sales\/pricing\/resolve$/,
    access: {
      kind: "permissions",
      anyOf: ["sales:read", "quote:create", "order:create", "sales.orders.write", "invoice:create", "sales.invoices.write"]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: /^\/api\/sales\/quotes$/,
    access: { kind: "permissions", anyOf: ["sales:read", "quote:create", "quote:validate"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/sales\/quotes$/,
    access: { kind: "permissions", anyOf: ["quote:create"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/sales/quotes/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["sales:read", "quote:create", "quote:validate"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/sales/quotes/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["quote:create"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/quotes/${UUID_SEG}/submit$`),
    access: { kind: "permissions", anyOf: ["quote:create"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/quotes/${UUID_SEG}/validate$`),
    access: { kind: "permissions", anyOf: ["quote:validate"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/quotes/${UUID_SEG}/reject$`),
    access: { kind: "permissions", anyOf: ["quote:validate"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/quotes/${UUID_SEG}/revise$`),
    access: { kind: "permissions", anyOf: ["quote:create"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/quotes/${UUID_SEG}/unlock-expired$`),
    access: { kind: "permissions", anyOf: ["sales.quotes.unlock_expired"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/sales/quotes/${UUID_SEG}/pdf$`),
    access: { kind: "permissions", anyOf: ["sales:read", "quote:create", "quote:validate"] },
    target: "commercial"
  },

  // ==========================================================================
  // Commercial Service — Sales Flow Lot 2 (Orders & Quote Conversion)
  // ==========================================================================
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/quotes/${UUID_SEG}/convert-to-order$`),
    access: { kind: "permissions", anyOf: ["order:create", "sales.orders.write"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/orders/from-quote/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["order:create", "sales.orders.write"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: /^\/api\/sales\/orders$/,
    access: {
      kind: "permissions",
      anyOf: [
        "sales:read",
        "sales.orders.read",
        "order:create",
        "sales.orders.write",
        "order:unblock_credit",
        "sales.orders.unblock",
        "order:close_cancel",
        "sales.orders.cancel.validate"
      ]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/sales\/orders$/,
    access: { kind: "permissions", anyOf: ["order:create", "sales.orders.write"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/sales/orders/${UUID_SEG}$`),
    access: {
      kind: "permissions",
      anyOf: [
        "sales:read",
        "sales.orders.read",
        "order:create",
        "sales.orders.write",
        "order:unblock_credit",
        "sales.orders.unblock",
        "order:close_cancel",
        "sales.orders.cancel.validate"
      ]
    },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/sales/orders/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["order:create", "sales.orders.write"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/orders/${UUID_SEG}/unblock(?:-credit)?$`),
    access: { kind: "permissions", anyOf: ["order:unblock_credit", "sales.orders.unblock"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/orders/${UUID_SEG}/close$`),
    access: { kind: "permissions", anyOf: ["order:close_cancel", "sales.orders.close"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/orders/${UUID_SEG}/request-cancel$`),
    access: {
      kind: "permissions",
      anyOf: ["order:close_cancel", "sales.orders.cancel.request", "order:create", "sales.orders.write"]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/orders/${UUID_SEG}/(?:validate|decide)-cancel$`),
    access: {
      kind: "permissions",
      anyOf: ["order:close_cancel", "sales.orders.cancel.validate"]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/sales/orders/${UUID_SEG}/pdf$`),
    access: {
      kind: "permissions",
      anyOf: ["sales:read", "sales.orders.read", "order:create", "sales.orders.write"]
    },
    target: "commercial"
  },

  // ==========================================================================
  // Commercial Service — Sales Flow Lot 5 (Delivery Notes & PV de Réception)
  // ==========================================================================
  {
    method: "GET",
    pattern: /^\/api\/sales\/(?:delivery-notes|orders)\/deliverable-lines$/,
    access: {
      kind: "permissions",
      anyOf: [
        "sales:read",
        "sales.delivery_notes.read",
        "delivery_note:create",
        "sales.delivery_notes.write",
        "delivery_note:validate",
        "sales.delivery_notes.validate",
        "sales.orders.read"
      ]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: /^\/api\/sales\/delivery-notes$/,
    access: {
      kind: "permissions",
      anyOf: [
        "sales:read",
        "sales.delivery_notes.read",
        "delivery_note:create",
        "sales.delivery_notes.write",
        "delivery_note:validate",
        "sales.delivery_notes.validate"
      ]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/sales\/delivery-notes$/,
    access: { kind: "permissions", anyOf: ["delivery_note:create", "sales.delivery_notes.write"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/delivery-notes/from-order/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["delivery_note:create", "sales.delivery_notes.write"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/sales/delivery-notes/${UUID_SEG}$`),
    access: {
      kind: "permissions",
      anyOf: [
        "sales:read",
        "sales.delivery_notes.read",
        "delivery_note:create",
        "sales.delivery_notes.write",
        "delivery_note:validate",
        "sales.delivery_notes.validate"
      ]
    },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/sales/delivery-notes/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["delivery_note:create", "sales.delivery_notes.write"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/delivery-notes/${UUID_SEG}/validate$`),
    access: {
      kind: "permissions",
      anyOf: ["delivery_note:validate", "sales.delivery_notes.validate"]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/delivery-notes/${UUID_SEG}/cancel$`),
    access: {
      kind: "permissions",
      anyOf: ["delivery_note:cancel", "sales.delivery_notes.cancel"]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/sales/delivery-notes/${UUID_SEG}/pdf$`),
    access: {
      kind: "permissions",
      anyOf: [
        "sales:read",
        "sales.delivery_notes.read",
        "delivery_note:create",
        "sales.delivery_notes.write",
        "delivery_note:validate",
        "sales.delivery_notes.validate"
      ]
    },
    target: "commercial"
  },

  // ==========================================================================
  // Commercial Service — Sales Flow Lot 3 (Invoices)
  // ==========================================================================
  {
    method: "GET",
    pattern: /^\/api\/sales\/invoices$/,
    access: {
      kind: "permissions",
      anyOf: [
        "sales:read",
        "sales.delivery_notes.read",
        "sales.delivery_notes.write",
        "delivery_note:create",
        "sales.invoices.read",
        "invoice:create",
        "sales.invoices.write",
        "invoice:validate",
        "sales.invoices.validate"
      ]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/sales\/invoices$/,
    access: { kind: "permissions", anyOf: ["invoice:create", "sales.invoices.write"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/invoices/from-quote/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["invoice:create", "sales.invoices.write"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/invoices/from-order/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["invoice:create", "sales.invoices.write"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/orders/${UUID_SEG}/create-invoice$`),
    access: { kind: "permissions", anyOf: ["invoice:create", "sales.invoices.write"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/sales\/invoices\/from-delivery-notes$/,
    access: { kind: "permissions", anyOf: ["invoice:create", "sales.invoices.write"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/sales/invoices/${UUID_SEG}$`),
    access: {
      kind: "permissions",
      anyOf: [
        "sales:read",
        "sales.delivery_notes.read",
        "sales.delivery_notes.write",
        "delivery_note:create",
        "sales.invoices.read",
        "invoice:create",
        "sales.invoices.write",
        "invoice:validate",
        "sales.invoices.validate"
      ]
    },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/sales/invoices/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["invoice:create", "sales.invoices.write"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/invoices/${UUID_SEG}/duplicate$`),
    access: { kind: "permissions", anyOf: ["invoice:create", "sales.invoices.write"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/invoices/${UUID_SEG}/submit$`),
    access: { kind: "permissions", anyOf: ["invoice:create", "sales.invoices.write"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/invoices/${UUID_SEG}/validate$`),
    access: { kind: "permissions", anyOf: ["invoice:validate", "sales.invoices.validate"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/invoices/${UUID_SEG}/cancel-validation$`),
    access: {
      kind: "permissions",
      anyOf: ["invoice:cancel_validation", "invoice:validate", "sales.invoices.validate"]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/sales/invoices/${UUID_SEG}/pdf$`),
    access: {
      kind: "permissions",
      anyOf: [
        "sales:read",
        "sales.delivery_notes.read",
        "sales.delivery_notes.write",
        "delivery_note:create",
        "sales.invoices.read",
        "invoice:create",
        "sales.invoices.write",
        "invoice:validate",
        "sales.invoices.validate"
      ]
    },
    target: "commercial"
  },

  // ==========================================================================
  // Commercial Service — Sales Flow Lot 4 (Credit Notes)
  // ==========================================================================
  {
    method: "GET",
    pattern: /^\/api\/sales\/credit-notes$/,
    access: {
      kind: "permissions",
      anyOf: [
        "sales:read",
        "sales.credit_notes.read",
        "credit_note:create",
        "sales.credit_notes.write",
        "credit_note:validate",
        "sales.credit_notes.validate"
      ]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/sales\/credit-notes$/,
    access: {
      kind: "permissions",
      anyOf: ["credit_note:create", "sales.credit_notes.write"]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/credit-notes/from-invoice/${UUID_SEG}$`),
    access: {
      kind: "permissions",
      anyOf: ["credit_note:create", "sales.credit_notes.write"]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/sales/credit-notes/${UUID_SEG}$`),
    access: {
      kind: "permissions",
      anyOf: [
        "sales:read",
        "sales.credit_notes.read",
        "credit_note:create",
        "sales.credit_notes.write",
        "credit_note:validate",
        "sales.credit_notes.validate"
      ]
    },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/sales/credit-notes/${UUID_SEG}$`),
    access: {
      kind: "permissions",
      anyOf: ["credit_note:create", "sales.credit_notes.write"]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/credit-notes/${UUID_SEG}/submit$`),
    access: {
      kind: "permissions",
      anyOf: ["credit_note:create", "sales.credit_notes.write"]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/credit-notes/${UUID_SEG}/validate$`),
    access: {
      kind: "permissions",
      anyOf: ["credit_note:validate", "sales.credit_notes.validate"]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/sales/credit-notes/${UUID_SEG}/reopen-sources$`),
    access: {
      kind: "permissions",
      anyOf: ["credit_note:reopen_sources"]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/sales/credit-notes/${UUID_SEG}/pdf$`),
    access: {
      kind: "permissions",
      anyOf: [
        "sales:read",
        "sales.credit_notes.read",
        "credit_note:create",
        "sales.credit_notes.write",
        "credit_note:validate",
        "sales.credit_notes.validate"
      ]
    },
    target: "commercial"
  },

  // ==========================================================================
  // Commercial Service — Treasury & Payments Lot 1 (04-payments-collections)
  // ==========================================================================
  {
    method: "GET",
    pattern: /^\/api\/treasury\/accounts$/,
    access: {
      kind: "permissions",
      anyOf: ["treasury:read", "treasury:accounts_manage", "payment:create", "remittance:manage", "payment:clear_bounce"]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/treasury\/accounts$/,
    access: { kind: "permissions", anyOf: ["treasury:accounts_manage"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/treasury/accounts/${UUID_SEG}$`),
    access: {
      kind: "permissions",
      anyOf: ["treasury:read", "treasury:accounts_manage", "payment:create"]
    },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/treasury/accounts/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["treasury:accounts_manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/treasury/accounts/${UUID_SEG}/status$`),
    access: { kind: "permissions", anyOf: ["treasury:accounts_manage"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/treasury/accounts/${UUID_SEG}/movements$`),
    access: {
      kind: "permissions",
      anyOf: ["treasury:read", "treasury:accounts_manage"]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: /^\/api\/payments$/,
    access: {
      kind: "permissions",
      anyOf: ["treasury:read", "payment:create", "payment:allocate", "payment:cancel", "payment:clear_bounce", "remittance:manage"]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/payments$/,
    access: { kind: "permissions", anyOf: ["payment:create"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/payments/customers/${UUID_SEG}/unpaid-invoices$`),
    access: {
      kind: "permissions",
      anyOf: ["treasury:read", "payment:create", "payment:allocate"]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/payments/${UUID_SEG}$`),
    access: {
      kind: "permissions",
      anyOf: ["treasury:read", "payment:create", "payment:allocate", "payment:cancel", "payment:clear_bounce", "remittance:manage", "withholding_tax:cancel"]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/payments/${UUID_SEG}/allocations$`),
    access: { kind: "permissions", anyOf: ["payment:allocate"] },
    target: "commercial"
  },
  {
    method: "DELETE",
    pattern: new RegExp(`^/api/payments/${UUID_SEG}/allocations/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["payment:allocate"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/payments/${UUID_SEG}/withholding-certificate$`),
    access: { kind: "permissions", anyOf: ["payment:create"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/payments/${UUID_SEG}/cancel$`),
    access: { kind: "permissions", anyOf: ["payment:cancel"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/payments/${UUID_SEG}/receipt-pdf$`),
    access: {
      kind: "permissions",
      anyOf: ["treasury:read", "payment:create", "payment:allocate"]
    },
    target: "commercial"
  },
  // Commercial Service — Treasury & Payments Lot 2 (Portfolio, Remittances, Clear/Bounce, Regularizations, RS Cancel)
  {
    method: "POST",
    pattern: new RegExp(`^/api/payments/${UUID_SEG}/withholding-tax/cancel$`),
    access: { kind: "permissions", anyOf: ["withholding_tax:cancel"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/payments/${UUID_SEG}/regularizations$`),
    access: { kind: "permissions", anyOf: ["payment:allocate"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/payments/${UUID_SEG}/clear$`),
    access: { kind: "permissions", anyOf: ["payment:clear_bounce"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/payments/${UUID_SEG}/bounce$`),
    access: { kind: "permissions", anyOf: ["payment:clear_bounce"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: /^\/api\/treasury\/remittances\/portfolio$/,
    access: {
      kind: "permissions",
      anyOf: ["treasury:read", "remittance:manage", "payment:clear_bounce", "payment:create"]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: /^\/api\/treasury\/remittances$/,
    access: {
      kind: "permissions",
      anyOf: ["treasury:read", "remittance:manage", "payment:clear_bounce"]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/treasury\/remittances$/,
    access: { kind: "permissions", anyOf: ["remittance:manage"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/treasury/remittances/${UUID_SEG}$`),
    access: {
      kind: "permissions",
      anyOf: ["treasury:read", "remittance:manage", "payment:clear_bounce"]
    },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/treasury/remittances/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["remittance:manage"] },
    target: "commercial"
  },
  {
    method: "DELETE",
    pattern: new RegExp(`^/api/treasury/remittances/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["remittance:manage"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/treasury/remittances/${UUID_SEG}/submit$`),
    access: { kind: "permissions", anyOf: ["remittance:manage"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/treasury/remittances/${UUID_SEG}/revert-to-draft$`),
    access: { kind: "permissions", anyOf: ["remittance:manage"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/treasury/remittances/${UUID_SEG}/clear-batch$`),
    access: { kind: "permissions", anyOf: ["payment:clear_bounce"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/treasury/remittances/${UUID_SEG}/pdf$`),
    access: {
      kind: "permissions",
      anyOf: ["treasury:read", "remittance:manage", "payment:clear_bounce"]
    },
    target: "commercial"
  },

  // ==========================================================================
  // Commercial Service — Phase 2 Lot 1A (Suppliers, Warehouses, Stock Ledger)
  // ==========================================================================
  {
    method: "GET",
    pattern: /^\/api\/referentials\/suppliers$/,
    access: {
      kind: "permissions",
      anyOf: ["referentials:read", "suppliers:manage", "purchasing:read"]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/referentials\/suppliers$/,
    access: { kind: "permissions", anyOf: ["suppliers:manage"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/referentials/suppliers/${UUID_SEG}$`),
    access: {
      kind: "permissions",
      anyOf: ["referentials:read", "suppliers:manage", "purchasing:read"]
    },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/suppliers/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["suppliers:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/referentials/suppliers/${UUID_SEG}/status$`),
    access: { kind: "permissions", anyOf: ["suppliers:manage"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: /^\/api\/inventory\/warehouses$/,
    access: {
      kind: "permissions",
      anyOf: ["inventory:read", "warehouse:manage", "sales:read", "purchasing:read", "stock:adjust"]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/inventory\/warehouses$/,
    access: { kind: "permissions", anyOf: ["warehouse:manage"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/inventory\/warehouses/${UUID_SEG}$`),
    access: {
      kind: "permissions",
      anyOf: ["inventory:read", "warehouse:manage"]
    },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/inventory\/warehouses/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["warehouse:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/inventory\/warehouses/${UUID_SEG}/status$`),
    access: { kind: "permissions", anyOf: ["warehouse:manage"] },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/inventory\/warehouses/${UUID_SEG}/set-default$`),
    access: { kind: "permissions", anyOf: ["warehouse:manage"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: /^\/api\/inventory\/stock$/,
    access: {
      kind: "permissions",
      anyOf: ["inventory:read", "sales:read", "purchasing:read", "stock:adjust"]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: /^\/api\/inventory\/movements$/,
    access: { kind: "permissions", anyOf: ["inventory:read", "stock:adjust"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/inventory\/movements\/manual$/,
    access: { kind: "permissions", anyOf: ["stock:adjust"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/inventory/movements/${UUID_SEG}/reverse$`),
    access: { kind: "permissions", anyOf: ["stock:adjust"] },
    target: "commercial"
  },

  // ==========================================================================
  // Commercial Service — Phase 2 Lot 1B (Transfers, Inventories, Closings)
  // ==========================================================================
  {
    method: "GET",
    pattern: /^\/api\/inventory\/transfers$/,
    access: {
      kind: "permissions",
      anyOf: ["inventory:read", "stock_transfer:create", "stock_transfer:validate"]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/inventory\/transfers$/,
    access: { kind: "permissions", anyOf: ["stock_transfer:create"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/inventory/transfers/${UUID_SEG}$`),
    access: {
      kind: "permissions",
      anyOf: ["inventory:read", "stock_transfer:create", "stock_transfer:validate"]
    },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/inventory/transfers/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["stock_transfer:create"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/inventory/transfers/${UUID_SEG}/validate$`),
    access: { kind: "permissions", anyOf: ["stock_transfer:validate"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/inventory/transfers/${UUID_SEG}/cancel$`),
    access: { kind: "permissions", anyOf: ["stock_transfer:create"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: /^\/api\/inventory\/inventories$/,
    access: {
      kind: "permissions",
      anyOf: ["inventory:read", "stock_inventory:create", "stock_inventory:validate"]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/inventory\/inventories$/,
    access: { kind: "permissions", anyOf: ["stock_inventory:create"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/inventory/inventories/${UUID_SEG}$`),
    access: {
      kind: "permissions",
      anyOf: ["inventory:read", "stock_inventory:create", "stock_inventory:validate"]
    },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/inventory/inventories/${UUID_SEG}/counts$`),
    access: { kind: "permissions", anyOf: ["stock_inventory:create"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/inventory/inventories/${UUID_SEG}/validate$`),
    access: { kind: "permissions", anyOf: ["stock_inventory:validate"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/inventory/inventories/${UUID_SEG}/cancel$`),
    access: { kind: "permissions", anyOf: ["stock_inventory:create"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: /^\/api\/inventory\/closings$/,
    access: { kind: "permissions", anyOf: ["inventory:read", "stock:close_period"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: /^\/api\/inventory\/closings\/\d{4}$/,
    access: { kind: "permissions", anyOf: ["inventory:read", "stock:close_period"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/inventory\/closings$/,
    access: { kind: "permissions", anyOf: ["stock:close_period"] },
    target: "commercial"
  },

  // ==========================================================================
  // Commercial Service — Phase 2 Lot 1C (Purchasing: BC, BR, Invoices, Credit Notes)
  // ==========================================================================
  // Purchase Orders (BC Fournisseur)
  {
    method: "GET",
    pattern: /^\/api\/purchasing\/orders$/,
    access: {
      kind: "permissions",
      anyOf: ["purchasing:read", "purchase_order:create", "purchase_order:validate"]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/purchasing\/orders$/,
    access: { kind: "permissions", anyOf: ["purchase_order:create"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/purchasing/orders/${UUID_SEG}$`),
    access: {
      kind: "permissions",
      anyOf: ["purchasing:read", "purchase_order:create", "purchase_order:validate"]
    },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/purchasing/orders/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["purchase_order:create"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/purchasing/orders/${UUID_SEG}/validate$`),
    access: { kind: "permissions", anyOf: ["purchase_order:validate"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/purchasing/orders/${UUID_SEG}/close$`),
    access: { kind: "permissions", anyOf: ["purchase_order:create"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/purchasing/orders/${UUID_SEG}/cancel$`),
    access: { kind: "permissions", anyOf: ["purchase_order:create"] },
    target: "commercial"
  },

  // Goods Receipts (Bon de Réception — BR)
  {
    method: "GET",
    pattern: /^\/api\/purchasing\/receipts$/,
    access: {
      kind: "permissions",
      anyOf: ["purchasing:read", "goods_receipt:create", "goods_receipt:validate"]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/purchasing\/receipts$/,
    access: { kind: "permissions", anyOf: ["goods_receipt:create"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/purchasing/receipts/${UUID_SEG}$`),
    access: {
      kind: "permissions",
      anyOf: ["purchasing:read", "goods_receipt:create", "goods_receipt:validate"]
    },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/purchasing/receipts/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["goods_receipt:create"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/purchasing/receipts/${UUID_SEG}/validate$`),
    access: { kind: "permissions", anyOf: ["goods_receipt:validate"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/purchasing/receipts/${UUID_SEG}/cancel$`),
    access: { kind: "permissions", anyOf: ["goods_receipt:create"] },
    target: "commercial"
  },

  // Supplier Invoices (Facture Fournisseur)
  {
    method: "GET",
    pattern: /^\/api\/purchasing\/invoices$/,
    access: {
      kind: "permissions",
      anyOf: ["purchasing:read", "supplier_invoice:create", "supplier_invoice:validate"]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/purchasing\/invoices$/,
    access: { kind: "permissions", anyOf: ["supplier_invoice:create"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/purchasing/invoices/${UUID_SEG}$`),
    access: {
      kind: "permissions",
      anyOf: ["purchasing:read", "supplier_invoice:create", "supplier_invoice:validate"]
    },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/purchasing/invoices/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["supplier_invoice:create"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/purchasing/invoices/${UUID_SEG}/validate$`),
    access: { kind: "permissions", anyOf: ["supplier_invoice:validate"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/purchasing/invoices/${UUID_SEG}/cancel$`),
    access: { kind: "permissions", anyOf: ["supplier_invoice:create"] },
    target: "commercial"
  },

  // Supplier Credit Notes (Avoir Fournisseur)
  {
    method: "GET",
    pattern: /^\/api\/purchasing\/credit-notes$/,
    access: {
      kind: "permissions",
      anyOf: ["purchasing:read", "supplier_credit_note:create", "supplier_credit_note:validate"]
    },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: /^\/api\/purchasing\/credit-notes$/,
    access: { kind: "permissions", anyOf: ["supplier_credit_note:create"] },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/purchasing/credit-notes/${UUID_SEG}$`),
    access: {
      kind: "permissions",
      anyOf: ["purchasing:read", "supplier_credit_note:create", "supplier_credit_note:validate"]
    },
    target: "commercial"
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/purchasing/credit-notes/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["supplier_credit_note:create"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/purchasing/credit-notes/${UUID_SEG}/validate$`),
    access: { kind: "permissions", anyOf: ["supplier_credit_note:validate"] },
    target: "commercial"
  },
  {
    method: "POST",
    pattern: new RegExp(`^/api/purchasing/credit-notes/${UUID_SEG}/cancel$`),
    access: { kind: "permissions", anyOf: ["supplier_credit_note:create"] },
    target: "commercial"
  }
];

export function resolveRoute(method: string, rawUrl: string): ResolvedRoute | null {
  const path = rawUrl.split("?")[0] ?? rawUrl;
  const upperMethod = method.toUpperCase();
  for (const rule of ROUTE_RULES) {
    if (rule.method === upperMethod && rule.pattern.test(path)) {
      return { access: rule.access, target: rule.target };
    }
  }
  return null;
}

export function resolveRouteAccess(method: string, rawUrl: string): RouteAccess | null {
  return resolveRoute(method, rawUrl)?.access ?? null;
}
