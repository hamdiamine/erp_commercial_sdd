import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import { SALES_DELIVERY_NOTES_KEY } from "./delivery-notes-hooks.js";
import { SALES_INVOICES_KEY } from "./invoices-hooks.js";
import { SALES_ORDERS_KEY } from "./orders-hooks.js";
import { SALES_QUOTES_KEY } from "./quotes-hooks.js";
import type {
  CreateCreditNoteFromInvoicePayload,
  CreateSalesCreditNotePayload,
  CreditNoteStatus,
  CreditNoteType,
  PaginatedSalesCreditNotesResponse,
  SalesCreditNoteDto,
  UpdateSalesCreditNotePayload
} from "./types.js";

export const SALES_CREDIT_NOTES_KEY = ["sales", "credit-notes"] as const;

export interface ListCreditNotesFilters {
  page?: number;
  limit?: number;
  q?: string;
  statut?: CreditNoteStatus | "";
  typeAvoir?: CreditNoteType | "";
  clientId?: string;
  dateFrom?: string;
  dateTo?: string;
}

export function useCreditNotesListQuery(filters: ListCreditNotesFilters = {}, enabled = true) {
  return useQuery({
    queryKey: [...SALES_CREDIT_NOTES_KEY, "list", filters],
    enabled,
    queryFn: () => {
      const params = new URLSearchParams();
      if (filters.page) params.set("page", String(filters.page));
      if (filters.limit) params.set("limit", String(filters.limit));
      if (filters.q && filters.q.trim().length > 0) params.set("q", filters.q.trim());
      if (filters.statut) params.set("statut", filters.statut);
      if (filters.typeAvoir) params.set("typeAvoir", filters.typeAvoir);
      if (filters.clientId) params.set("clientId", filters.clientId);
      if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
      if (filters.dateTo) params.set("dateTo", filters.dateTo);
      const qs = params.toString();
      return apiRequest<PaginatedSalesCreditNotesResponse>(
        `/api/sales/credit-notes${qs ? `?${qs}` : ""}`
      );
    }
  });
}

export function useCreditNotesPendingBadgeQuery(enabled: boolean) {
  return useQuery({
    queryKey: [...SALES_CREDIT_NOTES_KEY, "pending-badge"],
    enabled,
    staleTime: 30_000,
    queryFn: async () => {
      const res = await apiRequest<PaginatedSalesCreditNotesResponse>(
        "/api/sales/credit-notes?limit=1"
      );
      return res.kpis.en_validation_count;
    }
  });
}

export function useCreditNoteDetailQuery(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [...SALES_CREDIT_NOTES_KEY, "detail", id],
    enabled: enabled && Boolean(id),
    queryFn: () => apiRequest<SalesCreditNoteDto>(`/api/sales/credit-notes/${id}`)
  });
}

export function useCreateCreditNoteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateSalesCreditNotePayload) =>
      apiRequest<SalesCreditNoteDto>("/api/sales/credit-notes", {
        method: "POST",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SALES_CREDIT_NOTES_KEY });
      void queryClient.invalidateQueries({ queryKey: SALES_INVOICES_KEY });
    }
  });
}

export function useCreateCreditNoteFromInvoiceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      invoiceId,
      payload
    }: {
      invoiceId: string;
      payload: CreateCreditNoteFromInvoicePayload;
    }) =>
      apiRequest<SalesCreditNoteDto>(`/api/sales/credit-notes/from-invoice/${invoiceId}`, {
        method: "POST",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SALES_CREDIT_NOTES_KEY });
      void queryClient.invalidateQueries({ queryKey: SALES_INVOICES_KEY });
    }
  });
}

export function useUpdateCreditNoteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateSalesCreditNotePayload }) =>
      apiRequest<SalesCreditNoteDto>(`/api/sales/credit-notes/${id}`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: SALES_CREDIT_NOTES_KEY });
      void queryClient.invalidateQueries({
        queryKey: [...SALES_CREDIT_NOTES_KEY, "detail", variables.id]
      });
    }
  });
}

export function useSubmitCreditNoteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<SalesCreditNoteDto>(`/api/sales/credit-notes/${id}/submit`, {
        method: "POST",
        body: {}
      }),
    onSuccess: (_data, id) => {
      void queryClient.invalidateQueries({ queryKey: SALES_CREDIT_NOTES_KEY });
      void queryClient.invalidateQueries({ queryKey: [...SALES_CREDIT_NOTES_KEY, "detail", id] });
    }
  });
}

export function useValidateCreditNoteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<SalesCreditNoteDto>(`/api/sales/credit-notes/${id}/validate`, {
        method: "POST",
        body: {}
      }),
    onSuccess: (_data, id) => {
      void queryClient.invalidateQueries({ queryKey: SALES_CREDIT_NOTES_KEY });
      void queryClient.invalidateQueries({ queryKey: [...SALES_CREDIT_NOTES_KEY, "detail", id] });
      void queryClient.invalidateQueries({ queryKey: SALES_INVOICES_KEY });
      void queryClient.invalidateQueries({ queryKey: SALES_DELIVERY_NOTES_KEY });
      void queryClient.invalidateQueries({ queryKey: SALES_ORDERS_KEY });
      void queryClient.invalidateQueries({ queryKey: SALES_QUOTES_KEY });
    }
  });
}

export function useReopenCreditNoteSourcesMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, motif }: { id: string; motif: string }) =>
      apiRequest<SalesCreditNoteDto>(`/api/sales/credit-notes/${id}/reopen-sources`, {
        method: "POST",
        body: { motif }
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: SALES_CREDIT_NOTES_KEY });
      void queryClient.invalidateQueries({
        queryKey: [...SALES_CREDIT_NOTES_KEY, "detail", variables.id]
      });
      void queryClient.invalidateQueries({ queryKey: SALES_INVOICES_KEY });
      void queryClient.invalidateQueries({ queryKey: SALES_DELIVERY_NOTES_KEY });
      void queryClient.invalidateQueries({ queryKey: SALES_ORDERS_KEY });
      void queryClient.invalidateQueries({ queryKey: SALES_QUOTES_KEY });
    }
  });
}
