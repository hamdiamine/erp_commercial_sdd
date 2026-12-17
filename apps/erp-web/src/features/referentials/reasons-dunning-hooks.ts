import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import type {
  ActiveStatus,
  CreateReasonActionInput,
  ReasonAction,
  ReasonUsageCategory,
  UpdateReasonActionInput,
  UpdateReasonActionStatusInput
} from "./types.js";

export const REASONS_DUNNING_QUERY_KEY = ["referentials", "reasons-dunning"] as const;

export interface ReasonsDunningFilterParams {
  categorie_usage?: ReasonUsageCategory;
  q?: string;
  statut?: ActiveStatus;
}

function buildReasonsDunningQueryString(filters: ReasonsDunningFilterParams): string {
  const qs = new URLSearchParams();
  if (filters.categorie_usage) {
    qs.set("categorie_usage", filters.categorie_usage);
  }
  if (filters.q && filters.q.trim().length > 0) {
    qs.set("q", filters.q.trim());
  }
  if (filters.statut) {
    qs.set("statut", filters.statut);
  }
  return qs.toString();
}

export function useReasonsDunningQuery(filters: ReasonsDunningFilterParams = {}) {
  return useQuery({
    queryKey: [...REASONS_DUNNING_QUERY_KEY, filters],
    queryFn: async () => {
      const suffix = buildReasonsDunningQueryString(filters);
      const res = await apiRequest<{ data: ReasonAction[] }>(
        `/api/referentials/reasons-dunning${suffix ? `?${suffix}` : ""}`
      );
      return res.data;
    }
  });
}

export function useCreateReasonActionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateReasonActionInput) =>
      apiRequest<ReasonAction>("/api/referentials/reasons-dunning", {
        method: "POST",
        body: input
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: REASONS_DUNNING_QUERY_KEY });
    }
  });
}

export function useUpdateReasonActionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdateReasonActionInput) =>
      apiRequest<ReasonAction>(`/api/referentials/reasons-dunning/${id}`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: REASONS_DUNNING_QUERY_KEY });
    }
  });
}

export function useUpdateReasonActionStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdateReasonActionStatusInput) =>
      apiRequest<ReasonAction>(`/api/referentials/reasons-dunning/${id}/status`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: REASONS_DUNNING_QUERY_KEY });
    }
  });
}
