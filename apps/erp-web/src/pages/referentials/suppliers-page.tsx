import * as React from "react";
import { Link } from "react-router-dom";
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
  Input,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@repo/ui";
import { EmptyState, ErrorState } from "../../components/page-states.js";
import { Can } from "../../features/auth/can.js";
import { usePermissions } from "../../features/auth/use-permissions.js";
import {
  useSuppliersQuery,
  useUpdateSupplierStatusMutation
} from "../../features/inventory/hooks.js";
import type {
  Supplier,
  SupplierCategory,
  SupplierVatRegime
} from "../../features/inventory/types.js";
import type { ActiveStatus } from "../../features/referentials/types.js";
import { ApiError } from "../../lib/api-client.js";

const categoryBadgeVariant: Record<
  SupplierCategory,
  "default" | "info" | "warning" | "secondary"
> = {
  LOCAL: "default",
  ETRANGER: "info",
  ETAT: "warning",
  AUTRE: "secondary"
};

const vatRegimeBadgeVariant: Record<
  SupplierVatRegime,
  "success" | "secondary" | "warning"
> = {
  ASSUJETTI: "success",
  NON_ASSUJETTI: "secondary",
  SUSPENSION: "warning"
};

export function SuppliersPage() {
  const { t } = useTranslation(["inventory", "common", "errors"]);
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("suppliers:manage");

  const [search, setSearch] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState<SupplierCategory | "">("");
  const [statusFilter, setStatusFilter] = React.useState<ActiveStatus | "">("");
  const [page, setPage] = React.useState(1);
  const [statusTarget, setStatusTarget] = React.useState<Supplier | null>(null);

  const suppliersQuery = useSuppliersQuery({
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(categoryFilter ? { categorie_fournisseur: categoryFilter } : {}),
    ...(statusFilter ? { statut: statusFilter } : {}),
    page,
    limit: 20
  });

  const statusMut = useUpdateSupplierStatusMutation();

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

  const confirmToggleStatus = async () => {
    if (!statusTarget) return;
    const nextStatus: ActiveStatus = statusTarget.statut === "ACTIF" ? "INACTIF" : "ACTIF";
    try {
      await statusMut.mutateAsync({
        id: statusTarget.id,
        statut: nextStatus,
        version_lock: statusTarget.version_lock
      });
      toast.success(
        nextStatus === "ACTIF"
          ? t("inventory:suppliers.toasts.activated")
          : t("inventory:suppliers.toasts.deactivated")
      );
      setStatusTarget(null);
    } catch (err) {
      toast.error(resolveApiError(err));
    }
  };

  const rows = suppliersQuery.data?.data ?? [];
  const meta = suppliersQuery.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-start">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("inventory:suppliers.title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("inventory:suppliers.subtitle")}</p>
        </div>

        <Can permission="suppliers:manage">
          <Button asChild className="gap-2">
            <Link to="/referentials/suppliers/new">
              <Plus className="h-4 w-4" />
              <span>{t("inventory:suppliers.newSupplier")}</span>
            </Link>
          </Button>
        </Can>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={t("inventory:suppliers.searchPlaceholder")}
                className="ps-9"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value as SupplierCategory | "");
                setPage(1);
              }}
              aria-label={t("inventory:suppliers.columns.category")}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("inventory:suppliers.filters.allCategories")}</option>
              <option value="LOCAL">{t("inventory:suppliers.categories.LOCAL")}</option>
              <option value="ETRANGER">{t("inventory:suppliers.categories.ETRANGER")}</option>
              <option value="ETAT">{t("inventory:suppliers.categories.ETAT")}</option>
              <option value="AUTRE">{t("inventory:suppliers.categories.AUTRE")}</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as ActiveStatus | "");
                setPage(1);
              }}
              aria-label={t("inventory:suppliers.columns.status")}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("inventory:suppliers.filters.allStatuses")}</option>
              <option value="ACTIF">{t("inventory:suppliers.statuses.ACTIF")}</option>
              <option value="INACTIF">{t("inventory:suppliers.statuses.INACTIF")}</option>
            </select>
          </div>
        </CardHeader>

        <CardContent>
          {suppliersQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : suppliersQuery.isError ? (
            <ErrorState onRetry={() => void suppliersQuery.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState
              title={t("inventory:suppliers.emptyTitle")}
              description={t("inventory:suppliers.emptyDescription")}
            />
          ) : (
            <div className="space-y-4">
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-start">
                        {t("inventory:suppliers.columns.code")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("inventory:suppliers.columns.name")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("inventory:suppliers.columns.taxId")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("inventory:suppliers.columns.category")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("inventory:suppliers.columns.vatRegime")}
                      </TableHead>
                      <TableHead className="text-end">
                        {t("inventory:suppliers.columns.paymentDelay")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("inventory:suppliers.columns.status")}
                      </TableHead>
                      {canManage && (
                        <TableHead className="text-end">
                          {t("inventory:suppliers.columns.actions")}
                        </TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((supplier) => (
                      <TableRow key={supplier.id}>
                        <TableCell>
                          <span dir="ltr" className="font-mono text-xs font-semibold tabular-nums">
                            {supplier.code}
                          </span>
                        </TableCell>
                        <TableCell className="font-medium text-foreground">
                          <div className="space-y-0.5">
                            <p>{supplier.raison_sociale}</p>
                            {supplier.email && (
                              <p dir="ltr" className="text-xs text-muted-foreground">
                                {supplier.email}
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <span dir="ltr" className="font-mono text-xs tabular-nums">
                            {supplier.matricule_fiscal ?? "—"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge variant={categoryBadgeVariant[supplier.categorie_fournisseur]}>
                            {t(`inventory:suppliers.categories.${supplier.categorie_fournisseur}`)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={vatRegimeBadgeVariant[supplier.regime_tva]}>
                            {t(`inventory:suppliers.vatRegimes.${supplier.regime_tva}`)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-end">
                          <span dir="ltr" className="tabular-nums text-sm">
                            {t("inventory:suppliers.daysSuffix", {
                              count: supplier.delai_paiement_jours
                            })}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge variant={supplier.statut === "ACTIF" ? "success" : "secondary"}>
                            {t(`inventory:suppliers.statuses.${supplier.statut}`)}
                          </Badge>
                        </TableCell>
                        {canManage && (
                          <TableCell className="text-end">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button asChild variant="ghost" size="icon">
                                <Link
                                  to={`/referentials/suppliers/${encodeURIComponent(supplier.id)}/edit`}
                                  aria-label={t("common:actions.edit")}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Link>
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => setStatusTarget(supplier)}
                                aria-label={
                                  supplier.statut === "ACTIF"
                                    ? t("inventory:suppliers.actions.deactivate")
                                    : t("inventory:suppliers.actions.activate")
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

              {meta && meta.total_pages > 1 && (
                <div className="flex items-center justify-between text-sm text-muted-foreground">
                  <span>
                    {t("common:states.pagination", {
                      page: meta.page,
                      totalPages: meta.total_pages,
                      total: meta.total
                    })}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={meta.page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      {t("common:actions.previous")}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={meta.page >= meta.total_pages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      {t("common:actions.next")}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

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
                ? t("inventory:suppliers.statusDialog.deactivateTitle")
                : t("inventory:suppliers.statusDialog.activateTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {statusTarget?.statut === "ACTIF"
                ? t("inventory:suppliers.statusDialog.deactivateDescription", {
                    code: statusTarget.code
                  })
                : t("inventory:suppliers.statusDialog.activateDescription", {
                    code: statusTarget?.code ?? ""
                  })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmToggleStatus()}>
              {t("inventory:suppliers.statusDialog.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
