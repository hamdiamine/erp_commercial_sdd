import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../../lib/api-client.js";
import type { SectorEntityType, SectorStatus } from "./constants.js";

export interface SectorZoneDto {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  type_entite: SectorEntityType;
  gouvernorat: string;
  parent_id: string | null;
  responsable_user_id: string | null;
  statut: SectorStatus;
  description: string | null;
  children_count: number;
  is_code_immutable: boolean;
  version_lock: number;
}

export interface SectorZoneTreeNodeDto extends SectorZoneDto {
  children: SectorZoneTreeNodeDto[];
}

export interface SectorFilters {
  search?: string;
  type_entite?: SectorEntityType | "";
  gouvernorat?: string;
  statut?: SectorStatus | "";
}

export interface CreateSectorPayload {
  code: string;
  libelle_fr: string;
  libelle_ar?: string | null;
  type_entite: SectorEntityType;
  gouvernorat: string;
  parent_id?: string | null;
  responsable_user_id?: string | null;
  description?: string | null;
}

export interface UpdateSectorPayload {
  id: string;
  code?: string;
  libelle_fr?: string;
  libelle_ar?: string | null;
  type_entite?: SectorEntityType;
  gouvernorat?: string;
  parent_id?: string | null;
  responsable_user_id?: string | null;
  description?: string | null;
  version_lock?: number;
}

export interface UpdateSectorStatusPayload {
  id: string;
  statut: SectorStatus;
  version_lock?: number;
}

export const SECTORS_QUERY_KEY = ["referentials", "sectors"] as const;

function buildFilterQueryString(filters: SectorFilters): string {
  const qs = new URLSearchParams();
  if (filters.search && filters.search.trim().length > 0) {
    qs.set("search", filters.search.trim());
  }
  if (filters.type_entite) {
    qs.set("type_entite", filters.type_entite);
  }
  if (filters.gouvernorat && filters.gouvernorat.trim().length > 0) {
    qs.set("gouvernorat", filters.gouvernorat.trim());
  }
  if (filters.statut) {
    qs.set("statut", filters.statut);
  }
  const str = qs.toString();
  return str ? `?${str}` : "";
}

export function useSectorsTreeQuery(filters: SectorFilters) {
  return useQuery({
    queryKey: [...SECTORS_QUERY_KEY, "tree", filters],
    queryFn: async () => {
      const res = await apiRequest<{ data: SectorZoneTreeNodeDto[] }>(
        `/api/referentials/sectors/tree${buildFilterQueryString(filters)}`
      );
      return res.data;
    }
  });
}

export function useSectorsListQuery(filters: SectorFilters = {}) {
  return useQuery({
    queryKey: [...SECTORS_QUERY_KEY, "list", filters],
    queryFn: async () => {
      const res = await apiRequest<{ data: SectorZoneDto[] }>(
        `/api/referentials/sectors${buildFilterQueryString(filters)}`
      );
      return res.data;
    }
  });
}

export function useCreateSectorMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateSectorPayload) =>
      apiRequest<SectorZoneDto>("/api/referentials/sectors", {
        method: "POST",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SECTORS_QUERY_KEY });
    }
  });
}

export function useUpdateSectorMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: UpdateSectorPayload) =>
      apiRequest<SectorZoneDto>(`/api/referentials/sectors/${id}`, {
        method: "PATCH",
        body
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SECTORS_QUERY_KEY });
    }
  });
}

export function useUpdateSectorStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: UpdateSectorStatusPayload) =>
      apiRequest<SectorZoneDto>(`/api/referentials/sectors/${id}/status`, {
        method: "PATCH",
        body
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SECTORS_QUERY_KEY });
    }
  });
}
