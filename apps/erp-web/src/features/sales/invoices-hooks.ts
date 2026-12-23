import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import { SALES_ORDERS_KEY } from "./orders-hooks.js";
import { SALES_DELIVERY_NOTES_KEY } from "./delivery-notes-hooks.js";
import { SALES_QUOTES_KEY } from "./quotes-hooks.js";
import type {
  CreateInvoiceFromDeliveryNotesPayload,
  CreateInvoiceFromOrderPayload,
  CreateInvoiceFromQuotePayload,
  CreateSalesInvoicePayload,
  InvoiceStatus,
  PaginatedSalesInvoicesResponse,
  PaymentSettlementStatus,
  SalesInvoiceDto,
  UpdateSalesInvoicePayload
} from "./types.js";

export const SALES_INVOICES_KEY = ["sales", "invoices"] as const;

export interface ListInvoicesFilters {
  page?: number;
  limit?: number;
  q?: string;
  statutFacture?: InvoiceStatus | "";
  statutReglement?: PaymentSettlementStatus | "";
  clientId?: string;
  secteurZoneId?: string;
  dateFrom?: string;
  dateTo?: string;
  echuesUniquement?: boolean;
  openOnly?: boolean;
}

export function useInvoicesListQuery(filters: ListInvoicesFilters = {}, enabled = true) {
  return useQuery({
    queryKey: [...SALES_INVOICES_KEY, "list", filters],
    enabled,
    queryFn: () => {
      const params = new URLSearchParams();
      if (filters.page) params.set("page", String(filters.page));
      if (filters.limit) params.set("limit", String(filters.limit));
      if (filters.q && filters.q.trim().length > 0) params.set("q", filters.q.trim());
      if (filters.statutFacture) params.set("statutFacture", filters.statutFacture);
      if (filters.statutReglement) params.set("statutReglement", filters.statutReglement);
      if (filters.clientId) params.set("clientId", filters.clientId);
      if (filters.secteurZoneId) params.set("secteurZoneId", filters.secteurZoneId);
      if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
      if (filters.dateTo) params.set("dateTo", filters.dateTo);
      if (filters.echuesUniquement) params.set("echuesUniquement", "true");
      if (filters.openOnly) params.set("openOnly", "true");
      const qs = params.toString();
      return apiRequest<PaginatedSalesInvoicesResponse>(
        `/api/sales/invoices${qs ? `?${qs}` : ""}`
      );
    }
  });
}

export function useInvoicesPendingBadgeQuery(enabled: boolean) {
  return useQuery({
    queryKey: [...SALES_INVOICES_KEY, "pending-badge"],
    enabled,
    staleTime: 30_000,
    queryFn: async () => {
      const res = await apiRequest<PaginatedSalesInvoicesResponse>("/api/sales/invoices?limit=1");
      return res.kpis.en_validation_count;
    }
  });
}

export function useInvoiceDetailQuery(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [...SALES_INVOICES_KEY, "detail", id],
    enabled: enabled && Boolean(id),
    queryFn: () => apiRequest<SalesInvoiceDto>(`/api/sales/invoices/${id}`)
  });
}

export function useCreateInvoiceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateSalesInvoicePayload) =>
      apiRequest<SalesInvoiceDto>("/api/sales/invoices", {
        method: "POST",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SALES_INVOICES_KEY });
    }
  });
}

export function useCreateInvoiceFromQuoteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      quoteId,
      payload
    }: {
      quoteId: string;
      payload?: CreateInvoiceFromQuotePayload;
    }) =>
      apiRequest<SalesInvoiceDto>(`/api/sales/invoices/from-quote/${quoteId}`, {
        method: "POST",
        body: payload ?? {}
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SALES_INVOICES_KEY });
      void queryClient.invalidateQueries({ queryKey: SALES_QUOTES_KEY });
    }
  });
}

export function useCreateInvoiceFromOrderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      payload
    }: {
      orderId: string;
      payload?: CreateInvoiceFromOrderPayload;
    }) =>
      apiRequest<SalesInvoiceDto>(`/api/sales/invoices/from-order/${orderId}`, {
        method: "POST",
        body: payload ?? {}
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SALES_INVOICES_KEY });
      void queryClient.invalidateQueries({ queryKey: SALES_ORDERS_KEY });
    }
  });
}

export function useCreateInvoiceFromDeliveryNotesMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateInvoiceFromDeliveryNotesPayload) =>
      apiRequest<SalesInvoiceDto>("/api/sales/invoices/from-delivery-notes", {
        method: "POST",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SALES_INVOICES_KEY });
      void queryClient.invalidateQueries({ queryKey: SALES_DELIVERY_NOTES_KEY });
      void queryClient.invalidateQueries({ queryKey: SALES_ORDERS_KEY });
    }
  });
}

export function useUpdateInvoiceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateSalesInvoicePayload }) =>
      apiRequest<SalesInvoiceDto>(`/api/sales/invoices/${id}`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: SALES_INVOICES_KEY });
      void queryClient.invalidateQueries({
        queryKey: [...SALES_INVOICES_KEY, "detail", variables.id]
      });
    }
  });
}

export function useSubmitInvoiceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<SalesInvoiceDto>(`/api/sales/invoices/${id}/submit`, {
        method: "POST",
        body: {}
      }),
    onSuccess: (_data, id) => {
      void queryClient.invalidateQueries({ queryKey: SALES_INVOICES_KEY });
      void queryClient.invalidateQueries({ queryKey: [...SALES_INVOICES_KEY, "detail", id] });
    }
  });
}

export function useValidateInvoiceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<SalesInvoiceDto>(`/api/sales/invoices/${id}/validate`, {
        method: "POST",
        body: {}
      }),
    onSuccess: (_data, id) => {
      void queryClient.invalidateQueries({ queryKey: SALES_INVOICES_KEY });
      void queryClient.invalidateQueries({ queryKey: [...SALES_INVOICES_KEY, "detail", id] });
      void queryClient.invalidateQueries({ queryKey: SALES_ORDERS_KEY });
    }
  });
}

export function useDuplicateInvoiceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<SalesInvoiceDto>(`/api/sales/invoices/${id}/duplicate`, {
        method: "POST",
        body: {}
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SALES_INVOICES_KEY });
    }
  });
}

export function useCancelInvoiceValidationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      motif_annulation_validation
    }: {
      id: string;
      motif_annulation_validation: string;
    }) =>
      apiRequest<SalesInvoiceDto>(`/api/sales/invoices/${id}/cancel-validation`, {
        method: "POST",
        body: { motif_annulation_validation }
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: SALES_INVOICES_KEY });
      void queryClient.invalidateQueries({
        queryKey: [...SALES_INVOICES_KEY, "detail", variables.id]
      });
      void queryClient.invalidateQueries({ queryKey: SALES_ORDERS_KEY });
    }
  });
}
