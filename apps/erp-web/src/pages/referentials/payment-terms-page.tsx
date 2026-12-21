import * as React from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AlertCircle, CheckCircle2, Pencil, Plus, Power, Search, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  RequiredMark,
  Skeleton,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@repo/ui";
import { EmptyState, ErrorState } from "../../components/page-states.js";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import { Can } from "../../features/auth/can.js";
import { usePermissions } from "../../features/auth/use-permissions.js";
import {
  useCreatePaymentTermMutation,
  usePaymentTermsQuery,
  useUpdatePaymentTermMutation,
  useUpdatePaymentTermStatusMutation
} from "../../features/referentials/payment-terms-hooks.js";
import type {
  ActiveStatus,
  DueDateBase,
  PaymentMethod,
  PaymentTerm,
  PaymentTranche
} from "../../features/referentials/types.js";
import { ApiError } from "../../lib/api-client.js";

const PAYMENT_METHODS: readonly PaymentMethod[] = [
  "ESPECES",
  "CHEQUE",
  "EFFET_TRAITE",
  "VIREMENT"
];

const DUE_DATE_BASES: readonly DueDateBase[] = [
  "DATE_FACTURATION",
  "DATE_CONVENTION",
  "DATE_LIVRAISON"
];

interface TrancheFormRow {
  pct: string;
  jours: string;
}

interface PaymentTermFormState {
  code: string;
  libelle_fr: string;
  libelle_ar: string;
  mode_reglement: PaymentMethod;
  base_calcul_echeance: DueDateBase;
  nb_jours: string;
  fin_de_mois: boolean;
  taux_rs_defaut: string;
  tranches: TrancheFormRow[];
}

function createInitialFormState(): PaymentTermFormState {
  return {
    code: "",
    libelle_fr: "",
    libelle_ar: "",
    mode_reglement: "VIREMENT",
    base_calcul_echeance: "DATE_FACTURATION",
    nb_jours: "30",
    fin_de_mois: false,
    taux_rs_defaut: "0.00",
    tranches: [{ pct: "100", jours: "30" }]
  };
}

function computeTotalBasisPoints(tranches: readonly TrancheFormRow[]): {
  validNumbers: boolean;
  totalBp: number;
  formattedTotal: string;
} {
  let totalBp = 0;
  let validNumbers = tranches.length > 0;

  for (const row of tranches) {
    const pctNum = Number(row.pct);
    const joursNum = Number(row.jours);
    if (
      row.pct.trim() === "" ||
      !Number.isFinite(pctNum) ||
      pctNum <= 0 ||
      pctNum > 100 ||
      row.jours.trim() === "" ||
      !Number.isInteger(joursNum) ||
      joursNum < 0
    ) {
      validNumbers = false;
    }
    if (Number.isFinite(pctNum) && pctNum > 0) {
      totalBp += Math.round(pctNum * 100);
    }
  }

  const formattedTotal = (totalBp / 100).toFixed(2);
  return { validNumbers, totalBp, formattedTotal };
}

export function PaymentTermsPage() {
  const { t, i18n } = useTranslation(["referentials", "common", "errors"]);
  const isArabic = i18n.language === "ar";
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("payment_terms:manage");

  const [search, setSearch] = React.useState("");
  const [methodFilter, setMethodFilter] = React.useState<PaymentMethod | "">("");
  const [baseFilter, setBaseFilter] = React.useState<DueDateBase | "">("");
  const [statutFilter, setStatutFilter] = React.useState<ActiveStatus | "">("");

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<PaymentTerm | null>(null);
  const [statusTarget, setStatusTarget] = React.useState<PaymentTerm | null>(null);
  const [formState, setFormState] = React.useState<PaymentTermFormState>(createInitialFormState);
  const [apiError, setApiError] = React.useState<string | null>(null);

  const query = usePaymentTermsQuery({
    ...(search.trim() ? { q: search.trim() } : {}),
    ...(methodFilter ? { mode_reglement: methodFilter } : {}),
    ...(baseFilter ? { base_calcul_echeance: baseFilter } : {}),
    ...(statutFilter ? { statut: statutFilter } : {})
  });

  const createMut = useCreatePaymentTermMutation();
  const updateMut = useUpdatePaymentTermMutation();
  const statusMut = useUpdatePaymentTermStatusMutation();

  const resolveApiError = React.useCallback(
    (err: unknown): string => {
      if (err instanceof ApiError) {
        const key = `errors:api.${err.code}`;
        const translated = t(key);
        return translated !== key ? translated : err.message;
      }
      return t("errors:api.UNKNOWN");
    },
    [t]
  );

  const { validNumbers, totalBp, formattedTotal } = React.useMemo(
    () => computeTotalBasisPoints(formState.tranches),
    [formState.tranches]
  );
  const isTotalExact100 = validNumbers && totalBp === 10_000;

  const openCreate = () => {
    setApiError(null);
    setEditingItem(null);
    setFormState(createInitialFormState());
    setDialogOpen(true);
  };

  const openEdit = (item: PaymentTerm) => {
    setApiError(null);
    setEditingItem(item);
    setFormState({
      code: item.code,
      libelle_fr: item.libelle_fr,
      libelle_ar: item.libelle_ar ?? "",
      mode_reglement: item.mode_reglement,
      base_calcul_echeance: item.base_calcul_echeance,
      nb_jours: String(item.nb_jours),
      fin_de_mois: item.fin_de_mois,
      taux_rs_defaut: item.taux_rs_defaut,
      tranches: item.tranches_json.map((tr) => ({
        pct: String(tr.pct),
        jours: String(tr.jours)
      }))
    });
    setDialogOpen(true);
  };

  const addTrancheRow = () => {
    setFormState((prev) => ({
      ...prev,
      tranches: [...prev.tranches, { pct: "0", jours: prev.nb_jours || "30" }]
    }));
  };

  const removeTrancheRow = (index: number) => {
    setFormState((prev) => {
      if (prev.tranches.length <= 1) return prev;
      return {
        ...prev,
        tranches: prev.tranches.filter((_, idx) => idx !== index)
      };
    });
  };

  const updateTrancheRow = (index: number, field: keyof TrancheFormRow, value: string) => {
    setFormState((prev) => ({
      ...prev,
      tranches: prev.tranches.map((row, idx) =>
        idx === index ? { ...row, [field]: value } : row
      )
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError(null);

    if (!isTotalExact100) {
      setApiError(t("errors:api.ERR-MOD-001"));
      return;
    }

    const parsedTranches: PaymentTranche[] = formState.tranches.map((row) => ({
      pct: Number(row.pct),
      jours: Number(row.jours)
    }));
    const nbJours = Number(formState.nb_jours);

    try {
      if (editingItem) {
        await updateMut.mutateAsync({
          id: editingItem.id,
          code: formState.code.trim(),
          libelle_fr: formState.libelle_fr.trim(),
          libelle_ar: formState.libelle_ar.trim() || null,
          mode_reglement: formState.mode_reglement,
          base_calcul_echeance: formState.base_calcul_echeance,
          nb_jours: Number.isInteger(nbJours) && nbJours >= 0 ? nbJours : 0,
          fin_de_mois: formState.fin_de_mois,
          nb_echeances: parsedTranches.length,
          tranches_json: parsedTranches,
          taux_rs_defaut: formState.taux_rs_defaut.trim() || "0.00",
          version_lock: editingItem.version_lock
        });
        toast.success(t("referentials:paymentTerms.toasts.updated"));
      } else {
        await createMut.mutateAsync({
          code: formState.code.trim(),
          libelle_fr: formState.libelle_fr.trim(),
          libelle_ar: formState.libelle_ar.trim() || null,
          mode_reglement: formState.mode_reglement,
          base_calcul_echeance: formState.base_calcul_echeance,
          nb_jours: Number.isInteger(nbJours) && nbJours >= 0 ? nbJours : 0,
          fin_de_mois: formState.fin_de_mois,
          nb_echeances: parsedTranches.length,
          tranches_json: parsedTranches,
          taux_rs_defaut: formState.taux_rs_defaut.trim() || "0.00"
        });
        toast.success(t("referentials:paymentTerms.toasts.created"));
      }
      setDialogOpen(false);
    } catch (err) {
      setApiError(resolveApiError(err));
    }
  };

  const handleConfirmStatus = async () => {
    if (!statusTarget) return;
    const nextStatus: ActiveStatus = statusTarget.statut === "ACTIF" ? "INACTIF" : "ACTIF";
    try {
      await statusMut.mutateAsync({
        id: statusTarget.id,
        statut: nextStatus,
        version_lock: statusTarget.version_lock
      });
      toast.success(t("referentials:paymentTerms.toasts.statusUpdated"));
      setStatusTarget(null);
    } catch (err) {
      toast.error(resolveApiError(err));
      setStatusTarget(null);
    }
  };

  const isSaving = createMut.isPending || updateMut.isPending;
  const canSubmit =
    !isSaving &&
    isTotalExact100 &&
    formState.code.trim().length >= 2 &&
    formState.libelle_fr.trim().length >= 2;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("referentials:paymentTerms.title")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("referentials:paymentTerms.subtitle")}
          </p>
        </div>

        <Can permission="payment_terms:manage">
          <Button type="button" onClick={openCreate}>
            <Plus className="me-2 h-4 w-4" aria-hidden="true" />
            {t("referentials:paymentTerms.newButton")}
          </Button>
        </Can>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("referentials:paymentTerms.searchPlaceholder")}
                className="ps-9"
              />
            </div>

            <select
              aria-label={t("referentials:paymentTerms.columns.method")}
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value as PaymentMethod | "")}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground"
            >
              <option value="">{t("referentials:paymentTerms.allMethods")}</option>
              {PAYMENT_METHODS.map((method) => (
                <option key={method} value={method}>
                  {t(`referentials:paymentTerms.methods.${method}`)}
                </option>
              ))}
            </select>

            <select
              aria-label={t("referentials:paymentTerms.dialog.baseLabel")}
              value={baseFilter}
              onChange={(e) => setBaseFilter(e.target.value as DueDateBase | "")}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground"
            >
              <option value="">{t("referentials:paymentTerms.allBases")}</option>
              {DUE_DATE_BASES.map((base) => (
                <option key={base} value={base}>
                  {t(`referentials:paymentTerms.bases.${base}`)}
                </option>
              ))}
            </select>

            <select
              aria-label={t("referentials:paymentTerms.columns.status")}
              value={statutFilter}
              onChange={(e) => setStatutFilter(e.target.value as ActiveStatus | "")}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground"
            >
              <option value="">{t("referentials:paymentTerms.allStatuses")}</option>
              <option value="ACTIF">{t("referentials:paymentTerms.status.ACTIF")}</option>
              <option value="INACTIF">{t("referentials:paymentTerms.status.INACTIF")}</option>
            </select>
          </div>
        </CardHeader>

        <CardContent>
          {query.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : query.isError ? (
            <ErrorState onRetry={() => void query.refetch()} />
          ) : !query.data || query.data.length === 0 ? (
            <EmptyState
              title={t("referentials:paymentTerms.emptyTitle")}
              description={t("referentials:paymentTerms.emptyDescription")}
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("referentials:paymentTerms.columns.code")}</TableHead>
                    <TableHead>{t("referentials:paymentTerms.columns.label")}</TableHead>
                    <TableHead>{t("referentials:paymentTerms.columns.method")}</TableHead>
                    <TableHead>{t("referentials:paymentTerms.columns.delay")}</TableHead>
                    <TableHead>{t("referentials:paymentTerms.columns.tranches")}</TableHead>
                    <TableHead>{t("referentials:paymentTerms.columns.status")}</TableHead>
                    {canManage && (
                      <TableHead className="text-end">
                        {t("referentials:paymentTerms.columns.actions")}
                      </TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {query.data.map((item) => {
                    const displayLabel =
                      isArabic && item.libelle_ar ? item.libelle_ar : item.libelle_fr;
                    return (
                      <TableRow key={item.id}>
                        <TableCell>
                          <span dir="ltr" className="font-mono text-xs font-medium tabular-nums">
                            {item.code}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-foreground">{displayLabel}</div>
                          <div className="text-xs text-muted-foreground">
                            {t(`referentials:paymentTerms.bases.${item.base_calcul_echeance}`)}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {t(`referentials:paymentTerms.methods.${item.mode_reglement}`)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <span dir="ltr" className="tabular-nums text-sm">
                              {t("referentials:paymentTerms.daysShort", { count: item.nb_jours })}
                            </span>
                            {item.fin_de_mois && (
                              <Badge variant="secondary" className="text-[11px]">
                                {t("referentials:paymentTerms.fmBadge")}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1" dir="ltr">
                            {item.tranches_json.map((tr, idx) => (
                              <Badge key={idx} variant="outline" className="font-mono text-[11px] tabular-nums">
                                {tr.pct}% / J+{tr.jours}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={item.statut === "ACTIF" ? "default" : "secondary"}>
                            {t(`referentials:paymentTerms.status.${item.statut}`)}
                          </Badge>
                        </TableCell>
                        {canManage && (
                          <TableCell className="text-end">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => openEdit(item)}
                              >
                                <Pencil className="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
                                {t("referentials:paymentTerms.actions.edit")}
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setStatusTarget(item)}
                              >
                                <Power className="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
                                {item.statut === "ACTIF"
                                  ? t("referentials:paymentTerms.actions.deactivate")
                                  : t("referentials:paymentTerms.actions.activate")}
                              </Button>
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent
          closeLabel={t("common:actions.close")}
          className="max-w-2xl max-h-[90vh] overflow-y-auto"
        >
          <DialogHeader>
            <DialogTitle>
              {editingItem
                ? t("referentials:paymentTerms.dialog.editTitle")
                : t("referentials:paymentTerms.dialog.createTitle")}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {apiError && (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {apiError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pt-code" required>
                  {t("referentials:paymentTerms.dialog.codeLabel")}
                </Label>
                <Input
                  id="pt-code"
                  dir="ltr"
                  className="font-mono uppercase"
                  value={formState.code}
                  onChange={(e) => setFormState((s) => ({ ...s, code: e.target.value }))}
                  placeholder={t("referentials:paymentTerms.dialog.codePlaceholder")}
                  required
                  aria-required="true"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pt-method" required>
                  {t("referentials:paymentTerms.dialog.methodLabel")}
                </Label>
                <select
                  id="pt-method"
                  aria-required="true"
                  value={formState.mode_reglement}
                  onChange={(e) =>
                    setFormState((s) => ({
                      ...s,
                      mode_reglement: e.target.value as PaymentMethod
                    }))
                  }
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                >
                  {PAYMENT_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {t(`referentials:paymentTerms.methods.${method}`)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pt-label-fr" required>
                  {t("referentials:paymentTerms.dialog.labelFrLabel")}
                </Label>
                <Input
                  id="pt-label-fr"
                  value={formState.libelle_fr}
                  onChange={(e) => setFormState((s) => ({ ...s, libelle_fr: e.target.value }))}
                  placeholder={t("referentials:paymentTerms.dialog.labelFrPlaceholder")}
                  required
                  aria-required="true"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pt-label-ar">
                  {t("referentials:paymentTerms.dialog.labelArLabel")}
                </Label>
                <Input
                  id="pt-label-ar"
                  dir="rtl"
                  value={formState.libelle_ar}
                  onChange={(e) => setFormState((s) => ({ ...s, libelle_ar: e.target.value }))}
                  placeholder={t("referentials:paymentTerms.dialog.labelArPlaceholder")}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="pt-base" required>
                  {t("referentials:paymentTerms.dialog.baseLabel")}
                </Label>
                <select
                  id="pt-base"
                  aria-required="true"
                  value={formState.base_calcul_echeance}
                  onChange={(e) =>
                    setFormState((s) => ({
                      ...s,
                      base_calcul_echeance: e.target.value as DueDateBase
                    }))
                  }
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                >
                  {DUE_DATE_BASES.map((base) => (
                    <option key={base} value={base}>
                      {t(`referentials:paymentTerms.bases.${base}`)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pt-days" required>
                  {t("referentials:paymentTerms.dialog.daysLabel")}
                </Label>
                <Input
                  id="pt-days"
                  type="number"
                  min={0}
                  step={1}
                  dir="ltr"
                  className="tabular-nums"
                  value={formState.nb_jours}
                  onChange={(e) => setFormState((s) => ({ ...s, nb_jours: e.target.value }))}
                  required
                  aria-required="true"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pt-rs">{t("referentials:paymentTerms.dialog.rsRateLabel")}</Label>
                <Input
                  id="pt-rs"
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  dir="ltr"
                  className="tabular-nums"
                  value={formState.taux_rs_defaut}
                  onChange={(e) => setFormState((s) => ({ ...s, taux_rs_defaut: e.target.value }))}
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-md border border-border bg-muted/30 px-3 py-2.5">
              <Label htmlFor="pt-fm" className="cursor-pointer">
                {t("referentials:paymentTerms.dialog.endOfMonthLabel")}
              </Label>
              <Switch
                id="pt-fm"
                checked={formState.fin_de_mois}
                onCheckedChange={(checked) =>
                  setFormState((s) => ({ ...s, fin_de_mois: checked }))
                }
              />
            </div>

            {/* Dynamic Tranches Editor */}
            <div className="space-y-3 rounded-md border border-border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium text-foreground">
                  {t("referentials:paymentTerms.dialog.tranchesTitle")} (
                  <span dir="ltr" className="tabular-nums">
                    {formState.tranches.length}
                  </span>
                  )
                  <RequiredMark />
                </span>
                <Button type="button" variant="outline" size="sm" onClick={addTrancheRow}>
                  <Plus className="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  {t("referentials:paymentTerms.dialog.addTranche")}
                </Button>
              </div>

              <div className="space-y-2">
                {formState.tranches.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 items-end gap-2 rounded-md bg-muted/20 p-2"
                  >
                    <div className="col-span-5 space-y-1">
                      <Label htmlFor={`tranche-pct-${idx}`} className="text-xs" required>
                        {t("referentials:paymentTerms.dialog.tranchePctLabel")}
                      </Label>
                      <Input
                        id={`tranche-pct-${idx}`}
                        type="number"
                        min={0.01}
                        max={100}
                        step="0.01"
                        dir="ltr"
                        className="tabular-nums"
                        value={row.pct}
                        onChange={(e) => updateTrancheRow(idx, "pct", e.target.value)}
                        required
                        aria-required="true"
                      />
                    </div>
                    <div className="col-span-5 space-y-1">
                      <Label htmlFor={`tranche-jours-${idx}`} className="text-xs" required>
                        {t("referentials:paymentTerms.dialog.trancheDaysLabel")}
                      </Label>
                      <Input
                        id={`tranche-jours-${idx}`}
                        type="number"
                        min={0}
                        step={1}
                        dir="ltr"
                        className="tabular-nums"
                        value={row.jours}
                        onChange={(e) => updateTrancheRow(idx, "jours", e.target.value)}
                        required
                        aria-required="true"
                      />
                    </div>
                    <div className="col-span-2 flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={formState.tranches.length <= 1}
                        onClick={() => removeTrancheRow(idx)}
                        aria-label={t("referentials:paymentTerms.dialog.removeTranche")}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Real-time Sum Indicator */}
              <div
                className={`flex items-center justify-between rounded-md border px-3 py-2 text-sm font-medium ${
                  isTotalExact100
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                    : "border-destructive/40 bg-destructive/10 text-destructive"
                }`}
              >
                <div className="flex items-center gap-2">
                  {isTotalExact100 ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {isTotalExact100
                      ? t("referentials:paymentTerms.dialog.totalValid")
                      : t("referentials:paymentTerms.dialog.totalInvalid", {
                          total: formattedTotal
                        })}
                  </span>
                </div>
                <span dir="ltr" className="font-mono tabular-nums">
                  {formattedTotal} %
                </span>
              </div>
            </div>

            <RequiredFieldsLegend />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={isSaving}
              >
                {t("common:actions.cancel")}
              </Button>
              <Button type="submit" disabled={!canSubmit}>
                {isSaving ? t("common:actions.saving") : t("common:actions.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Activate / Deactivate Confirmation */}
      <AlertDialog
        open={Boolean(statusTarget)}
        onOpenChange={(open) => {
          if (!open) setStatusTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {statusTarget?.statut === "ACTIF"
                ? t("referentials:paymentTerms.statusConfirm.deactivateTitle", {
                    code: statusTarget.code
                  })
                : t("referentials:paymentTerms.statusConfirm.activateTitle", {
                    code: statusTarget?.code ?? ""
                  })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {statusTarget?.statut === "ACTIF"
                ? t("referentials:paymentTerms.statusConfirm.deactivateDescription")
                : t("referentials:paymentTerms.statusConfirm.activateDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleConfirmStatus()}>
              {statusTarget?.statut === "ACTIF"
                ? t("referentials:paymentTerms.actions.deactivate")
                : t("referentials:paymentTerms.actions.activate")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
