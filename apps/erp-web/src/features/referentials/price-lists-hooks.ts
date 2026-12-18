import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import type {
  CreatePriceListInput,
  DuplicatePriceListInput,
  PriceList,
  PriceListScope,
  PriceListStatus,
  UpdatePriceListInput
} from "./types.js";

export const PRICE_LISTS_QUERY_KEY = ["referentials", "price-lists"] as const;

export interface PriceListsFilterParams {
  q?: string;
  portee?: PriceListScope;
  clientId?: string;
  categorieClientId?: string;
  statut?: PriceListStatus;
  validOnly?: boolean;
}

function buildPriceListsQueryString(filters: PriceListsFilterParams): string {
  const qs = new URLSearchParams();
  if (filters.q && filters.q.trim().length > 0) {
    qs.set("q", filters.q.trim());
  }
  if (filters.portee) {
    qs.set("portee", filters.portee);
  }
  if (filters.clientId) {
    qs.set("clientId", filters.clientId);
  }
  if (filters.categorieClientId) {
    qs.set("categorieClientId", filters.categorieClientId);
  }
  if (filters.statut) {
    qs.set("statut", filters.statut);
  }
  if (filters.validOnly) {
    qs.set("validOnly", "true");
  }
  return qs.toString();
}

export function usePriceListsQuery(filters: PriceListsFilterParams = {}) {
  return useQuery({
    queryKey: [...PRICE_LISTS_QUERY_KEY, filters],
    queryFn: async () => {
      const suffix = buildPriceListsQueryString(filters);
      const res = await apiRequest<{ data: PriceList[] }>(
        `/api/referentials/price-lists${suffix ? `?${suffix}` : ""}`
      );
      return res.data;
    }
  });
}

export function useCreatePriceListMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePriceListInput) =>
      apiRequest<PriceList>("/api/referentials/price-lists", {
        method: "POST",
        body: input
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PRICE_LISTS_QUERY_KEY });
    }
  });
}

export function useUpdatePriceListMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdatePriceListInput) =>
      apiRequest<PriceList>(`/api/referentials/price-lists/${id}`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PRICE_LISTS_QUERY_KEY });
    }
  });
}

export function useActivatePriceListMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<PriceList>(`/api/referentials/price-lists/${id}/activate`, {
        method: "POST",
        body: {}
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PRICE_LISTS_QUERY_KEY });
    }
  });
}

export function useArchivePriceListMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<PriceList>(`/api/referentials/price-lists/${id}/archive`, {
        method: "POST",
        body: {}
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PRICE_LISTS_QUERY_KEY });
    }
  });
}

export function useDuplicatePriceListMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: DuplicatePriceListInput) =>
      apiRequest<PriceList>(`/api/referentials/price-lists/${id}/duplicate`, {
        method: "POST",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PRICE_LISTS_QUERY_KEY });
    }
  });
}
