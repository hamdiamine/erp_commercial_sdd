import * as React from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Pencil, Plus, Power, Search } from "lucide-react";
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
  useCreateReasonActionMutation,
  useReasonsDunningQuery,
  useUpdateReasonActionMutation,
  useUpdateReasonActionStatusMutation
} from "../../features/referentials/reasons-dunning-hooks.js";
import type {
  ActiveStatus,
  ReasonAction,
  ReasonUsageCategory,
  TriggerMode
} from "../../features/referentials/types.js";
import { ApiError } from "../../lib/api-client.js";

const USAGE_CATEGORIES: readonly ReasonUsageCategory[] = [
  "MOTIF_RECLAMATION",
  "MOTIF_SOLDE_CMD",
  "MOTIF_REJET",
  "ACTION_RECOUVREMENT",
  "RESULTAT_RECOUVREMENT"
];

const TRIGGER_MODES: readonly TriggerMode[] = ["AUTOMATIQUE", "CALENDAIRE", "MANUEL"];

interface ReasonActionFormState {
  code: string;
  categorie_usage: ReasonUsageCategory;
  libelle_fr: string;
  libelle_ar: string;
  mode_declenchement: TriggerMode;
  delai_apres_echeance_j: string;
  ordre_escalade: string;
  modele_message_code: string;
}

function createInitialFormState(defaultCategory?: ReasonUsageCategory): ReasonActionFormState {
  return {
    code: "",
    categorie_usage: defaultCategory ?? "MOTIF_RECLAMATION",
    libelle_fr: "",
    libelle_ar: "",
    mode_declenchement: "MANUEL",
    delai_apres_echeance_j: "",
    ordre_escalade: "",
    modele_message_code: ""
  };
}

export function ReasonsDunningPage() {
  const { t, i18n } = useTranslation(["referentials", "common", "errors"]);
  const isArabic = i18n.language === "ar";
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("reasons_dunning:manage");

  const [categoryFilter, setCategoryFilter] = React.useState<ReasonUsageCategory | "">("");
  const [search, setSearch] = React.useState("");
  const [statutFilter, setStatutFilter] = React.useState<ActiveStatus | "">("");

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<ReasonAction | null>(null);
  const [statusTarget, setStatusTarget] = React.useState<ReasonAction | null>(null);
  const [formState, setFormState] = React.useState<ReasonActionFormState>(() =>
    createInitialFormState()
  );
  const [apiError, setApiError] = React.useState<string | null>(null);

  const query = useReasonsDunningQuery({
    ...(categoryFilter ? { categorie_usage: categoryFilter } : {}),
    ...(search.trim() ? { q: search.trim() } : {}),
    ...(statutFilter ? { statut: statutFilter } : {})
  });

  const createMut = useCreateReasonActionMutation();
  const updateMut = useUpdateReasonActionMutation();
  const statusMut = useUpdateReasonActionStatusMutation();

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

  const isRecoveryAction = formState.categorie_usage === "ACTION_RECOUVREMENT";
  const isAutoRecovery = isRecoveryAction && formState.mode_declenchement === "AUTOMATIQUE";

  const openCreate = () => {
    setApiError(null);
    setEditingItem(null);
    setFormState(createInitialFormState(categoryFilter || undefined));
    setDialogOpen(true);
  };

  const openEdit = (item: ReasonAction) => {
    setApiError(null);
    setEditingItem(item);
    setFormState({
      code: item.code,
      categorie_usage: item.categorie_usage,
      libelle_fr: item.libelle_fr,
      libelle_ar: item.libelle_ar ?? "",
      mode_declenchement: item.mode_declenchement,
      delai_apres_echeance_j:
        item.delai_apres_echeance_j !== null ? String(item.delai_apres_echeance_j) : "",
      ordre_escalade: item.ordre_escalade !== null ? String(item.ordre_escalade) : "",
      modele_message_code: item.modele_message_code ?? ""
    });
    setDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError(null);

    const parsedDelai =
      isRecoveryAction && formState.delai_apres_echeance_j.trim() !== ""
        ? Number(formState.delai_apres_echeance_j)
        : null;
    const parsedOrdre =
      isRecoveryAction && formState.ordre_escalade.trim() !== ""
        ? Number(formState.ordre_escalade)
        : null;

    const payload = {
      code: formState.code.trim(),
      categorie_usage: formState.categorie_usage,
      libelle_fr: formState.libelle_fr.trim(),
      libelle_ar: formState.libelle_ar.trim() || null,
      mode_declenchement: isRecoveryAction ? formState.mode_declenchement : ("MANUEL" as const),
      delai_apres_echeance_j: parsedDelai,
      ordre_escalade: parsedOrdre,
      modele_message_code: isRecoveryAction ? formState.modele_message_code.trim() || null : null
    };

    try {
      if (editingItem) {
        await updateMut.mutateAsync({
          id: editingItem.id,
          ...payload,
          version_lock: editingItem.version_lock
        });
        toast.success(t("referentials:reasonsDunning.toasts.updated"));
      } else {
        await createMut.mutateAsync(payload);
        toast.success(t("referentials:reasonsDunning.toasts.created"));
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
      toast.success(t("referentials:reasonsDunning.toasts.statusUpdated"));
      setStatusTarget(null);
    } catch (err) {
      toast.error(resolveApiError(err));
      setStatusTarget(null);
    }
  };

  const isSaving = createMut.isPending || updateMut.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("referentials:reasonsDunning.title")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("referentials:reasonsDunning.subtitle")}
          </p>
        </div>

        <Can permission="reasons_dunning:manage">
          <Button type="button" onClick={openCreate}>
            <Plus className="me-2 h-4 w-4" aria-hidden="true" />
            {t("referentials:reasonsDunning.newButton")}
          </Button>
        </Can>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label={t("referentials:reasonsDunning.columns.category")}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as ReasonUsageCategory | "")}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground"
            >
              <option value="">{t("referentials:reasonsDunning.allCategories")}</option>
              {USAGE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {t(`referentials:reasonsDunning.categories.${cat}`)}
                </option>
              ))}
            </select>

            <div className="relative flex-1 min-w-[220px]">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("referentials:reasonsDunning.searchPlaceholder")}
                className="ps-9"
              />
            </div>

            <select
              aria-label={t("referentials:reasonsDunning.columns.status")}
              value={statutFilter}
              onChange={(e) => setStatutFilter(e.target.value as ActiveStatus | "")}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground"
            >
              <option value="">{t("referentials:reasonsDunning.allStatuses")}</option>
              <option value="ACTIF">{t("referentials:reasonsDunning.status.ACTIF")}</option>
              <option value="INACTIF">{t("referentials:reasonsDunning.status.INACTIF")}</option>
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
              title={t("referentials:reasonsDunning.emptyTitle")}
              description={t("referentials:reasonsDunning.emptyDescription")}
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("referentials:reasonsDunning.columns.code")}</TableHead>
                    <TableHead>{t("referentials:reasonsDunning.columns.category")}</TableHead>
                    <TableHead>{t("referentials:reasonsDunning.columns.label")}</TableHead>
                    <TableHead>{t("referentials:reasonsDunning.columns.recovery")}</TableHead>
                    <TableHead>{t("referentials:reasonsDunning.columns.status")}</TableHead>
                    {canManage && (
                      <TableHead className="text-end">
                        {t("referentials:reasonsDunning.columns.actions")}
                      </TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {query.data.map((item) => {
                    const displayLabel =
                      isArabic && item.libelle_ar ? item.libelle_ar : item.libelle_fr;
                    const isRecovery = item.categorie_usage === "ACTION_RECOUVREMENT";
                    return (
                      <TableRow key={item.id}>
                        <TableCell>
                          <span dir="ltr" className="font-mono text-xs font-medium tabular-nums">
                            {item.code}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge variant={isRecovery ? "default" : "outline"}>
                            {t(`referentials:reasonsDunning.categories.${item.categorie_usage}`)}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-medium text-foreground">
                          {displayLabel}
                        </TableCell>
                        <TableCell>
                          {isRecovery ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant="secondary">
                                {t(
                                  `referentials:reasonsDunning.triggerModes.${item.mode_declenchement}`
                                )}
                              </Badge>
                              {item.delai_apres_echeance_j !== null && (
                                <Badge variant="outline" dir="ltr" className="font-mono tabular-nums">
                                  {t("referentials:reasonsDunning.delayBadge", {
                                    days: item.delai_apres_echeance_j
                                  })}
                                </Badge>
                              )}
                              {item.ordre_escalade !== null && (
                                <Badge variant="outline" className="tabular-nums">
                                  {t("referentials:reasonsDunning.orderBadge", {
                                    order: item.ordre_escalade
                                  })}
                                </Badge>
                              )}
                            </div>
                          ) : (
                            <span className="text-muted-foreground">
                              {t("referentials:reasonsDunning.notApplicable")}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant={item.statut === "ACTIF" ? "default" : "secondary"}>
                            {t(`referentials:reasonsDunning.status.${item.statut}`)}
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
                                {t("referentials:reasonsDunning.actions.edit")}
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setStatusTarget(item)}
                              >
                                <Power className="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
                                {item.statut === "ACTIF"
                                  ? t("referentials:reasonsDunning.actions.deactivate")
                                  : t("referentials:reasonsDunning.actions.activate")}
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
          className="max-w-xl max-h-[90vh] overflow-y-auto"
        >
          <DialogHeader>
            <DialogTitle>
              {editingItem
                ? t("referentials:reasonsDunning.dialog.editTitle")
                : t("referentials:reasonsDunning.dialog.createTitle")}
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
                <Label htmlFor="rd-code" required>
                  {t("referentials:reasonsDunning.dialog.codeLabel")}
                </Label>
                <Input
                  id="rd-code"
                  dir="ltr"
                  className="font-mono uppercase"
                  value={formState.code}
                  onChange={(e) => setFormState((s) => ({ ...s, code: e.target.value }))}
                  placeholder={t("referentials:reasonsDunning.dialog.codePlaceholder")}
                  required
                  aria-required="true"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rd-category" required>
                  {t("referentials:reasonsDunning.dialog.categoryLabel")}
                </Label>
                <select
                  id="rd-category"
                  aria-required="true"
                  value={formState.categorie_usage}
                  onChange={(e) =>
                    setFormState((s) => ({
                      ...s,
                      categorie_usage: e.target.value as ReasonUsageCategory
                    }))
                  }
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                >
                  {USAGE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {t(`referentials:reasonsDunning.categories.${cat}`)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="rd-label-fr" required>
                  {t("referentials:reasonsDunning.dialog.labelFrLabel")}
                </Label>
                <Input
                  id="rd-label-fr"
                  value={formState.libelle_fr}
                  onChange={(e) => setFormState((s) => ({ ...s, libelle_fr: e.target.value }))}
                  placeholder={t("referentials:reasonsDunning.dialog.labelFrPlaceholder")}
                  required
                  aria-required="true"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rd-label-ar">
                  {t("referentials:reasonsDunning.dialog.labelArLabel")}
                </Label>
                <Input
                  id="rd-label-ar"
                  dir="rtl"
                  value={formState.libelle_ar}
                  onChange={(e) => setFormState((s) => ({ ...s, libelle_ar: e.target.value }))}
                  placeholder={t("referentials:reasonsDunning.dialog.labelArPlaceholder")}
                />
              </div>
            </div>

            {/* Conditional Recovery / Dunning Section */}
            {isRecoveryAction && (
              <div className="space-y-4 rounded-md border border-border bg-muted/20 p-4">
                <div className="text-sm font-medium text-foreground">
                  {t("referentials:reasonsDunning.dialog.recoverySectionTitle")}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="rd-trigger-mode">
                      {t("referentials:reasonsDunning.dialog.triggerModeLabel")}
                    </Label>
                    <select
                      id="rd-trigger-mode"
                      value={formState.mode_declenchement}
                      onChange={(e) =>
                        setFormState((s) => ({
                          ...s,
                          mode_declenchement: e.target.value as TriggerMode
                        }))
                      }
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                    >
                      {TRIGGER_MODES.map((mode) => (
                        <option key={mode} value={mode}>
                          {t(`referentials:reasonsDunning.triggerModes.${mode}`)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="rd-template">
                      {t("referentials:reasonsDunning.dialog.messageTemplateLabel")}
                    </Label>
                    <Input
                      id="rd-template"
                      dir="ltr"
                      className="font-mono"
                      value={formState.modele_message_code}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, modele_message_code: e.target.value }))
                      }
                      placeholder={t(
                        "referentials:reasonsDunning.dialog.messageTemplatePlaceholder"
                      )}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="rd-delay" required={isAutoRecovery}>
                      {t("referentials:reasonsDunning.dialog.delayLabel")}
                    </Label>
                    <Input
                      id="rd-delay"
                      type="number"
                      min={1}
                      step={1}
                      dir="ltr"
                      className="tabular-nums"
                      value={formState.delai_apres_echeance_j}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, delai_apres_echeance_j: e.target.value }))
                      }
                      required={isAutoRecovery}
                      aria-required={isAutoRecovery}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="rd-order" required={isAutoRecovery}>
                      {t("referentials:reasonsDunning.dialog.escalationOrderLabel")}
                    </Label>
                    <Input
                      id="rd-order"
                      type="number"
                      min={1}
                      step={1}
                      dir="ltr"
                      className="tabular-nums"
                      value={formState.ordre_escalade}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, ordre_escalade: e.target.value }))
                      }
                      required={isAutoRecovery}
                      aria-required={isAutoRecovery}
                    />
                  </div>
                </div>

                {isAutoRecovery && (
                  <p className="text-xs text-muted-foreground">
                    {t("referentials:reasonsDunning.dialog.autoRuleHint")}
                  </p>
                )}
              </div>
            )}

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
              <Button
                type="submit"
                disabled={
                  isSaving ||
                  formState.code.trim().length < 2 ||
                  formState.libelle_fr.trim().length < 2
                }
              >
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
                ? t("referentials:reasonsDunning.statusConfirm.deactivateTitle", {
                    code: statusTarget.code
                  })
                : t("referentials:reasonsDunning.statusConfirm.activateTitle", {
                    code: statusTarget?.code ?? ""
                  })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {statusTarget?.statut === "ACTIF"
                ? t("referentials:reasonsDunning.statusConfirm.deactivateDescription")
                : t("referentials:reasonsDunning.statusConfirm.activateDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleConfirmStatus()}>
              {statusTarget?.statut === "ACTIF"
                ? t("referentials:reasonsDunning.actions.deactivate")
                : t("referentials:reasonsDunning.actions.activate")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
