import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import { SALES_QUOTES_KEY } from "./quotes-hooks.js";
import type {
  ConvertQuoteToOrderPayload,
  CreateSalesOrderPayload,
  OrderStatus,
  PaginatedSalesOrdersResponse,
  SalesOrderDto,
  UpdateSalesOrderPayload
} from "./types.js";

export const SALES_ORDERS_KEY = ["sales", "orders"] as const;

export interface ListOrdersFilters {
  page?: number;
  limit?: number;
  q?: string;
  statut?: OrderStatus | "";
  client_id?: string;
  origine?: "DEVIS" | "DIRECTE" | "";
  date_from?: string;
  date_to?: string;
}

export function useOrdersListQuery(filters: ListOrdersFilters = {}, enabled = true) {
  return useQuery({
    queryKey: [...SALES_ORDERS_KEY, "list", filters],
    enabled,
    queryFn: () => {
      const params = new URLSearchParams();
      if (filters.page) params.set("page", String(filters.page));
      if (filters.limit) params.set("limit", String(filters.limit));
      if (filters.q && filters.q.trim().length > 0) params.set("q", filters.q.trim());
      if (filters.statut) params.set("statut", filters.statut);
      if (filters.client_id) params.set("client_id", filters.client_id);
      if (filters.origine) params.set("origine", filters.origine);
      if (filters.date_from) params.set("date_from", filters.date_from);
      if (filters.date_to) params.set("date_to", filters.date_to);
      const qs = params.toString();
      return apiRequest<PaginatedSalesOrdersResponse>(`/api/sales/orders${qs ? `?${qs}` : ""}`);
    }
  });
}

export function useOrdersAlertBadgeQuery(enabled: boolean) {
  return useQuery({
    queryKey: [...SALES_ORDERS_KEY, "alert-badge"],
    enabled,
    staleTime: 30_000,
    queryFn: async () => {
      const res = await apiRequest<PaginatedSalesOrdersResponse>("/api/sales/orders?limit=1");
      return res.kpis.bloquees_encours_count + res.kpis.en_annulation_count;
    }
  });
}

export function useOrderDetailQuery(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [...SALES_ORDERS_KEY, "detail", id],
    enabled: enabled && Boolean(id),
    queryFn: () => apiRequest<SalesOrderDto>(`/api/sales/orders/${id}`)
  });
}

export function useCreateOrderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateSalesOrderPayload) =>
      apiRequest<SalesOrderDto>("/api/sales/orders", {
        method: "POST",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SALES_ORDERS_KEY });
    }
  });
}

export function useConvertQuoteToOrderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      input: string | { quoteId: string; payload?: ConvertQuoteToOrderPayload }
    ) => {
      const quoteId = typeof input === "string" ? input : input.quoteId;
      const payload = typeof input === "string" ? {} : (input.payload ?? {});
      return apiRequest<SalesOrderDto>(`/api/sales/orders/from-quote/${quoteId}`, {
        method: "POST",
        body: payload
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SALES_ORDERS_KEY });
      void queryClient.invalidateQueries({ queryKey: SALES_QUOTES_KEY });
    }
  });
}

export function useUpdateOrderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateSalesOrderPayload }) =>
      apiRequest<SalesOrderDto>(`/api/sales/orders/${id}`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: SALES_ORDERS_KEY });
      void queryClient.invalidateQueries({ queryKey: [...SALES_ORDERS_KEY, "detail", variables.id] });
    }
  });
}

export function useUnblockOrderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, motif_deblocage }: { id: string; motif_deblocage: string }) =>
      apiRequest<SalesOrderDto>(`/api/sales/orders/${id}/unblock`, {
        method: "POST",
        body: { motif_deblocage }
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: SALES_ORDERS_KEY });
      void queryClient.invalidateQueries({ queryKey: [...SALES_ORDERS_KEY, "detail", variables.id] });
    }
  });
}

export function useCloseOrderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      motif_solde_annul_id,
      commentaire
    }: {
      id: string;
      motif_solde_annul_id: string;
      commentaire?: string | null;
    }) =>
      apiRequest<SalesOrderDto>(`/api/sales/orders/${id}/close`, {
        method: "POST",
        body: { motif_solde_annul_id, ...(commentaire ? { commentaire } : {}) }
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: SALES_ORDERS_KEY });
      void queryClient.invalidateQueries({ queryKey: [...SALES_ORDERS_KEY, "detail", variables.id] });
    }
  });
}

export function useRequestCancelOrderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      motif_solde_annul_id,
      commentaire
    }: {
      id: string;
      motif_solde_annul_id: string;
      commentaire?: string | null;
    }) =>
      apiRequest<SalesOrderDto>(`/api/sales/orders/${id}/request-cancel`, {
        method: "POST",
        body: { motif_solde_annul_id, ...(commentaire ? { commentaire } : {}) }
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: SALES_ORDERS_KEY });
      void queryClient.invalidateQueries({ queryKey: [...SALES_ORDERS_KEY, "detail", variables.id] });
    }
  });
}

export function useValidateCancelOrderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      decision,
      commentaire
    }: {
      id: string;
      decision: "VALIDER" | "REFUSER";
      commentaire?: string | null;
    }) =>
      apiRequest<SalesOrderDto>(`/api/sales/orders/${id}/validate-cancel`, {
        method: "POST",
        body: { decision, ...(commentaire ? { commentaire } : {}) }
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: SALES_ORDERS_KEY });
      void queryClient.invalidateQueries({ queryKey: [...SALES_ORDERS_KEY, "detail", variables.id] });
    }
  });
}
