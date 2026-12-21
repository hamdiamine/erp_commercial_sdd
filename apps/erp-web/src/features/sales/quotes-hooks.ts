import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import type {
  CreateSalesQuotePayload,
  PaginatedSalesQuotesResponse,
  QuoteStatus,
  SalesPricingResolveRequest,
  SalesPricingResolveResponse,
  SalesQuoteDto,
  UpdateSalesQuotePayload
} from "./types.js";

export const SALES_QUOTES_KEY = ["sales", "quotes"] as const;

export interface ListQuotesFilters {
  page?: number;
  limit?: number;
  q?: string;
  statut?: QuoteStatus | "";
  client_id?: string;
  date_from?: string;
  date_to?: string;
  convertiblesOnly?: boolean;
}

export function useQuotesListQuery(filters: ListQuotesFilters = {}, enabled = true) {
  return useQuery({
    queryKey: [...SALES_QUOTES_KEY, "list", filters],
    enabled,
    queryFn: () => {
      const params = new URLSearchParams();
      if (filters.page) params.set("page", String(filters.page));
      if (filters.limit) params.set("limit", String(filters.limit));
      if (filters.q && filters.q.trim().length > 0) params.set("q", filters.q.trim());
      if (filters.statut) params.set("statut", filters.statut);
      if (filters.client_id) params.set("client_id", filters.client_id);
      if (filters.date_from) params.set("date_from", filters.date_from);
      if (filters.date_to) params.set("date_to", filters.date_to);
      if (filters.convertiblesOnly) params.set("convertiblesOnly", "true");
      const qs = params.toString();
      return apiRequest<PaginatedSalesQuotesResponse>(`/api/sales/quotes${qs ? `?${qs}` : ""}`);
    }
  });
}

export function useQuotesPendingBadgeQuery(enabled: boolean) {
  return useQuery({
    queryKey: [...SALES_QUOTES_KEY, "pending-badge"],
    enabled,
    staleTime: 30_000,
    queryFn: async () => {
      const res = await apiRequest<PaginatedSalesQuotesResponse>("/api/sales/quotes?limit=1");
      return res.kpis.a_valider_count;
    }
  });
}

export function useQuoteDetailQuery(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [...SALES_QUOTES_KEY, "detail", id],
    enabled: enabled && Boolean(id),
    queryFn: () => apiRequest<SalesQuoteDto>(`/api/sales/quotes/${id}`)
  });
}

export function useCreateQuoteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateSalesQuotePayload) =>
      apiRequest<SalesQuoteDto>("/api/sales/quotes", {
        method: "POST",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SALES_QUOTES_KEY });
    }
  });
}

export function useUpdateQuoteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateSalesQuotePayload }) =>
      apiRequest<SalesQuoteDto>(`/api/sales/quotes/${id}`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: SALES_QUOTES_KEY });
      void queryClient.invalidateQueries({ queryKey: [...SALES_QUOTES_KEY, "detail", variables.id] });
    }
  });
}

export function useSubmitQuoteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<SalesQuoteDto>(`/api/sales/quotes/${id}/submit`, {
        method: "POST"
      }),
    onSuccess: (_data, id) => {
      void queryClient.invalidateQueries({ queryKey: SALES_QUOTES_KEY });
      void queryClient.invalidateQueries({ queryKey: [...SALES_QUOTES_KEY, "detail", id] });
    }
  });
}

export function useValidateQuoteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<SalesQuoteDto>(`/api/sales/quotes/${id}/validate`, {
        method: "POST"
      }),
    onSuccess: (_data, id) => {
      void queryClient.invalidateQueries({ queryKey: SALES_QUOTES_KEY });
      void queryClient.invalidateQueries({ queryKey: [...SALES_QUOTES_KEY, "detail", id] });
    }
  });
}

export function useRejectQuoteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      motif_rejet_id,
      commentaire
    }: {
      id: string;
      motif_rejet_id: string;
      commentaire?: string | null;
    }) =>
      apiRequest<SalesQuoteDto>(`/api/sales/quotes/${id}/reject`, {
        method: "POST",
        body: { motif_rejet_id, ...(commentaire ? { commentaire } : {}) }
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: SALES_QUOTES_KEY });
      void queryClient.invalidateQueries({ queryKey: [...SALES_QUOTES_KEY, "detail", variables.id] });
    }
  });
}

export function useReviseQuoteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<SalesQuoteDto>(`/api/sales/quotes/${id}/revise`, {
        method: "POST"
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SALES_QUOTES_KEY });
    }
  });
}

export function useUnlockExpiredQuoteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, motif }: { id: string; motif: string }) =>
      apiRequest<SalesQuoteDto>(`/api/sales/quotes/${id}/unlock-expired`, {
        method: "POST",
        body: { motif }
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: SALES_QUOTES_KEY });
      void queryClient.invalidateQueries({ queryKey: [...SALES_QUOTES_KEY, "detail", variables.id] });
    }
  });
}

export async function resolveSalesPricingApi(
  payload: SalesPricingResolveRequest
): Promise<SalesPricingResolveResponse> {
  return apiRequest<SalesPricingResolveResponse>("/api/sales/pricing/resolve", {
    method: "POST",
    body: payload
  });
}
