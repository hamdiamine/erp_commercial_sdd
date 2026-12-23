import * as React from "react";
import { useTranslation } from "react-i18next";
import { Lock, Pencil, Search, SlidersHorizontal } from "lucide-react";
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
import { usePermissions } from "../../features/auth/use-permissions.js";
import {
  useGeneralParametersQuery,
  useUpdateGeneralParameterMutation
} from "../../features/referentials/parameters-hooks.js";
import type {
  GeneralParameter,
  GeneralParameterValueType
} from "../../features/referentials/types.js";
import { getApiErrorTranslationKey } from "../../lib/api-client.js";

const VALUE_TYPES: readonly GeneralParameterValueType[] = [
  "STRING",
  "INTEGER",
  "DECIMAL_MILLIMES",
  "PERCENT",
  "BOOLEAN"
];

const ENUM_PARAMETER_OPTIONS: Record<string, readonly string[]> = {
  POLITIQUE_TRAITEMENT_IMPAYE: ["SUIVI_PIECE", "REOUVERTURE_FACTURE"],
  ENCOURS_LIBERATION_CHEQUE_TRAITE: ["A_LA_RECEPTION", "A_L_ENCAISSEMENT"],
  PLAFOND_PAIEMENT_ESPECES_MODE: ["ALERTE", "BLOCAGE"],
  RS_ASSIETTE_DEFAUT: ["TTC", "HT"]
};

function isNumericType(type: GeneralParameterValueType): boolean {
  return type === "INTEGER" || type === "DECIMAL_MILLIMES" || type === "PERCENT";
}

export function ParametersPage() {
  const { t, i18n } = useTranslation(["referentials", "common", "errors"]);
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("parameters:manage");
  const isArabic = i18n.language === "ar";

  const [search, setSearch] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState<GeneralParameterValueType | "">("");
  const [editingParam, setEditingParam] = React.useState<GeneralParameter | null>(null);
  const [numericValue, setNumericValue] = React.useState("");
  const [stringValue, setStringValue] = React.useState("");
  const [formError, setFormError] = React.useState<string | null>(null);

  const parametersQuery = useGeneralParametersQuery({
    search,
    type_valeur: typeFilter
  });
  const updateMutation = useUpdateGeneralParameterMutation();

  const openEditDialog = (param: GeneralParameter) => {
    setEditingParam(param);
    setNumericValue(param.valeur_numerique ?? "");
    setStringValue(param.valeur_string ?? (param.type_valeur === "BOOLEAN" ? "false" : ""));
    setFormError(null);
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingParam) return;
    setFormError(null);

    try {
      const payload = isNumericType(editingParam.type_valeur)
        ? {
            id: editingParam.id,
            valeur_numerique: numericValue.trim(),
            version_lock: editingParam.version_lock
          }
        : {
            id: editingParam.id,
            valeur_string: stringValue,
            version_lock: editingParam.version_lock
          };

      await updateMutation.mutateAsync(payload);
      toast.success(t("referentials:parameters.toasts.updated"));
      setEditingParam(null);
    } catch (error) {
      const key = getApiErrorTranslationKey(error);
      const translated = t(key, { defaultValue: t("errors:api.UNKNOWN") });
      setFormError(translated);
      toast.error(translated);
    }
  };

  const getLocalizedLabel = (param: GeneralParameter): string => {
    if (isArabic && param.libelle_ar && param.libelle_ar.trim().length > 0) {
      return param.libelle_ar;
    }
    return param.libelle_fr;
  };

  const items = parametersQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-start">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5 text-primary" />
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {t("referentials:parameters.title")}
            </h1>
          </div>
          <p className="text-sm text-muted-foreground">
            {t("referentials:parameters.subtitle")}
          </p>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("referentials:parameters.searchPlaceholder")}
                className="ps-9"
                aria-label={t("referentials:parameters.searchPlaceholder")}
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as GeneralParameterValueType | "")}
              aria-label={t("referentials:parameters.columns.type")}
              className="h-10 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("referentials:parameters.allTypes")}</option>
              {VALUE_TYPES.map((vt) => (
                <option key={vt} value={vt}>
                  {t(`referentials:parameters.types.${vt}`)}
                </option>
              ))}
            </select>
          </div>
        </CardHeader>

        <CardContent>
          {parametersQuery.isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, idx) => (
                <Skeleton key={idx} className="h-12 w-full" />
              ))}
            </div>
          ) : parametersQuery.isError ? (
            <ErrorState onRetry={() => void parametersQuery.refetch()} />
          ) : items.length === 0 ? (
            <EmptyState
              title={t("referentials:parameters.emptyTitle")}
              description={t("referentials:parameters.emptyDescription")}
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-start">
                      {t("referentials:parameters.columns.code")}
                    </TableHead>
                    <TableHead className="text-start">
                      {t("referentials:parameters.columns.label")}
                    </TableHead>
                    <TableHead className="text-end">
                      {t("referentials:parameters.columns.numericValue")}
                    </TableHead>
                    <TableHead className="text-start">
                      {t("referentials:parameters.columns.stringValue")}
                    </TableHead>
                    <TableHead className="text-end">
                      {t("referentials:parameters.columns.actions")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((param) => (
                    <TableRow key={param.id}>
                      <TableCell className="font-mono text-xs font-medium text-foreground">
                        <span dir="ltr" className="inline-block tabular-nums">
                          {param.code}
                        </span>
                      </TableCell>
                      <TableCell className="text-start">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-foreground">
                              {getLocalizedLabel(param)}
                            </span>
                            <Badge variant="secondary" className="text-[11px]">
                              {t(`referentials:parameters.types.${param.type_valeur}`)}
                            </Badge>
                            {!param.modifiable && (
                              <Badge variant="outline" className="gap-1 text-[11px]">
                                <Lock className="h-3 w-3" />
                                {t("referentials:parameters.lockedBadge")}
                              </Badge>
                            )}
                          </div>
                          {param.description && (
                            <p className="text-xs text-muted-foreground">{param.description}</p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-end">
                        {param.valeur_numerique !== null ? (
                          <span dir="ltr" className="inline-block font-mono text-sm tabular-nums">
                            {param.valeur_numerique}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-start">
                        {param.valeur_string !== null ? (
                          <span dir="ltr" className="inline-block text-sm">
                            {param.type_valeur === "BOOLEAN"
                              ? t(
                                  `referentials:parameters.boolean.${
                                    param.valeur_string === "true" ? "true" : "false"
                                  }`
                                )
                              : param.valeur_string}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-end">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={!canManage || !param.modifiable}
                          onClick={() => openEditDialog(param)}
                          className="gap-1.5"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>{t("referentials:parameters.editButton")}</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={editingParam !== null}
        onOpenChange={(open) => {
          if (!open) setEditingParam(null);
        }}
      >
        <DialogContent closeLabel={t("common:actions.close")}>
          <DialogHeader>
            <DialogTitle>{t("referentials:parameters.editDialogTitle")}</DialogTitle>
            <DialogDescription>
              {t("referentials:parameters.editDialogDescription")}
            </DialogDescription>
          </DialogHeader>

          {editingParam && (
            <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
              <div className="space-y-1.5">
                <Label>{t("referentials:parameters.fields.code")}</Label>
                <Input
                  value={editingParam.code}
                  readOnly
                  disabled
                  dir="ltr"
                  className="font-mono tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <Label>{t("referentials:parameters.fields.label")}</Label>
                <Input value={getLocalizedLabel(editingParam)} readOnly disabled />
              </div>

              {isNumericType(editingParam.type_valeur) ? (
                <div className="space-y-1.5">
                  <Label htmlFor="param-numeric-value" required>
                    {t("referentials:parameters.fields.numericValue")}
                  </Label>
                  <Input
                    id="param-numeric-value"
                    value={numericValue}
                    onChange={(e) => setNumericValue(e.target.value)}
                    dir="ltr"
                    className="font-mono tabular-nums"
                    aria-required="true"
                    required
                  />
                </div>
              ) : editingParam.type_valeur === "BOOLEAN" ? (
                <div className="flex items-center justify-between rounded-md border border-border p-3">
                  <Label htmlFor="param-bool-value">
                    {t("referentials:parameters.fields.booleanValue")}
                  </Label>
                  <Switch
                    id="param-bool-value"
                    checked={stringValue === "true"}
                    onCheckedChange={(checked) => setStringValue(checked ? "true" : "false")}
                  />
                </div>
              ) : ENUM_PARAMETER_OPTIONS[editingParam.code] ? (
                <div className="space-y-2">
                  <Label htmlFor="param-enum-value" required>
                    {t("referentials:parameters.fields.stringValue")}
                  </Label>
                  <select
                    id="param-enum-value"
                    value={stringValue}
                    onChange={(e) => setStringValue(e.target.value)}
                    aria-required="true"
                    required
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {ENUM_PARAMETER_OPTIONS[editingParam.code]!.map((opt) => (
                      <option key={opt} value={opt}>
                        {t(`referentials:parameters.enumOptions.${editingParam.code}.${opt}`)}
                      </option>
                    ))}
                  </select>
                  <p className="rounded-md border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                    {t(`referentials:parameters.enumOptions.${editingParam.code}.help`)}
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="param-string-value" required>
                    {t("referentials:parameters.fields.stringValue")}
                  </Label>
                  <Input
                    id="param-string-value"
                    value={stringValue}
                    onChange={(e) => setStringValue(e.target.value)}
                    aria-required="true"
                    required
                  />
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                >
                  {formError}
                </div>
              )}

              {editingParam.type_valeur !== "BOOLEAN" && <RequiredFieldsLegend />}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingParam(null)}
                >
                  {t("common:actions.cancel")}
                </Button>
                <Button type="submit" disabled={updateMutation.isPending}>
                  {updateMutation.isPending
                    ? t("common:actions.saving")
                    : t("common:actions.save")}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
