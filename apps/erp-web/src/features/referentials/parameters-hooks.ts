import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import type {
  GeneralParameter,
  GeneralParameterValueType,
  UpdateGeneralParameterInput
} from "./types.js";

export const PARAMETERS_QUERY_KEY = ["referentials", "parameters"] as const;

export interface ParametersQueryFilters {
  search?: string;
  type_valeur?: GeneralParameterValueType | "";
}

export function useGeneralParametersQuery(filters: ParametersQueryFilters) {
  const params = new URLSearchParams();
  if (filters.search && filters.search.trim().length > 0) {
    params.set("search", filters.search.trim());
  }
  if (filters.type_valeur) {
    params.set("type_valeur", filters.type_valeur);
  }
  const qs = params.toString();

  return useQuery({
    queryKey: [...PARAMETERS_QUERY_KEY, filters.search ?? "", filters.type_valeur ?? ""],
    queryFn: async () => {
      const res = await apiRequest<{ data: GeneralParameter[] }>(
        `/api/referentials/parameters${qs ? `?${qs}` : ""}`
      );
      return res.data;
    }
  });
}

export function useUpdateGeneralParameterMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdateGeneralParameterInput) => {
      const { id, ...body } = input;
      return apiRequest<GeneralParameter>(`/api/referentials/parameters/${id}`, {
        method: "PATCH",
        body
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: PARAMETERS_QUERY_KEY });
    }
  });
}
