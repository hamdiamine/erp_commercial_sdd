import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import type {
  ActiveStatus,
  ArticleFamily,
  AvailablePricingArticle,
  CreatePricingInput,
  OpenPricingPeriodInput,
  PricingDetail,
  PricingItem,
  PricingPeriod,
  UpdatePricingStatusInput
} from "./types.js";

export const PRICING_QUERY_KEY = ["referentials", "pricing"] as const;

export function usePricingFamiliesQuery() {
  return useQuery({
    queryKey: ["referentials", "catalog", "families"],
    queryFn: async () => {
      const res = await apiRequest<{ data: ArticleFamily[] }>(
        "/api/referentials/catalog/families"
      );
      return res.data;
    }
  });
}

export interface PricingFilterParams {
  articleId?: string;
  secteurZoneId?: string;
  categorieClientId?: string;
  statut?: ActiveStatus;
}

function buildPricingQueryString(filters: PricingFilterParams): string {
  const qs = new URLSearchParams();
  if (filters.articleId) {
    qs.set("articleId", filters.articleId);
  }
  if (filters.secteurZoneId) {
    qs.set("secteurZoneId", filters.secteurZoneId);
  }
  if (filters.categorieClientId) {
    qs.set("categorieClientId", filters.categorieClientId);
  }
  if (filters.statut) {
    qs.set("statut", filters.statut);
  }
  return qs.toString();
}

export interface AvailablePricingArticlesParams {
  q?: string | undefined;
  categorieClientId?: string | undefined;
  entiteIndexationId?: string | undefined;
  enabled?: boolean | undefined;
}

function buildAvailableArticlesQueryString(
  params: Omit<AvailablePricingArticlesParams, "enabled">
): string {
  const qs = new URLSearchParams();
  const trimmedQ = params.q?.trim();
  if (trimmedQ) {
    qs.set("q", trimmedQ);
  }
  if (params.categorieClientId) {
    qs.set("categorieClientId", params.categorieClientId);
  }
  if (params.entiteIndexationId) {
    qs.set("entiteIndexationId", params.entiteIndexationId);
  }
  return qs.toString();
}

export function useAvailablePricingArticlesQuery(params: AvailablePricingArticlesParams = {}) {
  const { q, categorieClientId, entiteIndexationId, enabled = true } = params;
  const normalizedQ = q?.trim() || undefined;
  const normalizedCat = categorieClientId || undefined;
  const normalizedEntite = entiteIndexationId || undefined;

  return useQuery({
    queryKey: [
      ...PRICING_QUERY_KEY,
      "available-articles",
      {
        categorieClientId: normalizedCat ?? null,
        entiteIndexationId: normalizedEntite ?? null,
        q: normalizedQ ?? ""
      }
    ],
    enabled,
    queryFn: async () => {
      const suffix = buildAvailableArticlesQueryString({
        q: normalizedQ,
        categorieClientId: normalizedCat,
        entiteIndexationId: normalizedEntite
      });
      const res = await apiRequest<{ data: AvailablePricingArticle[] }>(
        `/api/referentials/pricing/available-articles${suffix ? `?${suffix}` : ""}`
      );
      return res.data;
    }
  });
}

export function usePricingListQuery(filters: PricingFilterParams = {}) {
  return useQuery({
    queryKey: [...PRICING_QUERY_KEY, "list", filters],
    queryFn: async () => {
      const suffix = buildPricingQueryString(filters);
      const res = await apiRequest<{ data: PricingItem[] }>(
        `/api/referentials/pricing${suffix ? `?${suffix}` : ""}`
      );
      return res.data;
    }
  });
}

export function usePricingDetailQuery(id: string | null) {
  return useQuery({
    queryKey: [...PRICING_QUERY_KEY, "detail", id],
    enabled: Boolean(id),
    queryFn: () => apiRequest<PricingDetail>(`/api/referentials/pricing/${id}`)
  });
}

export function useCreatePricingMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePricingInput) =>
      apiRequest<PricingItem>("/api/referentials/pricing", {
        method: "POST",
        body: input
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PRICING_QUERY_KEY });
    }
  });
}

export function useOpenPricingPeriodMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ pricingId, ...payload }: OpenPricingPeriodInput) =>
      apiRequest<PricingPeriod>(`/api/referentials/pricing/${pricingId}/periods`, {
        method: "POST",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PRICING_QUERY_KEY });
    }
  });
}

export function useUpdatePricingStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdatePricingStatusInput) =>
      apiRequest<PricingItem>(`/api/referentials/pricing/${id}/status`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PRICING_QUERY_KEY });
    }
  });
}
