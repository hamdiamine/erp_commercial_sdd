import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import type {
  ActiveStatus,
  CreateCustomerCategoryInput,
  CustomerCategory,
  RiskLevel,
  UpdateCustomerCategoryInput,
  UpdateCustomerCategoryStatusInput
} from "./types.js";

export const CUSTOMER_CATEGORIES_QUERY_KEY = ["referentials", "customer-categories"] as const;

export interface CustomerCategoriesFilterParams {
  search?: string;
  niveau_risque?: RiskLevel;
  statut?: ActiveStatus;
}

function buildQueryString(filters: CustomerCategoriesFilterParams): string {
  const qs = new URLSearchParams();
  if (filters.search && filters.search.trim().length > 0) {
    qs.set("search", filters.search.trim());
  }
  if (filters.niveau_risque) {
    qs.set("niveau_risque", filters.niveau_risque);
  }
  if (filters.statut) {
    qs.set("statut", filters.statut);
  }
  return qs.toString();
}

export function useCustomerCategoriesQuery(filters: CustomerCategoriesFilterParams = {}) {
  return useQuery({
    queryKey: [...CUSTOMER_CATEGORIES_QUERY_KEY, filters],
    queryFn: async () => {
      const suffix = buildQueryString(filters);
      const res = await apiRequest<{ data: CustomerCategory[] }>(
        `/api/referentials/customer-categories${suffix ? `?${suffix}` : ""}`
      );
      return res.data;
    }
  });
}

export function useCreateCustomerCategoryMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateCustomerCategoryInput) =>
      apiRequest<CustomerCategory>("/api/referentials/customer-categories", {
        method: "POST",
        body: input
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CUSTOMER_CATEGORIES_QUERY_KEY });
    }
  });
}

export function useUpdateCustomerCategoryMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdateCustomerCategoryInput) =>
      apiRequest<CustomerCategory>(`/api/referentials/customer-categories/${id}`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CUSTOMER_CATEGORIES_QUERY_KEY });
    }
  });
}

export function useUpdateCustomerCategoryStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdateCustomerCategoryStatusInput) =>
      apiRequest<CustomerCategory>(`/api/referentials/customer-categories/${id}/status`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CUSTOMER_CATEGORIES_QUERY_KEY });
    }
  });
}
