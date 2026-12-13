import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import type { PaginatedUsersResponse, UserDto } from "../../lib/types.js";

export const USERS_QUERY_KEY = ["users"] as const;

export function useUsersQuery(params: { page: number; limit: number; search: string }) {
  return useQuery({
    queryKey: [...USERS_QUERY_KEY, params],
    queryFn: () => {
      const qs = new URLSearchParams({
        page: String(params.page),
        limit: String(params.limit)
      });
      if (params.search.trim().length > 0) {
        qs.set("search", params.search.trim());
      }
      return apiRequest<PaginatedUsersResponse>(`/api/users?${qs.toString()}`);
    }
  });
}

export interface CreateUserPayload {
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  preferred_language: "fr" | "ar";
  role_ids: string[];
}

export function useCreateUserMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateUserPayload) =>
      apiRequest<UserDto>("/api/users", {
        method: "POST",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: USERS_QUERY_KEY });
    }
  });
}

export interface UpdateUserPayload {
  id: string;
  first_name?: string | undefined;
  last_name?: string | undefined;
  preferred_language?: "fr" | "ar" | undefined;
  is_active?: boolean | undefined;
}

export function useUpdateUserMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: UpdateUserPayload) =>
      apiRequest<UserDto>(`/api/users/${id}`, {
        method: "PATCH",
        body
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: USERS_QUERY_KEY });
    }
  });
}

export function useUpdateUserRolesMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, role_ids }: { id: string; role_ids: string[] }) =>
      apiRequest<UserDto>(`/api/users/${id}/roles`, {
        method: "PUT",
        body: { role_ids }
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: USERS_QUERY_KEY });
    }
  });
}
