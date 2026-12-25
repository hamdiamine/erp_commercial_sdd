import * as React from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, Coins, PackageCheck, Search, SlidersHorizontal } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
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
import { useStockLevelsQuery, useWarehousesQuery } from "../../features/inventory/hooks.js";
import type { StockAlertStatus } from "../../features/inventory/types.js";
import { useCatalogItemsListQuery } from "../../features/referentials/catalog-hooks.js";
import { ManualStockMovementDialog } from "./manual-stock-movement-dialog.js";

const alertBadgeVariant: Record<StockAlertStatus, "success" | "warning" | "danger"> = {
  OK: "success",
  SOUS_SEUIL: "warning",
  RUPTURE: "danger",
  NEGATIF: "danger"
};

export function StockLevelsPage() {
  const { t, i18n } = useTranslation(["inventory", "common", "errors"]);
  const isAr = i18n.language === "ar";

  const [depotId, setDepotId] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [alertOnly, setAlertOnly] = React.useState(false);
  const [viewMode, setViewMode] = React.useState<"realtime" | "fiscalYear">("realtime");
  const [exercice, setExercice] = React.useState<number>(() => new Date().getFullYear());
  const [page, setPage] = React.useState(1);
  const [manualOpen, setManualOpen] = React.useState(false);

  const warehousesQuery = useWarehousesQuery({ statut: "ACTIF" });
  const articlesQuery = useCatalogItemsListQuery("ACTIF");
  const stockQuery = useStockLevelsQuery({
    ...(depotId ? { depot_id: depotId } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(alertOnly ? { alert_only: true } : {}),
    ...(viewMode === "fiscalYear" ? { exercice } : {}),
    page,
    limit: 25
  });

  const warehouses = React.useMemo(() => warehousesQuery.data ?? [], [warehousesQuery.data]);
  const stockedArticles = React.useMemo(
    () =>
      (articlesQuery.data ?? []).filter(
        (a) => (a.mode_gestion_stock ?? "NON_STOCKE") !== "NON_STOCKE"
      ),
    [articlesQuery.data]
  );

  const rows = stockQuery.data?.data ?? [];
  const meta = stockQuery.data?.meta;
  const kpis = stockQuery.data?.kpis;
  const totalValuation = stockQuery.data?.total_valeur_stock_tnd ?? "0.000";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-start">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("inventory:stock.levels.title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("inventory:stock.levels.subtitle")}</p>
        </div>

        <Can permission="stock:adjust">
          <Button type="button" onClick={() => setManualOpen(true)} className="gap-2">
            <SlidersHorizontal className="h-4 w-4" />
            <span>{t("inventory:stock.levels.manualAdjustment")}</span>
          </Button>
        </Can>
      </div>

      {/* Synthetic KPIs */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("inventory:stock.levels.kpis.stockedLines")}
            </CardTitle>
            <PackageCheck className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p dir="ltr" className="text-2xl font-bold tabular-nums text-foreground">
              {kpis?.nb_articles_stockes ?? 0}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("inventory:stock.levels.kpis.alertLines")}
            </CardTitle>
            <AlertTriangle className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <p dir="ltr" className="text-2xl font-bold tabular-nums text-foreground">
              {(kpis?.nb_sous_seuil ?? 0) + (kpis?.nb_rupture_ou_negatif ?? 0)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("inventory:stock.levels.kpis.totalValuation")}
            </CardTitle>
            <Coins className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p dir="ltr" className="text-2xl font-bold tabular-nums text-foreground">
              {totalValuation} TND
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={t("inventory:stock.levels.searchPlaceholder")}
                className="ps-9"
              />
            </div>

            <select
              value={depotId}
              onChange={(e) => {
                setDepotId(e.target.value);
                setPage(1);
              }}
              aria-label={t("inventory:stock.levels.columns.warehouse")}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:w-64"
            >
              <option value="">{t("inventory:stock.levels.allWarehouses")}</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} — {isAr && w.libelle_ar ? w.libelle_ar : w.libelle_fr}
                </option>
              ))}
            </select>

            <label className="flex items-center gap-2 whitespace-nowrap text-sm text-foreground">
              <Checkbox
                checked={alertOnly}
                onCheckedChange={(checked) => {
                  setAlertOnly(checked === true);
                  setPage(1);
                }}
              />
              <span>{t("inventory:stock.levels.alertOnly")}</span>
            </label>

            <div className="flex items-center gap-2">
              <select
                value={viewMode}
                onChange={(e) => {
                  setViewMode(e.target.value as "realtime" | "fiscalYear");
                  setPage(1);
                }}
                aria-label={t("inventory:stock.levels.fiscalYearLabel")}
                className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="realtime">{t("inventory:stock.levels.modeRealtime")}</option>
                <option value="fiscalYear">{t("inventory:stock.levels.modeByFiscalYear")}</option>
              </select>

              {viewMode === "fiscalYear" && (
                <Input
                  type="number"
                  min={2000}
                  max={2100}
                  dir="ltr"
                  value={exercice}
                  onChange={(e) => {
                    const y = Number(e.target.value);
                    if (Number.isInteger(y)) {
                      setExercice(y);
                      setPage(1);
                    }
                  }}
                  className="w-24 font-mono tabular-nums"
                  aria-label={t("inventory:stock.levels.fiscalYearLabel")}
                />
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {stockQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : stockQuery.isError ? (
            <ErrorState onRetry={() => void stockQuery.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState
              title={t("inventory:stock.levels.emptyTitle")}
              description={t("inventory:stock.levels.emptyDescription")}
            />
          ) : (
            <div className="space-y-4">
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-start">
                        {t("inventory:stock.levels.columns.article")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("inventory:stock.levels.columns.warehouse")}
                      </TableHead>
                      {viewMode === "fiscalYear" ? (
                        <>
                          <TableHead className="text-end">
                            {t("inventory:stock.levels.columns.initialStock")}
                          </TableHead>
                          <TableHead className="text-end">
                            {t("inventory:stock.levels.columns.entries")}
                          </TableHead>
                          <TableHead className="text-end">
                            {t("inventory:stock.levels.columns.exits")}
                          </TableHead>
                          <TableHead className="text-end">
                            {t("inventory:stock.levels.columns.finalStock")}
                          </TableHead>
                        </>
                      ) : (
                        <>
                          <TableHead className="text-end">
                            {t("inventory:stock.levels.columns.physical")}
                          </TableHead>
                          <TableHead className="text-end">
                            {t("inventory:stock.levels.columns.reserved")}
                          </TableHead>
                          <TableHead className="text-end">
                            {t("inventory:stock.levels.columns.available")}
                          </TableHead>
                          <TableHead className="text-end">
                            {t("inventory:stock.levels.columns.alertThreshold")}
                          </TableHead>
                        </>
                      )}
                      <TableHead className="text-end">
                        {t("inventory:stock.levels.columns.cump")}
                      </TableHead>
                      <TableHead className="text-end">
                        {t("inventory:stock.levels.columns.valuation")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("inventory:stock.levels.columns.status")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell>
                          <div className="space-y-0.5">
                            <p dir="ltr" className="font-mono text-xs font-semibold tabular-nums">
                              {row.article.code}
                            </p>
                            <p className="text-sm text-foreground">
                              {isAr && row.article.designation_ar
                                ? row.article.designation_ar
                                : row.article.designation_fr}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm text-foreground">
                            {isAr && row.depot.libelle_ar
                              ? row.depot.libelle_ar
                              : row.depot.libelle_fr}
                          </span>
                        </TableCell>
                        {viewMode === "fiscalYear" ? (
                          <>
                            <TableCell className="text-end">
                              <span dir="ltr" className="font-mono text-sm tabular-nums">
                                {row.qte_initiale ?? "0.000"}
                              </span>
                            </TableCell>
                            <TableCell className="text-end">
                              <span dir="ltr" className="font-mono text-sm tabular-nums text-emerald-600 dark:text-emerald-400">
                                +{row.total_entrees ?? "0.000"}
                              </span>
                            </TableCell>
                            <TableCell className="text-end">
                              <span dir="ltr" className="font-mono text-sm tabular-nums text-destructive">
                                -{row.total_sorties ?? "0.000"}
                              </span>
                            </TableCell>
                            <TableCell className="text-end">
                              <span dir="ltr" className="font-mono text-sm font-semibold tabular-nums">
                                {row.qte_finale ?? row.qte_physique}
                              </span>
                            </TableCell>
                          </>
                        ) : (
                          <>
                            <TableCell className="text-end">
                              <span dir="ltr" className="font-mono text-sm tabular-nums">
                                {row.qte_physique}
                              </span>
                            </TableCell>
                            <TableCell className="text-end">
                              <span dir="ltr" className="font-mono text-sm tabular-nums text-muted-foreground">
                                {row.qte_reservee}
                              </span>
                            </TableCell>
                            <TableCell className="text-end">
                              <span dir="ltr" className="font-mono text-sm font-semibold tabular-nums">
                                {row.qte_disponible}
                              </span>
                            </TableCell>
                            <TableCell className="text-end">
                              <span dir="ltr" className="font-mono text-xs tabular-nums text-muted-foreground">
                                {row.article.seuil_alerte_stock ?? "—"}
                              </span>
                            </TableCell>
                          </>
                        )}
                        <TableCell className="text-end">
                          <span dir="ltr" className="font-mono text-sm tabular-nums">
                            {row.cump_tnd}
                          </span>
                        </TableCell>
                        <TableCell className="text-end">
                          <span dir="ltr" className="font-mono text-sm font-semibold tabular-nums">
                            {row.valeur_stock_tnd}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge variant={alertBadgeVariant[row.statut_alerte]}>
                            {t(`inventory:stock.levels.statuses.${row.statut_alerte}`)}
                          </Badge>
                        </TableCell>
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

      <ManualStockMovementDialog
        open={manualOpen}
        onOpenChange={setManualOpen}
        warehouses={warehouses}
        stockedArticles={stockedArticles}
        defaultDepotId={depotId}
      />
    </div>
  );
}
