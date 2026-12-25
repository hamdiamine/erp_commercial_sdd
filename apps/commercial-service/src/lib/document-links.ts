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

export function createEmptyLinkedDocuments(): LinkedDocumentsGroup {
  return {
    amont: [],
    aval: [],
    tresorerie: [],
    tiers: []
  };
}

export function formatIsoDateOnly(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (typeof value === "string") {
    return value.slice(0, 10);
  }
  return value.toISOString().slice(0, 10);
}

/**
 * Deduplicates document links by (docType, id, relationStatut) while preserving insertion order.
 */
export function deduplicateDocumentLinks(items: readonly DocumentLinkItem[]): DocumentLinkItem[] {
  const seen = new Set<string>();
  const result: DocumentLinkItem[] = [];
  for (const item of items) {
    const key = `${item.docType}::${item.id}::${item.relationStatut ?? ""}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(item);
    }
  }
  return result;
}
