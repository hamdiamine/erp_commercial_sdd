import { useQuery } from "@tanstack/react-query";
import { apiRequest, apiRequestBlob } from "../../../lib/api-client.js";
import type {
  Client360AnalyticsPeriod,
  Client360AnalyticsResponse,
  Client360DashboardResponse,
  Client360StatementResponse
} from "./types.js";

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

export function useClient360AnalyticsQuery(
  clientId: string | undefined,
  params: { period?: Client360AnalyticsPeriod; topLimit?: number } = {},
  enabled = true
) {
  const qs = new URLSearchParams();
  if (params.period) qs.set("period", params.period);
  if (params.topLimit) qs.set("topLimit", String(params.topLimit));
  const suffix = qs.toString();

  return useQuery({
    queryKey: [...CLIENT_360_QUERY_KEY, "analytics", clientId, params],
    enabled: enabled && Boolean(clientId),
    queryFn: () =>
      apiRequest<Client360AnalyticsResponse>(
        `/api/clients/${clientId}/analytics${suffix ? `?${suffix}` : ""}`
      )
  });
}

export async function downloadClientStatementPdf(params: {
  clientId: string;
  dateFrom?: string;
  dateTo?: string;
  lang: "fr" | "ar";
}): Promise<void> {
  const qs = new URLSearchParams();
  if (params.dateFrom) qs.set("dateFrom", params.dateFrom);
  if (params.dateTo) qs.set("dateTo", params.dateTo);
  qs.set("lang", params.lang);

  const blob = await apiRequestBlob(
    `/api/clients/${encodeURIComponent(params.clientId)}/statement/pdf?${qs.toString()}`
  );
  const url = URL.createObjectURL(blob);
  const popup = window.open(url, "_blank", "noopener,noreferrer");
  if (!popup) {
    const link = document.createElement("a");
    link.href = url;
    link.download = `releve-compte-${params.clientId}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
