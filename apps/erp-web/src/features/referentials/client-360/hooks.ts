import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "../../../lib/api-client.js";
import type { Client360DashboardResponse, Client360StatementResponse } from "./types.js";

export const CLIENT_360_QUERY_KEY = ["clients", "360"] as const;

export function useClient360DashboardQuery(
  clientId: string | undefined,
  params: { dateFrom?: string; dateTo?: string } = {}
) {
  const qs = new URLSearchParams();
  if (params.dateFrom) qs.set("dateFrom", params.dateFrom);
  if (params.dateTo) qs.set("dateTo", params.dateTo);
  const suffix = qs.toString();

  return useQuery({
    queryKey: [...CLIENT_360_QUERY_KEY, "dashboard", clientId, params],
    enabled: Boolean(clientId),
    queryFn: () =>
      apiRequest<Client360DashboardResponse>(
        `/api/clients/${clientId}/dashboard${suffix ? `?${suffix}` : ""}`
      )
  });
}

export function useClient360StatementQuery(
  clientId: string | undefined,
  params: { dateFrom?: string; dateTo?: string; page?: number; limit?: number } = {},
  enabled = true
) {
  const qs = new URLSearchParams();
  if (params.dateFrom) qs.set("dateFrom", params.dateFrom);
  if (params.dateTo) qs.set("dateTo", params.dateTo);
  if (params.page) qs.set("page", String(params.page));
  if (params.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString();

  return useQuery({
    queryKey: [...CLIENT_360_QUERY_KEY, "statement", clientId, params],
    enabled: enabled && Boolean(clientId),
    queryFn: () =>
      apiRequest<Client360StatementResponse>(
        `/api/clients/${clientId}/statement${suffix ? `?${suffix}` : ""}`
      )
  });
}
