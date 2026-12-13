import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  apiRequest,
  getAccessToken,
  setAccessToken,
  silentRefreshAccessToken
} from "../../lib/api-client.js";
import type { AuthTokenResponse, MeResponse } from "../../lib/types.js";

export const AUTH_ME_QUERY_KEY = ["auth", "me"] as const;

async function fetchMeWithBootstrapRefresh(): Promise<MeResponse | null> {
  if (!getAccessToken()) {
    const refreshed = await silentRefreshAccessToken();
    if (!refreshed) {
      return null;
    }
  }
  try {
    return await apiRequest<MeResponse>("/api/auth/me");
  } catch {
    setAccessToken(null);
    return null;
  }
}

export function useMeQuery() {
  return useQuery({
    queryKey: AUTH_ME_QUERY_KEY,
    queryFn: fetchMeWithBootstrapRefresh,
    staleTime: 60_000,
    retry: false
  });
}

export function usePermissions() {
  const query = useMeQuery();
  const permissions = query.data?.permissions ?? [];

  const permissionSet = React.useMemo(() => new Set(permissions), [permissions]);

  const hasPermission = React.useCallback(
    (code: string) => permissionSet.has(code),
    [permissionSet]
  );

  const hasAnyPermission = React.useCallback(
    (codes: readonly string[]) => codes.some((code) => permissionSet.has(code)),
    [permissionSet]
  );

  return {
    user: query.data?.user ?? null,
    tenant: query.data?.tenant ?? null,
    permissions,
    hasPermission,
    hasAnyPermission,
    isAuthenticated: Boolean(query.data?.user),
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch
  };
}

export function useLoginMutation() {
  const queryClient = useQueryClient();
  const { i18n } = useTranslation();

  return useMutation({
    mutationFn: async (input: { email: string; password: string; tenant_tax_id?: string }) => {
      const payload = {
        email: input.email,
        password: input.password,
        ...(input.tenant_tax_id && input.tenant_tax_id.trim().length > 0
          ? { tenant_tax_id: input.tenant_tax_id.trim() }
          : {})
      };
      const tokens = await apiRequest<AuthTokenResponse>("/api/auth/login", {
        method: "POST",
        body: payload,
        skipAuthRefresh: true
      });
      setAccessToken(tokens.access_token);
      const me = await apiRequest<MeResponse>("/api/auth/me");
      return me;
    },
    onSuccess: (me) => {
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, me);
      if (me.user.preferred_language !== i18n.language) {
        void i18n.changeLanguage(me.user.preferred_language);
      }
    }
  });
}

export function useLogoutMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      try {
        await apiRequest<void>("/api/auth/logout", {
          method: "POST",
          skipAuthRefresh: true
        });
      } finally {
        setAccessToken(null);
      }
    },
    onSettled: () => {
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, null);
      queryClient.clear();
    }
  });
}
