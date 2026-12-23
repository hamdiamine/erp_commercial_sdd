import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest, apiRequestBlob } from "../../lib/api-client.js";
import type {
  ActiveStatus,
  BankRemittanceDto,
  CustomerPaymentDto,
  CustomerUnpaidSummaryResponse,
  DueFilter,
  PaginatedBankRemittancesResponse,
  PaginatedPaymentsResponse,
  PaginatedPortfolioResponse,
  PaginatedTreasuryMovementsResponse,
  PaymentMethod,
  PaymentStatus,
  PortfolioTabStatus,
  RemittanceStatus,
  RemittanceType,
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
  unpaid: (customerId: string) => ["treasury", "payments", "unpaid", customerId] as const,
  portfolio: ["treasury", "portfolio"] as const,
  remittances: ["treasury", "remittances"] as const,
  remittance: (id: string) => ["treasury", "remittances", id] as const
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
  client_id?: string;
  mode_reglement?: PaymentMethod;
  statut?: PaymentStatus;
  has_unallocated_balance?: boolean;
  has_withholding_tax?: boolean;
  withholding_cert_status?: WithholdingCertStatus;
  date_debut?: string;
  date_fin?: string;
}

export function usePayments(filters: ListPaymentsFilters = {}, enabled = true) {
  const params = new URLSearchParams();
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));
  if (filters.search) params.set("search", filters.search);
  if (filters.client_id) params.set("client_id", filters.client_id);
  if (filters.mode_reglement) params.set("mode_reglement", filters.mode_reglement);
  if (filters.statut) params.set("statut", filters.statut);
  if (filters.has_unallocated_balance) params.set("has_unallocated_balance", "true");
  if (filters.has_withholding_tax) params.set("has_withholding_tax", "true");
  if (filters.withholding_cert_status) {
    params.set("withholding_cert_status", filters.withholding_cert_status);
  }
  if (filters.date_debut) params.set("date_debut", filters.date_debut);
  if (filters.date_fin) params.set("date_fin", filters.date_fin);
  const qs = params.toString();

  return useQuery({
    queryKey: [...TREASURY_KEYS.payments, filters],
    enabled,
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
  regularizations?: Array<{
    reglement_impaye_id: string;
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

// ============================================================================
// Lot 2 — Portfolio, Bank Remittances, Clear / Bounce, Regularizations, RS Cancel
// ============================================================================

export interface ListPortfolioFilters {
  page?: number;
  limit?: number;
  statut?: PortfolioTabStatus;
  mode_reglement?: "CHEQUE" | "EFFET_TRAITE";
  due_filter?: DueFilter;
  date_echeance_debut?: string;
  date_echeance_fin?: string;
  client_id?: string;
  banque_emettrice?: string;
  search?: string;
}

export function usePortfolio(filters: ListPortfolioFilters = {}, enabled = true) {
  const params = new URLSearchParams();
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));
  if (filters.statut) params.set("statut", filters.statut);
  if (filters.mode_reglement) params.set("mode_reglement", filters.mode_reglement);
  if (filters.due_filter && filters.due_filter !== "ALL") {
    params.set("due_filter", filters.due_filter);
  }
  if (filters.date_echeance_debut) params.set("date_echeance_debut", filters.date_echeance_debut);
  if (filters.date_echeance_fin) params.set("date_echeance_fin", filters.date_echeance_fin);
  if (filters.client_id) params.set("client_id", filters.client_id);
  if (filters.banque_emettrice) params.set("banque_emettrice", filters.banque_emettrice);
  if (filters.search) params.set("search", filters.search);
  const qs = params.toString();

  return useQuery({
    queryKey: [...TREASURY_KEYS.portfolio, filters],
    enabled,
    queryFn: () =>
      apiRequest<PaginatedPortfolioResponse>(
        `/api/treasury/remittances/portfolio${qs ? `?${qs}` : ""}`
      )
  });
}

export interface ListRemittancesFilters {
  page?: number;
  limit?: number;
  statut?: RemittanceStatus;
  compte_banque_id?: string;
}

export function useRemittances(filters: ListRemittancesFilters = {}) {
  const params = new URLSearchParams();
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));
  if (filters.statut) params.set("statut", filters.statut);
  if (filters.compte_banque_id) params.set("compte_banque_id", filters.compte_banque_id);
  const qs = params.toString();

  return useQuery({
    queryKey: [...TREASURY_KEYS.remittances, filters],
    queryFn: () =>
      apiRequest<PaginatedBankRemittancesResponse>(
        `/api/treasury/remittances${qs ? `?${qs}` : ""}`
      )
  });
}

export function useRemittance(id: string | undefined) {
  return useQuery({
    queryKey: TREASURY_KEYS.remittance(id ?? ""),
    enabled: Boolean(id),
    queryFn: () => apiRequest<BankRemittanceDto>(`/api/treasury/remittances/${id}`)
  });
}

export interface CreateRemittanceInput {
  compte_banque_id: string;
  type_bordereau: RemittanceType;
  date_remise: string;
  notes?: string | null;
  payment_ids: string[];
}

export function useCreateRemittance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateRemittanceInput) =>
      apiRequest<BankRemittanceDto>("/api/treasury/remittances", { method: "POST", body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.remittances });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.portfolio });
    }
  });
}

export function useUpdateRemittance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: CreateRemittanceInput }) =>
      apiRequest<BankRemittanceDto>(`/api/treasury/remittances/${id}`, { method: "PATCH", body }),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.remittances });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.remittance(updated.id) });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.portfolio });
    }
  });
}

export function useDeleteRemittance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<void>(`/api/treasury/remittances/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.remittances });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.portfolio });
    }
  });
}

export function useSubmitRemittance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<BankRemittanceDto>(`/api/treasury/remittances/${id}/submit`, { method: "POST" }),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.remittances });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.remittance(updated.id) });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.portfolio });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.payments });
    }
  });
}

export function useRevertRemittanceToDraft() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<BankRemittanceDto>(`/api/treasury/remittances/${id}/revert-to-draft`, {
        method: "POST"
      }),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.remittances });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.remittance(updated.id) });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.portfolio });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.payments });
    }
  });
}

export function useClearRemittanceBatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      remittanceId,
      date_encaissement,
      payment_ids,
      frais_bancaires_tnd
    }: {
      remittanceId: string;
      date_encaissement: string;
      payment_ids?: string[];
      frais_bancaires_tnd?: string;
    }) =>
      apiRequest<BankRemittanceDto>(`/api/treasury/remittances/${remittanceId}/clear-batch`, {
        method: "POST",
        body: {
          date_encaissement,
          ...(payment_ids && payment_ids.length > 0 ? { payment_ids } : {}),
          frais_bancaires_tnd: frais_bancaires_tnd || "0.000"
        }
      }),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.remittances });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.remittance(updated.id) });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.portfolio });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.payments });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.accounts });
    }
  });
}

export function useClearPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      paymentId,
      date_encaissement,
      frais_bancaires_tnd
    }: {
      paymentId: string;
      date_encaissement: string;
      frais_bancaires_tnd?: string;
    }) =>
      apiRequest<CustomerPaymentDto>(`/api/payments/${paymentId}/clear`, {
        method: "POST",
        body: {
          date_encaissement,
          frais_bancaires_tnd: frais_bancaires_tnd || "0.000"
        }
      }),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.payments });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.payment(updated.id) });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.portfolio });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.remittances });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.accounts });
    }
  });
}

export function useBouncePayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      paymentId,
      date_rejet,
      motif_rejet_id,
      motif_rejet,
      frais_rejet_tnd,
      debiter_frais_bancaires
    }: {
      paymentId: string;
      date_rejet: string;
      motif_rejet_id?: string | null;
      motif_rejet?: string;
      frais_rejet_tnd?: string;
      debiter_frais_bancaires?: boolean;
    }) =>
      apiRequest<CustomerPaymentDto>(`/api/payments/${paymentId}/bounce`, {
        method: "POST",
        body: {
          date_rejet,
          ...(motif_rejet_id ? { motif_rejet_id } : {}),
          ...(motif_rejet ? { motif_rejet } : {}),
          frais_rejet_tnd: frais_rejet_tnd || "0.000",
          debiter_frais_bancaires: debiter_frais_bancaires ?? true
        }
      }),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.payments });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.payment(updated.id) });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.portfolio });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.remittances });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.accounts });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.unpaid(updated.client_id) });
      void qc.invalidateQueries({ queryKey: ["sales", "invoices"] });
    }
  });
}

export function useRegularizePayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      paymentId,
      regularizations
    }: {
      paymentId: string;
      regularizations: Array<{ reglement_impaye_id: string; montant_impute_tnd: string }>;
    }) =>
      apiRequest<CustomerPaymentDto>(`/api/payments/${paymentId}/regularizations`, {
        method: "POST",
        body: { regularizations }
      }),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.payments });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.payment(updated.id) });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.portfolio });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.unpaid(updated.client_id) });
    }
  });
}

export function useCancelWithholdingTax() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ paymentId, motif }: { paymentId: string; motif: string }) =>
      apiRequest<CustomerPaymentDto>(`/api/payments/${paymentId}/withholding-tax/cancel`, {
        method: "POST",
        body: { motif }
      }),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.payments });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.payment(updated.id) });
      void qc.invalidateQueries({ queryKey: TREASURY_KEYS.portfolio });
    }
  });
}

export async function openRemittancePdf(
  remittanceId: string,
  lang: "fr" | "ar" = "fr"
): Promise<void> {
  const blob = await apiRequestBlob(`/api/treasury/remittances/${remittanceId}/pdf?lang=${lang}`);
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank", "noopener,noreferrer");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
