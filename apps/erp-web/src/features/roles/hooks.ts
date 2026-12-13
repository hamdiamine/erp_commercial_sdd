import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import type { PermissionsCatalogResponse, RoleDto } from "../../lib/types.js";
import { AUTH_ME_QUERY_KEY } from "../auth/use-permissions.js";

export const ROLES_QUERY_KEY = ["roles"] as const;
export const PERMISSIONS_CATALOG_QUERY_KEY = ["permissions", "catalog"] as const;

export function useRolesQuery(enabled = true) {
  return useQuery({
    queryKey: ROLES_QUERY_KEY,
    queryFn: async () => {
      const res = await apiRequest<{ data: RoleDto[] }>("/api/roles");
      return res.data;
    },
    enabled
  });
}

export function usePermissionsCatalogQuery(enabled = true) {
  return useQuery({
    queryKey: PERMISSIONS_CATALOG_QUERY_KEY,
    queryFn: () => apiRequest<PermissionsCatalogResponse>("/api/permissions"),
    enabled,
    staleTime: 10 * 60_000
  });
}

export function useCreateRoleMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { name: string; description?: string | null; permission_codes?: string[] }) =>
      apiRequest<RoleDto>("/api/roles", {
        method: "POST",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ROLES_QUERY_KEY });
    }
  });
}

export function useUpdateRoleMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: string;
      name?: string | undefined;
      description?: string | null | undefined;
    }) =>
      apiRequest<RoleDto>(`/api/roles/${id}`, {
        method: "PATCH",
        body
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ROLES_QUERY_KEY });
    }
  });
}

export function useUpdateRolePermissionsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, permission_codes }: { id: string; permission_codes: string[] }) =>
      apiRequest<RoleDto>(`/api/roles/${id}/permissions`, {
        method: "PUT",
        body: { permission_codes }
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ROLES_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: AUTH_ME_QUERY_KEY });
    }
  });
}

export function useDeleteRoleMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<void>(`/api/roles/${id}`, {
        method: "DELETE"
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ROLES_QUERY_KEY });
    }
  });
}
