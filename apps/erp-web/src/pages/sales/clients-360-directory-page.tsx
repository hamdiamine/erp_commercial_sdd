import * as React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, Lock, Search, UserCheck } from "lucide-react";
import {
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
import { useCustomerCategoriesQuery } from "../../features/referentials/customer-categories-hooks.js";
import { useCustomersQuery } from "../../features/referentials/customers-hooks.js";
import type { CustomerStatus, RiskLevel } from "../../features/referentials/types.js";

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

export function Clients360DirectoryPage() {
  const { t, i18n } = useTranslation(["referentials", "common"]);
  const isAr = i18n.language === "ar";
  const navigate = useNavigate();
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  const [search, setSearch] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<CustomerStatus | "">("");
  const [page, setPage] = React.useState(1);

  React.useEffect(() => {
    searchInputRef.current?.focus();
  }, []);

  const customersQuery = useCustomersQuery({
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(categoryFilter ? { categorie_client_id: categoryFilter } : {}),
    ...(statusFilter ? { statut: statusFilter } : {}),
    page,
    limit: 20
  });

  const categoriesQuery = useCustomerCategoriesQuery({ statut: "ACTIF" });
  const categories = React.useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);

  const rows = customersQuery.data?.data ?? [];
  const meta = customersQuery.data?.meta ?? { page: 1, limit: 20, total: 0, total_pages: 1 };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-foreground">
          <UserCheck className="h-6 w-6 text-primary" aria-hidden="true" />
          <span>{t("referentials:client360.directory.title")}</span>
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("referentials:client360.directory.subtitle")}
        </p>
      </div>

      {/* Auto-focused search + Pilotage DataTable */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                ref={searchInputRef}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={t("referentials:client360.directory.searchPlaceholder")}
                aria-label={t("referentials:client360.directory.searchPlaceholder")}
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
              title={t("referentials:client360.directory.emptyTitle")}
              description={t("referentials:client360.directory.emptyDescription")}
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
                      <TableHead>{t("referentials:customers.columns.credit")}</TableHead>
                      <TableHead>{t("referentials:customers.columns.status")}</TableHead>
                      <TableHead className="w-10 text-end" />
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
                      const client360Url = `/clients/${encodeURIComponent(item.id)}`;

                      return (
                        <TableRow
                          key={item.id}
                          onClick={() => navigate(client360Url)}
                          className="cursor-pointer hover:bg-muted/50"
                        >
                          <TableCell
                            dir="ltr"
                            className="font-mono text-sm font-semibold tabular-nums"
                          >
                            <Link
                              to={client360Url}
                              onClick={(e) => e.stopPropagation()}
                              className="text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              {item.code_client}
                            </Link>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <Link
                                to={client360Url}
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
                            <span dir="ltr" className="font-mono text-sm tabular-nums">
                              {item.matricule_fiscal}
                            </span>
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
                          <TableCell className="text-end">
                            <ArrowRight
                              className="inline-block h-4 w-4 text-muted-foreground rtl:rotate-180"
                              aria-hidden="true"
                            />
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
    </div>
  );
}
