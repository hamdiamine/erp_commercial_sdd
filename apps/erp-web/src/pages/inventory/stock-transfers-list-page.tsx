import * as React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeftRight, Plus, Search } from "lucide-react";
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
  useStockTransfersQuery,
  useWarehousesQuery
} from "../../features/inventory/hooks.js";
import type { StockTransferStatus } from "../../features/inventory/types.js";

const statusVariant: Record<StockTransferStatus, "secondary" | "success" | "danger"> = {
  BROUILLON: "secondary",
  VALIDE: "success",
  ANNULE: "danger"
};

export function StockTransfersListPage() {
  const { t, i18n } = useTranslation(["inventory", "common", "errors"]);
  const isAr = i18n.language === "ar";
  const navigate = useNavigate();

  const [search, setSearch] = React.useState("");
  const [statut, setStatut] = React.useState<StockTransferStatus | "">("");
  const [sourceId, setSourceId] = React.useState("");
  const [destId, setDestId] = React.useState("");
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [page, setPage] = React.useState(1);

  const warehousesQuery = useWarehousesQuery({});
  const transfersQuery = useStockTransfersQuery({
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(statut ? { statut } : {}),
    ...(sourceId ? { depot_source_id: sourceId } : {}),
    ...(destId ? { depot_destination_id: destId } : {}),
    ...(dateFrom ? { date_from: dateFrom } : {}),
    ...(dateTo ? { date_to: dateTo } : {}),
    page,
    limit: 20
  });

  const warehouses = warehousesQuery.data ?? [];
  const rows = transfersQuery.data?.data ?? [];
  const meta = transfersQuery.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-start">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("inventory:stock.transfers.title")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("inventory:stock.transfers.subtitle")}
          </p>
        </div>

        <Can permission="stock_transfer:create">
          <Button
            type="button"
            onClick={() => navigate("/stock/transfers/new")}
            className="gap-2"
          >
            <Plus className="h-4 w-4" />
            <span>{t("inventory:stock.transfers.newTransfer")}</span>
          </Button>
        </Can>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-6">
            <div className="relative md:col-span-2">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={t("inventory:stock.transfers.searchPlaceholder")}
                className="ps-9"
              />
            </div>

            <select
              value={sourceId}
              onChange={(e) => {
                setSourceId(e.target.value);
                setPage(1);
              }}
              aria-label={t("inventory:stock.transfers.columns.source")}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("inventory:stock.transfers.allSources")}</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} — {isAr && w.libelle_ar ? w.libelle_ar : w.libelle_fr}
                </option>
              ))}
            </select>

            <select
              value={destId}
              onChange={(e) => {
                setDestId(e.target.value);
                setPage(1);
              }}
              aria-label={t("inventory:stock.transfers.columns.destination")}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("inventory:stock.transfers.allDestinations")}</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} — {isAr && w.libelle_ar ? w.libelle_ar : w.libelle_fr}
                </option>
              ))}
            </select>

            <select
              value={statut}
              onChange={(e) => {
                setStatut(e.target.value as StockTransferStatus | "");
                setPage(1);
              }}
              aria-label={t("inventory:stock.transfers.columns.status")}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("inventory:stock.transfers.allStatuses")}</option>
              <option value="BROUILLON">{t("inventory:stock.transfers.statuses.BROUILLON")}</option>
              <option value="VALIDE">{t("inventory:stock.transfers.statuses.VALIDE")}</option>
              <option value="ANNULE">{t("inventory:stock.transfers.statuses.ANNULE")}</option>
            </select>

            <div className="flex items-center gap-2">
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                aria-label={t("inventory:stock.movements.dateFrom")}
              />
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                aria-label={t("inventory:stock.movements.dateTo")}
              />
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {transfersQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : transfersQuery.isError ? (
            <ErrorState onRetry={() => void transfersQuery.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState
              title={t("inventory:stock.transfers.emptyTitle")}
              description={t("inventory:stock.transfers.emptyDescription")}
            />
          ) : (
            <div className="space-y-4">
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-start">
                        {t("inventory:stock.transfers.columns.number")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("inventory:stock.transfers.columns.date")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("inventory:stock.transfers.columns.source")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("inventory:stock.transfers.columns.destination")}
                      </TableHead>
                      <TableHead className="text-end">
                        {t("inventory:stock.transfers.columns.linesCount")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("inventory:stock.transfers.columns.status")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.id} className="hover:bg-muted/50">
                        <TableCell>
                          <Link
                            to={`/stock/transfers/${row.id}`}
                            dir="ltr"
                            className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold tabular-nums text-primary hover:underline"
                          >
                            <ArrowLeftRight className="h-3.5 w-3.5" />
                            <span>{row.numero_transfert}</span>
                          </Link>
                        </TableCell>
                        <TableCell>
                          <span dir="ltr" className="font-mono text-sm tabular-nums">
                            {row.date_transfert}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm text-foreground">
                            {isAr && row.depot_source.libelle_ar
                              ? row.depot_source.libelle_ar
                              : row.depot_source.libelle_fr}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm text-foreground">
                            {isAr && row.depot_destination.libelle_ar
                              ? row.depot_destination.libelle_ar
                              : row.depot_destination.libelle_fr}
                          </span>
                        </TableCell>
                        <TableCell className="text-end">
                          <span dir="ltr" className="font-mono text-sm tabular-nums">
                            {row.lignes.length}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge variant={statusVariant[row.statut]}>
                            {t(`inventory:stock.transfers.statuses.${row.statut}`)}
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
