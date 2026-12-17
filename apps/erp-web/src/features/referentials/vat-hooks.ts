import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import type {
  ActiveStatus,
  CreateVatRateInput,
  UpdateVatRateInput,
  UpdateVatRateStatusInput,
  VatRate
} from "./types.js";

export const VAT_QUERY_KEY = ["referentials", "vat"] as const;

export interface VatFilterParams {
  q?: string;
  statut?: ActiveStatus;
}

function buildVatQueryString(filters: VatFilterParams): string {
  const qs = new URLSearchParams();
  if (filters.q && filters.q.trim().length > 0) {
    qs.set("q", filters.q.trim());
  }
  if (filters.statut) {
    qs.set("statut", filters.statut);
  }
  return qs.toString();
}

export function useVatRatesQuery(filters: VatFilterParams = {}) {
  return useQuery({
    queryKey: [...VAT_QUERY_KEY, filters],
    queryFn: async () => {
      const suffix = buildVatQueryString(filters);
      const res = await apiRequest<{ data: VatRate[] }>(
        `/api/referentials/vat${suffix ? `?${suffix}` : ""}`
      );
      return res.data;
    }
  });
}

export function useCreateVatRateMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateVatRateInput) =>
      apiRequest<VatRate>("/api/referentials/vat", {
        method: "POST",
        body: input
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: VAT_QUERY_KEY });
    }
  });
}

export function useUpdateVatRateMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdateVatRateInput) =>
      apiRequest<VatRate>(`/api/referentials/vat/${id}`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: VAT_QUERY_KEY });
    }
  });
}

export function useUpdateVatRateStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdateVatRateStatusInput) =>
      apiRequest<VatRate>(`/api/referentials/vat/${id}/status`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: VAT_QUERY_KEY });
    }
  });
}
