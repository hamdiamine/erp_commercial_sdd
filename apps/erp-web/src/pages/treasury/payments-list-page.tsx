import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  Ban,
  FileCheck2,
  FileText,
  FolderOpen,
  Plus,
  Search
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Skeleton,
  Textarea
} from "@repo/ui";
import { ClientCombobox } from "../../components/client-combobox.js";
import { EmptyState, ErrorState } from "../../components/page-states.js";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import { Can } from "../../features/auth/can.js";
import {
  openPaymentReceiptPdf,
  useCancelPayment,
  usePayments,
  useUpdateWithholdingCertificate
} from "../../features/treasury/treasury-hooks.js";
import type {
  CustomerPaymentDto,
  PaymentMethod,
  PaymentStatus
} from "../../features/treasury/types.js";
import { getApiErrorTranslationKey } from "../../lib/api-client.js";

type QuickTab = "ALL" | "ENCAISSE" | "EN_PORTEFEUILLE" | "UNALLOCATED" | "RS_PENDING" | "ANNULE";

function statusBadgeVariant(status: PaymentStatus): "default" | "secondary" | "danger" | "outline" {
  switch (status) {
    case "ENCAISSE":
      return "default";
    case "EN_PORTEFEUILLE":
    case "REMIS_EN_BANQUE":
      return "outline";
    case "IMPAYE":
    case "ANNULE":
      return "danger";
    default:
      return "secondary";
  }
}

export function PaymentsListPage() {
  const { t, i18n } = useTranslation(["payments", "common", "errors"]);
  const navigate = useNavigate();
  const lang = i18n.language === "ar" ? "ar" : "fr";

  const [tab, setTab] = React.useState<QuickTab>("ALL");
  const [clientId, setClientId] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [modeFilter, setModeFilter] = React.useState<PaymentMethod | "ALL">("ALL");
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [page, setPage] = React.useState(1);

  // Quick dialogs
  const [certTarget, setCertTarget] = React.useState<CustomerPaymentDto | null>(null);
  const [certNum, setCertNum] = React.useState("");
  const [certDate, setCertDate] = React.useState(() => new Date().toISOString().slice(0, 10));

  const [cancelTarget, setCancelTarget] = React.useState<CustomerPaymentDto | null>(null);
  const [cancelMotif, setCancelMotif] = React.useState("");

  const queryFilters = React.useMemo(() => {
    const f: Parameters<typeof usePayments>[0] = { page, limit: 20 };
    if (search.trim()) f.search = search.trim();
    if (clientId) f.client_id = clientId;
    if (modeFilter !== "ALL") f.mode_reglement = modeFilter;
    if (dateFrom) f.date_debut = dateFrom;
    if (dateTo) f.date_fin = dateTo;
    if (tab === "ENCAISSE") f.statut = "ENCAISSE";
    else if (tab === "EN_PORTEFEUILLE") f.statut = "EN_PORTEFEUILLE";
    else if (tab === "ANNULE") f.statut = "ANNULE";
    else if (tab === "UNALLOCATED") f.has_unallocated_balance = true;
    else if (tab === "RS_PENDING") f.withholding_cert_status = "EN_ATTENTE";
    return f;
  }, [page, search, clientId, modeFilter, dateFrom, dateTo, tab]);

  const paymentsQuery = usePayments(queryFilters);
  const certMutation = useUpdateWithholdingCertificate();
  const cancelMutation = useCancelPayment();

  const kpis = paymentsQuery.data?.kpis;
  const rows = paymentsQuery.data?.data ?? [];
  const meta = paymentsQuery.data?.meta;

  const handleCertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!certTarget) return;
    try {
      await certMutation.mutateAsync({
        paymentId: certTarget.id,
        numero_certificat_rs: certNum.trim(),
        date_certificat_rs: certDate
      });
      toast.success(t("payments:workspace.toasts.certUpdated"));
      setCertTarget(null);
      setCertNum("");
    } catch (err) {
      toast.error(t(getApiErrorTranslationKey(err)));
    }
  };

  const handleCancelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    try {
      await cancelMutation.mutateAsync({
        paymentId: cancelTarget.id,
        motif: cancelMotif.trim()
      });
      toast.success(t("payments:workspace.toasts.cancelled"));
      setCancelTarget(null);
      setCancelMotif("");
    } catch (err) {
      toast.error(t(getApiErrorTranslationKey(err)));
    }
  };

  const tabs: QuickTab[] = [
    "ALL",
    "ENCAISSE",
    "EN_PORTEFEUILLE",
    "UNALLOCATED",
    "RS_PENDING",
    "ANNULE"
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("payments:list.title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("payments:list.subtitle")}</p>
        </div>
        <Can permission="payment:create">
          <Button onClick={() => navigate("/treasury/payments/new")}>
            <Plus className="me-2 h-4 w-4" />
            {t("payments:list.newPayment")}
          </Button>
        </Can>
      </div>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4 space-y-1">
            <p className="text-xs font-medium uppercase text-muted-foreground">
              {t("payments:list.kpis.collectedMonth")}
            </p>
            <p dir="ltr" className="text-xl font-bold tabular-nums text-foreground">
              {kpis ? `${kpis.encaisse_mois_tnd} TND` : "—"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-1">
            <p className="text-xs font-medium uppercase text-muted-foreground">
              {t("payments:list.kpis.inPortfolio")}
            </p>
            <p dir="ltr" className="text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
              {kpis ? `${kpis.en_portefeuille_tnd} TND` : "—"}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("payments:list.kpis.piecesCount", { count: kpis?.en_portefeuille_count ?? 0 })}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-1">
            <p className="text-xs font-medium uppercase text-muted-foreground">
              {t("payments:list.kpis.unallocatedAdvances")}
            </p>
            <p dir="ltr" className="text-xl font-bold tabular-nums text-primary">
              {kpis ? `${kpis.avances_non_lettrees_tnd} TND` : "—"}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("payments:list.kpis.advancesCount", { count: kpis?.avances_non_lettrees_count ?? 0 })}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-1">
            <p className="text-xs font-medium uppercase text-muted-foreground">
              {t("payments:list.kpis.totalWithholding")}
            </p>
            <p dir="ltr" className="text-xl font-bold tabular-nums text-foreground">
              {kpis ? `${kpis.total_rs_tnd} TND` : "—"}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("payments:list.kpis.pendingCerts", { count: kpis?.rs_en_attente_count ?? 0 })}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Quick Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => (
          <Button
            key={item}
            size="sm"
            variant={tab === item ? "default" : "outline"}
            onClick={() => {
              setTab(item);
              setPage(1);
            }}
          >
            {t(`payments:list.tabs.${item}`)}
          </Button>
        ))}
      </div>

      {/* Search & Filter bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={t("payments:list.filters.searchPlaceholder")}
            className="ps-9"
          />
        </div>
        <ClientCombobox
          value={clientId}
          allowClear
          className="w-full sm:w-64"
          triggerClassName="h-10"
          onChange={(nextId) => {
            setClientId(nextId);
            setPage(1);
          }}
        />
        <select
          value={modeFilter}
          onChange={(e) => {
            setModeFilter(e.target.value as PaymentMethod | "ALL");
            setPage(1);
          }}
          className="flex h-10 w-[170px] rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="ALL">{t("payments:list.filters.allModes")}</option>
          <option value="ESPECES">{t("payments:modes.ESPECES")}</option>
          <option value="VIREMENT">{t("payments:modes.VIREMENT")}</option>
          <option value="CHEQUE">{t("payments:modes.CHEQUE")}</option>
          <option value="EFFET_TRAITE">{t("payments:modes.EFFET_TRAITE")}</option>
        </select>
        <Input
          type="date"
          dir="ltr"
          className="w-[155px]"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value);
            setPage(1);
          }}
          aria-label={t("payments:list.filters.dateFrom")}
        />
        <Input
          type="date"
          dir="ltr"
          className="w-[155px]"
          value={dateTo}
          onChange={(e) => {
            setDateTo(e.target.value);
            setPage(1);
          }}
          aria-label={t("payments:list.filters.dateTo")}
        />
      </div>

      {/* Table */}
      {paymentsQuery.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : paymentsQuery.isError ? (
        <ErrorState onRetry={() => void paymentsQuery.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          title={t("payments:list.empty.title")}
          description={t("payments:list.empty.description")}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-start">{t("payments:list.table.number")}</th>
                <th className="px-4 py-3 text-start">{t("payments:list.table.date")}</th>
                <th className="px-4 py-3 text-start">{t("payments:list.table.customer")}</th>
                <th className="px-4 py-3 text-start">{t("payments:list.table.modeRef")}</th>
                <th className="px-4 py-3 text-end">{t("payments:list.table.amounts")}</th>
                <th className="px-4 py-3 text-end">{t("payments:list.table.allocation")}</th>
                <th className="px-4 py-3 text-start">{t("payments:list.table.status")}</th>
                <th className="px-4 py-3 text-end">{t("payments:list.table.actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((p) => {
                const hasRsPending = p.withholding_tax?.statut_certificat === "EN_ATTENTE";
                const canCancel =
                  p.statut === "EN_PORTEFEUILLE" ||
                  (p.statut === "ENCAISSE" &&
                    (p.mode_reglement === "ESPECES" || p.mode_reglement === "VIREMENT"));
                return (
                  <tr key={p.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3 font-mono font-medium">
                      <button
                        type="button"
                        onClick={() => navigate(`/treasury/payments/${p.id}`)}
                        className="text-primary hover:underline"
                      >
                        <span dir="ltr" className="tabular-nums">
                          {p.numero_reglement}
                        </span>
                      </button>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                      <span dir="ltr" className="tabular-nums">
                        {p.date_reglement}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">{p.client.raison_sociale}</div>
                      <div dir="ltr" className="text-xs text-muted-foreground tabular-nums">
                        {p.client.code_client}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">
                        {t(`payments:modes.${p.mode_reglement}`)}
                      </div>
                      {p.reference_piece && (
                        <div dir="ltr" className="font-mono text-xs text-muted-foreground">
                          {p.reference_piece}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-end">
                      <div dir="ltr" className="font-semibold tabular-nums text-foreground">
                        {p.montant_encaisse_tnd} TND
                      </div>
                      {Number(p.montant_rs_tnd) > 0 && (
                        <div dir="ltr" className="text-xs text-muted-foreground tabular-nums">
                          RS: {p.montant_rs_tnd}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-end">
                      <div dir="ltr" className="tabular-nums text-foreground">
                        {p.montant_lettre_tnd}
                      </div>
                      {Number(p.solde_non_lettre_tnd) > 0 && (
                        <div dir="ltr" className="text-xs font-medium text-primary tabular-nums">
                          +{p.solde_non_lettre_tnd}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1 items-start">
                        <Badge variant={statusBadgeVariant(p.statut)}>
                          {t(`payments:statuses.${p.statut}`)}
                        </Badge>
                        {hasRsPending && (
                          <Badge variant="outline" className="text-[10px]">
                            {t("payments:certStatuses.EN_ATTENTE")}
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-end">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => navigate(`/treasury/payments/${p.id}`)}
                          title={t("payments:actions.openMatch")}
                        >
                          <FolderOpen className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void openPaymentReceiptPdf(p.id, lang)}
                          title={t("payments:actions.receiptPdf")}
                        >
                          <FileText className="h-4 w-4" />
                        </Button>
                        {hasRsPending && (
                          <Can permission="payment:create">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setCertTarget(p);
                                setCertNum("");
                              }}
                              title={t("payments:actions.rsCertificate")}
                            >
                              <FileCheck2 className="h-4 w-4" />
                            </Button>
                          </Can>
                        )}
                        {canCancel && (
                          <Can permission="payment:cancel">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive"
                              onClick={() => {
                                setCancelTarget(p);
                                setCancelMotif("");
                              }}
                              title={t("payments:actions.cancel")}
                            >
                              <Ban className="h-4 w-4" />
                            </Button>
                          </Can>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {meta && meta.total_pages > 1 && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            {t("common:pagination.pageOf", { page: meta.page, totalPages: meta.total_pages })}
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              {t("common:pagination.previous")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= meta.total_pages}
              onClick={() => setPage((p) => p + 1)}
            >
              {t("common:pagination.next")}
            </Button>
          </div>
        </div>
      )}

      {/* RS Certificate Dialog */}
      <Dialog open={Boolean(certTarget)} onOpenChange={(o) => !o && setCertTarget(null)}>
        <DialogContent closeLabel={t("common:actions.close")}>
          <DialogHeader>
            <DialogTitle>{t("payments:dialogs.certTitle")}</DialogTitle>
            <DialogDescription>{t("payments:dialogs.certDescription")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleCertSubmit(e)} className="space-y-4">
            <RequiredFieldsLegend />
            <div className="space-y-1.5">
              <Label htmlFor="cert-num" required>
                {t("payments:workspace.numeroCertificatRs")}
              </Label>
              <Input
                id="cert-num"
                dir="ltr"
                value={certNum}
                onChange={(e) => setCertNum(e.target.value)}
                required
                aria-required="true"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cert-date" required>
                {t("payments:workspace.dateCertificatRs")}
              </Label>
              <Input
                id="cert-date"
                type="date"
                dir="ltr"
                value={certDate}
                onChange={(e) => setCertDate(e.target.value)}
                required
                aria-required="true"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCertTarget(null)}>
                {t("common:actions.cancel")}
              </Button>
              <Button type="submit" disabled={certMutation.isPending}>
                {t("common:actions.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Cancel Payment Dialog */}
      <Dialog open={Boolean(cancelTarget)} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <DialogContent closeLabel={t("common:actions.close")}>
          <DialogHeader>
            <DialogTitle>
              {t("payments:dialogs.cancelTitle", { number: cancelTarget?.numero_reglement ?? "" })}
            </DialogTitle>
            <DialogDescription>{t("payments:dialogs.cancelDescription")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleCancelSubmit(e)} className="space-y-4">
            <RequiredFieldsLegend />
            <div className="space-y-1.5">
              <Label htmlFor="cancel-motif" required>
                {t("payments:dialogs.motifLabel")}
              </Label>
              <Textarea
                id="cancel-motif"
                value={cancelMotif}
                onChange={(e) => setCancelMotif(e.target.value)}
                placeholder={t("payments:dialogs.motifPlaceholder")}
                minLength={10}
                required
                aria-required="true"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCancelTarget(null)}>
                {t("common:actions.cancel")}
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={cancelMutation.isPending || cancelMotif.trim().length < 10}
              >
                {t("payments:actions.cancel")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
