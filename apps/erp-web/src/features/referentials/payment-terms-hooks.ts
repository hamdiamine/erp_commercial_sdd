import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import type {
  ActiveStatus,
  CreatePaymentTermInput,
  DueDateBase,
  PaymentMethod,
  PaymentTerm,
  UpdatePaymentTermInput,
  UpdatePaymentTermStatusInput
} from "./types.js";

export const PAYMENT_TERMS_QUERY_KEY = ["referentials", "payment-terms"] as const;

export interface PaymentTermsFilterParams {
  q?: string;
  mode_reglement?: PaymentMethod;
  base_calcul_echeance?: DueDateBase;
  statut?: ActiveStatus;
}

function buildPaymentTermsQueryString(filters: PaymentTermsFilterParams): string {
  const qs = new URLSearchParams();
  if (filters.q && filters.q.trim().length > 0) {
    qs.set("q", filters.q.trim());
  }
  if (filters.mode_reglement) {
    qs.set("mode_reglement", filters.mode_reglement);
  }
  if (filters.base_calcul_echeance) {
    qs.set("base_calcul_echeance", filters.base_calcul_echeance);
  }
  if (filters.statut) {
    qs.set("statut", filters.statut);
  }
  return qs.toString();
}

export function usePaymentTermsQuery(filters: PaymentTermsFilterParams = {}) {
  return useQuery({
    queryKey: [...PAYMENT_TERMS_QUERY_KEY, filters],
    queryFn: async () => {
      const suffix = buildPaymentTermsQueryString(filters);
      const res = await apiRequest<{ data: PaymentTerm[] }>(
        `/api/referentials/payment-terms${suffix ? `?${suffix}` : ""}`
      );
      return res.data;
    }
  });
}

export function useCreatePaymentTermMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePaymentTermInput) =>
      apiRequest<PaymentTerm>("/api/referentials/payment-terms", {
        method: "POST",
        body: input
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PAYMENT_TERMS_QUERY_KEY });
    }
  });
}

export function useUpdatePaymentTermMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdatePaymentTermInput) =>
      apiRequest<PaymentTerm>(`/api/referentials/payment-terms/${id}`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PAYMENT_TERMS_QUERY_KEY });
    }
  });
}

export function useUpdatePaymentTermStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdatePaymentTermStatusInput) =>
      apiRequest<PaymentTerm>(`/api/referentials/payment-terms/${id}/status`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PAYMENT_TERMS_QUERY_KEY });
    }
  });
}
