import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import type { ActiveStatus } from "../referentials/types.js";
import type {
  CreateManualStockMovementInput,
  CreateStockInventoryInput,
  CreateStockTransferInput,
  CreateSupplierInput,
  CreateWarehouseInput,
  PaginatedSuppliersResponse,
  ReverseStockMovementInput,
  StockClosingDetailResponse,
  StockClosingsListResponse,
  StockClosingSummary,
  StockInventoriesResponse,
  StockInventory,
  StockInventoryStatus,
  StockLevelsResponse,
  StockMovementDirection,
  StockMovementMutationResponse,
  StockMovementsResponse,
  StockMovementType,
  StockTransfer,
  StockTransfersResponse,
  StockTransferStatus,
  Supplier,
  SupplierCategory,
  UpdateInventoryCountsInput,
  UpdateStockTransferInput,
  UpdateSupplierInput,
  UpdateWarehouseInput,
  ValidateStockTransferResponse,
  Warehouse,
  WarehouseType
} from "./types.js";

export const SUPPLIERS_QUERY_KEY = ["referentials", "suppliers"] as const;
export const WAREHOUSES_QUERY_KEY = ["inventory", "warehouses"] as const;
export const STOCK_LEVELS_QUERY_KEY = ["inventory", "stock-levels"] as const;
export const STOCK_MOVEMENTS_QUERY_KEY = ["inventory", "stock-movements"] as const;
export const STOCK_TRANSFERS_QUERY_KEY = ["inventory", "stock-transfers"] as const;
export const STOCK_INVENTORIES_QUERY_KEY = ["inventory", "stock-inventories"] as const;
export const STOCK_CLOSINGS_QUERY_KEY = ["inventory", "stock-closings"] as const;

export interface SuppliersFilterParams {
  search?: string;
  categorie_fournisseur?: SupplierCategory;
  statut?: ActiveStatus;
  page?: number;
  limit?: number;
}

export function useSuppliersQuery(filters: SuppliersFilterParams = {}, enabled = true) {
  return useQuery({
    queryKey: [...SUPPLIERS_QUERY_KEY, filters],
    enabled,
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

export function useWarehousesQuery(filters: WarehousesFilterParams = {}, enabled = true) {
  return useQuery({
    queryKey: [...WAREHOUSES_QUERY_KEY, filters],
    enabled,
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
  exercice?: number;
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
      if (filters.exercice !== undefined) qs.set("exercice", String(filters.exercice));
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

// ============================================================================
// Lot 1B: Transfers, Physical Inventories & Fiscal Year Closings
// ============================================================================

export interface StockTransfersFilterParams {
  statut?: StockTransferStatus;
  depot_source_id?: string;
  depot_destination_id?: string;
  date_from?: string;
  date_to?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export function useStockTransfersQuery(filters: StockTransfersFilterParams = {}) {
  return useQuery({
    queryKey: [...STOCK_TRANSFERS_QUERY_KEY, filters],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (filters.statut) qs.set("statut", filters.statut);
      if (filters.depot_source_id) qs.set("depot_source_id", filters.depot_source_id);
      if (filters.depot_destination_id) qs.set("depot_destination_id", filters.depot_destination_id);
      if (filters.date_from) qs.set("date_from", filters.date_from);
      if (filters.date_to) qs.set("date_to", filters.date_to);
      if (filters.search?.trim()) qs.set("search", filters.search.trim());
      if (filters.page) qs.set("page", String(filters.page));
      if (filters.limit) qs.set("limit", String(filters.limit));
      const suffix = qs.toString();
      return apiRequest<StockTransfersResponse>(
        `/api/inventory/transfers${suffix ? `?${suffix}` : ""}`
      );
    }
  });
}

export function useStockTransferQuery(id: string | null) {
  return useQuery({
    queryKey: [...STOCK_TRANSFERS_QUERY_KEY, "detail", id],
    queryFn: () => apiRequest<StockTransfer>(`/api/inventory/transfers/${id}`),
    enabled: Boolean(id)
  });
}

export function useCreateStockTransferMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateStockTransferInput) =>
      apiRequest<StockTransfer>("/api/inventory/transfers", {
        method: "POST",
        body: input
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: STOCK_TRANSFERS_QUERY_KEY });
    }
  });
}

export function useUpdateStockTransferMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: UpdateStockTransferInput) =>
      apiRequest<StockTransfer>(`/api/inventory/transfers/${id}`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: STOCK_TRANSFERS_QUERY_KEY });
    }
  });
}

export function useValidateStockTransferMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<ValidateStockTransferResponse>(`/api/inventory/transfers/${id}/validate`, {
        method: "POST",
        body: {}
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: STOCK_TRANSFERS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: STOCK_LEVELS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: STOCK_MOVEMENTS_QUERY_KEY });
    }
  });
}

export function useCancelStockTransferMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, motif }: { id: string; motif: string }) =>
      apiRequest<StockTransfer>(`/api/inventory/transfers/${id}/cancel`, {
        method: "POST",
        body: { motif }
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: STOCK_TRANSFERS_QUERY_KEY });
    }
  });
}

export interface StockInventoriesFilterParams {
  depot_id?: string;
  statut?: StockInventoryStatus;
  date_from?: string;
  date_to?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export function useStockInventoriesQuery(filters: StockInventoriesFilterParams = {}) {
  return useQuery({
    queryKey: [...STOCK_INVENTORIES_QUERY_KEY, filters],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (filters.depot_id) qs.set("depot_id", filters.depot_id);
      if (filters.statut) qs.set("statut", filters.statut);
      if (filters.date_from) qs.set("date_from", filters.date_from);
      if (filters.date_to) qs.set("date_to", filters.date_to);
      if (filters.search?.trim()) qs.set("search", filters.search.trim());
      if (filters.page) qs.set("page", String(filters.page));
      if (filters.limit) qs.set("limit", String(filters.limit));
      const suffix = qs.toString();
      return apiRequest<StockInventoriesResponse>(
        `/api/inventory/inventories${suffix ? `?${suffix}` : ""}`
      );
    }
  });
}

export function useStockInventoryQuery(id: string | null) {
  return useQuery({
    queryKey: [...STOCK_INVENTORIES_QUERY_KEY, "detail", id],
    queryFn: () => apiRequest<StockInventory>(`/api/inventory/inventories/${id}`),
    enabled: Boolean(id)
  });
}

export function useCreateStockInventoryMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateStockInventoryInput) =>
      apiRequest<StockInventory>("/api/inventory/inventories", {
        method: "POST",
        body: input
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: STOCK_INVENTORIES_QUERY_KEY });
    }
  });
}

export function useUpdateInventoryCountsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateInventoryCountsInput }) =>
      apiRequest<StockInventory>(`/api/inventory/inventories/${id}/counts`, {
        method: "PATCH",
        body: input
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: STOCK_INVENTORIES_QUERY_KEY });
    }
  });
}

export function useValidateStockInventoryMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<StockInventory>(`/api/inventory/inventories/${id}/validate`, {
        method: "POST",
        body: {}
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: STOCK_INVENTORIES_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: STOCK_LEVELS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: STOCK_MOVEMENTS_QUERY_KEY });
    }
  });
}

export function useCancelStockInventoryMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, motif }: { id: string; motif: string }) =>
      apiRequest<StockInventory>(`/api/inventory/inventories/${id}/cancel`, {
        method: "POST",
        body: { motif }
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: STOCK_INVENTORIES_QUERY_KEY });
    }
  });
}

export function useStockClosingsQuery() {
  return useQuery({
    queryKey: STOCK_CLOSINGS_QUERY_KEY,
    queryFn: () => apiRequest<StockClosingsListResponse>("/api/inventory/closings")
  });
}

export function useStockClosingDetailQuery(
  exercice: number | null,
  filters: { depot_id?: string; search?: string; page?: number; limit?: number } = {}
) {
  return useQuery({
    queryKey: [...STOCK_CLOSINGS_QUERY_KEY, "detail", exercice, filters],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (filters.depot_id) qs.set("depot_id", filters.depot_id);
      if (filters.search?.trim()) qs.set("search", filters.search.trim());
      if (filters.page) qs.set("page", String(filters.page));
      if (filters.limit) qs.set("limit", String(filters.limit));
      const suffix = qs.toString();
      return apiRequest<StockClosingDetailResponse>(
        `/api/inventory/closings/${exercice}${suffix ? `?${suffix}` : ""}`
      );
    },
    enabled: exercice !== null
  });
}

export function useCloseStockFiscalYearMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { exercice: number; date_cloture?: string }) =>
      apiRequest<StockClosingSummary>("/api/inventory/closings", {
        method: "POST",
        body: input
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: STOCK_CLOSINGS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: STOCK_LEVELS_QUERY_KEY });
    }
  });
}
