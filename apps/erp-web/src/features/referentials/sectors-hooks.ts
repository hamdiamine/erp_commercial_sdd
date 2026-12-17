import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import type {
  ActiveStatus,
  CreateSectorZoneInput,
  SectorZone,
  SectorZoneTreeNode,
  UpdateSectorZoneInput,
  UpdateSectorZoneStatusInput,
  Vocabulary,
  VocabularyType
} from "./types.js";

export const SECTORS_QUERY_KEY = ["referentials", "sectors"] as const;
export const ENTITY_TYPE_VOCABULARIES_QUERY_KEY = [
  "referentials",
  "vocabularies",
  "TYPE_ENTITE"
] as const;

export interface SectorsFilterParams {
  search?: string;
  type_entite_id?: string;
  statut?: ActiveStatus;
}

function buildSectorsQueryString(filters: SectorsFilterParams): string {
  const qs = new URLSearchParams();
  if (filters.search && filters.search.trim().length > 0) {
    qs.set("search", filters.search.trim());
  }
  if (filters.type_entite_id) {
    qs.set("type_entite_id", filters.type_entite_id);
  }
  if (filters.statut) {
    qs.set("statut", filters.statut);
  }
  return qs.toString();
}

export function useSectorsTreeQuery(filters: SectorsFilterParams = {}) {
  return useQuery({
    queryKey: [...SECTORS_QUERY_KEY, "tree", filters],
    queryFn: async () => {
      const suffix = buildSectorsQueryString(filters);
      const res = await apiRequest<{ data: SectorZoneTreeNode[] }>(
        `/api/referentials/sectors/tree${suffix ? `?${suffix}` : ""}`
      );
      return res.data;
    }
  });
}

export function useSectorsListQuery(filters: SectorsFilterParams = {}) {
  return useQuery({
    queryKey: [...SECTORS_QUERY_KEY, "list", filters],
    queryFn: async () => {
      const suffix = buildSectorsQueryString(filters);
      const res = await apiRequest<{ data: SectorZone[] }>(
        `/api/referentials/sectors${suffix ? `?${suffix}` : ""}`
      );
      return res.data;
    }
  });
}

export function useEntityTypeVocabulariesQuery() {
  return useQuery({
    queryKey: ENTITY_TYPE_VOCABULARIES_QUERY_KEY,
    queryFn: async (): Promise<Vocabulary[]> => {
      const typesRes = await apiRequest<{ data: VocabularyType[] }>(
        "/api/referentials/vocabulary-types"
      );
      const entityType = typesRes.data.find((vt) => vt.code === "TYPE_ENTITE");
      if (!entityType) {
        return [];
      }
      const vocabsRes = await apiRequest<{ data: Vocabulary[] }>(
        `/api/referentials/vocabularies?type_vocabulaire_id=${encodeURIComponent(entityType.id)}`
      );
      return vocabsRes.data;
    }
  });
}

export function useCreateSectorMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateSectorZoneInput) =>
      apiRequest<SectorZone>("/api/referentials/sectors", {
        method: "POST",
        body: input
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SECTORS_QUERY_KEY });
    }
  });
}

export function useUpdateSectorMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, ...payload }: UpdateSectorZoneInput) =>
      apiRequest<SectorZone>(`/api/referentials/sectors/${id}`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SECTORS_QUERY_KEY });
    }
  });
}

export function useUpdateSectorStatusMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, ...payload }: UpdateSectorZoneStatusInput) =>
      apiRequest<SectorZone>(`/api/referentials/sectors/${id}/status`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SECTORS_QUERY_KEY });
    }
  });
}
