import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import type {
  ActiveStatus,
  CharacteristicProfile,
  CreateCharacteristicProfileInput,
  PaginatedCharacteristicProfiles,
  ResolvedCharacteristicProfile,
  UpdateCharacteristicProfileInput,
  UpdateCharacteristicProfileStatusInput
} from "./types.js";

export const CHARACTERISTIC_PROFILES_QUERY_KEY = [
  "referentials",
  "characteristic-profiles"
] as const;

export const RESOLVED_CHARACTERISTIC_PROFILE_QUERY_KEY = [
  "referentials",
  "characteristic-profiles",
  "resolve"
] as const;

export interface CharacteristicProfilesFilters {
  typeArticleId?: string;
  marqueId?: string;
  modeleId?: string;
  statut?: ActiveStatus | "";
  q?: string;
  page?: number;
  limit?: number;
}

export function useCharacteristicProfilesQuery(filters: CharacteristicProfilesFilters) {
  const params = new URLSearchParams();
  if (filters.typeArticleId) params.set("type_article_id", filters.typeArticleId);
  if (filters.marqueId) params.set("marque_id", filters.marqueId);
  if (filters.modeleId) params.set("modele_id", filters.modeleId);
  if (filters.statut) params.set("statut", filters.statut);
  if (filters.q && filters.q.trim().length > 0) params.set("q", filters.q.trim());
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));

  const qs = params.toString();

  return useQuery({
    queryKey: [
      ...CHARACTERISTIC_PROFILES_QUERY_KEY,
      filters.typeArticleId ?? "",
      filters.marqueId ?? "",
      filters.modeleId ?? "",
      filters.statut ?? "",
      filters.q ?? "",
      filters.page ?? 1,
      filters.limit ?? 20
    ],
    queryFn: async () => {
      const url = qs
        ? `/api/referentials/characteristic-profiles?${qs}`
        : "/api/referentials/characteristic-profiles";
      return apiRequest<PaginatedCharacteristicProfiles>(url);
    }
  });
}

export function useResolveCharacteristicProfileQuery(params: {
  typeArticleId?: string | null;
  marqueId?: string | null;
  modeleId?: string | null;
  enabled?: boolean;
}) {
  const search = new URLSearchParams();
  if (params.typeArticleId) search.set("typeArticleId", params.typeArticleId);
  if (params.marqueId) search.set("marqueId", params.marqueId);
  if (params.modeleId && params.marqueId) search.set("modeleId", params.modeleId);

  const isEnabled =
    (params.enabled ?? true) && Boolean(params.typeArticleId && params.typeArticleId.length > 0);

  return useQuery({
    queryKey: [
      ...RESOLVED_CHARACTERISTIC_PROFILE_QUERY_KEY,
      params.typeArticleId ?? "",
      params.marqueId ?? "",
      params.marqueId ? (params.modeleId ?? "") : ""
    ],
    enabled: isEnabled,
    queryFn: async () => {
      return apiRequest<ResolvedCharacteristicProfile>(
        `/api/referentials/characteristic-profiles/resolve?${search.toString()}`
      );
    }
  });
}

export function useCreateCharacteristicProfileMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateCharacteristicProfileInput) => {
      return apiRequest<CharacteristicProfile>("/api/referentials/characteristic-profiles", {
        method: "POST",
        body: input
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: CHARACTERISTIC_PROFILES_QUERY_KEY });
      await queryClient.invalidateQueries({ queryKey: RESOLVED_CHARACTERISTIC_PROFILE_QUERY_KEY });
    }
  });
}

export function useUpdateCharacteristicProfileMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: UpdateCharacteristicProfileInput) => {
      const { id, ...body } = input;
      return apiRequest<CharacteristicProfile>(`/api/referentials/characteristic-profiles/${id}`, {
        method: "PATCH",
        body
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: CHARACTERISTIC_PROFILES_QUERY_KEY });
      await queryClient.invalidateQueries({ queryKey: RESOLVED_CHARACTERISTIC_PROFILE_QUERY_KEY });
    }
  });
}

export function useUpdateCharacteristicProfileStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: UpdateCharacteristicProfileStatusInput) => {
      const { id, ...body } = input;
      return apiRequest<CharacteristicProfile>(
        `/api/referentials/characteristic-profiles/${id}/status`,
        {
          method: "PATCH",
          body
        }
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: CHARACTERISTIC_PROFILES_QUERY_KEY });
      await queryClient.invalidateQueries({ queryKey: RESOLVED_CHARACTERISTIC_PROFILE_QUERY_KEY });
    }
  });
}
