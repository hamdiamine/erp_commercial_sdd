import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import { CLIENT_360_QUERY_KEY } from "./client-360/hooks.js";
import type {
  CreateCustomerInput,
  Customer,
  CustomerStatus,
  PaginatedCustomersResponse,
  RiskLevel,
  UpdateCustomerInput,
  UpdateCustomerStatusInput
} from "./types.js";

export const CUSTOMERS_QUERY_KEY = ["referentials", "customers"] as const;

export interface CustomersFilterParams {
  search?: string;
  categorie_client_id?: string;
  secteur_zone_id?: string;
  niveau_risque?: RiskLevel;
  statut?: CustomerStatus;
  page?: number;
  limit?: number;
}

function buildQueryString(filters: CustomersFilterParams): string {
  const qs = new URLSearchParams();
  if (filters.search && filters.search.trim().length > 0) {
    qs.set("search", filters.search.trim());
  }
  if (filters.categorie_client_id) {
    qs.set("categorie_client_id", filters.categorie_client_id);
  }
  if (filters.secteur_zone_id) {
    qs.set("secteur_zone_id", filters.secteur_zone_id);
  }
  if (filters.niveau_risque) {
    qs.set("niveau_risque", filters.niveau_risque);
  }
  if (filters.statut) {
    qs.set("statut", filters.statut);
  }
  if (filters.page) {
    qs.set("page", String(filters.page));
  }
  if (filters.limit) {
    qs.set("limit", String(filters.limit));
  }
  return qs.toString();
}

export function useCustomersQuery(filters: CustomersFilterParams = {}, enabled = true) {
  return useQuery({
    queryKey: [...CUSTOMERS_QUERY_KEY, filters],
    enabled,
    queryFn: async () => {
      const suffix = buildQueryString(filters);
      return apiRequest<PaginatedCustomersResponse>(
        `/api/referentials/customers${suffix ? `?${suffix}` : ""}`
      );
    }
  });
}

export function useCustomerQuery(id: string | null) {
  return useQuery({
    queryKey: [...CUSTOMERS_QUERY_KEY, "detail", id],
    queryFn: () => apiRequest<Customer>(`/api/referentials/customers/${id}`),
    enabled: Boolean(id)
  });
}

export function useCreateCustomerMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateCustomerInput) =>
      apiRequest<Customer>("/api/referentials/customers", {
        method: "POST",
        body: input
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CUSTOMERS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: CLIENT_360_QUERY_KEY });
    }
  });
}

export function useUpdateCustomerMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdateCustomerInput) =>
      apiRequest<Customer>(`/api/referentials/customers/${id}`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CUSTOMERS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: CLIENT_360_QUERY_KEY });
    }
  });
}

export function useUpdateCustomerStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdateCustomerStatusInput) =>
      apiRequest<Customer>(`/api/referentials/customers/${id}/status`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CUSTOMERS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: CLIENT_360_QUERY_KEY });
    }
  });
}
