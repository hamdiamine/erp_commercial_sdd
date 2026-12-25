import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Pencil, Plus, Power, Search, Star } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Checkbox,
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
import { EmptyState, ErrorState } from "../../components/page-states.js";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import { Can } from "../../features/auth/can.js";
import { usePermissions } from "../../features/auth/use-permissions.js";
import {
  useCreateWarehouseMutation,
  useSetDefaultWarehouseMutation,
  useUpdateWarehouseMutation,
  useUpdateWarehouseStatusMutation,
  useWarehousesQuery
} from "../../features/inventory/hooks.js";
import type { Warehouse, WarehouseType } from "../../features/inventory/types.js";
import { ApiError } from "../../lib/api-client.js";

const warehouseFormSchema = z.object({
  code: z.string().trim().regex(/^[A-Za-z0-9_-]{2,30}$/),
  libelle_fr: z.string().trim().min(2).max(150),
  libelle_ar: z.string().trim().max(150).optional(),
  type_depot: z.enum(["PRINCIPAL", "SAV", "DEMO", "TRANSIT", "AUTRE"]),
  adresse: z.string().trim().max(1000).optional(),
  est_defaut: z.boolean()
});

type WarehouseFormValues = z.infer<typeof warehouseFormSchema>;

export function WarehousesPage() {
  const { t, i18n } = useTranslation(["inventory", "common", "errors"]);
  const isAr = i18n.language === "ar";
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("warehouse:manage");

  const [search, setSearch] = React.useState("");
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Warehouse | null>(null);

  const warehousesQuery = useWarehousesQuery({
    ...(search.trim() ? { search: search.trim() } : {})
  });
  const createMut = useCreateWarehouseMutation();
  const updateMut = useUpdateWarehouseMutation();
  const statusMut = useUpdateWarehouseStatusMutation();
  const setDefaultMut = useSetDefaultWarehouseMutation();

  const form = useForm<WarehouseFormValues>({
    resolver: zodResolver(warehouseFormSchema),
    defaultValues: {
      code: "",
      libelle_fr: "",
      libelle_ar: "",
      type_depot: "PRINCIPAL",
      adresse: "",
      est_defaut: false
    }
  });

  const resolveApiError = (err: unknown): string => {
    if (err instanceof ApiError) {
      const key = `errors:api.${err.code}`;
      const translated = t(key);
      return translated !== key ? translated : err.message;
    }
    return t("errors:api.UNKNOWN");
  };

  const openCreate = () => {
    setEditing(null);
    form.reset({
      code: "",
      libelle_fr: "",
      libelle_ar: "",
      type_depot: "PRINCIPAL",
      adresse: "",
      est_defaut: false
    });
    setDialogOpen(true);
  };

  const openEdit = (w: Warehouse) => {
    setEditing(w);
    form.reset({
      code: w.code,
      libelle_fr: w.libelle_fr,
      libelle_ar: w.libelle_ar ?? "",
      type_depot: w.type_depot,
      adresse: w.adresse ?? "",
      est_defaut: w.est_defaut
    });
    setDialogOpen(true);
  };

  const onSubmit = async (values: WarehouseFormValues) => {
    try {
      if (editing) {
        await updateMut.mutateAsync({
          id: editing.id,
          code: values.code.trim().toUpperCase(),
          libelle_fr: values.libelle_fr.trim(),
          libelle_ar: values.libelle_ar?.trim() || null,
          type_depot: values.type_depot as WarehouseType,
          adresse: values.adresse?.trim() || null,
          version_lock: editing.version_lock
        });
        toast.success(t("inventory:warehouses.toasts.updated"));
      } else {
        await createMut.mutateAsync({
          code: values.code.trim().toUpperCase(),
          libelle_fr: values.libelle_fr.trim(),
          libelle_ar: values.libelle_ar?.trim() || null,
          type_depot: values.type_depot as WarehouseType,
          adresse: values.adresse?.trim() || null,
          est_defaut: values.est_defaut
        });
        toast.success(t("inventory:warehouses.toasts.created"));
      }
      setDialogOpen(false);
    } catch (err) {
      toast.error(resolveApiError(err));
    }
  };

  const handleSetDefault = async (w: Warehouse) => {
    try {
      await setDefaultMut.mutateAsync(w.id);
      toast.success(t("inventory:warehouses.toasts.setDefault"));
    } catch (err) {
      toast.error(resolveApiError(err));
    }
  };

  const handleToggleStatus = async (w: Warehouse) => {
    const nextStatus = w.statut === "ACTIF" ? "INACTIF" : "ACTIF";
    try {
      await statusMut.mutateAsync({
        id: w.id,
        statut: nextStatus,
        version_lock: w.version_lock
      });
      toast.success(
        nextStatus === "ACTIF"
          ? t("inventory:warehouses.toasts.activated")
          : t("inventory:warehouses.toasts.deactivated")
      );
    } catch (err) {
      toast.error(resolveApiError(err));
    }
  };

  const rows = warehousesQuery.data ?? [];
  const isSaving = createMut.isPending || updateMut.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-start">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("inventory:warehouses.title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("inventory:warehouses.subtitle")}</p>
        </div>

        <Can permission="warehouse:manage">
          <Button type="button" onClick={openCreate} className="gap-2">
            <Plus className="h-4 w-4" />
            <span>{t("inventory:warehouses.newWarehouse")}</span>
          </Button>
        </Can>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("inventory:warehouses.searchPlaceholder")}
              className="ps-9"
            />
          </div>
        </CardHeader>

        <CardContent>
          {warehousesQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : warehousesQuery.isError ? (
            <ErrorState onRetry={() => void warehousesQuery.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState
              title={t("inventory:warehouses.emptyTitle")}
              description={t("inventory:warehouses.emptyDescription")}
            />
          ) : (
            <div className="overflow-x-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-start">
                      {t("inventory:warehouses.columns.code")}
                    </TableHead>
                    <TableHead className="text-start">
                      {t("inventory:warehouses.columns.label")}
                    </TableHead>
                    <TableHead className="text-start">
                      {t("inventory:warehouses.columns.type")}
                    </TableHead>
                    <TableHead className="text-start">
                      {t("inventory:warehouses.columns.address")}
                    </TableHead>
                    <TableHead className="text-start">
                      {t("inventory:warehouses.columns.status")}
                    </TableHead>
                    {canManage && (
                      <TableHead className="text-end">
                        {t("inventory:warehouses.columns.actions")}
                      </TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((w) => (
                    <TableRow key={w.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span dir="ltr" className="font-mono text-xs font-semibold tabular-nums">
                            {w.code}
                          </span>
                          {w.est_defaut && (
                            <Badge variant="info" className="gap-1">
                              <Star className="h-3 w-3" />
                              <span>{t("inventory:warehouses.defaultBadge")}</span>
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="font-medium text-foreground">
                        {isAr && w.libelle_ar ? w.libelle_ar : w.libelle_fr}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {t(`inventory:warehouses.types.${w.type_depot}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {w.adresse ?? "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant={w.statut === "ACTIF" ? "success" : "secondary"}>
                          {t(`inventory:warehouses.statuses.${w.statut}`)}
                        </Badge>
                      </TableCell>
                      {canManage && (
                        <TableCell className="text-end">
                          <div className="flex items-center justify-end gap-1.5">
                            {!w.est_defaut && w.statut === "ACTIF" && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={setDefaultMut.isPending}
                                onClick={() => void handleSetDefault(w)}
                                className="gap-1.5"
                              >
                                <Star className="h-3.5 w-3.5" />
                                <span>{t("inventory:warehouses.actions.setDefault")}</span>
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => openEdit(w)}
                              aria-label={t("common:actions.edit")}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={w.est_defaut && w.statut === "ACTIF"}
                              onClick={() => void handleToggleStatus(w)}
                              aria-label={
                                w.statut === "ACTIF"
                                  ? t("inventory:warehouses.actions.deactivate")
                                  : t("inventory:warehouses.actions.activate")
                              }
                            >
                              <Power className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent closeLabel={t("common:actions.close")}>
          <DialogHeader>
            <DialogTitle>
              {editing
                ? t("inventory:warehouses.editTitle")
                : t("inventory:warehouses.createTitle")}
            </DialogTitle>
            <DialogDescription>{t("inventory:warehouses.dialogDescription")}</DialogDescription>
          </DialogHeader>

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="wh-code" required>
                  {t("inventory:warehouses.fields.code")}
                </Label>
                <Input
                  id="wh-code"
                  dir="ltr"
                  className="font-mono uppercase"
                  aria-required="true"
                  placeholder={t("inventory:warehouses.fields.codePlaceholder")}
                  disabled={isSaving}
                  {...form.register("code")}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="wh-type" required>
                  {t("inventory:warehouses.fields.typeDepot")}
                </Label>
                <select
                  id="wh-type"
                  aria-required="true"
                  disabled={isSaving}
                  {...form.register("type_depot")}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="PRINCIPAL">{t("inventory:warehouses.types.PRINCIPAL")}</option>
                  <option value="SAV">{t("inventory:warehouses.types.SAV")}</option>
                  <option value="DEMO">{t("inventory:warehouses.types.DEMO")}</option>
                  <option value="TRANSIT">{t("inventory:warehouses.types.TRANSIT")}</option>
                  <option value="AUTRE">{t("inventory:warehouses.types.AUTRE")}</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wh-libelle-fr" required>
                {t("inventory:warehouses.fields.libelleFr")}
              </Label>
              <Input
                id="wh-libelle-fr"
                aria-required="true"
                disabled={isSaving}
                {...form.register("libelle_fr")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wh-libelle-ar">{t("inventory:warehouses.fields.libelleAr")}</Label>
              <Input
                id="wh-libelle-ar"
                dir="rtl"
                disabled={isSaving}
                {...form.register("libelle_ar")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wh-address">{t("inventory:warehouses.fields.adresse")}</Label>
              <Input id="wh-address" disabled={isSaving} {...form.register("adresse")} />
            </div>

            {!editing && (
              <label className="flex items-center gap-2 text-sm text-foreground">
                <Checkbox
                  checked={form.watch("est_defaut")}
                  onCheckedChange={(checked) => form.setValue("est_defaut", checked === true)}
                />
                <span>{t("inventory:warehouses.fields.estDefaut")}</span>
              </label>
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
              <Button type="submit" disabled={isSaving}>
                {isSaving ? t("common:actions.saving") : t("common:actions.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
