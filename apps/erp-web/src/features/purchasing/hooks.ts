import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import type {
  GoodsReceiptItem,
  GoodsReceiptStatus,
  PaginationMeta,
  PurchaseOrderItem,
  PurchaseOrderStatus,
  SupplierCreditNoteItem,
  SupplierCreditNoteStatus,
  SupplierInvoiceItem,
  SupplierInvoiceStatus
} from "./types.js";

function toQueryString(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") {
      sp.set(k, String(v));
    }
  }
  const str = sp.toString();
  return str ? `?${str}` : "";
}

// ============================================================================
// Purchase Orders
// ============================================================================

export function usePurchaseOrdersQuery(filter: {
  fournisseur_id?: string | undefined;
  statut?: PurchaseOrderStatus | "";
  search?: string | undefined;
  page?: number;
  limit?: number;
}) {
  return useQuery({
    queryKey: ["purchasing", "orders", filter],
    queryFn: () =>
      apiRequest<{ data: PurchaseOrderItem[]; meta: PaginationMeta }>(
        `/api/purchasing/orders${toQueryString({
          fournisseur_id: filter.fournisseur_id,
          statut: filter.statut || undefined,
          search: filter.search,
          page: filter.page ?? 1,
          limit: filter.limit ?? 20
        })}`
      )
  });
}

export function usePurchaseOrderQuery(id: string | undefined) {
  return useQuery({
    queryKey: ["purchasing", "orders", id],
    enabled: Boolean(id),
    queryFn: () => apiRequest<PurchaseOrderItem>(`/api/purchasing/orders/${id}`)
  });
}

export function useCreatePurchaseOrderMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiRequest<PurchaseOrderItem>("/api/purchasing/orders", {
        method: "POST",
        body: JSON.stringify(payload)
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["purchasing", "orders"] });
    }
  });
}

export function useUpdatePurchaseOrderMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      apiRequest<PurchaseOrderItem>(`/api/purchasing/orders/${id}`, {
        method: "PATCH",
        body: JSON.stringify(payload)
      }),
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ["purchasing", "orders"] });
      void qc.invalidateQueries({ queryKey: ["purchasing", "orders", vars.id] });
    }
  });
}

export function useValidatePurchaseOrderMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<PurchaseOrderItem>(`/api/purchasing/orders/${id}/validate`, {
        method: "POST"
      }),
    onSuccess: (_data, id) => {
      void qc.invalidateQueries({ queryKey: ["purchasing", "orders"] });
      void qc.invalidateQueries({ queryKey: ["purchasing", "orders", id] });
    }
  });
}

export function useClosePurchaseOrderMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, motif }: { id: string; motif: string }) =>
      apiRequest<PurchaseOrderItem>(`/api/purchasing/orders/${id}/close`, {
        method: "POST",
        body: JSON.stringify({ motif })
      }),
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ["purchasing", "orders"] });
      void qc.invalidateQueries({ queryKey: ["purchasing", "orders", vars.id] });
    }
  });
}

export function useCancelPurchaseOrderMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, motif }: { id: string; motif: string }) =>
      apiRequest<PurchaseOrderItem>(`/api/purchasing/orders/${id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ motif })
      }),
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ["purchasing", "orders"] });
      void qc.invalidateQueries({ queryKey: ["purchasing", "orders", vars.id] });
    }
  });
}

// ============================================================================
// Goods Receipts (BR)
// ============================================================================

export function useGoodsReceiptsQuery(filter: {
  fournisseur_id?: string | undefined;
  commande_id?: string | undefined;
  statut?: GoodsReceiptStatus | "";
  search?: string | undefined;
  page?: number;
  limit?: number;
}) {
  return useQuery({
    queryKey: ["purchasing", "receipts", filter],
    queryFn: () =>
      apiRequest<{ data: GoodsReceiptItem[]; meta: PaginationMeta }>(
        `/api/purchasing/receipts${toQueryString({
          fournisseur_id: filter.fournisseur_id,
          commande_id: filter.commande_id,
          statut: filter.statut || undefined,
          search: filter.search,
          page: filter.page ?? 1,
          limit: filter.limit ?? 20
        })}`
      )
  });
}

export function useGoodsReceiptQuery(id: string | undefined) {
  return useQuery({
    queryKey: ["purchasing", "receipts", id],
    enabled: Boolean(id),
    queryFn: () => apiRequest<GoodsReceiptItem>(`/api/purchasing/receipts/${id}`)
  });
}

export function useCreateGoodsReceiptMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiRequest<GoodsReceiptItem>("/api/purchasing/receipts", {
        method: "POST",
        body: JSON.stringify(payload)
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["purchasing", "receipts"] });
    }
  });
}

export function useUpdateGoodsReceiptMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      apiRequest<GoodsReceiptItem>(`/api/purchasing/receipts/${id}`, {
        method: "PATCH",
        body: JSON.stringify(payload)
      }),
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ["purchasing", "receipts"] });
      void qc.invalidateQueries({ queryKey: ["purchasing", "receipts", vars.id] });
    }
  });
}

export function useValidateGoodsReceiptMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<GoodsReceiptItem>(`/api/purchasing/receipts/${id}/validate`, {
        method: "POST"
      }),
    onSuccess: (_data, id) => {
      void qc.invalidateQueries({ queryKey: ["purchasing", "receipts"] });
      void qc.invalidateQueries({ queryKey: ["purchasing", "receipts", id] });
      void qc.invalidateQueries({ queryKey: ["purchasing", "orders"] });
      void qc.invalidateQueries({ queryKey: ["inventory"] });
    }
  });
}

export function useCancelGoodsReceiptMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<GoodsReceiptItem>(`/api/purchasing/receipts/${id}/cancel`, {
        method: "POST"
      }),
    onSuccess: (_data, id) => {
      void qc.invalidateQueries({ queryKey: ["purchasing", "receipts"] });
      void qc.invalidateQueries({ queryKey: ["purchasing", "receipts", id] });
    }
  });
}

// ============================================================================
// Supplier Invoices
// ============================================================================

export function useSupplierInvoicesQuery(filter: {
  fournisseur_id?: string | undefined;
  statut?: SupplierInvoiceStatus | "";
  search?: string | undefined;
  page?: number;
  limit?: number;
}) {
  return useQuery({
    queryKey: ["purchasing", "invoices", filter],
    queryFn: () =>
      apiRequest<{ data: SupplierInvoiceItem[]; meta: PaginationMeta }>(
        `/api/purchasing/invoices${toQueryString({
          fournisseur_id: filter.fournisseur_id,
          statut: filter.statut || undefined,
          search: filter.search,
          page: filter.page ?? 1,
          limit: filter.limit ?? 20
        })}`
      )
  });
}

export function useSupplierInvoiceQuery(id: string | undefined) {
  return useQuery({
    queryKey: ["purchasing", "invoices", id],
    enabled: Boolean(id),
    queryFn: () => apiRequest<SupplierInvoiceItem>(`/api/purchasing/invoices/${id}`)
  });
}

export function useCreateSupplierInvoiceMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiRequest<SupplierInvoiceItem>("/api/purchasing/invoices", {
        method: "POST",
        body: JSON.stringify(payload)
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["purchasing", "invoices"] });
    }
  });
}

export function useUpdateSupplierInvoiceMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      apiRequest<SupplierInvoiceItem>(`/api/purchasing/invoices/${id}`, {
        method: "PATCH",
        body: JSON.stringify(payload)
      }),
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ["purchasing", "invoices"] });
      void qc.invalidateQueries({ queryKey: ["purchasing", "invoices", vars.id] });
    }
  });
}

export function useValidateSupplierInvoiceMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<SupplierInvoiceItem>(`/api/purchasing/invoices/${id}/validate`, {
        method: "POST"
      }),
    onSuccess: (_data, id) => {
      void qc.invalidateQueries({ queryKey: ["purchasing", "invoices"] });
      void qc.invalidateQueries({ queryKey: ["purchasing", "invoices", id] });
      void qc.invalidateQueries({ queryKey: ["purchasing", "receipts"] });
      void qc.invalidateQueries({ queryKey: ["purchasing", "orders"] });
      void qc.invalidateQueries({ queryKey: ["inventory"] });
    }
  });
}

export function useCancelSupplierInvoiceMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<SupplierInvoiceItem>(`/api/purchasing/invoices/${id}/cancel`, {
        method: "POST"
      }),
    onSuccess: (_data, id) => {
      void qc.invalidateQueries({ queryKey: ["purchasing", "invoices"] });
      void qc.invalidateQueries({ queryKey: ["purchasing", "invoices", id] });
    }
  });
}

// ============================================================================
// Supplier Credit Notes
// ============================================================================

export function useSupplierCreditNotesQuery(filter: {
  fournisseur_id?: string | undefined;
  facture_origine_id?: string | undefined;
  statut?: SupplierCreditNoteStatus | "";
  search?: string | undefined;
  page?: number;
  limit?: number;
}) {
  return useQuery({
    queryKey: ["purchasing", "credit-notes", filter],
    queryFn: () =>
      apiRequest<{ data: SupplierCreditNoteItem[]; meta: PaginationMeta }>(
        `/api/purchasing/credit-notes${toQueryString({
          fournisseur_id: filter.fournisseur_id,
          facture_origine_id: filter.facture_origine_id,
          statut: filter.statut || undefined,
          search: filter.search,
          page: filter.page ?? 1,
          limit: filter.limit ?? 20
        })}`
      )
  });
}

export function useSupplierCreditNoteQuery(id: string | undefined) {
  return useQuery({
    queryKey: ["purchasing", "credit-notes", id],
    enabled: Boolean(id),
    queryFn: () => apiRequest<SupplierCreditNoteItem>(`/api/purchasing/credit-notes/${id}`)
  });
}

export function useCreateSupplierCreditNoteMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiRequest<SupplierCreditNoteItem>("/api/purchasing/credit-notes", {
        method: "POST",
        body: JSON.stringify(payload)
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["purchasing", "credit-notes"] });
    }
  });
}

export function useUpdateSupplierCreditNoteMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      apiRequest<SupplierCreditNoteItem>(`/api/purchasing/credit-notes/${id}`, {
        method: "PATCH",
        body: JSON.stringify(payload)
      }),
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ["purchasing", "credit-notes"] });
      void qc.invalidateQueries({ queryKey: ["purchasing", "credit-notes", vars.id] });
    }
  });
}

export function useValidateSupplierCreditNoteMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<{
        credit_note: SupplierCreditNoteItem;
        warnings: Array<{
          code: string;
          article_id: string;
          depot_id: string;
          stock_apres: string;
        }>;
      }>(`/api/purchasing/credit-notes/${id}/validate`, {
        method: "POST"
      }),
    onSuccess: (_data, id) => {
      void qc.invalidateQueries({ queryKey: ["purchasing", "credit-notes"] });
      void qc.invalidateQueries({ queryKey: ["purchasing", "credit-notes", id] });
      void qc.invalidateQueries({ queryKey: ["purchasing", "invoices"] });
      void qc.invalidateQueries({ queryKey: ["inventory"] });
    }
  });
}

export function useCancelSupplierCreditNoteMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<SupplierCreditNoteItem>(`/api/purchasing/credit-notes/${id}/cancel`, {
        method: "POST"
      }),
    onSuccess: (_data, id) => {
      void qc.invalidateQueries({ queryKey: ["purchasing", "credit-notes"] });
      void qc.invalidateQueries({ queryKey: ["purchasing", "credit-notes", id] });
    }
  });
}
