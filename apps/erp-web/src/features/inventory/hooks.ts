import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import type { ActiveStatus } from "../referentials/types.js";
import type {
  CreateManualStockMovementInput,
  CreateSupplierInput,
  CreateWarehouseInput,
  PaginatedSuppliersResponse,
  ReverseStockMovementInput,
  StockLevelsResponse,
  StockMovementDirection,
  StockMovementMutationResponse,
  StockMovementsResponse,
  StockMovementType,
  Supplier,
  SupplierCategory,
  UpdateSupplierInput,
  UpdateWarehouseInput,
  Warehouse,
  WarehouseType
} from "./types.js";

export const SUPPLIERS_QUERY_KEY = ["referentials", "suppliers"] as const;
export const WAREHOUSES_QUERY_KEY = ["inventory", "warehouses"] as const;
export const STOCK_LEVELS_QUERY_KEY = ["inventory", "stock-levels"] as const;
export const STOCK_MOVEMENTS_QUERY_KEY = ["inventory", "stock-movements"] as const;

export interface SuppliersFilterParams {
  search?: string;
  categorie_fournisseur?: SupplierCategory;
  statut?: ActiveStatus;
  page?: number;
  limit?: number;
}

export function useSuppliersQuery(filters: SuppliersFilterParams = {}) {
  return useQuery({
    queryKey: [...SUPPLIERS_QUERY_KEY, filters],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (filters.search?.trim()) qs.set("search", filters.search.trim());
      if (filters.categorie_fournisseur) {
        qs.set("categorie_fournisseur", filters.categorie_fournisseur);
      }
      if (filters.statut) qs.set("statut", filters.statut);
      if (filters.page) qs.set("page", String(filters.page));
      if (filters.limit) qs.set("limit", String(filters.limit));
      const suffix = qs.toString();
      return apiRequest<PaginatedSuppliersResponse>(
        `/api/referentials/suppliers${suffix ? `?${suffix}` : ""}`
      );
    }
  });
}

export function useSupplierQuery(id: string | null) {
  return useQuery({
    queryKey: [...SUPPLIERS_QUERY_KEY, "detail", id],
    queryFn: () => apiRequest<Supplier>(`/api/referentials/suppliers/${id}`),
    enabled: Boolean(id)
  });
}

export function useCreateSupplierMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateSupplierInput) =>
      apiRequest<Supplier>("/api/referentials/suppliers", {
        method: "POST",
        body: input
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SUPPLIERS_QUERY_KEY });
    }
  });
}

export function useUpdateSupplierMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdateSupplierInput) =>
      apiRequest<Supplier>(`/api/referentials/suppliers/${id}`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SUPPLIERS_QUERY_KEY });
    }
  });
}

export function useUpdateSupplierStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      statut,
      version_lock
    }: {
      id: string;
      statut: ActiveStatus;
      version_lock?: number;
    }) =>
      apiRequest<Supplier>(`/api/referentials/suppliers/${id}/status`, {
        method: "PATCH",
        body: { statut, ...(version_lock !== undefined ? { version_lock } : {}) }
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SUPPLIERS_QUERY_KEY });
    }
  });
}

export interface WarehousesFilterParams {
  statut?: ActiveStatus;
  type_depot?: WarehouseType;
  search?: string;
}

export function useWarehousesQuery(filters: WarehousesFilterParams = {}) {
  return useQuery({
    queryKey: [...WAREHOUSES_QUERY_KEY, filters],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (filters.statut) qs.set("statut", filters.statut);
      if (filters.type_depot) qs.set("type_depot", filters.type_depot);
      if (filters.search?.trim()) qs.set("search", filters.search.trim());
      const suffix = qs.toString();
      const res = await apiRequest<{ data: Warehouse[] }>(
        `/api/inventory/warehouses${suffix ? `?${suffix}` : ""}`
      );
      return res.data;
    }
  });
}

export function useCreateWarehouseMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateWarehouseInput) =>
      apiRequest<Warehouse>("/api/inventory/warehouses", {
        method: "POST",
        body: input
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: WAREHOUSES_QUERY_KEY });
    }
  });
}

export function useUpdateWarehouseMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdateWarehouseInput) =>
      apiRequest<Warehouse>(`/api/inventory/warehouses/${id}`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: WAREHOUSES_QUERY_KEY });
    }
  });
}

export function useUpdateWarehouseStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      statut,
      version_lock
    }: {
      id: string;
      statut: ActiveStatus;
      version_lock?: number;
    }) =>
      apiRequest<Warehouse>(`/api/inventory/warehouses/${id}/status`, {
        method: "PATCH",
        body: { statut, ...(version_lock !== undefined ? { version_lock } : {}) }
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: WAREHOUSES_QUERY_KEY });
    }
  });
}

export function useSetDefaultWarehouseMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<Warehouse>(`/api/inventory/warehouses/${id}/set-default`, {
        method: "PATCH",
        body: {}
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: WAREHOUSES_QUERY_KEY });
    }
  });
}

export interface StockLevelsFilterParams {
  depot_id?: string;
  article_id?: string;
  search?: string;
  alert_only?: boolean;
  non_zero_only?: boolean;
  page?: number;
  limit?: number;
}

export function useStockLevelsQuery(filters: StockLevelsFilterParams = {}) {
  return useQuery({
    queryKey: [...STOCK_LEVELS_QUERY_KEY, filters],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (filters.depot_id) qs.set("depot_id", filters.depot_id);
      if (filters.article_id) qs.set("article_id", filters.article_id);
      if (filters.search?.trim()) qs.set("search", filters.search.trim());
      if (filters.alert_only) qs.set("alert_only", "true");
      if (filters.non_zero_only) qs.set("non_zero_only", "true");
      if (filters.page) qs.set("page", String(filters.page));
      if (filters.limit) qs.set("limit", String(filters.limit));
      const suffix = qs.toString();
      return apiRequest<StockLevelsResponse>(
        `/api/inventory/stock${suffix ? `?${suffix}` : ""}`
      );
    }
  });
}

export interface StockMovementsFilterParams {
  depot_id?: string;
  article_id?: string;
  type_mouvement?: StockMovementType;
  sens?: StockMovementDirection;
  date_from?: string;
  date_to?: string;
  page?: number;
  limit?: number;
}

export function useStockMovementsQuery(filters: StockMovementsFilterParams = {}) {
  return useQuery({
    queryKey: [...STOCK_MOVEMENTS_QUERY_KEY, filters],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (filters.depot_id) qs.set("depot_id", filters.depot_id);
      if (filters.article_id) qs.set("article_id", filters.article_id);
      if (filters.type_mouvement) qs.set("type_mouvement", filters.type_mouvement);
      if (filters.sens) qs.set("sens", filters.sens);
      if (filters.date_from) qs.set("date_from", filters.date_from);
      if (filters.date_to) qs.set("date_to", filters.date_to);
      if (filters.page) qs.set("page", String(filters.page));
      if (filters.limit) qs.set("limit", String(filters.limit));
      const suffix = qs.toString();
      return apiRequest<StockMovementsResponse>(
        `/api/inventory/movements${suffix ? `?${suffix}` : ""}`
      );
    }
  });
}

export function useCreateManualStockMovementMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateManualStockMovementInput) =>
      apiRequest<StockMovementMutationResponse>("/api/inventory/movements/manual", {
        method: "POST",
        body: input
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: STOCK_LEVELS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: STOCK_MOVEMENTS_QUERY_KEY });
    }
  });
}

export function useReverseStockMovementMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ReverseStockMovementInput }) =>
      apiRequest<StockMovementMutationResponse>(`/api/inventory/movements/${id}/reverse`, {
        method: "POST",
        body: input
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: STOCK_LEVELS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: STOCK_MOVEMENTS_QUERY_KEY });
    }
  });
}
