import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest, apiRequestBlob } from "../../lib/api-client.js";
import type {
  ActiveStatus,
  CustomerPaymentDto,
  CustomerUnpaidSummaryResponse,
  PaginatedPaymentsResponse,
  PaginatedTreasuryMovementsResponse,
  PaymentMethod,
  PaymentStatus,
  TreasuryAccountDto,
  TreasuryAccountsListResponse,
  TreasuryAccountType,
  WithholdingCertStatus,
  WithholdingTaxBase
} from "./types.js";

export const TREASURY_KEYS = {
  accounts: ["treasury", "accounts"] as const,
  movements: (id: string, page: number) => ["treasury", "accounts", id, "movements", page] as const,
  payments: ["treasury", "payments"] as const,
  payment: (id: string) => ["treasury", "payments", id] as const,
  unpaid: (customerId: string) => ["treasury", "payments", "unpaid", customerId] as const
};

export interface ListAccountsFilters {
  search?: string;
  type_compte?: TreasuryAccountType;
  statut?: ActiveStatus;
}

export function useTreasuryAccounts(filters: ListAccountsFilters = {}) {
  const params = new URLSearchParams();
  if (filters.search) params.set("search", filters.search);
  if (filters.type_compte) params.set("type_compte", filters.type_compte);
  if (filters.statut) params.set("statut", filters.statut);
  const qs = params.toString();

  return useQuery({
    queryKey: [...TREASURY_KEYS.accounts, filters],
    queryFn: () =>
      apiRequest<TreasuryAccountsListResponse>(`/api/treasury/accounts${qs ? `?${qs}` : ""}`)
  });
}

export function useTreasuryAccountMovements(accountId: string | null, page = 1, limit = 20) {
  return useQuery({
    queryKey: TREASURY_KEYS.movements(accountId ?? "", page),
    enabled: Boolean(accountId),
    queryFn: () =>
      apiRequest<PaginatedTreasuryMovementsResponse>(
        `/api/treasury/accounts/${accountId}/movements?page=${page}&limit=${limit}`
      )
  });
}

export interface CreateTreasuryAccountInput {
  code: string;
  libelle_fr: string;
  libelle_ar?: string | null;
  type_compte: TreasuryAccountType;
  banque_nom?: string | null;
  rib_iban?: string | null;
  agence?: string | null;
  solde_initial_tnd?: string;
  gestion_session_requise?: boolean;
}

export function useCreateTreasuryAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateTreasuryAccountInput) =>
      apiRequest<TreasuryAccountDto>("/api/treasury/accounts", { method: "POST", body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.accounts });
    }
  });
}

export function useUpdateTreasuryAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      body
    }: {
      id: string;
      body: Partial<CreateTreasuryAccountInput> & { version_lock?: number };
    }) =>
      apiRequest<TreasuryAccountDto>(`/api/treasury/accounts/${id}`, { method: "PATCH", body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.accounts });
    }
  });
}

export function useUpdateTreasuryAccountStatus() {
  const qc = useQueryClient();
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
      apiRequest<TreasuryAccountDto>(`/api/treasury/accounts/${id}/status`, {
        method: "PATCH",
        body: { statut, version_lock }
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.accounts });
    }
  });
}

export interface ListPaymentsFilters {
  page?: number;
  limit?: number;
  search?: string;
  mode_reglement?: PaymentMethod;
  statut?: PaymentStatus;
  has_unallocated_balance?: boolean;
  withholding_cert_status?: WithholdingCertStatus;
  date_debut?: string;
  date_fin?: string;
}

export function usePayments(filters: ListPaymentsFilters = {}) {
  const params = new URLSearchParams();
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));
  if (filters.search) params.set("search", filters.search);
  if (filters.mode_reglement) params.set("mode_reglement", filters.mode_reglement);
  if (filters.statut) params.set("statut", filters.statut);
  if (filters.has_unallocated_balance) params.set("has_unallocated_balance", "true");
  if (filters.withholding_cert_status) {
    params.set("withholding_cert_status", filters.withholding_cert_status);
  }
  if (filters.date_debut) params.set("date_debut", filters.date_debut);
  if (filters.date_fin) params.set("date_fin", filters.date_fin);
  const qs = params.toString();

  return useQuery({
    queryKey: [...TREASURY_KEYS.payments, filters],
    queryFn: () =>
      apiRequest<PaginatedPaymentsResponse>(`/api/payments${qs ? `?${qs}` : ""}`)
  });
}

export function usePayment(id: string | undefined) {
  return useQuery({
    queryKey: TREASURY_KEYS.payment(id ?? ""),
    enabled: Boolean(id),
    queryFn: () => apiRequest<CustomerPaymentDto>(`/api/payments/${id}`)
  });
}

export function useCustomerUnpaidInvoices(customerId: string | undefined) {
  return useQuery({
    queryKey: TREASURY_KEYS.unpaid(customerId ?? ""),
    enabled: Boolean(customerId),
    queryFn: () =>
      apiRequest<CustomerUnpaidSummaryResponse>(
        `/api/payments/customers/${customerId}/unpaid-invoices`
      )
  });
}

export interface CreatePaymentInput {
  client_id: string;
  date_reglement: string;
  mode_reglement: PaymentMethod;
  compte_tresorerie_id?: string | null;
  montant_encaisse_tnd: string;
  reference_piece?: string | null;
  banque_emettrice?: string | null;
  tireur?: string | null;
  date_echeance_piece?: string | null;
  notes?: string | null;
  withholding_tax?: {
    taux_rs_pct: string;
    assiette_type: WithholdingTaxBase;
    montant_assiette_tnd: string;
    montant_rs_tnd?: string;
    numero_certificat_rs?: string | null;
    date_certificat_rs?: string | null;
  } | null;
  allocations: Array<{
    facture_id: string;
    montant_impute_tnd: string;
  }>;
}

export function useCreatePayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreatePaymentInput) =>
      apiRequest<CustomerPaymentDto>("/api/payments", { method: "POST", body }),
    onSuccess: (created) => {
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.payments });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.accounts });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.unpaid(created.client_id) });
      void qc.invalidateQueries({ queryKey: ["sales", "invoices"] });
    }
  });
}

export function useAllocatePayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      paymentId,
      allocations
    }: {
      paymentId: string;
      allocations: Array<{ facture_id: string; montant_impute_tnd: string }>;
    }) =>
      apiRequest<CustomerPaymentDto>(`/api/payments/${paymentId}/allocations`, {
        method: "POST",
        body: { allocations }
      }),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.payments });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.payment(updated.id) });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.unpaid(updated.client_id) });
      void qc.invalidateQueries({ queryKey: ["sales", "invoices"] });
    }
  });
}

export function useDeallocatePayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      paymentId,
      allocationId,
      motif
    }: {
      paymentId: string;
      allocationId: string;
      motif: string;
    }) =>
      apiRequest<CustomerPaymentDto>(`/api/payments/${paymentId}/allocations/${allocationId}`, {
        method: "DELETE",
        body: { motif }
      }),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.payments });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.payment(updated.id) });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.unpaid(updated.client_id) });
      void qc.invalidateQueries({ queryKey: ["sales", "invoices"] });
    }
  });
}

export function useUpdateWithholdingCertificate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      paymentId,
      numero_certificat_rs,
      date_certificat_rs
    }: {
      paymentId: string;
      numero_certificat_rs: string;
      date_certificat_rs: string;
    }) =>
      apiRequest<CustomerPaymentDto>(`/api/payments/${paymentId}/withholding-certificate`, {
        method: "PATCH",
        body: { numero_certificat_rs, date_certificat_rs }
      }),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.payments });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.payment(updated.id) });
    }
  });
}

export function useCancelPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ paymentId, motif }: { paymentId: string; motif: string }) =>
      apiRequest<CustomerPaymentDto>(`/api/payments/${paymentId}/cancel`, {
        method: "POST",
        body: { motif }
      }),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.payments });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.payment(updated.id) });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.accounts });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.unpaid(updated.client_id) });
      void qc.invalidateQueries({ queryKey: ["sales", "invoices"] });
    }
  });
}

export async function openPaymentReceiptPdf(
  paymentId: string,
  lang: "fr" | "ar" = "fr"
): Promise<void> {
  const blob = await apiRequestBlob(`/api/payments/${paymentId}/receipt-pdf?lang=${lang}`);
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank", "noopener,noreferrer");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
