import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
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
  useCreateVatRateMutation,
  useUpdateVatRateMutation,
  useUpdateVatRateStatusMutation,
  useVatRatesQuery
} from "../../features/referentials/vat-hooks.js";
import type { ActiveStatus, VatRate } from "../../features/referentials/types.js";
import { ApiError } from "../../lib/api-client.js";

const vatFormSchema = z.object({
  code: z.string().trim().regex(/^[A-Za-z0-9_-]{2,20}$/),
  taux: z
    .string()
    .trim()
    .regex(/^\d{1,3}(\.\d{1,2})?$/)
    .refine((v) => {
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 && n <= 100;
    }),
  libelle: z.string().trim().min(2).max(120),
  libelle_ar: z.string().trim().max(120).optional()
});

type VatFormValues = z.infer<typeof vatFormSchema>;

export function VatPage() {
  const { t } = useTranslation(["referentials", "common", "errors"]);
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("taxes:manage");

  const [search, setSearch] = React.useState("");
  const [statutFilter, setStatutFilter] = React.useState<ActiveStatus | "">("");
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingVat, setEditingVat] = React.useState<VatRate | null>(null);
  const [statusTarget, setStatusTarget] = React.useState<VatRate | null>(null);
  const [apiError, setApiError] = React.useState<string | null>(null);

  const vatQuery = useVatRatesQuery({
    ...(search.trim() ? { q: search.trim() } : {}),
    ...(statutFilter ? { statut: statutFilter } : {})
  });

  const createMut = useCreateVatRateMutation();
  const updateMut = useUpdateVatRateMutation();
  const statusMut = useUpdateVatRateStatusMutation();

  const form = useForm<VatFormValues>({
    resolver: zodResolver(vatFormSchema),
    defaultValues: {
      code: "",
      taux: "19.00",
      libelle: "",
      libelle_ar: ""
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

  const openCreate = () => {
    setApiError(null);
    setEditingVat(null);
    form.reset({ code: "", taux: "19.00", libelle: "", libelle_ar: "" });
    setDialogOpen(true);
  };

  const openEdit = (vat: VatRate) => {
    setApiError(null);
    setEditingVat(vat);
    form.reset({
      code: vat.code,
      taux: vat.taux,
      libelle: vat.libelle,
      libelle_ar: vat.libelle_ar ?? ""
    });
    setDialogOpen(true);
  };

  const onSubmit = async (values: VatFormValues) => {
    setApiError(null);
    try {
      if (editingVat) {
        await updateMut.mutateAsync({
          id: editingVat.id,
          code: values.code.trim().toUpperCase(),
          taux: values.taux.trim(),
          libelle: values.libelle.trim(),
          libelle_ar: values.libelle_ar?.trim() || null,
          version_lock: editingVat.version_lock
        });
        toast.success(t("referentials:vat.toasts.updated"));
      } else {
        await createMut.mutateAsync({
          code: values.code.trim().toUpperCase(),
          taux: values.taux.trim(),
          libelle: values.libelle.trim(),
          libelle_ar: values.libelle_ar?.trim() || null
        });
        toast.success(t("referentials:vat.toasts.created"));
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
      toast.success(t("referentials:vat.toasts.statusUpdated"));
    } catch (err) {
      toast.error(resolveApiError(err));
    } finally {
      setStatusTarget(null);
    }
  };

  const isSubmitting = createMut.isPending || updateMut.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 text-start">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("referentials:vat.title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("referentials:vat.subtitle")}</p>
        </div>

        <Can permission="taxes:manage">
          <Button type="button" onClick={openCreate} className="gap-1.5">
            <Plus className="h-4 w-4" />
            <span>{t("referentials:vat.newButton")}</span>
          </Button>
        </Can>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[240px] flex-1">
              <Search className="pointer-events-none absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("referentials:vat.searchPlaceholder")}
                className="ps-9"
              />
            </div>

            <select
              aria-label={t("referentials:vat.columns.statut")}
              value={statutFilter}
              onChange={(e) => setStatutFilter(e.target.value as ActiveStatus | "")}
              className="flex h-9 w-48 rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("referentials:vat.allStatuses")}</option>
              <option value="ACTIF">{t("referentials:vat.status.ACTIF")}</option>
              <option value="INACTIF">{t("referentials:vat.status.INACTIF")}</option>
            </select>
          </div>
        </CardHeader>

        <CardContent>
          {vatQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : vatQuery.isError ? (
            <ErrorState
              onRetry={() => {
                void vatQuery.refetch();
              }}
            />
          ) : (vatQuery.data ?? []).length === 0 ? (
            <EmptyState
              title={t("referentials:vat.emptyTitle")}
              description={t("referentials:vat.emptyDescription")}
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("referentials:vat.columns.code")}</TableHead>
                  <TableHead>{t("referentials:vat.columns.taux")}</TableHead>
                  <TableHead>{t("referentials:vat.columns.libelle")}</TableHead>
                  <TableHead>{t("referentials:vat.columns.libelleAr")}</TableHead>
                  <TableHead>{t("referentials:vat.columns.statut")}</TableHead>
                  {canManage && (
                    <TableHead className="text-end">
                      {t("referentials:vat.columns.actions")}
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {(vatQuery.data ?? []).map((vat) => (
                  <TableRow key={vat.id}>
                    <TableCell>
                      <span dir="ltr" className="font-mono text-sm font-semibold tabular-nums">
                        {vat.code}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span dir="ltr" className="font-mono text-sm tabular-nums">
                        {vat.taux} %
                      </span>
                    </TableCell>
                    <TableCell>{vat.libelle}</TableCell>
                    <TableCell>
                      <span dir="rtl" className="block">
                        {vat.libelle_ar ?? "—"}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant={vat.statut === "ACTIF" ? "success" : "secondary"}>
                        {t(`referentials:vat.status.${vat.statut}`)}
                      </Badge>
                    </TableCell>
                    {canManage && (
                      <TableCell className="text-end">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => openEdit(vat)}
                            className="gap-1.5"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>{t("referentials:vat.actions.edit")}</span>
                          </Button>
                          <Button
                            type="button"
                            variant={vat.statut === "ACTIF" ? "ghost" : "default"}
                            size="sm"
                            onClick={() => setStatusTarget(vat)}
                            className="gap-1.5"
                          >
                            <Power className="h-3.5 w-3.5" />
                            <span>
                              {vat.statut === "ACTIF"
                                ? t("referentials:vat.actions.deactivate")
                                : t("referentials:vat.actions.activate")}
                            </span>
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent closeLabel={t("common:actions.close")}>
          <DialogHeader>
            <DialogTitle>
              {editingVat
                ? t("referentials:vat.editTitle", { code: editingVat.code })
                : t("referentials:vat.createTitle")}
            </DialogTitle>
          </DialogHeader>

          {apiError && (
            <div
              role="alert"
              className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {apiError}
            </div>
          )}

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="vat-code" required>
                  {t("referentials:vat.fields.code")}
                </Label>
                <Input
                  id="vat-code"
                  dir="ltr"
                  className="font-mono uppercase tabular-nums"
                  placeholder="TVA-19"
                  disabled={isSubmitting}
                  aria-required="true"
                  {...form.register("code")}
                />
                {form.formState.errors.code && (
                  <p className="text-xs text-destructive">{t("errors:validation.required")}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="vat-taux" required>
                  {t("referentials:vat.fields.taux")}
                </Label>
                <Input
                  id="vat-taux"
                  dir="ltr"
                  className="font-mono tabular-nums"
                  placeholder="19.00"
                  disabled={isSubmitting}
                  aria-required="true"
                  {...form.register("taux")}
                />
                {form.formState.errors.taux && (
                  <p className="text-xs text-destructive">{t("errors:validation.required")}</p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="vat-libelle" required>
                {t("referentials:vat.fields.libelle")}
              </Label>
              <Input
                id="vat-libelle"
                placeholder="TVA Standard 19 %"
                disabled={isSubmitting}
                aria-required="true"
                {...form.register("libelle")}
              />
              {form.formState.errors.libelle && (
                <p className="text-xs text-destructive">{t("errors:validation.required")}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="vat-libelle-ar">{t("referentials:vat.fields.libelleAr")}</Label>
              <Input
                id="vat-libelle-ar"
                dir="rtl"
                placeholder="أداء قياسي 19 %"
                disabled={isSubmitting}
                {...form.register("libelle_ar")}
              />
            </div>

            <RequiredFieldsLegend />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={isSubmitting}
              >
                {t("common:actions.cancel")}
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? t("common:actions.saving") : t("common:actions.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Status Confirmation */}
      <AlertDialog
        open={statusTarget !== null}
        onOpenChange={(open) => {
          if (!open) setStatusTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {statusTarget?.statut === "ACTIF"
                ? t("referentials:vat.statusDialog.deactivateTitle")
                : t("referentials:vat.statusDialog.activateTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {statusTarget?.statut === "ACTIF"
                ? t("referentials:vat.statusDialog.deactivateDescription", {
                    code: statusTarget.code
                  })
                : t("referentials:vat.statusDialog.activateDescription", {
                    code: statusTarget?.code ?? ""
                  })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                void handleConfirmStatus();
              }}
            >
              {t("referentials:vat.statusDialog.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
