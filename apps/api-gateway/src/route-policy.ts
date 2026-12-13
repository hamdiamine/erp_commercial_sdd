export type RouteAccess =
  | { kind: "public" }
  | { kind: "authenticated" }
  | { kind: "permissions"; anyOf: readonly string[] };

interface RouteRule {
  method: string;
  pattern: RegExp;
  access: RouteAccess;
}

const UUID_SEG = "[0-9a-fA-F-]{36}";

const ROUTE_RULES: readonly RouteRule[] = [
  // Public auth endpoints
  { method: "POST", pattern: /^\/api\/auth\/login$/, access: { kind: "public" } },
  { method: "POST", pattern: /^\/api\/auth\/refresh$/, access: { kind: "public" } },
  { method: "POST", pattern: /^\/api\/auth\/logout$/, access: { kind: "public" } },

  // Authenticated-only (no specific RBAC permission required)
  { method: "GET", pattern: /^\/api\/auth\/me$/, access: { kind: "authenticated" } },
  { method: "GET", pattern: /^\/api\/tenants\/current$/, access: { kind: "authenticated" } },
  { method: "GET", pattern: /^\/api\/fiscal-years$/, access: { kind: "authenticated" } },

  // Tenant & Fiscal Years
  {
    method: "PATCH",
    pattern: /^\/api\/tenants\/current$/,
    access: { kind: "permissions", anyOf: ["tenant:settings"] }
  },
  {
    method: "POST",
    pattern: /^\/api\/fiscal-years$/,
    access: { kind: "permissions", anyOf: ["fiscal_years:manage"] }
  },

  // Users
  {
    method: "GET",
    pattern: /^\/api\/users$/,
    access: { kind: "permissions", anyOf: ["users:manage"] }
  },
  {
    method: "POST",
    pattern: /^\/api\/users$/,
    access: { kind: "permissions", anyOf: ["users:manage"] }
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/users/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["users:manage"] }
  },
  {
    method: "PUT",
    pattern: new RegExp(`^/api/users/${UUID_SEG}/roles$`),
    access: { kind: "permissions", anyOf: ["users:manage"] }
  },

  // Permissions catalog
  {
    method: "GET",
    pattern: /^\/api\/permissions$/,
    access: { kind: "permissions", anyOf: ["roles:manage"] }
  },

  // Roles
  {
    method: "GET",
    pattern: /^\/api\/roles$/,
    access: { kind: "permissions", anyOf: ["roles:manage", "users:manage"] }
  },
  {
    method: "POST",
    pattern: /^\/api\/roles$/,
    access: { kind: "permissions", anyOf: ["roles:manage"] }
  },
  {
    method: "GET",
    pattern: new RegExp(`^/api/roles/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["roles:manage", "users:manage"] }
  },
  {
    method: "PATCH",
    pattern: new RegExp(`^/api/roles/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["roles:manage"] }
  },
  {
    method: "PUT",
    pattern: new RegExp(`^/api/roles/${UUID_SEG}/permissions$`),
    access: { kind: "permissions", anyOf: ["roles:manage"] }
  },
  {
    method: "DELETE",
    pattern: new RegExp(`^/api/roles/${UUID_SEG}$`),
    access: { kind: "permissions", anyOf: ["roles:manage"] }
  }
];

export function resolveRouteAccess(method: string, rawUrl: string): RouteAccess | null {
  const path = rawUrl.split("?")[0] ?? rawUrl;
  const upperMethod = method.toUpperCase();
  for (const rule of ROUTE_RULES) {
    if (rule.method === upperMethod && rule.pattern.test(path)) {
      return rule.access;
    }
  }
  return null;
}
