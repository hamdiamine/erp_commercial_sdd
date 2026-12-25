import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AlertTriangle, Coins, PackageCheck, Search, SlidersHorizontal } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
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
import {
  useCreateStockAdjustmentMutation,
  useStockLevelsQuery,
  useWarehousesQuery
} from "../../features/inventory/hooks.js";
import type { StockAlertStatus } from "../../features/inventory/types.js";
import { useCatalogItemsListQuery } from "../../features/referentials/catalog-hooks.js";
import { ApiError } from "../../lib/api-client.js";

const alertBadgeVariant: Record<StockAlertStatus, "success" | "warning" | "danger"> = {
  OK: "success",
  SOUS_SEUIL: "warning",
  RUPTURE: "danger",
  NEGATIF: "danger"
};

const adjustmentFormSchema = z.object({
  depot_id: z.string().uuid(),
  article_id: z.string().uuid(),
  sens: z.enum(["ENTREE", "SORTIE"]),
  quantite: z.string().trim().regex(/^\d+(\.\d{1,3})?$/),
  cout_unitaire_tnd: z
    .union([z.string().trim().regex(/^\d+(\.\d{1,3})?$/), z.literal("")])
    .optional(),
  motif: z.string().trim().min(5).max(500)
});

type AdjustmentFormValues = z.infer<typeof adjustmentFormSchema>;

export function StockLevelsPage() {
  const { t, i18n } = useTranslation(["inventory", "common", "errors"]);
  const isAr = i18n.language === "ar";

  const [depotId, setDepotId] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [alertOnly, setAlertOnly] = React.useState(false);
  const [page, setPage] = React.useState(1);
  const [adjustOpen, setAdjustOpen] = React.useState(false);

  const warehousesQuery = useWarehousesQuery({ statut: "ACTIF" });
  const articlesQuery = useCatalogItemsListQuery("ACTIF");
  const stockQuery = useStockLevelsQuery({
    ...(depotId ? { depot_id: depotId } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(alertOnly ? { alert_only: true } : {}),
    page,
    limit: 25
  });

  const adjustMut = useCreateStockAdjustmentMutation();

  const warehouses = React.useMemo(() => warehousesQuery.data ?? [], [warehousesQuery.data]);
  const defaultWarehouse = React.useMemo(
    () => warehouses.find((w) => w.est_defaut) ?? warehouses[0] ?? null,
    [warehouses]
  );
  const stockedArticles = React.useMemo(
    () =>
      (articlesQuery.data ?? []).filter(
        (a) => (a.mode_gestion_stock ?? "NON_STOCKE") !== "NON_STOCKE"
      ),
    [articlesQuery.data]
  );

  const form = useForm<AdjustmentFormValues>({
    resolver: zodResolver(adjustmentFormSchema),
    defaultValues: {
      depot_id: "",
      article_id: "",
      sens: "ENTREE",
      quantite: "",
      cout_unitaire_tnd: "",
      motif: ""
    }
  });

  const watchedSens = form.watch("sens");

  const openAdjustDialog = () => {
    form.reset({
      depot_id: depotId || defaultWarehouse?.id || "",
      article_id: stockedArticles[0]?.id ?? "",
      sens: "ENTREE",
      quantite: "",
      cout_unitaire_tnd: "",
      motif: ""
    });
    setAdjustOpen(true);
  };

  const resolveApiError = (err: unknown): string => {
    if (err instanceof ApiError) {
      const key = `errors:api.${err.code}`;
      const translated = t(key);
      return translated !== key ? translated : err.message;
    }
    return t("errors:api.UNKNOWN");
  };

  const onSubmitAdjustment = async (values: AdjustmentFormValues) => {
    try {
      const res = await adjustMut.mutateAsync({
        depot_id: values.depot_id,
        article_id: values.article_id,
        sens: values.sens,
        quantite: values.quantite,
        ...(values.sens === "ENTREE" && values.cout_unitaire_tnd?.trim()
          ? { cout_unitaire_tnd: values.cout_unitaire_tnd.trim() }
          : {}),
        motif: values.motif.trim()
      });

      if (res.warnings.length > 0) {
        const first = res.warnings[0];
        toast.warning(t("inventory:stock.adjustment.negativeWarningTitle"), {
          description: t("inventory:stock.adjustment.negativeWarningDescription", {
            stock: first?.stock_apres ?? ""
          })
        });
      } else {
        toast.success(t("inventory:stock.adjustment.createdToast"));
      }
      setAdjustOpen(false);
    } catch (err) {
      toast.error(resolveApiError(err));
    }
  };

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
          <Button type="button" onClick={openAdjustDialog} className="gap-2">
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

      {/* Manual Stock Adjustment Dialog */}
      <Dialog open={adjustOpen} onOpenChange={setAdjustOpen}>
        <DialogContent closeLabel={t("common:actions.close")}>
          <DialogHeader>
            <DialogTitle>{t("inventory:stock.adjustment.title")}</DialogTitle>
            <DialogDescription>{t("inventory:stock.adjustment.description")}</DialogDescription>
          </DialogHeader>

          {stockedArticles.length === 0 ? (
            <p className="rounded-md border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
              {t("inventory:stock.adjustment.noStockedArticles")}
            </p>
          ) : (
            <form onSubmit={form.handleSubmit(onSubmitAdjustment)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="adj-depot" required>
                  {t("inventory:stock.adjustment.warehouse")}
                </Label>
                <select
                  id="adj-depot"
                  aria-required="true"
                  disabled={adjustMut.isPending}
                  {...form.register("depot_id")}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">{t("inventory:stock.adjustment.selectWarehouse")}</option>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} — {isAr && w.libelle_ar ? w.libelle_ar : w.libelle_fr}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="adj-article" required>
                  {t("inventory:stock.adjustment.article")}
                </Label>
                <select
                  id="adj-article"
                  aria-required="true"
                  disabled={adjustMut.isPending}
                  {...form.register("article_id")}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">{t("inventory:stock.adjustment.selectArticle")}</option>
                  {stockedArticles.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {isAr && a.designation_ar ? a.designation_ar : a.designation_fr}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="adj-sens" required>
                    {t("inventory:stock.adjustment.direction")}
                  </Label>
                  <select
                    id="adj-sens"
                    aria-required="true"
                    disabled={adjustMut.isPending}
                    {...form.register("sens")}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="ENTREE">{t("inventory:stock.movements.directions.ENTREE")}</option>
                    <option value="SORTIE">{t("inventory:stock.movements.directions.SORTIE")}</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="adj-qty" required>
                    {t("inventory:stock.adjustment.quantity")}
                  </Label>
                  <Input
                    id="adj-qty"
                    type="number"
                    step="0.001"
                    min="0.001"
                    dir="ltr"
                    className="tabular-nums"
                    aria-required="true"
                    disabled={adjustMut.isPending}
                    {...form.register("quantite")}
                  />
                </div>
              </div>

              {watchedSens === "ENTREE" && (
                <div className="space-y-1.5">
                  <Label htmlFor="adj-cost">{t("inventory:stock.adjustment.unitCost")}</Label>
                  <Input
                    id="adj-cost"
                    type="number"
                    step="0.001"
                    min="0"
                    dir="ltr"
                    className="tabular-nums"
                    disabled={adjustMut.isPending}
                    {...form.register("cout_unitaire_tnd")}
                  />
                  <p className="text-xs text-muted-foreground">
                    {t("inventory:stock.adjustment.unitCostHint")}
                  </p>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="adj-motif" required>
                  {t("inventory:stock.adjustment.motif")}
                </Label>
                <Input
                  id="adj-motif"
                  aria-required="true"
                  placeholder={t("inventory:stock.adjustment.motifPlaceholder")}
                  disabled={adjustMut.isPending}
                  {...form.register("motif")}
                />
              </div>

              <RequiredFieldsLegend />

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAdjustOpen(false)}
                  disabled={adjustMut.isPending}
                >
                  {t("common:actions.cancel")}
                </Button>
                <Button type="submit" disabled={adjustMut.isPending}>
                  {adjustMut.isPending
                    ? t("common:actions.saving")
                    : t("inventory:stock.adjustment.submit")}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
