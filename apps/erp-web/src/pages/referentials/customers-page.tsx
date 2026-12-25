import * as React from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Eye, Lock, Pencil, Plus, Power, Search, Users } from "lucide-react";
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
import { useCustomerCategoriesQuery } from "../../features/referentials/customer-categories-hooks.js";
import {
  useCustomersQuery,
  useUpdateCustomerStatusMutation
} from "../../features/referentials/customers-hooks.js";
import { useSectorsListQuery } from "../../features/referentials/sectors-hooks.js";
import type {
  ActiveStatus,
  Customer,
  CustomerStatus,
  RiskLevel
} from "../../features/referentials/types.js";
import { ApiError } from "../../lib/api-client.js";

const riskLevelBadgeVariant: Record<RiskLevel, "success" | "info" | "warning" | "secondary"> = {
  SOLVABLE: "success",
  MOYENNEMENT_SOLVABLE: "info",
  A_RISQUE: "warning",
  PONCTUEL: "secondary"
};

const customerStatusBadgeVariant: Record<
  CustomerStatus,
  "success" | "secondary" | "warning" | "danger"
> = {
  ACTIF: "success",
  INACTIF: "secondary",
  BLOQUE_RECOUVREMENT: "warning",
  CONTENTIEUX: "danger"
};

export function CustomersPage() {
  const { t, i18n } = useTranslation(["referentials", "common", "errors"]);
  const isAr = i18n.language === "ar";
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const selectedId = searchParams.get("selectedId");
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("customers:manage");

  const [search, setSearch] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState("");
  const [sectorFilter, setSectorFilter] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<CustomerStatus | "">("");
  const [page, setPage] = React.useState(1);
  const [statusTarget, setStatusTarget] = React.useState<Customer | null>(null);

  const customersQuery = useCustomersQuery({
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(categoryFilter ? { categorie_client_id: categoryFilter } : {}),
    ...(sectorFilter ? { secteur_zone_id: sectorFilter } : {}),
    ...(statusFilter ? { statut: statusFilter } : {}),
    page,
    limit: 20
  });

  const categoriesQuery = useCustomerCategoriesQuery({ statut: "ACTIF" });
  const sectorsQuery = useSectorsListQuery({ statut: "ACTIF" });

  const categories = React.useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);
  const sectors = React.useMemo(() => sectorsQuery.data ?? [], [sectorsQuery.data]);

  const statusMut = useUpdateCustomerStatusMutation();

  // Backwards compatibility for legacy ?selectedId=<id> deep links
  React.useEffect(() => {
    if (!selectedId) return;
    navigate(`/clients/${encodeURIComponent(selectedId)}`, { replace: true });
  }, [selectedId, navigate]);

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
      toast.success(t("referentials:customers.toasts.statusUpdated"));
    } catch (err) {
      toast.error(resolveApiError(err));
    } finally {
      setStatusTarget(null);
    }
  };

  const rows = customersQuery.data?.data ?? [];
  const meta = customersQuery.data?.meta ?? { page: 1, limit: 20, total: 0, total_pages: 1 };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-foreground">
            <Users className="h-6 w-6 text-primary" aria-hidden="true" />
            <span>{t("referentials:customers.title")}</span>
          </h1>
          <p className="text-sm text-muted-foreground">{t("referentials:customers.subtitle")}</p>
        </div>

        <Can permission="customers:manage">
          <Button asChild className="gap-2 self-start sm:self-auto">
            <Link to="/referentials/clients/new">
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{t("referentials:customers.newButton")}</span>
            </Link>
          </Button>
        </Can>
      </div>

      {/* Filters & DataTable Card */}
      <Card>
        <CardHeader className="pb-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <div className="relative">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={t("referentials:customers.searchPlaceholder")}
                className="ps-9"
              />
            </div>

            <select
              aria-label={t("referentials:customers.columns.category")}
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("referentials:customers.allCategories")}</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.code} — {isAr && cat.libelle_ar ? cat.libelle_ar : cat.libelle_fr}
                </option>
              ))}
            </select>

            <select
              aria-label={t("referentials:customers.columns.sector")}
              value={sectorFilter}
              onChange={(e) => {
                setSectorFilter(e.target.value);
                setPage(1);
              }}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("referentials:customers.allSectors")}</option>
              {sectors.map((sec) => (
                <option key={sec.id} value={sec.id}>
                  {sec.code} — {isAr && sec.libelle_ar ? sec.libelle_ar : sec.libelle_fr}
                </option>
              ))}
            </select>

            <select
              aria-label={t("referentials:customers.columns.status")}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as CustomerStatus | "");
                setPage(1);
              }}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("referentials:customers.allStatuses")}</option>
              {(["ACTIF", "INACTIF", "BLOQUE_RECOUVREMENT", "CONTENTIEUX"] as const).map((st) => (
                <option key={st} value={st}>
                  {t(`referentials:customers.statuses.${st}`)}
                </option>
              ))}
            </select>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {customersQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : customersQuery.isError ? (
            <ErrorState onRetry={() => void customersQuery.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState
              title={t("referentials:customers.emptyTitle")}
              description={t("referentials:customers.emptyDescription")}
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("referentials:customers.columns.code")}</TableHead>
                      <TableHead>{t("referentials:customers.columns.name")}</TableHead>
                      <TableHead>{t("referentials:customers.columns.taxId")}</TableHead>
                      <TableHead>{t("referentials:customers.columns.category")}</TableHead>
                      <TableHead>{t("referentials:customers.columns.sector")}</TableHead>
                      <TableHead>{t("referentials:customers.columns.credit")}</TableHead>
                      <TableHead>{t("referentials:customers.columns.fiscal")}</TableHead>
                      <TableHead>{t("referentials:customers.columns.status")}</TableHead>
                      <TableHead className="text-end">
                        {t("referentials:customers.columns.actions")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((item) => {
                      const isWorkflowLocked =
                        item.statut === "BLOQUE_RECOUVREMENT" || item.statut === "CONTENTIEUX";
                      const catLabel =
                        isAr && item.categorie_client.libelle_ar
                          ? item.categorie_client.libelle_ar
                          : item.categorie_client.libelle_fr;
                      const secLabel =
                        isAr && item.secteur_zone.libelle_ar
                          ? item.secteur_zone.libelle_ar
                          : item.secteur_zone.libelle_fr;
                      const client360Url = `/clients/${encodeURIComponent(item.id)}`;
                      const editUrl = `/referentials/clients/${encodeURIComponent(item.id)}/edit`;
                      const rowTargetUrl = canManage ? editUrl : client360Url;

                      return (
                        <TableRow
                          key={item.id}
                          onClick={() => navigate(rowTargetUrl)}
                          className="cursor-pointer hover:bg-muted/50"
                        >
                          <TableCell
                            dir="ltr"
                            className="font-mono text-sm font-semibold tabular-nums"
                          >
                            <Link
                              to={rowTargetUrl}
                              onClick={(e) => e.stopPropagation()}
                              className="text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              {item.code_client}
                            </Link>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <Link
                                to={rowTargetUrl}
                                onClick={(e) => e.stopPropagation()}
                                className="font-medium text-foreground hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                {item.raison_sociale}
                              </Link>
                              <span dir="ltr" className="text-xs text-muted-foreground">
                                {item.email_facturation}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span dir="ltr" className="font-mono text-sm tabular-nums">
                                {item.matricule_fiscal}
                              </span>
                              {item.registre_rne ? (
                                <span
                                  dir="ltr"
                                  className="font-mono text-xs text-muted-foreground tabular-nums"
                                >
                                  {item.registre_rne}
                                </span>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1">
                              <span className="text-sm">{catLabel}</span>
                              <Badge
                                variant={riskLevelBadgeVariant[item.niveau_risque]}
                                className="w-fit"
                              >
                                {t(
                                  `referentials:customerCategories.riskLevels.${item.niveau_risque}`
                                )}
                              </Badge>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span dir="ltr" className="font-mono text-xs text-muted-foreground">
                                {item.secteur_zone.code}
                              </span>
                              <span className="text-sm">{secLabel}</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col font-mono text-xs tabular-nums" dir="ltr">
                              <span className="font-semibold text-foreground">
                                {item.encours_autorise_tnd} TND
                              </span>
                              <span className="text-muted-foreground">
                                {item.encours_consomme_tnd} TND
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {item.exonere_tva ? (
                                <Badge variant="info">
                                  {t("referentials:customers.badges.vatSuspended")}
                                </Badge>
                              ) : null}
                              {item.fodec_exempt ? (
                                <Badge variant="outline">
                                  {t("referentials:customers.badges.fodecExempt")}
                                </Badge>
                              ) : null}
                              {item.stamp_duty_exempt ? (
                                <Badge variant="outline">
                                  {t("referentials:customers.badges.stampExempt")}
                                </Badge>
                              ) : null}
                              {!item.exonere_tva &&
                              !item.fodec_exempt &&
                              !item.stamp_duty_exempt ? (
                                <span className="text-xs text-muted-foreground">—</span>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={customerStatusBadgeVariant[item.statut]}
                              className="gap-1"
                            >
                              {isWorkflowLocked ? (
                                <Lock className="h-3 w-3" aria-hidden="true" />
                              ) : null}
                              <span>{t(`referentials:customers.statuses.${item.statut}`)}</span>
                            </Badge>
                          </TableCell>
                          <TableCell
                            className="text-end"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                asChild
                                variant="ghost"
                                size="icon"
                                title={t("referentials:customers.actions.view360")}
                                aria-label={t("referentials:customers.actions.view360")}
                              >
                                <Link to={client360Url}>
                                  <Eye className="h-4 w-4" aria-hidden="true" />
                                </Link>
                              </Button>

                              <Can permission="customers:manage">
                                <Button
                                  asChild
                                  variant="ghost"
                                  size="icon"
                                  title={t("referentials:customers.actions.editProfile")}
                                  aria-label={t("referentials:customers.actions.editProfile")}
                                >
                                  <Link to={editUrl}>
                                    <Pencil className="h-4 w-4" aria-hidden="true" />
                                  </Link>
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  disabled={isWorkflowLocked}
                                  title={
                                    isWorkflowLocked
                                      ? t("referentials:customers.badges.workflowLocked")
                                      : item.statut === "ACTIF"
                                        ? t("referentials:customers.actions.deactivate")
                                        : t("referentials:customers.actions.activate")
                                  }
                                  aria-label={
                                    item.statut === "ACTIF"
                                      ? t("referentials:customers.actions.deactivate")
                                      : t("referentials:customers.actions.activate")
                                  }
                                  onClick={() => setStatusTarget(item)}
                                >
                                  <Power className="h-4 w-4" aria-hidden="true" />
                                </Button>
                              </Can>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination */}
              <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
                <p className="text-xs text-muted-foreground tabular-nums">
                  {t("common:states.pagination", {
                    page: meta.page,
                    totalPages: meta.total_pages,
                    total: meta.total
                  })}
                </p>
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
                    onClick={() => setPage((p) => Math.min(meta.total_pages, p + 1))}
                  >
                    {t("common:actions.next")}
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Status Confirmation Dialog */}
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
                ? t("referentials:customers.statusConfirm.deactivateTitle", {
                    code: statusTarget.code_client
                  })
                : t("referentials:customers.statusConfirm.activateTitle", {
                    code: statusTarget?.code_client ?? ""
                  })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {statusTarget?.statut === "ACTIF"
                ? t("referentials:customers.statusConfirm.deactivateDescription")
                : t("referentials:customers.statusConfirm.activateDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmToggleStatus()}>
              {statusTarget?.statut === "ACTIF"
                ? t("referentials:customers.actions.deactivate")
                : t("referentials:customers.actions.activate")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
