import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AlertCircle, Layers, Pencil, Plus, Power, Search } from "lucide-react";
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
  Input,
  Label,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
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
  useCreateCustomerCategoryMutation,
  useCustomerCategoriesQuery,
  useUpdateCustomerCategoryMutation,
  useUpdateCustomerCategoryStatusMutation
} from "../../features/referentials/customer-categories-hooks.js";
import { useReasonsDunningQuery } from "../../features/referentials/reasons-dunning-hooks.js";
import type {
  ActiveStatus,
  CustomerCategory,
  RiskLevel
} from "../../features/referentials/types.js";
import { ApiError } from "../../lib/api-client.js";

const TND_AMOUNT_REGEX = /^\d+(\.\d{1,3})?$/;
const PERCENT_REGEX = /^\d{1,3}(\.\d{1,2})?$/;

function normalizeToMillimes(raw: string): string {
  const trimmed = raw.trim().replace(",", ".");
  const [intPart = "0", decPart = ""] = trimmed.split(".");
  return `${intPart}.${decPart.padEnd(3, "0").slice(0, 3)}`;
}

const riskLevelBadgeVariant: Record<RiskLevel, "success" | "info" | "warning" | "secondary"> = {
  SOLVABLE: "success",
  MOYENNEMENT_SOLVABLE: "info",
  A_RISQUE: "warning",
  PONCTUEL: "secondary"
};

const categoryFormSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,20}$/),
  libelle_fr: z.string().trim().min(2).max(100),
  libelle_ar: z.string().trim().max(100).optional(),
  niveau_risque: z.enum(["SOLVABLE", "MOYENNEMENT_SOLVABLE", "A_RISQUE", "PONCTUEL"]),
  encours_defaut_tnd: z.string().trim().regex(TND_AMOUNT_REGEX),
  remise_max_pct: z
    .string()
    .trim()
    .refine((v) => v === "" || PERCENT_REGEX.test(v))
    .optional(),
  delai_alerte_contentieux_j: z.number().int().min(1),
  blocage_auto_impaye: z.boolean(),
  scenario_relance_id: z.string().optional()
});

type CategoryFormValues = z.infer<typeof categoryFormSchema>;

export function CustomerCategoriesPage() {
  const { t, i18n } = useTranslation(["referentials", "common", "errors"]);
  const isAr = i18n.language === "ar";

  const [search, setSearch] = React.useState("");
  const [riskFilter, setRiskFilter] = React.useState<RiskLevel | "">("");
  const [statusFilter, setStatusFilter] = React.useState<ActiveStatus | "">("");

  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<CustomerCategory | null>(null);
  const [statusTarget, setStatusTarget] = React.useState<CustomerCategory | null>(null);
  const [apiError, setApiError] = React.useState<string | null>(null);

  const categoriesQuery = useCustomerCategoriesQuery({
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(riskFilter ? { niveau_risque: riskFilter } : {}),
    ...(statusFilter ? { statut: statusFilter } : {})
  });

  const dunningActionsQuery = useReasonsDunningQuery({
    categorie_usage: "ACTION_RECOUVREMENT",
    statut: "ACTIF"
  });

  const createMut = useCreateCustomerCategoryMutation();
  const updateMut = useUpdateCustomerCategoryMutation();
  const statusMut = useUpdateCustomerCategoryStatusMutation();

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: {
      code: "",
      libelle_fr: "",
      libelle_ar: "",
      niveau_risque: "MOYENNEMENT_SOLVABLE",
      encours_defaut_tnd: "0.000",
      remise_max_pct: "10.00",
      delai_alerte_contentieux_j: 60,
      blocage_auto_impaye: true,
      scenario_relance_id: ""
    }
  });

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

  const openCreateSheet = () => {
    setEditingItem(null);
    setApiError(null);
    form.reset({
      code: "",
      libelle_fr: "",
      libelle_ar: "",
      niveau_risque: "MOYENNEMENT_SOLVABLE",
      encours_defaut_tnd: "0.000",
      remise_max_pct: "10.00",
      delai_alerte_contentieux_j: 60,
      blocage_auto_impaye: true,
      scenario_relance_id: ""
    });
    setSheetOpen(true);
  };

  const openEditSheet = (item: CustomerCategory) => {
    setEditingItem(item);
    setApiError(null);
    form.reset({
      code: item.code,
      libelle_fr: item.libelle_fr,
      libelle_ar: item.libelle_ar ?? "",
      niveau_risque: item.niveau_risque,
      encours_defaut_tnd: item.encours_defaut_tnd,
      remise_max_pct: item.remise_max_pct ?? "",
      delai_alerte_contentieux_j: item.delai_alerte_contentieux_j,
      blocage_auto_impaye: item.blocage_auto_impaye,
      scenario_relance_id: item.scenario_relance_id ?? ""
    });
    setSheetOpen(true);
  };

  const onSubmit = form.handleSubmit(async (values) => {
    setApiError(null);
    const payload = {
      code: values.code.trim().toUpperCase(),
      libelle_fr: values.libelle_fr.trim(),
      libelle_ar: values.libelle_ar?.trim() ? values.libelle_ar.trim() : null,
      niveau_risque: values.niveau_risque,
      encours_defaut_tnd: normalizeToMillimes(values.encours_defaut_tnd),
      remise_max_pct: values.remise_max_pct?.trim() ? values.remise_max_pct.trim() : null,
      delai_alerte_contentieux_j: values.delai_alerte_contentieux_j,
      blocage_auto_impaye: values.blocage_auto_impaye,
      scenario_relance_id: values.scenario_relance_id ? values.scenario_relance_id : null
    };

    try {
      if (editingItem) {
        await updateMut.mutateAsync({
          id: editingItem.id,
          ...payload,
          version_lock: editingItem.version_lock
        });
        toast.success(t("referentials:customerCategories.toasts.updated"));
      } else {
        await createMut.mutateAsync(payload);
        toast.success(t("referentials:customerCategories.toasts.created"));
      }
      setSheetOpen(false);
    } catch (err) {
      setApiError(resolveApiError(err));
    }
  });

  const confirmToggleStatus = async () => {
    if (!statusTarget) return;
    const nextStatus: ActiveStatus = statusTarget.statut === "ACTIF" ? "INACTIF" : "ACTIF";
    try {
      await statusMut.mutateAsync({
        id: statusTarget.id,
        statut: nextStatus,
        version_lock: statusTarget.version_lock
      });
      toast.success(t("referentials:customerCategories.toasts.statusUpdated"));
    } catch (err) {
      toast.error(resolveApiError(err));
    } finally {
      setStatusTarget(null);
    }
  };

  const rows = categoriesQuery.data ?? [];
  const dunningActions = dunningActionsQuery.data ?? [];
  const isSaving = createMut.isPending || updateMut.isPending;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-foreground">
            <Layers className="h-6 w-6 text-primary" />
            <span>{t("referentials:customerCategories.title")}</span>
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("referentials:customerCategories.subtitle")}
          </p>
        </div>

        <Can permission="customers:manage">
          <Button type="button" onClick={openCreateSheet} className="gap-2 self-start sm:self-auto">
            <Plus className="h-4 w-4" />
            <span>{t("referentials:customerCategories.newButton")}</span>
          </Button>
        </Can>
      </div>

      {/* Filters & Table Card */}
      <Card>
        <CardHeader className="pb-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("referentials:customerCategories.searchPlaceholder")}
                className="ps-9"
              />
            </div>

            <select
              aria-label={t("referentials:customerCategories.columns.riskLevel")}
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value as RiskLevel | "")}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("referentials:customerCategories.allRisks")}</option>
              {(["SOLVABLE", "MOYENNEMENT_SOLVABLE", "A_RISQUE", "PONCTUEL"] as const).map(
                (risk) => (
                  <option key={risk} value={risk}>
                    {t(`referentials:customerCategories.riskLevels.${risk}`)}
                  </option>
                )
              )}
            </select>

            <select
              aria-label={t("referentials:customerCategories.columns.status")}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ActiveStatus | "")}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("referentials:customerCategories.allStatuses")}</option>
              <option value="ACTIF">{t("referentials:customerCategories.status.ACTIF")}</option>
              <option value="INACTIF">{t("referentials:customerCategories.status.INACTIF")}</option>
            </select>
          </div>
        </CardHeader>

        <CardContent>
          {categoriesQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : categoriesQuery.isError ? (
            <ErrorState onRetry={() => void categoriesQuery.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState
              title={t("referentials:customerCategories.emptyTitle")}
              description={t("referentials:customerCategories.emptyDescription")}
            />
          ) : (
            <div className="overflow-x-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("referentials:customerCategories.columns.code")}</TableHead>
                    <TableHead>{t("referentials:customerCategories.columns.label")}</TableHead>
                    <TableHead>{t("referentials:customerCategories.columns.riskLevel")}</TableHead>
                    <TableHead>
                      {t("referentials:customerCategories.columns.defaultCredit")}
                    </TableHead>
                    <TableHead>
                      {t("referentials:customerCategories.columns.maxDiscount")}
                    </TableHead>
                    <TableHead>{t("referentials:customerCategories.columns.alertDelay")}</TableHead>
                    <TableHead>{t("referentials:customerCategories.columns.autoBlock")}</TableHead>
                    <TableHead>{t("referentials:customerCategories.columns.status")}</TableHead>
                    <TableHead className="text-end">
                      {t("referentials:customerCategories.columns.actions")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell dir="ltr" className="font-mono text-sm font-semibold tabular-nums">
                        {item.code}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-medium text-foreground">
                            {isAr && item.libelle_ar ? item.libelle_ar : item.libelle_fr}
                          </span>
                          {item.scenario_relance && (
                            <span className="text-xs text-muted-foreground">
                              <span dir="ltr" className="font-mono">
                                {item.scenario_relance.code}
                              </span>
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={riskLevelBadgeVariant[item.niveau_risque]}>
                          {t(`referentials:customerCategories.riskLevels.${item.niveau_risque}`)}
                        </Badge>
                      </TableCell>
                      <TableCell dir="ltr" className="font-mono text-sm tabular-nums">
                        {item.encours_defaut_tnd}
                      </TableCell>
                      <TableCell dir="ltr" className="font-mono text-sm tabular-nums">
                        {item.remise_max_pct !== null ? `${item.remise_max_pct}%` : "—"}
                      </TableCell>
                      <TableCell dir="ltr" className="font-mono text-sm tabular-nums">
                        {t("referentials:customerCategories.daysSuffix", {
                          days: item.delai_alerte_contentieux_j
                        })}
                      </TableCell>
                      <TableCell>
                        <Badge variant={item.blocage_auto_impaye ? "warning" : "secondary"}>
                          {item.blocage_auto_impaye
                            ? t("referentials:customerCategories.yes")
                            : t("referentials:customerCategories.no")}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={item.statut === "ACTIF" ? "success" : "secondary"}>
                          {t(`referentials:customerCategories.status.${item.statut}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-end">
                        <Can permission="customers:manage">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              title={t("referentials:customerCategories.actions.edit")}
                              onClick={() => openEditSheet(item)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              title={
                                item.statut === "ACTIF"
                                  ? t("referentials:customerCategories.actions.deactivate")
                                  : t("referentials:customerCategories.actions.activate")
                              }
                              onClick={() => setStatusTarget(item)}
                            >
                              <Power className="h-4 w-4" />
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

      {/* Create / Edit Sheet */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="end"
          closeLabel={t("common:actions.close")}
          className="w-full overflow-y-auto sm:max-w-lg"
        >
          <SheetHeader className="text-start">
            <SheetTitle>
              {editingItem
                ? t("referentials:customerCategories.sheet.editTitle")
                : t("referentials:customerCategories.sheet.createTitle")}
            </SheetTitle>
            <SheetDescription>
              {t("referentials:customerCategories.sheet.description")}
            </SheetDescription>
          </SheetHeader>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            {apiError && (
              <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{apiError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cat-code" required>
                  {t("referentials:customerCategories.sheet.codeLabel")}
                </Label>
                <Input
                  id="cat-code"
                  dir="ltr"
                  aria-required="true"
                  className="font-mono uppercase tabular-nums"
                  placeholder={t("referentials:customerCategories.sheet.codePlaceholder")}
                  {...form.register("code")}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cat-risk" required>
                  {t("referentials:customerCategories.sheet.riskLevelLabel")}
                </Label>
                <select
                  id="cat-risk"
                  aria-required="true"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  {...form.register("niveau_risque")}
                >
                  {(["SOLVABLE", "MOYENNEMENT_SOLVABLE", "A_RISQUE", "PONCTUEL"] as const).map(
                    (risk) => (
                      <option key={risk} value={risk}>
                        {t(`referentials:customerCategories.riskLevels.${risk}`)}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cat-label-fr" required>
                {t("referentials:customerCategories.sheet.labelFrLabel")}
              </Label>
              <Input
                id="cat-label-fr"
                aria-required="true"
                placeholder={t("referentials:customerCategories.sheet.labelFrPlaceholder")}
                {...form.register("libelle_fr")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cat-label-ar">
                {t("referentials:customerCategories.sheet.labelArLabel")}
              </Label>
              <Input
                id="cat-label-ar"
                dir="rtl"
                placeholder={t("referentials:customerCategories.sheet.labelArPlaceholder")}
                {...form.register("libelle_ar")}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cat-encours" required>
                  {t("referentials:customerCategories.sheet.defaultCreditLabel")}
                </Label>
                <Input
                  id="cat-encours"
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  aria-required="true"
                  className="font-mono tabular-nums"
                  {...form.register("encours_defaut_tnd")}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cat-remise">
                  {t("referentials:customerCategories.sheet.maxDiscountLabel")}
                </Label>
                <Input
                  id="cat-remise"
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  className="font-mono tabular-nums"
                  {...form.register("remise_max_pct")}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cat-delay" required>
                {t("referentials:customerCategories.sheet.alertDelayLabel")}
              </Label>
              <Input
                id="cat-delay"
                type="number"
                min={1}
                dir="ltr"
                aria-required="true"
                className="font-mono tabular-nums"
                {...form.register("delai_alerte_contentieux_j", { valueAsNumber: true })}
              />
            </div>

            <div className="flex items-center justify-between rounded-md border border-border p-3">
              <div className="space-y-0.5 pe-3">
                <Label htmlFor="cat-autoblock">
                  {t("referentials:customerCategories.sheet.autoBlockLabel")}
                </Label>
                <p className="text-xs text-muted-foreground">
                  {t("referentials:customerCategories.sheet.autoBlockHint")}
                </p>
              </div>
              <Switch
                id="cat-autoblock"
                checked={form.watch("blocage_auto_impaye")}
                onCheckedChange={(checked) => form.setValue("blocage_auto_impaye", checked)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cat-scenario">
                {t("referentials:customerCategories.sheet.scenarioLabel")}
              </Label>
              <select
                id="cat-scenario"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...form.register("scenario_relance_id")}
              >
                <option value="">{t("referentials:customerCategories.sheet.scenarioNone")}</option>
                {dunningActions.map((act) => (
                  <option key={act.id} value={act.id}>
                    {act.code} — {isAr && act.libelle_ar ? act.libelle_ar : act.libelle_fr}
                  </option>
                ))}
              </select>
            </div>

            <RequiredFieldsLegend />

            <div className="flex items-center justify-end gap-2 pt-4">
              <Button type="button" variant="outline" onClick={() => setSheetOpen(false)}>
                {t("common:actions.cancel")}
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? t("common:actions.saving") : t("common:actions.save")}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* Status confirmation */}
      <AlertDialog
        open={Boolean(statusTarget)}
        onOpenChange={(open) => {
          if (!open) setStatusTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader className="text-start">
            <AlertDialogTitle>
              {statusTarget?.statut === "ACTIF"
                ? t("referentials:customerCategories.statusConfirm.deactivateTitle", {
                    code: statusTarget.code
                  })
                : t("referentials:customerCategories.statusConfirm.activateTitle", {
                    code: statusTarget?.code ?? ""
                  })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {statusTarget?.statut === "ACTIF"
                ? t("referentials:customerCategories.statusConfirm.deactivateDescription")
                : t("referentials:customerCategories.statusConfirm.activateDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmToggleStatus()}>
              {statusTarget?.statut === "ACTIF"
                ? t("referentials:customerCategories.actions.deactivate")
                : t("referentials:customerCategories.actions.activate")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
