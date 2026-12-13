import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import type { FiscalYearDto, TenantDto } from "../../lib/types.js";
import { AUTH_ME_QUERY_KEY } from "../auth/use-permissions.js";

export const TENANT_CURRENT_QUERY_KEY = ["tenants", "current"] as const;
export const FISCAL_YEARS_QUERY_KEY = ["fiscal-years"] as const;

export function useCurrentTenantQuery(enabled = true) {
  return useQuery({
    queryKey: TENANT_CURRENT_QUERY_KEY,
    queryFn: () => apiRequest<TenantDto>("/api/tenants/current"),
    enabled
  });
}

export interface UpdateTenantPayload {
  company_name?: string | undefined;
  tax_id?: string | undefined;
  rne_number?: string | null | undefined;
  bank_rib?: string | null | undefined;
  address?: string | null | undefined;
  logo_url?: string | null | undefined;
}

export function useUpdateTenantMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateTenantPayload) =>
      apiRequest<TenantDto>("/api/tenants/current", {
        method: "PATCH",
        body: payload
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(TENANT_CURRENT_QUERY_KEY, updated);
      void queryClient.invalidateQueries({ queryKey: AUTH_ME_QUERY_KEY });
    }
  });
}

export function useFiscalYearsQuery(enabled = true) {
  return useQuery({
    queryKey: FISCAL_YEARS_QUERY_KEY,
    queryFn: async () => {
      const res = await apiRequest<{ data: FiscalYearDto[] }>("/api/fiscal-years");
      return res.data;
    },
    enabled
  });
}

export interface CreateFiscalYearPayload {
  label: string;
  start_date: string;
  end_date: string;
  is_default: boolean;
}

export function useCreateFiscalYearMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateFiscalYearPayload) =>
      apiRequest<FiscalYearDto>("/api/fiscal-years", {
        method: "POST",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: FISCAL_YEARS_QUERY_KEY });
    }
  });
}
