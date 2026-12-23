import * as React from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Printer,
  RotateCcw,
  Send,
  Trash2
} from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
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
import { ErrorState } from "../../components/page-states.js";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import { LinkedDocumentsBar } from "../../components/document-links/linked-documents-bar.js";
import {
  BouncePaymentDialog,
  type BounceTargetInfo
} from "../../components/treasury/bounce-payment-dialog.js";
import { ClearPaymentDialog } from "../../components/treasury/clear-payment-dialog.js";
import { usePermissions } from "../../features/auth/use-permissions.js";
import { useGeneralParametersQuery } from "../../features/referentials/parameters-hooks.js";
import {
  openRemittancePdf,
  useBouncePayment,
  useClearRemittanceBatch,
  useCreateRemittance,
  useDeleteRemittance,
  usePortfolio,
  useRemittance,
  useRevertRemittanceToDraft,
  useSubmitRemittance,
  useTreasuryAccounts,
  useUpdateRemittance
} from "../../features/treasury/treasury-hooks.js";
import type {
  RemittanceType,
  UnpaidHandlingPolicy
} from "../../features/treasury/types.js";
import { getApiErrorTranslationKey } from "../../lib/api-client.js";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function tndToMillimes(val: string): bigint {
  const [i = "0", f = "000"] = val.split(".");
  return BigInt(i) * 1000n + BigInt(f.padEnd(3, "0").slice(0, 3));
}

function millimesToTnd(m: bigint): string {
  const intPart = m / 1000n;
  const fracPart = (m % 1000n).toString().padStart(3, "0");
  return `${intPart.toString()}.${fracPart}`;
}

export function RemittanceWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation(["treasury", "payments", "common", "errors"]);
  const { hasPermission } = usePermissions();

  const canManage = hasPermission("remittance:manage");
  const canClearBounce = hasPermission("payment:clear_bounce");
  const lang: "fr" | "ar" = i18n.language === "ar" ? "ar" : "fr";
  const isNew = !id;

  const initialType = (searchParams.get("type") as RemittanceType | null) ?? "CHEQUE";
  const initialPaymentIds = React.useMemo(() => {
    const raw = searchParams.get("paymentIds");
    return raw ? raw.split(",").filter(Boolean) : [];
  }, [searchParams]);

  const [compteBanqueId, setCompteBanqueId] = React.useState("");
  const [typeBordereau, setTypeBordereau] = React.useState<RemittanceType>(initialType);
  const [dateRemise, setDateRemise] = React.useState(todayIso);
  const [notes, setNotes] = React.useState("");
  const [selectedPaymentIds, setSelectedPaymentIds] = React.useState<string[]>(initialPaymentIds);

  // Outcome selection for REMIS remittances
  const [batchSelectedIds, setBatchSelectedIds] = React.useState<string[]>([]);
  const [clearBatchOpen, setClearBatchOpen] = React.useState(false);
  const [clearSingleIds, setClearSingleIds] = React.useState<string[] | undefined>(undefined);
  const [bounceTarget, setBounceTarget] = React.useState<BounceTargetInfo | null>(null);

  const remittanceQuery = useRemittance(id);
  const accountsQuery = useTreasuryAccounts({ type_compte: "BANQUE", statut: "ACTIF" });
  const paramsQuery = useGeneralParametersQuery({ search: "POLITIQUE_TRAITEMENT_IMPAYE" });

  const activeTenantPolicy: UnpaidHandlingPolicy = React.useMemo(() => {
    const found = (paramsQuery.data ?? []).find((p) => p.code === "POLITIQUE_TRAITEMENT_IMPAYE");
    return found?.valeur_string === "REOUVERTURE_FACTURE" ? "REOUVERTURE_FACTURE" : "SUIVI_PIECE";
  }, [paramsQuery.data]);

  const requiredMode: "CHEQUE" | "EFFET_TRAITE" =
    typeBordereau === "CHEQUE" ? "CHEQUE" : "EFFET_TRAITE";

  const isDraftMode = isNew || remittanceQuery.data?.statut === "BROUILLON";

  const eligiblePortfolioQuery = usePortfolio({
    page: 1,
    limit: 100,
    statut: "TOUS",
    mode_reglement: requiredMode
  });

  const createMutation = useCreateRemittance();
  const updateMutation = useUpdateRemittance();
  const deleteMutation = useDeleteRemittance();
  const submitMutation = useSubmitRemittance();
  const revertMutation = useRevertRemittanceToDraft();
  const clearBatchMutation = useClearRemittanceBatch();
  const bounceMutation = useBouncePayment();

  React.useEffect(() => {
    if (remittanceQuery.data) {
      setCompteBanqueId(remittanceQuery.data.compte_banque_id);
      setTypeBordereau(remittanceQuery.data.type_bordereau);
      setDateRemise(remittanceQuery.data.date_remise);
      setNotes(remittanceQuery.data.notes ?? "");
      setSelectedPaymentIds(remittanceQuery.data.lignes.map((l) => l.reglement_id));
    }
  }, [remittanceQuery.data]);

  const bankAccounts = accountsQuery.data?.data ?? [];

  const eligiblePieces = React.useMemo(() => {
    const all = eligiblePortfolioQuery.data?.data ?? [];
    return all.filter((p) => {
      const alreadyInThisDraft =
        remittanceQuery.data?.lignes.some((l) => l.reglement_id === p.id) ?? false;
      if (p.active_remittance && !alreadyInThisDraft) return false;
      if (p.statut === "EN_PORTEFEUILLE") return true;
      if (
        p.statut === "IMPAYE" &&
        p.politique_impaye_appliquee === "SUIVI_PIECE" &&
        p.reliquat_impaye_tnd === p.montant_encaisse_tnd
      ) {
        return true;
      }
      return false;
    });
  }, [eligiblePortfolioQuery.data, remittanceQuery.data]);

  const selectedDraftTotalTnd = React.useMemo(() => {
    const sum = eligiblePieces
      .filter((p) => selectedPaymentIds.includes(p.id))
      .reduce((acc, p) => acc + tndToMillimes(p.montant_encaisse_tnd), 0n);
    return millimesToTnd(sum);
  }, [eligiblePieces, selectedPaymentIds]);

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!compteBanqueId || selectedPaymentIds.length === 0) return;
    try {
      if (isNew) {
        const created = await createMutation.mutateAsync({
          compte_banque_id: compteBanqueId,
          type_bordereau: typeBordereau,
          date_remise: dateRemise,
          notes: notes.trim() || null,
          payment_ids: selectedPaymentIds
        });
        toast.success(t("treasury:remittances.toasts.created"));
        navigate(`/treasury/remittances/${created.id}`, { replace: true });
      } else if (id) {
        await updateMutation.mutateAsync({
          id,
          body: {
            compte_banque_id: compteBanqueId,
            type_bordereau: typeBordereau,
            date_remise: dateRemise,
            notes: notes.trim() || null,
            payment_ids: selectedPaymentIds
          }
        });
        toast.success(t("treasury:remittances.toasts.updated"));
      }
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error), { defaultValue: t("errors:api.UNKNOWN") }));
    }
  };

  const handleSubmitRemittance = async () => {
    if (!id) return;
    try {
      await submitMutation.mutateAsync(id);
      toast.success(t("treasury:remittances.toasts.submitted"));
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error), { defaultValue: t("errors:api.UNKNOWN") }));
    }
  };

  const handleRevertToDraft = async () => {
    if (!id) return;
    try {
      await revertMutation.mutateAsync(id);
      toast.success(t("treasury:remittances.toasts.reverted"));
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error), { defaultValue: t("errors:api.UNKNOWN") }));
    }
  };

  const handleDeleteDraft = async () => {
    if (!id) return;
    try {
      await deleteMutation.mutateAsync(id);
      toast.success(t("treasury:remittances.toasts.deleted"));
      navigate("/treasury/remittances", { replace: true });
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error), { defaultValue: t("errors:api.UNKNOWN") }));
    }
  };

  const handlePrintPdf = async () => {
    if (!id) return;
    try {
      await openRemittancePdf(id, lang);
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error), { defaultValue: t("errors:api.UNKNOWN") }));
    }
  };

  const handleConfirmBatchClear = async (payload: {
    date_encaissement: string;
    frais_bancaires_tnd: string;
  }) => {
    if (!id) return;
    try {
      await clearBatchMutation.mutateAsync({
        remittanceId: id,
        date_encaissement: payload.date_encaissement,
        frais_bancaires_tnd: payload.frais_bancaires_tnd,
        ...(clearSingleIds && clearSingleIds.length > 0 ? { payment_ids: clearSingleIds } : {})
      });
      toast.success(t("treasury:remittances.toasts.cleared"));
      setClearBatchOpen(false);
      setClearSingleIds(undefined);
      setBatchSelectedIds([]);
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
      void remittanceQuery.refetch();
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error), { defaultValue: t("errors:api.UNKNOWN") }));
    }
  };

  if (!isNew && remittanceQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!isNew && remittanceQuery.isError) {
    return <ErrorState onRetry={() => void remittanceQuery.refetch()} />;
  }

  const remittance = remittanceQuery.data;
  const pendingLines = remittance?.lignes.filter((l) => l.statut_ligne === "EN_ATTENTE") ?? [];
  const hasAnyOutcome = remittance?.lignes.some((l) => l.statut_ligne !== "EN_ATTENTE") ?? false;

  return (
    <div className="space-y-6">
      {/* Topbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => navigate("/treasury/remittances")}
            aria-label={t("common:actions.back")}
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                {isNew
                  ? t("treasury:remittances.newTitle")
                  : t("treasury:remittances.detailTitle", {
                      number: remittance?.numero_bordereau ?? ""
                    })}
              </h1>
              {remittance && (
                <Badge
                  variant={
                    remittance.statut === "CLOTURE"
                      ? "secondary"
                      : remittance.statut === "REMIS"
                        ? "default"
                        : "outline"
                  }
                >
                  {t(`treasury:remittances.statuses.${remittance.statut}`)}
                </Badge>
              )}
            </div>
          </div>
        </div>

        {remittance && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => void handlePrintPdf()}
              className="gap-1.5"
            >
              <Printer className="h-4 w-4" />
              <span>{t("treasury:remittances.form.printPdf")}</span>
            </Button>

            {canManage && remittance.statut === "BROUILLON" && (
              <>
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => void handleDeleteDraft()}
                  disabled={deleteMutation.isPending}
                  className="gap-1.5"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>{t("treasury:remittances.form.deleteDraft")}</span>
                </Button>
                <Button
                  type="button"
                  onClick={() => void handleSubmitRemittance()}
                  disabled={submitMutation.isPending || remittance.nb_pieces === 0}
                  className="gap-1.5"
                >
                  <Send className="h-4 w-4" />
                  <span>{t("treasury:remittances.form.submitRemittance")}</span>
                </Button>
              </>
            )}

            {canManage && remittance.statut === "REMIS" && !hasAnyOutcome && (
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleRevertToDraft()}
                disabled={revertMutation.isPending}
                className="gap-1.5"
              >
                <RotateCcw className="h-4 w-4" />
                <span>{t("treasury:remittances.form.revertToDraft")}</span>
              </Button>
            )}
          </div>
        )}
      </div>

      {!isNew && remittance && remittance.documentsLies ? (
        <LinkedDocumentsBar documentsLies={remittance.documentsLies} />
      ) : null}

      {/* Draft Creation / Edit Form */}
      {isDraftMode ? (
        <form onSubmit={(e) => void handleSaveDraft(e)} className="space-y-6">
          <Card>
            <CardContent className="grid grid-cols-1 gap-4 p-6 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="rem-bank" required>
                  {t("treasury:remittances.form.bankAccount")}
                </Label>
                <select
                  id="rem-bank"
                  value={compteBanqueId}
                  onChange={(e) => setCompteBanqueId(e.target.value)}
                  aria-required="true"
                  required
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                >
                  <option value="">{t("treasury:remittances.form.selectBank")}</option>
                  {bankAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.code} — {acc.banque_nom ?? acc.libelle_fr} ({acc.rib_iban ?? ""})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rem-type" required>
                  {t("treasury:remittances.form.type")}
                </Label>
                <select
                  id="rem-type"
                  value={typeBordereau}
                  onChange={(e) => {
                    const nextType = e.target.value as RemittanceType;
                    const nextMode = nextType === "CHEQUE" ? "CHEQUE" : "EFFET_TRAITE";
                    if (nextMode !== requiredMode) {
                      setSelectedPaymentIds([]);
                    }
                    setTypeBordereau(nextType);
                  }}
                  aria-required="true"
                  required
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                >
                  <option value="CHEQUE">{t("treasury:remittances.types.CHEQUE")}</option>
                  <option value="EFFET_ENCAISSEMENT">
                    {t("treasury:remittances.types.EFFET_ENCAISSEMENT")}
                  </option>
                  <option value="EFFET_ESCOMPTE">
                    {t("treasury:remittances.types.EFFET_ESCOMPTE")}
                  </option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rem-date" required>
                  {t("treasury:remittances.form.dateRemise")}
                </Label>
                <Input
                  id="rem-date"
                  type="date"
                  value={dateRemise}
                  onChange={(e) => setDateRemise(e.target.value)}
                  dir="ltr"
                  className="tabular-nums"
                  aria-required="true"
                  required
                />
              </div>

              <div className="space-y-1.5 md:col-span-3">
                <Label htmlFor="rem-notes">{t("treasury:remittances.form.notes")}</Label>
                <Input
                  id="rem-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-base">
                {t("treasury:remittances.form.eligiblePieces")}
              </CardTitle>
              <span dir="ltr" className="font-mono text-sm font-semibold tabular-nums text-primary">
                {t("treasury:remittances.form.selectedSummary", {
                  count: selectedPaymentIds.length,
                  amount: selectedDraftTotalTnd
                })}
              </span>
            </CardHeader>
            <CardContent>
              {eligiblePieces.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  {t("treasury:remittances.form.noEligiblePieces")}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10" />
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
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {eligiblePieces.map((p) => {
                        const checked = selectedPaymentIds.includes(p.id);
                        return (
                          <TableRow key={p.id}>
                            <TableCell>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setSelectedPaymentIds((prev) =>
                                    checked ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                                  )
                                }
                                className="h-4 w-4 rounded border-border"
                              />
                            </TableCell>
                            <TableCell className="text-start">
                              <div className="flex items-center gap-1.5">
                                <span dir="ltr" className="font-mono text-xs font-semibold">
                                  {p.reference_piece ?? p.numero_reglement}
                                </span>
                                {p.statut === "IMPAYE" && (
                                  <Badge variant="danger" className="text-[10px]">
                                    {t("treasury:portfolio.badges.represented")}
                                  </Badge>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="text-start text-sm">
                              {p.client.raison_sociale}
                            </TableCell>
                            <TableCell className="text-start text-sm">
                              {p.banque_emettrice ?? "—"}
                            </TableCell>
                            <TableCell className="text-start">
                              <span dir="ltr" className="font-mono text-xs tabular-nums">
                                {p.date_echeance_piece ?? "—"}
                              </span>
                            </TableCell>
                            <TableCell className="text-end font-mono text-sm font-semibold tabular-nums">
                              <span dir="ltr">{p.montant_encaisse_tnd} TND</span>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <RequiredFieldsLegend />
                <Button
                  type="submit"
                  disabled={
                    !compteBanqueId ||
                    selectedPaymentIds.length === 0 ||
                    createMutation.isPending ||
                    updateMutation.isPending
                  }
                >
                  {t("treasury:remittances.form.saveDraft")}
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      ) : (
        remittance && (
          /* Submitted / Closed Remittance Tracking View */
          <div className="space-y-6">
            <Card>
              <CardContent className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-xs text-muted-foreground">
                    {t("treasury:remittances.form.bankAccount")}
                  </p>
                  <p className="mt-1 font-medium text-foreground">
                    {remittance.compte_banque.banque_nom ?? remittance.compte_banque.libelle_fr}
                  </p>
                  {remittance.compte_banque.rib_iban && (
                    <p dir="ltr" className="font-mono text-xs text-muted-foreground">
                      {remittance.compte_banque.rib_iban}
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">
                    {t("treasury:remittances.form.type")}
                  </p>
                  <p className="mt-1 font-medium text-foreground">
                    {t(`treasury:remittances.types.${remittance.type_bordereau}`)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">
                    {t("treasury:remittances.form.dateRemise")}
                  </p>
                  <p dir="ltr" className="mt-1 font-mono text-sm tabular-nums text-foreground">
                    {remittance.date_remise}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">
                    {t("treasury:portfolio.table.amount")}
                  </p>
                  <p dir="ltr" className="mt-1 font-mono text-lg font-bold tabular-nums text-primary">
                    {remittance.montant_total_tnd} TND
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <CardTitle className="text-base">
                  {t("treasury:portfolio.kpis.piecesCount", { count: remittance.nb_pieces })}
                </CardTitle>

                {canClearBounce && remittance.statut === "REMIS" && pendingLines.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {batchSelectedIds.length > 0 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setClearSingleIds(batchSelectedIds);
                          setClearBatchOpen(true);
                        }}
                        className="gap-1.5"
                      >
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        <span>
                          {t("treasury:remittances.form.clearSelected", {
                            count: batchSelectedIds.length
                          })}
                        </span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setClearSingleIds(undefined);
                        setClearBatchOpen(true);
                      }}
                      className="gap-1.5"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{t("treasury:remittances.form.clearAll")}</span>
                    </Button>
                  </div>
                )}
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {canClearBounce && remittance.statut === "REMIS" && (
                          <TableHead className="w-10" />
                        )}
                        <TableHead className="text-start">
                          {t("treasury:portfolio.table.piece")}
                        </TableHead>
                        <TableHead className="text-start">
                          {t("treasury:portfolio.table.customer")}
                        </TableHead>
                        <TableHead className="text-start">
                          {t("treasury:portfolio.table.bank")}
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
                      {remittance.lignes.map((line) => {
                        const isPending = line.statut_ligne === "EN_ATTENTE";
                        const checked = batchSelectedIds.includes(line.reglement_id);
                        return (
                          <TableRow key={line.id}>
                            {canClearBounce && remittance.statut === "REMIS" && (
                              <TableCell>
                                <input
                                  type="checkbox"
                                  disabled={!isPending}
                                  checked={checked}
                                  onChange={() =>
                                    setBatchSelectedIds((prev) =>
                                      checked
                                        ? prev.filter((x) => x !== line.reglement_id)
                                        : [...prev, line.reglement_id]
                                    )
                                  }
                                  className="h-4 w-4 rounded border-border"
                                />
                              </TableCell>
                            )}
                            <TableCell className="text-start">
                              <div className="flex items-center gap-1.5">
                                <span dir="ltr" className="font-mono text-xs font-semibold">
                                  {line.reglement.reference_piece ?? line.reglement.numero_reglement}
                                </span>
                                {line.est_representation && (
                                  <Badge variant="outline" className="text-[10px]">
                                    {t("treasury:portfolio.badges.represented")}
                                  </Badge>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="text-start text-sm">
                              {line.reglement.client.raison_sociale}
                            </TableCell>
                            <TableCell className="text-start text-sm">
                              {line.reglement.banque_emettrice ?? "—"}
                            </TableCell>
                            <TableCell className="text-end font-mono text-sm font-semibold tabular-nums">
                              <span dir="ltr">{line.montant_tnd} TND</span>
                            </TableCell>
                            <TableCell className="text-start">
                              <Badge
                                variant={
                                  line.statut_ligne === "ENCAISSE"
                                    ? "secondary"
                                    : line.statut_ligne === "IMPAYE"
                                      ? "danger"
                                      : "outline"
                                }
                              >
                                {t(`treasury:remittances.lineStatuses.${line.statut_ligne}`)}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-end">
                              {canClearBounce && isPending && remittance.statut === "REMIS" && (
                                <div className="flex items-center justify-end gap-1">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                      setClearSingleIds([line.reglement_id]);
                                      setClearBatchOpen(true);
                                    }}
                                    className="gap-1"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                    <span>{t("treasury:portfolio.actions.clear")}</span>
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      setBounceTarget({
                                        id: line.reglement_id,
                                        reference:
                                          line.reglement.reference_piece ??
                                          line.reglement.numero_reglement,
                                        amountTnd: line.montant_tnd,
                                        snapshotPolicy: line.reglement.politique_impaye_appliquee,
                                        withholdingStatus:
                                          line.reglement.withholding_tax?.statut_certificat ?? null
                                      })
                                    }
                                    className="gap-1 text-destructive"
                                  >
                                    <AlertTriangle className="h-3.5 w-3.5" />
                                    <span>{t("treasury:portfolio.actions.bounce")}</span>
                                  </Button>
                                </div>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </div>
        )
      )}

      {/* Batch / Single Clear Dialog */}
      <ClearPaymentDialog
        open={clearBatchOpen}
        onOpenChange={(open) => {
          setClearBatchOpen(open);
          if (!open) setClearSingleIds(undefined);
        }}
        batchCount={clearSingleIds ? clearSingleIds.length : pendingLines.length}
        isPending={clearBatchMutation.isPending}
        onConfirm={handleConfirmBatchClear}
      />

      {/* Line Bounce Dialog */}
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
    </div>
  );
}
