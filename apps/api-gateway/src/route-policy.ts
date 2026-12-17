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
    access: { kind: "permissions", anyOf: ["referentials:read", "parameters:manage"] },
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
      anyOf: ["referentials:read", "vocabularies:manage", "sectors:manage", "products:manage"]
    },
    target: "commercial"
  },
  {
    method: "GET",
    pattern: /^\/api\/referentials\/vocabularies$/,
    access: {
      kind: "permissions",
      anyOf: ["referentials:read", "vocabularies:manage", "sectors:manage", "products:manage"]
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
    access: { kind: "permissions", anyOf: ["referentials:read", "vocabularies:manage"] },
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
    access: { kind: "permissions", anyOf: ["referentials:read", "sectors:manage", "price_lists:manage"] },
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
    access: { kind: "permissions", anyOf: ["referentials:read", "taxes:manage", "products:manage", "price_lists:manage"] },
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
    access: { kind: "permissions", anyOf: ["referentials:read", "products:manage", "price_lists:manage"] },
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
    access: { kind: "permissions", anyOf: ["referentials:read", "payment_terms:manage"] },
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
    access: { kind: "permissions", anyOf: ["referentials:read", "reasons_dunning:manage"] },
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
