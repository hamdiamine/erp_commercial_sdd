import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import type {
  ArticleFamily,
  ArticleService,
  ArticleStatus,
  ArticleSubFamily,
  CatalogFamilyTreeNode,
  CreateArticleFamilyInput,
  CreateArticleServiceInput,
  CreateArticleSubFamilyInput,
  UpdateArticleFamilyInput,
  UpdateArticleServiceInput,
  UpdateArticleStatusInput,
  UpdateArticleSubFamilyInput,
  UpdateCatalogActiveStatusInput,
  Vocabulary,
  VocabularyType
} from "./types.js";

export const CATALOG_QUERY_KEY = ["referentials", "catalog"] as const;

export interface CatalogTreeFilterParams {
  q?: string;
  nature_id?: string;
  statut?: ArticleStatus;
}

function buildCatalogTreeQueryString(filters: CatalogTreeFilterParams): string {
  const qs = new URLSearchParams();
  if (filters.q && filters.q.trim().length > 0) {
    qs.set("q", filters.q.trim());
  }
  if (filters.nature_id) {
    qs.set("nature_id", filters.nature_id);
  }
  if (filters.statut) {
    qs.set("statut", filters.statut);
  }
  return qs.toString();
}

export function useCatalogTreeQuery(filters: CatalogTreeFilterParams = {}) {
  return useQuery({
    queryKey: [...CATALOG_QUERY_KEY, "tree", filters],
    queryFn: async () => {
      const suffix = buildCatalogTreeQueryString(filters);
      const res = await apiRequest<{ data: CatalogFamilyTreeNode[] }>(
        `/api/referentials/catalog/tree${suffix ? `?${suffix}` : ""}`
      );
      return res.data;
    }
  });
}

export function useCatalogItemsListQuery(statut?: ArticleStatus) {
  return useQuery({
    queryKey: [...CATALOG_QUERY_KEY, "items", { statut }],
    queryFn: async () => {
      const suffix = statut ? `?statut=${encodeURIComponent(statut)}` : "";
      const res = await apiRequest<{ data: ArticleService[] }>(
        `/api/referentials/catalog/items${suffix}`
      );
      return res.data;
    }
  });
}

export function useVocabulariesByTypeCodeQuery(typeCode: string) {
  return useQuery({
    queryKey: ["referentials", "vocabularies", typeCode],
    queryFn: async (): Promise<Vocabulary[]> => {
      const typesRes = await apiRequest<{ data: VocabularyType[] }>(
        "/api/referentials/vocabulary-types"
      );
      const vocabType = typesRes.data.find((vt) => vt.code === typeCode);
      if (!vocabType) {
        return [];
      }
      const vocabsRes = await apiRequest<{ data: Vocabulary[] }>(
        `/api/referentials/vocabularies?type_vocabulaire_id=${encodeURIComponent(vocabType.id)}`
      );
      return vocabsRes.data;
    }
  });
}

// ============================================================================
// Families Mutations
// ============================================================================
export function useCreateFamilyMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateArticleFamilyInput) =>
      apiRequest<ArticleFamily>("/api/referentials/catalog/families", {
        method: "POST",
        body: input
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CATALOG_QUERY_KEY });
    }
  });
}

export function useUpdateFamilyMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdateArticleFamilyInput) =>
      apiRequest<ArticleFamily>(`/api/referentials/catalog/families/${id}`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CATALOG_QUERY_KEY });
    }
  });
}

export function useUpdateFamilyStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdateCatalogActiveStatusInput) =>
      apiRequest<ArticleFamily>(`/api/referentials/catalog/families/${id}/status`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CATALOG_QUERY_KEY });
    }
  });
}

// ============================================================================
// Sub-Families Mutations
// ============================================================================
export function useCreateSubFamilyMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateArticleSubFamilyInput) =>
      apiRequest<ArticleSubFamily>("/api/referentials/catalog/sub-families", {
        method: "POST",
        body: input
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CATALOG_QUERY_KEY });
    }
  });
}

export function useUpdateSubFamilyMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdateArticleSubFamilyInput) =>
      apiRequest<ArticleSubFamily>(`/api/referentials/catalog/sub-families/${id}`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CATALOG_QUERY_KEY });
    }
  });
}

export function useUpdateSubFamilyStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdateCatalogActiveStatusInput) =>
      apiRequest<ArticleSubFamily>(`/api/referentials/catalog/sub-families/${id}/status`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CATALOG_QUERY_KEY });
    }
  });
}

// ============================================================================
// Items Mutations
// ============================================================================
export function useCreateItemMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateArticleServiceInput) =>
      apiRequest<ArticleService>("/api/referentials/catalog/items", {
        method: "POST",
        body: input
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CATALOG_QUERY_KEY });
    }
  });
}

export function useUpdateItemMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdateArticleServiceInput) =>
      apiRequest<ArticleService>(`/api/referentials/catalog/items/${id}`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CATALOG_QUERY_KEY });
    }
  });
}

export function useUpdateItemStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdateArticleStatusInput) =>
      apiRequest<ArticleService>(`/api/referentials/catalog/items/${id}/status`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CATALOG_QUERY_KEY });
    }
  });
}
