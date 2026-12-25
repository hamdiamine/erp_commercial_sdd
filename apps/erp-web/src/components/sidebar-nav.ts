import type * as React from "react";
import {
  ArrowLeftRight,
  BadgePercent,
  BellRing,
  Boxes,
  Building2,
  Calculator,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  Factory,
  FileMinus2,
  FileSpreadsheet,
  FileText,
  FolderTree,
  History,
  Home,
  Layers,
  ListChecks,
  Lock,
  MapPin,
  Package,
  PackageCheck,
  Percent,
  Receipt,
  Settings2,
  Shield,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Tags,
  Truck,
  UserCheck,
  Users,
  Wallet,
  Warehouse
} from "lucide-react";

export type NavIcon = React.ComponentType<{ className?: string }>;

export interface NavLeafItem {
  readonly kind: "item";
  readonly to: string;
  readonly matchPrefixes?: readonly string[];
  readonly labelKey: string;
  readonly icon: NavIcon;
  readonly permission?: string;
  readonly anyOf?: readonly string[];
  readonly badgeKey?:
    | "quotesPending"
    | "ordersAlerts"
    | "deliveryNotesPending"
    | "invoicesPending"
    | "creditNotesPending";
}

export interface NavGroupItem {
  readonly kind: "group";
  readonly id: string;
  readonly labelKey: string;
  readonly icon: NavIcon;
  readonly requiredPermission?: string;
  readonly children: readonly NavLeafItem[];
}

export type NavEntry = NavLeafItem | NavGroupItem;

export interface ActiveNavContext {
  readonly group: NavGroupItem | null;
  readonly item: NavLeafItem;
}

export const SIDEBAR_NAV_ENTRIES: readonly NavEntry[] = [
  {
    kind: "item",
    to: "/",
    labelKey: "nav.home",
    icon: Home
  },
  {
    kind: "group",
    id: "sales",
    labelKey: "nav.groups.sales",
    icon: ShoppingBag,
    requiredPermission: "menu:sales",
    children: [
      {
        kind: "item",
        to: "/clients",
        labelKey: "nav.client360",
        icon: UserCheck,
        anyOf: [
          "referentials:read",
          "customers:manage",
          "sales:read",
          "sales.invoices.read",
          "treasury:read"
        ]
      },
      {
        kind: "item",
        to: "/sales/quotes",
        labelKey: "nav.quotes",
        icon: FileText,
        anyOf: ["sales:read", "quote:create", "quote:validate"],
        badgeKey: "quotesPending"
      },
      {
        kind: "item",
        to: "/sales/orders",
        labelKey: "nav.orders",
        icon: ClipboardList,
        anyOf: [
          "sales:read",
          "sales.orders.read",
          "order:create",
          "sales.orders.write",
          "order:unblock_credit",
          "sales.orders.unblock",
          "order:close_cancel",
          "sales.orders.cancel.validate"
        ],
        badgeKey: "ordersAlerts"
      },
      {
        kind: "item",
        to: "/sales/delivery-notes",
        labelKey: "nav.deliveryNotes",
        icon: Truck,
        anyOf: [
          "sales:read",
          "sales.delivery_notes.read",
          "delivery_note:create",
          "sales.delivery_notes.write",
          "delivery_note:validate",
          "sales.delivery_notes.validate"
        ],
        badgeKey: "deliveryNotesPending"
      },
      {
        kind: "item",
        to: "/sales/invoices",
        labelKey: "nav.invoices",
        icon: FileSpreadsheet,
        anyOf: [
          "sales:read",
          "sales.invoices.read",
          "invoice:create",
          "sales.invoices.write",
          "invoice:validate",
          "sales.invoices.validate"
        ],
        badgeKey: "invoicesPending"
      },
      {
        kind: "item",
        to: "/sales/credit-notes",
        labelKey: "nav.creditNotes",
        icon: FileMinus2,
        anyOf: [
          "sales:read",
          "sales.credit_notes.read",
          "credit_note:create",
          "sales.credit_notes.write",
          "credit_note:validate",
          "sales.credit_notes.validate"
        ],
        badgeKey: "creditNotesPending"
      }
    ]
  },
  {
    kind: "group",
    id: "purchasing",
    labelKey: "nav.groups.purchasing",
    icon: ShoppingCart,
    requiredPermission: "menu:purchasing",
    children: [
      {
        kind: "item",
        to: "/purchases/orders",
        matchPrefixes: ["/purchasing/orders"],
        labelKey: "nav.purchaseOrders",
        icon: ClipboardList,
        anyOf: ["purchasing:read", "purchase_order:create", "purchase_order:validate"]
      },
      {
        kind: "item",
        to: "/purchases/receipts",
        matchPrefixes: ["/purchasing/receipts"],
        labelKey: "nav.goodsReceipts",
        icon: PackageCheck,
        anyOf: ["purchasing:read", "goods_receipt:create", "goods_receipt:validate"]
      },
      {
        kind: "item",
        to: "/purchases/invoices",
        matchPrefixes: ["/purchasing/invoices"],
        labelKey: "nav.supplierInvoices",
        icon: Receipt,
        anyOf: ["purchasing:read", "supplier_invoice:create", "supplier_invoice:validate"]
      },
      {
        kind: "item",
        to: "/purchases/credit-notes",
        matchPrefixes: ["/purchasing/credit-notes"],
        labelKey: "nav.supplierCreditNotes",
        icon: FileMinus2,
        anyOf: [
          "purchasing:read",
          "supplier_credit_note:create",
          "supplier_credit_note:validate"
        ]
      }
    ]
  },
  {
    kind: "group",
    id: "inventory",
    labelKey: "nav.groups.inventory",
    icon: Boxes,
    requiredPermission: "menu:inventory",
    children: [
      {
        kind: "item",
        to: "/stock/levels",
        matchPrefixes: ["/inventory/stock"],
        labelKey: "nav.stockLevels",
        icon: Boxes,
        anyOf: ["inventory:read", "stock:adjust", "sales:read", "purchasing:read"]
      },
      {
        kind: "item",
        to: "/stock/movements",
        matchPrefixes: ["/inventory/movements"],
        labelKey: "nav.stockMovements",
        icon: History,
        anyOf: ["inventory:read", "stock:adjust"]
      },
      {
        kind: "item",
        to: "/stock/transfers",
        matchPrefixes: ["/inventory/transfers"],
        labelKey: "nav.stockTransfers",
        icon: ArrowLeftRight,
        anyOf: ["inventory:read", "stock_transfer:create", "stock_transfer:validate"]
      },
      {
        kind: "item",
        to: "/stock/inventories",
        matchPrefixes: ["/inventory/inventories"],
        labelKey: "nav.stockInventories",
        icon: ClipboardCheck,
        anyOf: ["inventory:read", "stock_inventory:create", "stock_inventory:validate"]
      },
      {
        kind: "item",
        to: "/stock/closings",
        matchPrefixes: ["/inventory/closings"],
        labelKey: "nav.stockClosings",
        icon: Lock,
        anyOf: ["inventory:read", "stock:close_period"]
      }
    ]
  },
  {
    kind: "group",
    id: "treasury",
    labelKey: "nav.groups.treasury",
    icon: Wallet,
    requiredPermission: "menu:treasury",
    children: [
      {
        kind: "item",
        to: "/treasury/payments",
        labelKey: "nav.payments",
        icon: CreditCard,
        anyOf: ["treasury:read", "payment:create", "payment:allocate", "payment:cancel"]
      },
      {
        kind: "item",
        to: "/treasury/portfolio",
        labelKey: "nav.portfolio",
        icon: Wallet,
        anyOf: ["treasury:read", "remittance:manage", "payment:clear_bounce", "payment:create"]
      },
      {
        kind: "item",
        to: "/treasury/remittances",
        labelKey: "nav.remittances",
        icon: FileSpreadsheet,
        anyOf: ["treasury:read", "remittance:manage", "payment:clear_bounce"]
      },
      {
        kind: "item",
        to: "/treasury/accounts",
        labelKey: "nav.treasuryAccounts",
        icon: Building2,
        anyOf: ["treasury:read", "treasury:accounts_manage"]
      }
    ]
  },
  {
    kind: "group",
    id: "security",
    labelKey: "nav.groups.security",
    icon: Shield,
    children: [
      {
        kind: "item",
        to: "/settings/company",
        labelKey: "nav.companySettings",
        icon: Building2,
        anyOf: ["tenant:settings", "fiscal_years:manage"]
      },
      {
        kind: "item",
        to: "/settings/users",
        labelKey: "nav.users",
        icon: Users,
        permission: "users:manage"
      },
      {
        kind: "item",
        to: "/settings/roles",
        labelKey: "nav.roles",
        icon: ShieldCheck,
        permission: "roles:manage"
      }
    ]
  },
  {
    kind: "group",
    id: "settings",
    labelKey: "nav.groups.settings",
    icon: Settings2,
    children: [
      {
        kind: "item",
        to: "/referentials/parameters",
        labelKey: "nav.generalParameters",
        icon: SlidersHorizontal,
        anyOf: ["referentials:read", "parameters:manage"]
      },
      {
        kind: "item",
        to: "/referentials/vocabularies",
        labelKey: "nav.vocabularies",
        icon: FolderTree,
        anyOf: ["referentials:read", "vocabularies:manage"]
      },
      {
        kind: "item",
        to: "/referentials/sectors",
        labelKey: "nav.sectors",
        icon: MapPin,
        anyOf: ["referentials:read", "sectors:manage"]
      },
      {
        kind: "item",
        to: "/referentials/vat",
        labelKey: "nav.vat",
        icon: Percent,
        anyOf: ["referentials:read", "taxes:manage"]
      },
      {
        kind: "item",
        to: "/referentials/catalog",
        labelKey: "nav.catalog",
        icon: Package,
        anyOf: ["referentials:read", "products:manage"]
      },
      {
        kind: "item",
        to: "/referentials/characteristic-profiles",
        labelKey: "nav.characteristicProfiles",
        icon: ListChecks,
        anyOf: [
          "referentials:read",
          "products:manage",
          "referentials.characteristic_profiles.read",
          "referentials.characteristic_profiles.write"
        ]
      },
      {
        kind: "item",
        to: "/referentials/pricing",
        labelKey: "nav.pricing",
        icon: Tags,
        anyOf: ["referentials:read", "price_lists:manage"]
      },
      {
        kind: "item",
        to: "/referentials/payment-terms",
        labelKey: "nav.paymentTerms",
        icon: CreditCard,
        anyOf: ["referentials:read", "payment_terms:manage"]
      },
      {
        kind: "item",
        to: "/referentials/reasons-dunning",
        labelKey: "nav.reasonsDunning",
        icon: BellRing,
        anyOf: ["referentials:read", "reasons_dunning:manage"]
      },
      {
        kind: "item",
        to: "/referentials/customer-categories",
        labelKey: "nav.customerCategories",
        icon: Layers,
        anyOf: ["referentials:read", "customers:manage"]
      },
      {
        kind: "item",
        to: "/referentials/clients",
        labelKey: "nav.customers",
        icon: Users,
        anyOf: ["referentials:read", "customers:manage"]
      },
      {
        kind: "item",
        to: "/referentials/suppliers",
        labelKey: "nav.suppliers",
        icon: Factory,
        anyOf: ["referentials:read", "suppliers:manage", "purchasing:read"]
      },
      {
        kind: "item",
        to: "/referentials/warehouses",
        matchPrefixes: ["/inventory/warehouses"],
        labelKey: "nav.warehouses",
        icon: Warehouse,
        anyOf: ["inventory:read", "warehouse:manage", "stock:adjust"]
      },
      {
        kind: "item",
        to: "/referentials/price-lists",
        labelKey: "nav.priceLists",
        icon: BadgePercent,
        anyOf: ["referentials:read", "price_lists:manage"]
      },
      {
        kind: "item",
        to: "/referentials/penalty-formulas",
        labelKey: "nav.penaltyFormulas",
        icon: Calculator,
        anyOf: ["referentials:read", "penalty_formulas:manage"]
      }
    ]
  }
];

function matchesPathPrefix(prefix: string, pathname: string): boolean {
  if (prefix === "/") {
    return pathname === "/";
  }
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isNavItemActive(
  to: string,
  pathname: string,
  matchPrefixes?: readonly string[]
): boolean {
  if (matchesPathPrefix(to, pathname)) {
    return true;
  }
  if (matchPrefixes && matchPrefixes.length > 0) {
    return matchPrefixes.some((prefix) => matchesPathPrefix(prefix, pathname));
  }
  return false;
}

export function isNavItemAuthorized(
  item: Pick<NavLeafItem, "permission" | "anyOf">,
  permissions: ReadonlySet<string>
): boolean {
  if (item.permission) {
    return permissions.has(item.permission);
  }
  if (item.anyOf && item.anyOf.length > 0) {
    return item.anyOf.some((code) => permissions.has(code));
  }
  return true;
}

export function filterNavEntriesByPermissions(
  entries: readonly NavEntry[],
  permissions: ReadonlySet<string>
): NavEntry[] {
  const result: NavEntry[] = [];

  for (const entry of entries) {
    if (entry.kind === "item") {
      if (isNavItemAuthorized(entry, permissions)) {
        result.push(entry);
      }
      continue;
    }

    if (entry.requiredPermission && !permissions.has(entry.requiredPermission)) {
      continue;
    }

    const visibleChildren = entry.children.filter((child) =>
      isNavItemAuthorized(child, permissions)
    );
    if (visibleChildren.length > 0) {
      result.push({
        ...entry,
        children: visibleChildren
      });
    }
  }

  return result;
}

export function findActiveNavContext(
  entries: readonly NavEntry[],
  pathname: string
): ActiveNavContext | null {
  for (const entry of entries) {
    if (entry.kind === "item") {
      if (isNavItemActive(entry.to, pathname, entry.matchPrefixes)) {
        return { group: null, item: entry };
      }
      continue;
    }

    const activeChild = entry.children.find((child) =>
      isNavItemActive(child.to, pathname, child.matchPrefixes)
    );
    if (activeChild) {
      return { group: entry, item: activeChild };
    }
  }

  return null;
}
