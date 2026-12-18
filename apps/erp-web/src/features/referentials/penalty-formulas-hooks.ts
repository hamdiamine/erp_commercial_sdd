import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import type {
  ActiveStatus,
  CreatePenaltyFormulaInput,
  PenaltyFormula,
  SimulatePenaltyFormulaInput,
  SimulatePenaltyFormulaResponse,
  UpdatePenaltyFormulaInput,
  UpdatePenaltyFormulaStatusInput
} from "./types.js";

export const PENALTY_FORMULAS_QUERY_KEY = ["referentials", "penalty-formulas"] as const;

export interface PenaltyFormulasFilterParams {
  q?: string;
  statut?: ActiveStatus;
}

function buildPenaltyFormulasQueryString(filters: PenaltyFormulasFilterParams): string {
  const qs = new URLSearchParams();
  if (filters.q && filters.q.trim().length > 0) {
    qs.set("q", filters.q.trim());
  }
  if (filters.statut) {
    qs.set("statut", filters.statut);
  }
  return qs.toString();
}

export function usePenaltyFormulasQuery(filters: PenaltyFormulasFilterParams = {}) {
  return useQuery({
    queryKey: [...PENALTY_FORMULAS_QUERY_KEY, filters],
    queryFn: async () => {
      const suffix = buildPenaltyFormulasQueryString(filters);
      const res = await apiRequest<{ data: PenaltyFormula[] }>(
        `/api/referentials/penalty-formulas${suffix ? `?${suffix}` : ""}`
      );
      return res.data;
    }
  });
}

export function useCreatePenaltyFormulaMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePenaltyFormulaInput) =>
      apiRequest<PenaltyFormula>("/api/referentials/penalty-formulas", {
        method: "POST",
        body: input
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PENALTY_FORMULAS_QUERY_KEY });
    }
  });
}

export function useUpdatePenaltyFormulaMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdatePenaltyFormulaInput) =>
      apiRequest<PenaltyFormula>(`/api/referentials/penalty-formulas/${id}`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PENALTY_FORMULAS_QUERY_KEY });
    }
  });
}

export function useUpdatePenaltyFormulaStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdatePenaltyFormulaStatusInput) =>
      apiRequest<PenaltyFormula>(`/api/referentials/penalty-formulas/${id}/status`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PENALTY_FORMULAS_QUERY_KEY });
    }
  });
}

export function useSimulatePenaltyFormulaMutation() {
  return useMutation({
    mutationFn: (input: SimulatePenaltyFormulaInput) =>
      apiRequest<SimulatePenaltyFormulaResponse>("/api/referentials/penalty-formulas/simulate", {
        method: "POST",
        body: input
      })
  });
}
