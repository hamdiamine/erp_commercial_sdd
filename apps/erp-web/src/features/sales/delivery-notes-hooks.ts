import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api-client.js";
import { SALES_ORDERS_KEY } from "./orders-hooks.js";
import type {
  CreateDeliveryNoteFromOrderPayload,
  CreateDeliveryNotePayload,
  DeliverableOrderLineDto,
  DeliveryNoteDto,
  DeliveryNoteStatus,
  DeliveryNoteType,
  PaginatedDeliveryNotesResponse,
  UpdateDeliveryNotePayload
} from "./types.js";

export const SALES_DELIVERY_NOTES_KEY = ["sales", "delivery-notes"] as const;

export interface ListDeliveryNotesFilters {
  page?: number;
  limit?: number;
  q?: string;
  statut?: DeliveryNoteStatus | "";
  typeDocument?: DeliveryNoteType | "";
  clientId?: string;
  commandeId?: string;
  dateFrom?: string;
  dateTo?: string;
  nonFacturesUniquement?: boolean;
}

export function useDeliveryNotesListQuery(
  filters: ListDeliveryNotesFilters = {},
  enabled = true
) {
  return useQuery({
    queryKey: [...SALES_DELIVERY_NOTES_KEY, "list", filters],
    enabled,
    queryFn: () => {
      const params = new URLSearchParams();
      if (filters.page) params.set("page", String(filters.page));
      if (filters.limit) params.set("limit", String(filters.limit));
      if (filters.q && filters.q.trim().length > 0) params.set("q", filters.q.trim());
      if (filters.statut) params.set("statut", filters.statut);
      if (filters.typeDocument) params.set("typeDocument", filters.typeDocument);
      if (filters.clientId) params.set("clientId", filters.clientId);
      if (filters.commandeId) params.set("commandeId", filters.commandeId);
      if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
      if (filters.dateTo) params.set("dateTo", filters.dateTo);
      if (filters.nonFacturesUniquement) params.set("nonFacturesUniquement", "true");
      const qs = params.toString();
      return apiRequest<PaginatedDeliveryNotesResponse>(
        `/api/sales/delivery-notes${qs ? `?${qs}` : ""}`
      );
    }
  });
}

export function useDeliveryNotesPendingBadgeQuery(enabled: boolean) {
  return useQuery({
    queryKey: [...SALES_DELIVERY_NOTES_KEY, "pending-badge"],
    enabled,
    staleTime: 30_000,
    queryFn: async () => {
      const res = await apiRequest<PaginatedDeliveryNotesResponse>(
        "/api/sales/delivery-notes?limit=1"
      );
      return res.kpis.nb_valides_a_facturer;
    }
  });
}

export function useDeliveryNoteDetailQuery(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [...SALES_DELIVERY_NOTES_KEY, "detail", id],
    enabled: enabled && Boolean(id),
    queryFn: () => apiRequest<DeliveryNoteDto>(`/api/sales/delivery-notes/${id}`)
  });
}

export function useDeliverableOrderLinesQuery(clientId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [...SALES_DELIVERY_NOTES_KEY, "deliverable-lines", clientId],
    enabled: enabled && Boolean(clientId),
    queryFn: () =>
      apiRequest<{ data: DeliverableOrderLineDto[] }>(
        `/api/sales/delivery-notes/deliverable-lines?clientId=${encodeURIComponent(clientId ?? "")}`
      )
  });
}

export function useCreateDeliveryNoteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateDeliveryNotePayload) =>
      apiRequest<DeliveryNoteDto>("/api/sales/delivery-notes", {
        method: "POST",
        body: payload
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SALES_DELIVERY_NOTES_KEY });
    }
  });
}

export function useCreateDeliveryNoteFromOrderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      payload
    }: {
      orderId: string;
      payload?: CreateDeliveryNoteFromOrderPayload;
    }) =>
      apiRequest<DeliveryNoteDto>(`/api/sales/delivery-notes/from-order/${orderId}`, {
        method: "POST",
        body: payload ?? {}
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: SALES_DELIVERY_NOTES_KEY });
      void queryClient.invalidateQueries({ queryKey: SALES_ORDERS_KEY });
    }
  });
}

export function useUpdateDeliveryNoteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateDeliveryNotePayload }) =>
      apiRequest<DeliveryNoteDto>(`/api/sales/delivery-notes/${id}`, {
        method: "PATCH",
        body: payload
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: SALES_DELIVERY_NOTES_KEY });
      void queryClient.invalidateQueries({
        queryKey: [...SALES_DELIVERY_NOTES_KEY, "detail", variables.id]
      });
    }
  });
}

export function useValidateDeliveryNoteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<DeliveryNoteDto>(`/api/sales/delivery-notes/${id}/validate`, {
        method: "POST",
        body: {}
      }),
    onSuccess: (_data, id) => {
      void queryClient.invalidateQueries({ queryKey: SALES_DELIVERY_NOTES_KEY });
      void queryClient.invalidateQueries({
        queryKey: [...SALES_DELIVERY_NOTES_KEY, "detail", id]
      });
      void queryClient.invalidateQueries({ queryKey: SALES_ORDERS_KEY });
    }
  });
}

export function useCancelDeliveryNoteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, motif_annulation }: { id: string; motif_annulation: string }) =>
      apiRequest<DeliveryNoteDto>(`/api/sales/delivery-notes/${id}/cancel`, {
        method: "POST",
        body: { motif_annulation }
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: SALES_DELIVERY_NOTES_KEY });
      void queryClient.invalidateQueries({
        queryKey: [...SALES_DELIVERY_NOTES_KEY, "detail", variables.id]
      });
      void queryClient.invalidateQueries({ queryKey: SALES_ORDERS_KEY });
    }
  });
}

export async function fetchDeliveryNotePdfBlob(
  id: string,
  lang: "fr" | "ar" = "fr",
  valued?: boolean
): Promise<Blob> {
  const params = new URLSearchParams({ lang });
  if (valued !== undefined) {
    params.set("valued", valued ? "true" : "false");
  }
  const response = await fetch(`/api/sales/delivery-notes/${id}/pdf?${params.toString()}`, {
    method: "GET",
    credentials: "include"
  });
  if (!response.ok) {
    throw new Error("PDF_FETCH_FAILED");
  }
  return response.blob();
}
