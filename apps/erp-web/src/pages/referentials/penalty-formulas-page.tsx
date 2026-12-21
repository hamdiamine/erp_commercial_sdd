import * as React from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AlertCircle, Calculator, Pencil, Play, Plus, Power, Search } from "lucide-react";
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
import {
  useCreatePenaltyFormulaMutation,
  usePenaltyFormulasQuery,
  useSimulatePenaltyFormulaMutation,
  useUpdatePenaltyFormulaMutation,
  useUpdatePenaltyFormulaStatusMutation
} from "../../features/referentials/penalty-formulas-hooks.js";
import type {
  ActiveStatus,
  PenaltyFormula,
  SimulatePenaltyFormulaResponse
} from "../../features/referentials/types.js";
import { ApiError } from "../../lib/api-client.js";

const WHITELIST_VARIABLES = [
  "MONTANT_HT",
  "MONTANT_TTC",
  "NB_JOURS_RETARD",
  "TAUX_FIXE",
  "PLAFOND_PCT"
] as const;

const WHITELIST_FUNCTIONS = [
  { label: "MIN", snippet: "MIN(, )" },
  { label: "MAX", snippet: "MAX(, )" },
  { label: "ROUND", snippet: "ROUND()" }
] as const;

interface PenaltyFormulaFormState {
  code: string;
  intitule: string;
  expression: string;
  taux_fixe_pct: string;
  plafond_pct: string;
  jours_franchise: string;
  modifiable_facture: boolean;
}

interface SimulatorState {
  montant_ht_tnd: string;
  montant_ttc_tnd: string;
  nb_jours_retard: string;
}

function createInitialFormState(): PenaltyFormulaFormState {
  return {
    code: "",
    intitule: "",
    expression: "MIN(MONTANT_HT * 0.001 * NB_JOURS_RETARD, MONTANT_HT * 0.05)",
    taux_fixe_pct: "0.1000",
    plafond_pct: "5.00",
    jours_franchise: "0",
    modifiable_facture: true
  };
}

function createInitialSimulatorState(): SimulatorState {
  return {
    montant_ht_tnd: "10000.000",
    montant_ttc_tnd: "11900.000",
    nb_jours_retard: "12"
  };
}

export function PenaltyFormulasPage() {
  const { t } = useTranslation(["referentials", "common", "errors"]);

  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<"" | ActiveStatus>("");

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<PenaltyFormula | null>(null);
  const [form, setForm] = React.useState<PenaltyFormulaFormState>(createInitialFormState);
  const [formError, setFormError] = React.useState<string | null>(null);

  const [simulator, setSimulator] = React.useState<SimulatorState>(createInitialSimulatorState);
  const [simResult, setSimResult] = React.useState<SimulatePenaltyFormulaResponse | null>(null);
  const [simError, setSimError] = React.useState<string | null>(null);

  const [statusTarget, setStatusTarget] = React.useState<PenaltyFormula | null>(null);

  const expressionInputRef = React.useRef<HTMLInputElement | null>(null);

  const formulasQuery = usePenaltyFormulasQuery({
    ...(search.trim() ? { q: search.trim() } : {}),
    ...(statusFilter ? { statut: statusFilter } : {})
  });

  const createMutation = useCreatePenaltyFormulaMutation();
  const updateMutation = useUpdatePenaltyFormulaMutation();
  const statusMutation = useUpdatePenaltyFormulaStatusMutation();
  const simulateMutation = useSimulatePenaltyFormulaMutation();

  function resolveApiErrorMessage(err: unknown): string {
    if (err instanceof ApiError) {
      const translated = t(`errors:api.${err.code}`, { defaultValue: "" });
      if (translated) return `${err.code} — ${translated}`;
      return err.message;
    }
    return t("errors:api.UNKNOWN");
  }

  function openCreateDialog(): void {
    setEditingItem(null);
    setForm(createInitialFormState());
    setFormError(null);
    setSimulator(createInitialSimulatorState());
    setSimResult(null);
    setSimError(null);
    setDialogOpen(true);
  }

  function openEditDialog(item: PenaltyFormula): void {
    setEditingItem(item);
    setForm({
      code: item.code,
      intitule: item.intitule,
      expression: item.expression,
      taux_fixe_pct: item.taux_fixe_pct,
      plafond_pct: item.plafond_pct,
      jours_franchise: String(item.jours_franchise),
      modifiable_facture: item.modifiable_facture
    });
    setFormError(null);
    setSimulator(createInitialSimulatorState());
    setSimResult(null);
    setSimError(null);
    setDialogOpen(true);
  }

  function insertTokenAtCursor(snippet: string): void {
    const inputEl = expressionInputRef.current;
    if (!inputEl) {
      setForm((prev) => ({
        ...prev,
        expression: prev.expression ? `${prev.expression} ${snippet}` : snippet
      }));
      return;
    }

    const start = inputEl.selectionStart ?? form.expression.length;
    const end = inputEl.selectionEnd ?? form.expression.length;
    const before = form.expression.slice(0, start);
    const after = form.expression.slice(end);
    const needsLeadingSpace = before.length > 0 && !/[\s(,+*/-]$/.test(before);
    const inserted = `${needsLeadingSpace ? " " : ""}${snippet}`;
    const nextValue = `${before}${inserted}${after}`;

    setForm((prev) => ({ ...prev, expression: nextValue }));
    window.requestAnimationFrame(() => {
      inputEl.focus();
      const cursorPos = before.length + inserted.length;
      inputEl.setSelectionRange(cursorPos, cursorPos);
    });
  }

  async function handleSimulate(): Promise<void> {
    setSimError(null);
    setSimResult(null);
    try {
      const result = await simulateMutation.mutateAsync({
        expression: form.expression.trim(),
        montant_ht_tnd: simulator.montant_ht_tnd.trim(),
        montant_ttc_tnd: simulator.montant_ttc_tnd.trim() || simulator.montant_ht_tnd.trim(),
        nb_jours_retard: Number.parseInt(simulator.nb_jours_retard || "0", 10),
        taux_fixe_pct: Number(form.taux_fixe_pct || "0"),
        plafond_pct: Number(form.plafond_pct || "0"),
        jours_franchise: Number.parseInt(form.jours_franchise || "0", 10)
      });
      setSimResult(result);
    } catch (err) {
      setSimError(resolveApiErrorMessage(err));
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    try {
      if (editingItem) {
        await updateMutation.mutateAsync({
          id: editingItem.id,
          intitule: form.intitule.trim(),
          expression: form.expression.trim(),
          taux_fixe_pct: Number(form.taux_fixe_pct || "0"),
          plafond_pct: Number(form.plafond_pct || "0"),
          jours_franchise: Number.parseInt(form.jours_franchise || "0", 10),
          modifiable_facture: form.modifiable_facture,
          version_lock: editingItem.version_lock
        });
        toast.success(t("referentials:penaltyFormulas.toasts.updated"));
      } else {
        await createMutation.mutateAsync({
          code: form.code.trim().toUpperCase(),
          intitule: form.intitule.trim(),
          expression: form.expression.trim(),
          taux_fixe_pct: Number(form.taux_fixe_pct || "0"),
          plafond_pct: Number(form.plafond_pct || "0"),
          jours_franchise: Number.parseInt(form.jours_franchise || "0", 10),
          modifiable_facture: form.modifiable_facture
        });
        toast.success(t("referentials:penaltyFormulas.toasts.created"));
      }
      setDialogOpen(false);
    } catch (err) {
      const msg = resolveApiErrorMessage(err);
      setFormError(msg);
      toast.error(msg);
    }
  }

  async function handleConfirmStatusToggle(): Promise<void> {
    if (!statusTarget) return;
    const nextStatus: ActiveStatus = statusTarget.statut === "ACTIF" ? "INACTIF" : "ACTIF";
    try {
      await statusMutation.mutateAsync({
        id: statusTarget.id,
        statut: nextStatus
      });
      toast.success(t("referentials:penaltyFormulas.toasts.statusUpdated"));
      setStatusTarget(null);
    } catch (err) {
      toast.error(resolveApiErrorMessage(err));
    }
  }

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("referentials:penaltyFormulas.title")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("referentials:penaltyFormulas.subtitle")}
          </p>
        </div>

        <Can permission="penalty_formulas:manage">
          <Button type="button" onClick={openCreateDialog}>
            <Plus className="me-2 h-4 w-4" aria-hidden="true" />
            {t("referentials:penaltyFormulas.createButton")}
          </Button>
        </Can>
      </div>

      <Card>
        <CardHeader className="border-b border-border pb-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[240px] flex-1">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("referentials:penaltyFormulas.filters.searchPlaceholder")}
                className="ps-9"
              />
            </div>

            <select
              aria-label={t("referentials:penaltyFormulas.filters.statusLabel")}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "" | ActiveStatus)}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground"
            >
              <option value="">{t("referentials:penaltyFormulas.filters.allStatuses")}</option>
              <option value="ACTIF">{t("referentials:status.ACTIF")}</option>
              <option value="INACTIF">{t("referentials:status.INACTIF")}</option>
            </select>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {formulasQuery.isLoading ? (
            <div className="space-y-3 p-6">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : formulasQuery.isError ? (
            <div className="p-6">
              <ErrorState onRetry={() => void formulasQuery.refetch()} />
            </div>
          ) : !formulasQuery.data || formulasQuery.data.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title={t("referentials:penaltyFormulas.emptyTitle")}
                description={t("referentials:penaltyFormulas.emptyDescription")}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("referentials:penaltyFormulas.columns.code")}</TableHead>
                    <TableHead>{t("referentials:penaltyFormulas.columns.intitule")}</TableHead>
                    <TableHead>{t("referentials:penaltyFormulas.columns.expression")}</TableHead>
                    <TableHead>{t("referentials:penaltyFormulas.columns.plafond")}</TableHead>
                    <TableHead>{t("referentials:penaltyFormulas.columns.franchise")}</TableHead>
                    <TableHead>{t("referentials:penaltyFormulas.columns.modifiable")}</TableHead>
                    <TableHead>{t("referentials:penaltyFormulas.columns.statut")}</TableHead>
                    <TableHead className="text-end">
                      {t("referentials:penaltyFormulas.columns.actions")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {formulasQuery.data.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-medium tabular-nums" dir="ltr">
                        {item.code}
                      </TableCell>
                      <TableCell className="font-medium text-foreground">{item.intitule}</TableCell>
                      <TableCell className="max-w-[360px]">
                        <code
                          dir="ltr"
                          className="block truncate rounded bg-muted px-2 py-1 font-mono text-xs text-foreground"
                          title={item.expression}
                        >
                          {item.expression}
                        </code>
                      </TableCell>
                      <TableCell className="tabular-nums" dir="ltr">
                        {item.plafond_pct} %
                      </TableCell>
                      <TableCell className="tabular-nums" dir="ltr">
                        {item.jours_franchise} {t("referentials:penaltyFormulas.daysSuffix")}
                      </TableCell>
                      <TableCell>
                        <Badge variant={item.modifiable_facture ? "secondary" : "outline"}>
                          {item.modifiable_facture
                            ? t("referentials:penaltyFormulas.yes")
                            : t("referentials:penaltyFormulas.no")}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={item.statut === "ACTIF" ? "default" : "outline"}>
                          {t(`referentials:status.${item.statut}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-end">
                        <Can permission="penalty_formulas:manage">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openEditDialog(item)}
                            >
                              <Pencil className="me-1 h-3.5 w-3.5" aria-hidden="true" />
                              {t("referentials:penaltyFormulas.actions.edit")}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setStatusTarget(item)}
                            >
                              <Power className="me-1 h-3.5 w-3.5" aria-hidden="true" />
                              {item.statut === "ACTIF"
                                ? t("referentials:penaltyFormulas.actions.deactivate")
                                : t("referentials:penaltyFormulas.actions.activate")}
                            </Button>
                          </div>
                        </Can>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create / Edit + Integrated Simulator Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent
          className="max-h-[90vh] max-w-3xl overflow-y-auto"
          closeLabel={t("common:actions.close")}
        >
          <DialogHeader>
            <DialogTitle>
              {editingItem
                ? t("referentials:penaltyFormulas.dialog.editTitle", { code: editingItem.code })
                : t("referentials:penaltyFormulas.dialog.createTitle")}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
            {formError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="pen-code" required={!editingItem}>
                  {t("referentials:penaltyFormulas.fields.code")}
                </Label>
                <Input
                  id="pen-code"
                  dir="ltr"
                  required
                  aria-required={!editingItem}
                  disabled={Boolean(editingItem)}
                  value={form.code}
                  onChange={(e) => setForm((prev) => ({ ...prev, code: e.target.value }))}
                  placeholder={t("referentials:penaltyFormulas.fields.codePlaceholder")}
                />
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="pen-intitule" required>
                  {t("referentials:penaltyFormulas.fields.intitule")}
                </Label>
                <Input
                  id="pen-intitule"
                  required
                  aria-required="true"
                  value={form.intitule}
                  onChange={(e) => setForm((prev) => ({ ...prev, intitule: e.target.value }))}
                  placeholder={t("referentials:penaltyFormulas.fields.intitulePlaceholder")}
                />
              </div>
            </div>

            {/* Expression + Clickable Whitelist Badges */}
            <div className="space-y-2">
              <Label htmlFor="pen-expression" required>
                {t("referentials:penaltyFormulas.fields.expression")}
              </Label>
              <Input
                ref={expressionInputRef}
                id="pen-expression"
                dir="ltr"
                required
                aria-required="true"
                value={form.expression}
                onChange={(e) => setForm((prev) => ({ ...prev, expression: e.target.value }))}
                placeholder={t("referentials:penaltyFormulas.fields.expressionPlaceholder")}
                className="font-mono text-sm"
              />

              <div className="space-y-2 rounded-md border border-border bg-muted/40 p-3">
                <p className="text-xs font-medium text-muted-foreground">
                  {t("referentials:penaltyFormulas.dialog.whitelistLabel")}
                </p>
                <div className="flex flex-wrap items-center gap-1.5" dir="ltr">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t("referentials:penaltyFormulas.dialog.variablesGroup")}:
                  </span>
                  {WHITELIST_VARIABLES.map((varName) => (
                    <button
                      key={varName}
                      type="button"
                      onClick={() => insertTokenAtCursor(varName)}
                      className="rounded border border-border bg-background px-2 py-0.5 font-mono text-xs text-foreground transition-colors hover:bg-accent"
                    >
                      {varName}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5" dir="ltr">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t("referentials:penaltyFormulas.dialog.functionsGroup")}:
                  </span>
                  {WHITELIST_FUNCTIONS.map((fn) => (
                    <button
                      key={fn.label}
                      type="button"
                      onClick={() => insertTokenAtCursor(fn.snippet)}
                      className="rounded border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-xs text-primary transition-colors hover:bg-primary/20"
                    >
                      {fn.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="pen-taux">
                  {t("referentials:penaltyFormulas.fields.tauxFixe")}
                </Label>
                <Input
                  id="pen-taux"
                  type="number"
                  step="0.0001"
                  min="0"
                  max="100"
                  dir="ltr"
                  value={form.taux_fixe_pct}
                  onChange={(e) => setForm((prev) => ({ ...prev, taux_fixe_pct: e.target.value }))}
                  className="tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pen-plafond" required>
                  {t("referentials:penaltyFormulas.fields.plafond")}
                </Label>
                <Input
                  id="pen-plafond"
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  dir="ltr"
                  required
                  aria-required="true"
                  value={form.plafond_pct}
                  onChange={(e) => setForm((prev) => ({ ...prev, plafond_pct: e.target.value }))}
                  className="tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pen-franchise" required>
                  {t("referentials:penaltyFormulas.fields.franchise")}
                </Label>
                <Input
                  id="pen-franchise"
                  type="number"
                  step="1"
                  min="0"
                  dir="ltr"
                  required
                  aria-required="true"
                  value={form.jours_franchise}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, jours_franchise: e.target.value }))
                  }
                  className="tabular-nums"
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-md border border-border p-3">
              <Label htmlFor="pen-modifiable" className="cursor-pointer">
                {t("referentials:penaltyFormulas.fields.modifiableFacture")}
              </Label>
              <Switch
                id="pen-modifiable"
                checked={form.modifiable_facture}
                onCheckedChange={(checked) =>
                  setForm((prev) => ({ ...prev, modifiable_facture: checked }))
                }
              />
            </div>

            {/* Integrated Simulator */}
            <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Calculator className="h-4 w-4 text-primary" aria-hidden="true" />
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">
                      {t("referentials:penaltyFormulas.simulator.title")}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {t("referentials:penaltyFormulas.simulator.subtitle")}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={simulateMutation.isPending}
                  onClick={() => void handleSimulate()}
                >
                  <Play className="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  {simulateMutation.isPending
                    ? t("referentials:penaltyFormulas.simulator.running")
                    : t("referentials:penaltyFormulas.simulator.runButton")}
                </Button>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="space-y-1">
                  <Label htmlFor="sim-ht" className="text-xs" required>
                    {t("referentials:penaltyFormulas.simulator.montantHt")}
                  </Label>
                  <Input
                    id="sim-ht"
                    dir="ltr"
                    aria-required="true"
                    value={simulator.montant_ht_tnd}
                    onChange={(e) =>
                      setSimulator((prev) => ({ ...prev, montant_ht_tnd: e.target.value }))
                    }
                    className="tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="sim-ttc" className="text-xs">
                    {t("referentials:penaltyFormulas.simulator.montantTtc")}
                  </Label>
                  <Input
                    id="sim-ttc"
                    dir="ltr"
                    value={simulator.montant_ttc_tnd}
                    onChange={(e) =>
                      setSimulator((prev) => ({ ...prev, montant_ttc_tnd: e.target.value }))
                    }
                    className="tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="sim-days" className="text-xs" required>
                    {t("referentials:penaltyFormulas.simulator.nbJoursRetard")}
                  </Label>
                  <Input
                    id="sim-days"
                    type="number"
                    min="0"
                    step="1"
                    dir="ltr"
                    aria-required="true"
                    value={simulator.nb_jours_retard}
                    onChange={(e) =>
                      setSimulator((prev) => ({ ...prev, nb_jours_retard: e.target.value }))
                    }
                    className="tabular-nums"
                  />
                </div>
              </div>

              {simError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{simError}</span>
                </div>
              ) : null}

              {simResult ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3">
                  <div>
                    <div className="text-xs text-muted-foreground">
                      {t("referentials:penaltyFormulas.simulator.resultLabel")}
                    </div>
                    <div
                      className="text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400"
                      dir="ltr"
                    >
                      {simResult.penalite_tnd} TND
                    </div>
                  </div>
                  <Badge variant="outline" className="tabular-nums">
                    {t("referentials:penaltyFormulas.simulator.effectiveDays", {
                      days: simResult.nb_jours_retard_effectif
                    })}
                  </Badge>
                </div>
              ) : null}
            </div>

            <RequiredFieldsLegend />

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                {t("common:actions.cancel")}
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? t("common:actions.saving") : t("common:actions.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Status Confirmation Dialog */}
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
                ? t("referentials:penaltyFormulas.statusConfirm.deactivateTitle", {
                    code: statusTarget.code
                  })
                : t("referentials:penaltyFormulas.statusConfirm.activateTitle", {
                    code: statusTarget?.code ?? ""
                  })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {statusTarget?.statut === "ACTIF"
                ? t("referentials:penaltyFormulas.statusConfirm.deactivateDescription")
                : t("referentials:penaltyFormulas.statusConfirm.activateDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleConfirmStatusToggle()}>
              {statusTarget?.statut === "ACTIF"
                ? t("referentials:penaltyFormulas.actions.deactivate")
                : t("referentials:penaltyFormulas.actions.activate")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
