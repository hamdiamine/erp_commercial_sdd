import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import type {
  ActiveStatus,
  AssociateVocabularyChildrenInput,
  CreateVocabularyInput,
  DissociateVocabularyChildInput,
  UpdateVocabularyInput,
  UpdateVocabularyStatusInput,
  Vocabulary,
  VocabularyChildItem,
  VocabularyType
} from "./types.js";

export const VOCABULARY_TYPES_QUERY_KEY = ["referentials", "vocabulary-types"] as const;
export const VOCABULARIES_QUERY_KEY = ["referentials", "vocabularies"] as const;
export const VOCABULARY_CHILDREN_QUERY_KEY = ["referentials", "vocabulary-children"] as const;

export function useVocabularyTypesQuery() {
  return useQuery({
    queryKey: VOCABULARY_TYPES_QUERY_KEY,
    queryFn: async () => {
      const res = await apiRequest<{ data: VocabularyType[] }>(
        "/api/referentials/vocabulary-types"
      );
      return res.data;
    }
  });
}

export interface VocabulariesQueryFilters {
  typeId?: string;
  search?: string;
  statut?: ActiveStatus | "";
  enabled?: boolean;
}

export function useVocabulariesQuery(filters: VocabulariesQueryFilters) {
  const params = new URLSearchParams();
  if (filters.typeId) {
    params.set("type_vocabulaire_id", filters.typeId);
  }
  if (filters.search && filters.search.trim().length > 0) {
    params.set("search", filters.search.trim());
  }
  if (filters.statut) {
    params.set("statut", filters.statut);
  }

  const queryString = params.toString();
  const isEnabled = filters.enabled !== undefined ? filters.enabled : Boolean(filters.typeId);

  return useQuery({
    queryKey: [
      ...VOCABULARIES_QUERY_KEY,
      filters.typeId ?? "",
      filters.search ?? "",
      filters.statut ?? ""
    ],
    enabled: isEnabled,
    queryFn: async () => {
      const url = queryString
        ? `/api/referentials/vocabularies?${queryString}`
        : "/api/referentials/vocabularies";
      const res = await apiRequest<{ data: Vocabulary[] }>(url);
      return res.data;
    }
  });
}

export interface VocabularyChildrenQueryOptions {
  typeCode?: string;
  statut?: ActiveStatus;
}

export function useVocabularyChildrenQuery(
  parentId: string | null,
  options?: VocabularyChildrenQueryOptions
) {
  const params = new URLSearchParams();
  if (options?.typeCode) {
    params.set("type_code", options.typeCode);
  }
  if (options?.statut) {
    params.set("statut", options.statut);
  }
  const qs = params.toString();

  return useQuery({
    queryKey: [
      ...VOCABULARY_CHILDREN_QUERY_KEY,
      parentId ?? "",
      options?.typeCode ?? "",
      options?.statut ?? ""
    ],
    enabled: Boolean(parentId),
    queryFn: async () => {
      const url = qs
        ? `/api/referentials/vocabularies/${parentId ?? ""}/children?${qs}`
        : `/api/referentials/vocabularies/${parentId ?? ""}/children`;
      const res = await apiRequest<{ data: VocabularyChildItem[] }>(url);
      return res.data;
    }
  });
}

export function useCreateVocabularyMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateVocabularyInput) => {
      return apiRequest<Vocabulary>("/api/referentials/vocabularies", {
        method: "POST",
        body: input
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: VOCABULARIES_QUERY_KEY });
    }
  });
}

export function useUpdateVocabularyMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdateVocabularyInput) => {
      const { id, ...body } = input;
      return apiRequest<Vocabulary>(`/api/referentials/vocabularies/${id}`, {
        method: "PATCH",
        body
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: VOCABULARIES_QUERY_KEY });
      await queryClient.invalidateQueries({ queryKey: VOCABULARY_CHILDREN_QUERY_KEY });
    }
  });
}

export function useUpdateVocabularyStatusMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdateVocabularyStatusInput) => {
      const { id, ...body } = input;
      return apiRequest<Vocabulary>(`/api/referentials/vocabularies/${id}/status`, {
        method: "PATCH",
        body
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: VOCABULARIES_QUERY_KEY });
      await queryClient.invalidateQueries({ queryKey: VOCABULARY_CHILDREN_QUERY_KEY });
    }
  });
}

export function useAssociateVocabularyChildrenMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: AssociateVocabularyChildrenInput) => {
      const res = await apiRequest<{ data: VocabularyChildItem[] }>(
        `/api/referentials/vocabularies/${input.parentId}/children`,
        {
          method: "POST",
          body: { childIds: input.childIds }
        }
      );
      return res.data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: VOCABULARIES_QUERY_KEY });
      await queryClient.invalidateQueries({ queryKey: VOCABULARY_CHILDREN_QUERY_KEY });
    }
  });
}

export function useDissociateVocabularyChildMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: DissociateVocabularyChildInput) => {
      await apiRequest<void>(
        `/api/referentials/vocabularies/${input.parentId}/children/${input.childId}`,
        {
          method: "DELETE"
        }
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: VOCABULARIES_QUERY_KEY });
      await queryClient.invalidateQueries({ queryKey: VOCABULARY_CHILDREN_QUERY_KEY });
    }
  });
}
