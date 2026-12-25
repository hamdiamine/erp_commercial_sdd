import type * as React from "react";
import {
  ArrowLeftRight,
  Building2,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  Factory,
  FileMinus2,
  FileSpreadsheet,
  FileText,
  Landmark,
  PackageCheck,
  Receipt,
  ShoppingCart,
  Truck,
  Users
} from "lucide-react";

export type DocumentLinkType =
  | "QUOTE"
  | "ORDER"
  | "DELIVERY_NOTE"
  | "INVOICE"
  | "CREDIT_NOTE"
  | "PAYMENT"
  | "REMITTANCE"
  | "CLIENT"
  | "SUPPLIER"
  | "PURCHASE_ORDER"
  | "GOODS_RECEIPT"
  | "SUPPLIER_INVOICE"
  | "SUPPLIER_CREDIT_NOTE"
  | "STOCK_TRANSFER"
  | "STOCK_INVENTORY"
  | "BANK_ACCOUNT";

export interface DocumentLinkExtra {
  modePaiement?: string;
  numeroPiece?: string | null;
  montantRsTnd?: string | null;
  typeRemise?: string;
  estRepresentation?: boolean;
  codeTiers?: string;
}

export interface DocumentLinkItem {
  docType: DocumentLinkType;
  id: string;
  numero: string;
  date?: string | null;
  statut?: string | null;
  montantTnd?: string | null;
  relationStatut?: string | null;
  extra?: DocumentLinkExtra;
}

export interface LinkedDocumentsGroup {
  amont: DocumentLinkItem[];
  aval: DocumentLinkItem[];
  tresorerie: DocumentLinkItem[];
  tiers: DocumentLinkItem[];
}

export interface InvoiceLinkedPaymentItem {
  allocationId: string;
  reglementId: string;
  numeroReglement: string;
  dateReglement: string;
  modePaiement: string;
  numeroPiece: string | null;
  statutReglement: string;
  statutLettrage: "ACTIF" | "ANNULE";
  montantImputeTnd: string;
  montantRsTnd: string;
  motifAnnulation: string | null;
}

export type DocumentLinkIcon = React.ComponentType<{ className?: string }>;

export interface DocumentLinkConfig {
  readonly docType: DocumentLinkType;
  readonly labelKey: string;
  readonly icon: DocumentLinkIcon;
  readonly readPermissionsAnyOf: readonly string[];
  readonly buildUrl: (id: string) => string;
}

export const DOCUMENT_LINK_REGISTRY: Record<DocumentLinkType, DocumentLinkConfig> = {
  QUOTE: {
    docType: "QUOTE",
    labelKey: "common:linkedDocuments.types.QUOTE",
    icon: FileText,
    readPermissionsAnyOf: ["sales:read", "quote:create", "quote:validate"],
    buildUrl: (id) => `/sales/quotes/${encodeURIComponent(id)}`
  },
  ORDER: {
    docType: "ORDER",
    labelKey: "common:linkedDocuments.types.ORDER",
    icon: ClipboardList,
    readPermissionsAnyOf: [
      "sales:read",
      "sales.orders.read",
      "order:create",
      "sales.orders.write",
      "order:unblock_credit",
      "sales.orders.unblock",
      "order:close_cancel",
      "sales.orders.cancel.validate"
    ],
    buildUrl: (id) => `/sales/orders/${encodeURIComponent(id)}`
  },
  DELIVERY_NOTE: {
    docType: "DELIVERY_NOTE",
    labelKey: "common:linkedDocuments.types.DELIVERY_NOTE",
    icon: Truck,
    readPermissionsAnyOf: [
      "sales:read",
      "sales.delivery_notes.read",
      "delivery_note:create",
      "sales.delivery_notes.write",
      "delivery_note:validate",
      "sales.delivery_notes.validate"
    ],
    buildUrl: (id) => `/sales/delivery-notes/${encodeURIComponent(id)}`
  },
  INVOICE: {
    docType: "INVOICE",
    labelKey: "common:linkedDocuments.types.INVOICE",
    icon: FileSpreadsheet,
    readPermissionsAnyOf: [
      "sales:read",
      "sales.invoices.read",
      "invoice:create",
      "sales.invoices.write",
      "invoice:validate",
      "sales.invoices.validate"
    ],
    buildUrl: (id) => `/sales/invoices/${encodeURIComponent(id)}`
  },
  CREDIT_NOTE: {
    docType: "CREDIT_NOTE",
    labelKey: "common:linkedDocuments.types.CREDIT_NOTE",
    icon: FileMinus2,
    readPermissionsAnyOf: [
      "sales:read",
      "sales.credit_notes.read",
      "credit_note:create",
      "sales.credit_notes.write",
      "credit_note:validate",
      "sales.credit_notes.validate"
    ],
    buildUrl: (id) => `/sales/credit-notes/${encodeURIComponent(id)}`
  },
  PAYMENT: {
    docType: "PAYMENT",
    labelKey: "common:linkedDocuments.types.PAYMENT",
    icon: CreditCard,
    readPermissionsAnyOf: [
      "treasury:read",
      "payment:create",
      "payment:allocate",
      "payment:cancel",
      "payment:clear_bounce",
      "remittance:manage",
      "withholding_tax:cancel"
    ],
    buildUrl: (id) => `/treasury/payments/${encodeURIComponent(id)}`
  },
  REMITTANCE: {
    docType: "REMITTANCE",
    labelKey: "common:linkedDocuments.types.REMITTANCE",
    icon: Landmark,
    readPermissionsAnyOf: ["treasury:read", "remittance:manage", "payment:clear_bounce"],
    buildUrl: (id) => `/treasury/remittances/${encodeURIComponent(id)}`
  },
  CLIENT: {
    docType: "CLIENT",
    labelKey: "common:linkedDocuments.types.CLIENT",
    icon: Users,
    readPermissionsAnyOf: ["referentials:read", "customers:manage"],
    buildUrl: (id) => `/clients/${encodeURIComponent(id)}`
  },
  SUPPLIER: {
    docType: "SUPPLIER",
    labelKey: "common:linkedDocuments.types.SUPPLIER",
    icon: Factory,
    readPermissionsAnyOf: ["referentials:read", "suppliers:manage", "purchasing:read"],
    buildUrl: (id) => `/referentials/suppliers/${encodeURIComponent(id)}/edit`
  },
  PURCHASE_ORDER: {
    docType: "PURCHASE_ORDER",
    labelKey: "common:linkedDocuments.types.PURCHASE_ORDER",
    icon: ShoppingCart,
    readPermissionsAnyOf: [
      "purchasing:read",
      "purchase_order:create",
      "purchase_order:validate"
    ],
    buildUrl: (id) => `/purchases/orders/${encodeURIComponent(id)}`
  },
  GOODS_RECEIPT: {
    docType: "GOODS_RECEIPT",
    labelKey: "common:linkedDocuments.types.GOODS_RECEIPT",
    icon: PackageCheck,
    readPermissionsAnyOf: [
      "purchasing:read",
      "goods_receipt:create",
      "goods_receipt:validate"
    ],
    buildUrl: (id) => `/purchases/receipts/${encodeURIComponent(id)}`
  },
  SUPPLIER_INVOICE: {
    docType: "SUPPLIER_INVOICE",
    labelKey: "common:linkedDocuments.types.SUPPLIER_INVOICE",
    icon: Receipt,
    readPermissionsAnyOf: [
      "purchasing:read",
      "supplier_invoice:create",
      "supplier_invoice:validate"
    ],
    buildUrl: (id) => `/purchases/invoices/${encodeURIComponent(id)}`
  },
  SUPPLIER_CREDIT_NOTE: {
    docType: "SUPPLIER_CREDIT_NOTE",
    labelKey: "common:linkedDocuments.types.SUPPLIER_CREDIT_NOTE",
    icon: FileMinus2,
    readPermissionsAnyOf: [
      "purchasing:read",
      "supplier_credit_note:create",
      "supplier_credit_note:validate"
    ],
    buildUrl: (id) => `/purchases/credit-notes/${encodeURIComponent(id)}`
  },
  STOCK_TRANSFER: {
    docType: "STOCK_TRANSFER",
    labelKey: "common:linkedDocuments.types.STOCK_TRANSFER",
    icon: ArrowLeftRight,
    readPermissionsAnyOf: ["inventory:read", "stock_transfer:create", "stock_transfer:validate"],
    buildUrl: (id) => `/stock/transfers/${encodeURIComponent(id)}`
  },
  STOCK_INVENTORY: {
    docType: "STOCK_INVENTORY",
    labelKey: "common:linkedDocuments.types.STOCK_INVENTORY",
    icon: ClipboardCheck,
    readPermissionsAnyOf: ["inventory:read", "stock_inventory:create", "stock_inventory:validate"],
    buildUrl: (id) => `/stock/inventories/${encodeURIComponent(id)}`
  },
  BANK_ACCOUNT: {
    docType: "BANK_ACCOUNT",
    labelKey: "common:linkedDocuments.types.BANK_ACCOUNT",
    icon: Building2,
    readPermissionsAnyOf: ["treasury:read", "treasury:accounts_manage"],
    buildUrl: (id) => `/treasury/accounts?selectedId=${encodeURIComponent(id)}`
  }
};

export function getDocumentLinkUrl(docType: DocumentLinkType, id: string): string {
  return DOCUMENT_LINK_REGISTRY[docType].buildUrl(id);
}

export function canAccessDocumentLink(
  docType: DocumentLinkType,
  hasAnyPermission: (codes: readonly string[]) => boolean
): boolean {
  const required = DOCUMENT_LINK_REGISTRY[docType].readPermissionsAnyOf;
  return hasAnyPermission(required);
}

export type DocumentBadgeVariant =
  | "default"
  | "secondary"
  | "outline"
  | "success"
  | "warning"
  | "danger"
  | "info";

export function getDocumentStatusBadgeVariant(
  statut: string | null | undefined
): DocumentBadgeVariant {
  switch (statut) {
    case "VALIDEE":
    case "VALIDE":
    case "ENCAISSE":
    case "CLOTURE":
    case "FACTURE":
    case "LIVREE":
    case "RECUE":
    case "REGLEE":
    case "SOLDEE":
    case "CONVERTI":
    case "ACTIF":
      return "success";
    case "REGULARISE":
    case "REMIS_EN_BANQUE":
    case "REMIS":
    case "CONVERTI_PARTIELLEMENT":
    case "LIVREE_PARTIELLEMENT":
    case "RECUE_PARTIELLEMENT":
    case "FACTURE_PARTIELLEMENT":
    case "PARTIELLEMENT_REGLEE":
    case "EN_PORTEFEUILLE":
    case "REOUVERTE":
    case "REGULARISE_PAR":
    case "REGULARISATION_DE":
      return "info";
    case "EN_VALIDATION":
    case "EN_ATTENTE":
    case "EN_ANNULATION":
    case "BLOQUEE_ENCOURS":
    case "BLOQUE_RECOUVREMENT":
    case "EXPIRE":
      return "warning";
    case "IMPAYE":
    case "ANNULE":
    case "ANNULEE":
    case "ANNULEE_PAR_AVOIR":
    case "REJETE":
    case "CONTENTIEUX":
      return "danger";
    default:
      return "secondary";
  }
}

export function isCancelledRelation(relationStatut: string | null | undefined): boolean {
  return relationStatut === "ANNULE";
}
