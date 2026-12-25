import * as React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ClipboardCheck, Plus, Search } from "lucide-react";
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
import { Can } from "../../features/auth/can.js";
import {
  useStockInventoriesQuery,
  useWarehousesQuery
} from "../../features/inventory/hooks.js";
import type { StockInventoryStatus } from "../../features/inventory/types.js";

const statusVariant: Record<StockInventoryStatus, "secondary" | "warning" | "success" | "danger"> =
  {
    BROUILLON: "secondary",
    EN_COURS: "warning",
    VALIDE: "success",
    ANNULE: "danger"
  };

export function StockInventoriesListPage() {
  const { t, i18n } = useTranslation(["inventory", "common", "errors"]);
  const isAr = i18n.language === "ar";
  const navigate = useNavigate();

  const [search, setSearch] = React.useState("");
  const [depotId, setDepotId] = React.useState("");
  const [statut, setStatut] = React.useState<StockInventoryStatus | "">("");
  const [page, setPage] = React.useState(1);

  const warehousesQuery = useWarehousesQuery({});
  const inventoriesQuery = useStockInventoriesQuery({
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(depotId ? { depot_id: depotId } : {}),
    ...(statut ? { statut } : {}),
    page,
    limit: 20
  });

  const warehouses = warehousesQuery.data ?? [];
  const rows = inventoriesQuery.data?.data ?? [];
  const meta = inventoriesQuery.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-start">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("inventory:stock.inventories.title")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("inventory:stock.inventories.subtitle")}
          </p>
        </div>

        <Can permission="stock_inventory:create">
          <Button
            type="button"
            onClick={() => navigate("/stock/inventories/new")}
            className="gap-2"
          >
            <Plus className="h-4 w-4" />
            <span>{t("inventory:stock.inventories.newInventory")}</span>
          </Button>
        </Can>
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
                placeholder={t("inventory:stock.inventories.searchPlaceholder")}
                className="ps-9"
              />
            </div>

            <select
              value={depotId}
              onChange={(e) => {
                setDepotId(e.target.value);
                setPage(1);
              }}
              aria-label={t("inventory:stock.inventories.columns.warehouse")}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:w-64"
            >
              <option value="">{t("inventory:stock.levels.allWarehouses")}</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} — {isAr && w.libelle_ar ? w.libelle_ar : w.libelle_fr}
                </option>
              ))}
            </select>

            <select
              value={statut}
              onChange={(e) => {
                setStatut(e.target.value as StockInventoryStatus | "");
                setPage(1);
              }}
              aria-label={t("inventory:stock.inventories.columns.status")}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:w-48"
            >
              <option value="">{t("inventory:stock.inventories.allStatuses")}</option>
              <option value="BROUILLON">{t("inventory:stock.inventories.statuses.BROUILLON")}</option>
              <option value="EN_COURS">{t("inventory:stock.inventories.statuses.EN_COURS")}</option>
              <option value="VALIDE">{t("inventory:stock.inventories.statuses.VALIDE")}</option>
              <option value="ANNULE">{t("inventory:stock.inventories.statuses.ANNULE")}</option>
            </select>
          </div>
        </CardHeader>

        <CardContent>
          {inventoriesQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : inventoriesQuery.isError ? (
            <ErrorState onRetry={() => void inventoriesQuery.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState
              title={t("inventory:stock.inventories.emptyTitle")}
              description={t("inventory:stock.inventories.emptyDescription")}
            />
          ) : (
            <div className="space-y-4">
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-start">
                        {t("inventory:stock.inventories.columns.number")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("inventory:stock.inventories.columns.date")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("inventory:stock.inventories.columns.warehouse")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("inventory:stock.inventories.columns.scope")}
                      </TableHead>
                      <TableHead className="text-end">
                        {t("inventory:stock.inventories.columns.linesCount")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("inventory:stock.inventories.columns.status")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.id} className="hover:bg-muted/50">
                        <TableCell>
                          <Link
                            to={`/stock/inventories/${row.id}`}
                            dir="ltr"
                            className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold tabular-nums text-primary hover:underline"
                          >
                            <ClipboardCheck className="h-3.5 w-3.5" />
                            <span>{row.numero_inventaire}</span>
                          </Link>
                        </TableCell>
                        <TableCell>
                          <span dir="ltr" className="font-mono text-sm tabular-nums">
                            {row.date_inventaire}
                          </span>
                        </TableCell>
                        <TableCell>
                          {isAr && row.depot.libelle_ar
                            ? row.depot.libelle_ar
                            : row.depot.libelle_fr}
                        </TableCell>
                        <TableCell>
                          {t(`inventory:stock.inventories.scopes.${row.portee}`)}
                        </TableCell>
                        <TableCell className="text-end">
                          <span dir="ltr" className="font-mono text-sm tabular-nums">
                            {row.lignes.length}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge variant={statusVariant[row.statut]}>
                            {t(`inventory:stock.inventories.statuses.${row.statut}`)}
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
    </div>
  );
}
