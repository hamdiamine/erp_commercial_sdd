import * as React from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  FileSpreadsheet,
  Landmark,
  RefreshCw,
  Search,
  Wallet
} from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@repo/ui";
import { ClientCombobox } from "../../components/client-combobox.js";
import { EmptyState, ErrorState } from "../../components/page-states.js";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import {
  BouncePaymentDialog,
  type BounceTargetInfo
} from "../../components/treasury/bounce-payment-dialog.js";
import { ClearPaymentDialog } from "../../components/treasury/clear-payment-dialog.js";
import { usePermissions } from "../../features/auth/use-permissions.js";
import { useGeneralParametersQuery } from "../../features/referentials/parameters-hooks.js";
import {
  useBouncePayment,
  useCancelWithholdingTax,
  useClearPayment,
  usePortfolio
} from "../../features/treasury/treasury-hooks.js";
import type {
  DueFilter,
  PortfolioPaymentDto,
  PortfolioTabStatus,
  UnpaidHandlingPolicy
} from "../../features/treasury/types.js";
import { getApiErrorTranslationKey } from "../../lib/api-client.js";

const STATUS_TABS: readonly PortfolioTabStatus[] = [
  "EN_PORTEFEUILLE",
  "REMIS_EN_BANQUE",
  "IMPAYE",
  "REGULARISE",
  "ENCAISSE",
  "TOUS"
];

function tndToMillimes(val: string): bigint {
  const [i = "0", f = "000"] = val.split(".");
  return BigInt(i) * 1000n + BigInt(f.padEnd(3, "0").slice(0, 3));
}

function millimesToTnd(m: bigint): string {
  const intPart = m / 1000n;
  const fracPart = (m % 1000n).toString().padStart(3, "0");
  return `${intPart.toString()}.${fracPart}`;
}

function isSelectableForRemittance(p: PortfolioPaymentDto): boolean {
  if (p.active_remittance) return false;
  if (p.statut === "EN_PORTEFEUILLE") return true;
  if (
    p.statut === "IMPAYE" &&
    p.politique_impaye_appliquee === "SUIVI_PIECE" &&
    p.reliquat_impaye_tnd === p.montant_encaisse_tnd
  ) {
    return true;
  }
  return false;
}

export function PortfolioPage() {
  const { t } = useTranslation(["treasury", "payments", "common", "errors"]);
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();

  const canManageRemittance = hasPermission("remittance:manage");
  const canClearBounce = hasPermission("payment:clear_bounce");
  const canCreatePayment = hasPermission("payment:create");
  const canCancelRs = hasPermission("withholding_tax:cancel");

  const [tab, setTab] = React.useState<PortfolioTabStatus>("EN_PORTEFEUILLE");
  const [clientId, setClientId] = React.useState("");
  const [modeFilter, setModeFilter] = React.useState<"" | "CHEQUE" | "EFFET_TRAITE">("");
  const [dueFilter, setDueFilter] = React.useState<DueFilter>("ALL");
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);

  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [selectedNature, setSelectedNature] = React.useState<"CHEQUE" | "EFFET_TRAITE" | null>(
    null
  );

  const [clearTargetId, setClearTargetId] = React.useState<string | null>(null);
  const [bounceTarget, setBounceTarget] = React.useState<BounceTargetInfo | null>(null);
  const [cancelRsTarget, setCancelRsTarget] = React.useState<PortfolioPaymentDto | null>(null);
  const [cancelRsMotif, setCancelRsMotif] = React.useState("");

  const paramsQuery = useGeneralParametersQuery({ search: "POLITIQUE_TRAITEMENT_IMPAYE" });
  const activeTenantPolicy: UnpaidHandlingPolicy = React.useMemo(() => {
    const found = (paramsQuery.data ?? []).find((p) => p.code === "POLITIQUE_TRAITEMENT_IMPAYE");
    return found?.valeur_string === "REOUVERTURE_FACTURE" ? "REOUVERTURE_FACTURE" : "SUIVI_PIECE";
  }, [paramsQuery.data]);

  const portfolioQuery = usePortfolio({
    page,
    limit: 20,
    statut: tab,
    ...(clientId ? { client_id: clientId } : {}),
    ...(modeFilter ? { mode_reglement: modeFilter } : {}),
    due_filter: dueFilter,
    ...(search.trim() ? { search: search.trim() } : {})
  });

  const clearMutation = useClearPayment();
  const bounceMutation = useBouncePayment();
  const cancelRsMutation = useCancelWithholdingTax();

  const items = portfolioQuery.data?.data ?? [];
  const kpis = portfolioQuery.data?.kpis;
  const meta = portfolioQuery.data?.meta;

  const selectedItems = React.useMemo(
    () => items.filter((item) => selectedIds.includes(item.id)),
    [items, selectedIds]
  );

  const selectedTotalTnd = React.useMemo(() => {
    const sum = selectedItems.reduce((acc, item) => acc + tndToMillimes(item.montant_encaisse_tnd), 0n);
    return millimesToTnd(sum);
  }, [selectedItems]);

  const toggleSelection = (item: PortfolioPaymentDto) => {
    if (!isSelectableForRemittance(item)) return;
    const itemNature = item.mode_reglement as "CHEQUE" | "EFFET_TRAITE";
    if (selectedIds.includes(item.id)) {
      const next = selectedIds.filter((id) => id !== item.id);
      setSelectedIds(next);
      if (next.length === 0) setSelectedNature(null);
      return;
    }
    if (selectedNature && selectedNature !== itemNature) {
      return;
    }
    setSelectedIds([...selectedIds, item.id]);
    setSelectedNature(itemNature);
  };

  const handleCreateRemittanceFromSelection = () => {
    if (selectedIds.length === 0 || !selectedNature) return;
    const defaultType = selectedNature === "CHEQUE" ? "CHEQUE" : "EFFET_ENCAISSEMENT";
    navigate(
      `/treasury/remittances/new?type=${defaultType}&paymentIds=${selectedIds.join(",")}`
    );
  };

  const handleConfirmClear = async (payload: {
    date_encaissement: string;
    frais_bancaires_tnd: string;
  }) => {
    if (!clearTargetId) return;
    try {
      await clearMutation.mutateAsync({
        paymentId: clearTargetId,
        ...payload
      });
      toast.success(t("treasury:remittances.toasts.cleared"));
      setClearTargetId(null);
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error), { defaultValue: t("errors:api.UNKNOWN") }));
    }
  };

  const handleConfirmBounce = async (payload: {
    date_rejet: string;
    motif_rejet: string;
    frais_rejet_tnd: string;
    debiter_frais_bancaires: boolean;
  }) => {
    if (!bounceTarget) return;
    try {
      await bounceMutation.mutateAsync({
        paymentId: bounceTarget.id,
        ...payload
      });
      toast.success(t("treasury:remittances.toasts.bounced"));
      setBounceTarget(null);
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error), { defaultValue: t("errors:api.UNKNOWN") }));
    }
  };

  const handleConfirmCancelRs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelRsTarget || cancelRsMotif.trim().length < 10) return;
    try {
      await cancelRsMutation.mutateAsync({
        paymentId: cancelRsTarget.id,
        motif: cancelRsMotif.trim()
      });
      toast.success(t("treasury:remittances.toasts.rsCancelled"));
      setCancelRsTarget(null);
      setCancelRsMotif("");
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error), { defaultValue: t("errors:api.UNKNOWN") }));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-start">
          <div className="flex items-center gap-2">
            <Wallet className="h-5 w-5 text-primary" />
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {t("treasury:portfolio.title")}
            </h1>
          </div>
          <p className="text-sm text-muted-foreground">{t("treasury:portfolio.subtitle")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate("/treasury/remittances")}
            className="gap-1.5"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>{t("treasury:portfolio.viewRemittances")}</span>
          </Button>
          {canManageRemittance && (
            <Button
              type="button"
              onClick={() => navigate("/treasury/remittances/new")}
              className="gap-1.5"
            >
              <Landmark className="h-4 w-4" />
              <span>{t("treasury:portfolio.newRemittance")}</span>
            </Button>
          )}
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">
              {t("treasury:portfolio.kpis.inPortfolio")}
            </p>
            <p dir="ltr" className="mt-1 text-xl font-bold tabular-nums text-foreground">
              {kpis ? `${kpis.en_portefeuille_tnd} TND` : "—"}
            </p>
            {kpis && (
              <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                {t("treasury:portfolio.kpis.dueToRemit", {
                  count: kpis.echus_a_remettre_count,
                  amount: kpis.echus_a_remettre_tnd
                })}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">
              {t("treasury:portfolio.kpis.remitted")}
            </p>
            <p dir="ltr" className="mt-1 text-xl font-bold tabular-nums text-foreground">
              {kpis ? `${kpis.remis_en_banque_tnd} TND` : "—"}
            </p>
            {kpis && (
              <p className="mt-1 text-xs text-muted-foreground">
                {t("treasury:portfolio.kpis.piecesCount", { count: kpis.remis_en_banque_count })}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">
              {t("treasury:portfolio.kpis.bouncedOpen")}
            </p>
            <p
              dir="ltr"
              className="mt-1 text-xl font-bold tabular-nums text-rose-600 dark:text-rose-400"
            >
              {kpis ? `${kpis.impayes_ouverts_tnd} TND` : "—"}
            </p>
            {kpis && (
              <p className="mt-1 text-xs text-muted-foreground">
                {t("treasury:portfolio.kpis.piecesCount", { count: kpis.impayes_ouverts_count })}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">
              {t("treasury:portfolio.kpis.clearedPeriod")}
            </p>
            <p
              dir="ltr"
              className="mt-1 text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400"
            >
              {kpis ? `${kpis.encaisses_periode_tnd} TND` : "—"}
            </p>
            {kpis && (
              <p className="mt-1 text-xs text-muted-foreground">
                {t("treasury:portfolio.kpis.piecesCount", { count: kpis.encaisses_periode_count })}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Multi-selection Action Bar */}
      {canManageRemittance && selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/40 bg-primary/10 px-4 py-3">
          <span className="text-sm font-medium text-foreground">
            {t("treasury:portfolio.createRemittanceFromSelection", {
              count: selectedIds.length,
              amount: selectedTotalTnd
            })}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedIds([]);
                setSelectedNature(null);
              }}
            >
              {t("common:actions.cancel")}
            </Button>
            <Button type="button" size="sm" onClick={handleCreateRemittanceFromSelection}>
              {t("treasury:portfolio.newRemittance")}
            </Button>
          </div>
        </div>
      )}

      {/* Main Card with Status Tabs & Filters */}
      <Card>
        <CardHeader className="space-y-4 pb-4">
          <div className="flex flex-wrap gap-1.5 border-b border-border pb-3">
            {STATUS_TABS.map((statusKey) => (
              <Button
                key={statusKey}
                type="button"
                size="sm"
                variant={tab === statusKey ? "default" : "ghost"}
                onClick={() => {
                  setTab(statusKey);
                  setPage(1);
                  setSelectedIds([]);
                  setSelectedNature(null);
                }}
              >
                {t(`treasury:portfolio.tabs.${statusKey}`)}
              </Button>
            ))}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={t("treasury:portfolio.filters.searchPlaceholder")}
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
                setModeFilter(e.target.value as "" | "CHEQUE" | "EFFET_TRAITE");
                setPage(1);
              }}
              className="h-10 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
            >
              <option value="">{t("treasury:portfolio.filters.allNatures")}</option>
              <option value="CHEQUE">{t("payments:modes.CHEQUE")}</option>
              <option value="EFFET_TRAITE">{t("payments:modes.EFFET_TRAITE")}</option>
            </select>

            <select
              value={dueFilter}
              onChange={(e) => {
                setDueFilter(e.target.value as DueFilter);
                setPage(1);
              }}
              className="h-10 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
            >
              <option value="ALL">{t("treasury:portfolio.filters.dueAll")}</option>
              <option value="DUE_TODAY">{t("treasury:portfolio.filters.dueToday")}</option>
              <option value="OVERDUE">{t("treasury:portfolio.filters.dueOverdue")}</option>
              <option value="THIS_WEEK">{t("treasury:portfolio.filters.dueThisWeek")}</option>
            </select>
          </div>
        </CardHeader>

        <CardContent>
          {portfolioQuery.isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : portfolioQuery.isError ? (
            <ErrorState onRetry={() => void portfolioQuery.refetch()} />
          ) : items.length === 0 ? (
            <EmptyState
              title={t("treasury:portfolio.empty.title")}
              description={t("treasury:portfolio.empty.description")}
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {canManageRemittance && <TableHead className="w-10" />}
                    <TableHead className="text-start">
                      {t("treasury:portfolio.table.piece")}
                    </TableHead>
                    <TableHead className="text-start">
                      {t("treasury:portfolio.table.customer")}
                    </TableHead>
                    <TableHead className="text-start">
                      {t("treasury:portfolio.table.bank")}
                    </TableHead>
                    <TableHead className="text-start">
                      {t("treasury:portfolio.table.dueDate")}
                    </TableHead>
                    <TableHead className="text-end">
                      {t("treasury:portfolio.table.amount")}
                    </TableHead>
                    <TableHead className="text-start">
                      {t("treasury:portfolio.table.status")}
                    </TableHead>
                    <TableHead className="text-end">
                      {t("treasury:portfolio.table.actions")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => {
                    const selectable = isSelectableForRemittance(item);
                    const disabledByNature =
                      selectedNature !== null &&
                      selectedNature !== (item.mode_reglement as "CHEQUE" | "EFFET_TRAITE");
                    const canRepresent =
                      canManageRemittance &&
                      item.statut === "IMPAYE" &&
                      !item.active_remittance &&
                      item.politique_impaye_appliquee === "SUIVI_PIECE" &&
                      item.reliquat_impaye_tnd === item.montant_encaisse_tnd;
                    const canRegularize =
                      canCreatePayment &&
                      item.statut === "IMPAYE" &&
                      item.politique_impaye_appliquee === "SUIVI_PIECE" &&
                      tndToMillimes(item.reliquat_impaye_tnd) > 0n;
                    const canCancelPieceRs =
                      canCancelRs &&
                      item.statut === "IMPAYE" &&
                      item.politique_impaye_appliquee === "SUIVI_PIECE" &&
                      item.withholding_tax?.statut_certificat === "EN_ATTENTE";

                    return (
                      <TableRow key={item.id}>
                        {canManageRemittance && (
                          <TableCell>
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(item.id)}
                              disabled={!selectable || disabledByNature}
                              onChange={() => toggleSelection(item)}
                              aria-label={item.reference_piece ?? item.numero_reglement}
                              className="h-4 w-4 rounded border-border"
                            />
                          </TableCell>
                        )}
                        <TableCell className="text-start">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <span dir="ltr" className="font-mono text-xs font-semibold tabular-nums">
                                {item.reference_piece ?? item.numero_reglement}
                              </span>
                              <Badge variant="outline" className="text-[11px]">
                                {t(`payments:modes.${item.mode_reglement}`)}
                              </Badge>
                            </div>
                            <span dir="ltr" className="block font-mono text-[11px] text-muted-foreground">
                              {item.numero_reglement}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="text-start">
                          <div className="text-sm font-medium text-foreground">
                            {item.client.raison_sociale}
                          </div>
                          {item.tireur && item.tireur !== item.client.raison_sociale && (
                            <div className="text-xs text-muted-foreground">{item.tireur}</div>
                          )}
                        </TableCell>
                        <TableCell className="text-start text-sm text-foreground">
                          {item.banque_emettrice ?? "—"}
                        </TableCell>
                        <TableCell className="text-start">
                          <span dir="ltr" className="font-mono text-xs tabular-nums">
                            {item.date_echeance_piece ?? "—"}
                          </span>
                        </TableCell>
                        <TableCell className="text-end">
                          <div dir="ltr" className="font-mono text-sm font-semibold tabular-nums">
                            {item.montant_encaisse_tnd} TND
                          </div>
                          {tndToMillimes(item.reliquat_impaye_tnd) > 0n && (
                            <div
                              dir="ltr"
                              className="font-mono text-[11px] tabular-nums text-rose-600 dark:text-rose-400"
                            >
                              {t("treasury:portfolio.table.unpaidBalance")}: {item.reliquat_impaye_tnd}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-start">
                          <div className="flex flex-wrap items-center gap-1">
                            <Badge
                              variant={
                                item.statut === "ENCAISSE" || item.statut === "REGULARISE"
                                  ? "secondary"
                                  : item.statut === "IMPAYE"
                                    ? "danger"
                                    : "outline"
                              }
                            >
                              {t(`payments:statuses.${item.statut}`)}
                            </Badge>
                            {item.nb_rejets > 0 && (
                              <Badge variant="outline" className="text-[10px]">
                                {t("treasury:portfolio.badges.rejections", { count: item.nb_rejets })}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-end">
                          <div className="flex flex-wrap items-center justify-end gap-1">
                            {canClearBounce && item.statut === "REMIS_EN_BANQUE" && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setClearTargetId(item.id)}
                                className="gap-1"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                <span>{t("treasury:portfolio.actions.clear")}</span>
                              </Button>
                            )}
                            {canClearBounce &&
                              (item.statut === "REMIS_EN_BANQUE" ||
                                item.statut === "EN_PORTEFEUILLE") && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    setBounceTarget({
                                      id: item.id,
                                      reference: item.reference_piece ?? item.numero_reglement,
                                      amountTnd: item.montant_encaisse_tnd,
                                      snapshotPolicy: item.politique_impaye_appliquee,
                                      withholdingStatus:
                                        item.withholding_tax?.statut_certificat ?? null
                                    })
                                  }
                                  className="gap-1 text-destructive"
                                >
                                  <AlertTriangle className="h-3.5 w-3.5" />
                                  <span>{t("treasury:portfolio.actions.bounce")}</span>
                                </Button>
                              )}
                            {canRepresent && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  const remType =
                                    item.mode_reglement === "CHEQUE"
                                      ? "CHEQUE"
                                      : "EFFET_ENCAISSEMENT";
                                  navigate(
                                    `/treasury/remittances/new?type=${remType}&paymentIds=${item.id}`
                                  );
                                }}
                                className="gap-1"
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                                <span>{t("treasury:portfolio.actions.represent")}</span>
                              </Button>
                            )}
                            {canRegularize && (
                              <Button
                                type="button"
                                size="sm"
                                variant="default"
                                onClick={() =>
                                  navigate(
                                    `/treasury/payments/new?clientId=${item.client_id}&bouncedPaymentId=${item.id}`
                                  )
                                }
                                className="gap-1"
                              >
                                <ArrowRightLeft className="h-3.5 w-3.5" />
                                <span>{t("treasury:portfolio.actions.regularize")}</span>
                              </Button>
                            )}
                            {canCancelPieceRs && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setCancelRsTarget(item);
                                  setCancelRsMotif("");
                                }}
                                className="text-destructive"
                              >
                                {t("treasury:portfolio.actions.cancelRs")}
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => navigate(`/treasury/payments/${item.id}`)}
                            >
                              {t("treasury:portfolio.actions.openPayment")}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          {meta && meta.total_pages > 1 && (
            <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Page {meta.page} / {meta.total_pages} ({meta.total})
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  {t("common:actions.previous")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page >= meta.total_pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  {t("common:actions.next")}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Clear Dialog */}
      <ClearPaymentDialog
        open={clearTargetId !== null}
        onOpenChange={(open) => {
          if (!open) setClearTargetId(null);
        }}
        isPending={clearMutation.isPending}
        onConfirm={handleConfirmClear}
      />

      {/* Bounce Dialog */}
      <BouncePaymentDialog
        open={bounceTarget !== null}
        onOpenChange={(open) => {
          if (!open) setBounceTarget(null);
        }}
        target={bounceTarget}
        activeTenantPolicy={activeTenantPolicy}
        isPending={bounceMutation.isPending}
        onConfirm={handleConfirmBounce}
      />

      {/* Cancel RS Dialog */}
      <Dialog
        open={cancelRsTarget !== null}
        onOpenChange={(open) => {
          if (!open) setCancelRsTarget(null);
        }}
      >
        <DialogContent closeLabel={t("common:actions.close")}>
          <DialogHeader>
            <DialogTitle>{t("treasury:dialogs.cancelRsTitle")}</DialogTitle>
            <DialogDescription>{t("treasury:dialogs.cancelRsDescription")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleConfirmCancelRs(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cancel-rs-motif" required>
                {t("payments:dialogs.motifLabel")}
              </Label>
              <Input
                id="cancel-rs-motif"
                value={cancelRsMotif}
                onChange={(e) => setCancelRsMotif(e.target.value)}
                placeholder={t("payments:dialogs.motifPlaceholder")}
                minLength={10}
                aria-required="true"
                required
              />
            </div>
            <RequiredFieldsLegend />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCancelRsTarget(null)}>
                {t("common:actions.cancel")}
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={cancelRsMutation.isPending || cancelRsMotif.trim().length < 10}
              >
                {t("treasury:portfolio.actions.cancelRs")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
