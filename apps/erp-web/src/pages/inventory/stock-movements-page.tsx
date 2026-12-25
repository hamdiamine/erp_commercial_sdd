import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ArrowDownLeft, ArrowUpRight, RotateCcw, SlidersHorizontal } from "lucide-react";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@repo/ui";
import { DocumentReferenceLink } from "../../components/document-links/document-reference-link.js";
import { EmptyState, ErrorState } from "../../components/page-states.js";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import { Can } from "../../features/auth/can.js";
import {
  useReverseStockMovementMutation,
  useStockMovementsQuery,
  useWarehousesQuery
} from "../../features/inventory/hooks.js";
import type {
  StockMovementDirection,
  StockMovementItem,
  StockMovementType
} from "../../features/inventory/types.js";
import { useCatalogItemsListQuery } from "../../features/referentials/catalog-hooks.js";
import { ApiError } from "../../lib/api-client.js";
import { DOCUMENT_LINK_REGISTRY, type DocumentLinkType } from "../../lib/document-links.js";
import { ManualStockMovementDialog } from "./manual-stock-movement-dialog.js";

const MOVEMENT_TYPES: readonly StockMovementType[] = [
  "INITIALISATION",
  "ENTREE_ACHAT",
  "RETOUR_CLIENT",
  "TRANSFERT_ENTREE",
  "INVENTAIRE_PLUS",
  "ANNULATION_SORTIE",
  "AJUSTEMENT_ENTREE",
  "LIVRAISON",
  "CONSOMMATION",
  "RETOUR_FOURNISSEUR",
  "TRANSFERT_SORTIE",
  "INVENTAIRE_MOINS",
  "ANNULATION_ENTREE",
  "AJUSTEMENT_SORTIE"
];

const MANUAL_MOVEMENT_TYPE_SET: ReadonlySet<StockMovementType> = new Set<StockMovementType>([
  "INITIALISATION",
  "CONSOMMATION",
  "AJUSTEMENT_ENTREE",
  "AJUSTEMENT_SORTIE"
]);

const REVERSAL_MOVEMENT_TYPE_SET: ReadonlySet<StockMovementType> = new Set<StockMovementType>([
  "ANNULATION_SORTIE",
  "ANNULATION_ENTREE"
]);

const reverseFormSchema = z.object({
  motif: z.string().trim().min(5).max(500),
  date_mouvement: z.string().optional()
});

type ReverseFormValues = z.infer<typeof reverseFormSchema>;

function isLinkableDocType(docType: string): docType is DocumentLinkType {
  return docType in DOCUMENT_LINK_REGISTRY;
}

function getMovementBadgeVariant(
  type: StockMovementType,
  sens: StockMovementDirection
): "success" | "warning" | "secondary" {
  if (REVERSAL_MOVEMENT_TYPE_SET.has(type)) {
    return "secondary";
  }
  return sens === "ENTREE" ? "success" : "warning";
}

export function StockMovementsPage() {
  const { t, i18n } = useTranslation(["inventory", "common", "errors"]);
  const isAr = i18n.language === "ar";

  const [depotId, setDepotId] = React.useState("");
  const [articleId, setArticleId] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState<StockMovementType | "">("");
  const [sensFilter, setSensFilter] = React.useState<StockMovementDirection | "">("");
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [page, setPage] = React.useState(1);

  const [manualOpen, setManualOpen] = React.useState(false);
  const [reverseTarget, setReverseTarget] = React.useState<StockMovementItem | null>(null);

  const warehousesQuery = useWarehousesQuery({});
  const activeWarehousesQuery = useWarehousesQuery({ statut: "ACTIF" });
  const articlesQuery = useCatalogItemsListQuery();
  const activeArticlesQuery = useCatalogItemsListQuery("ACTIF");
  const movementsQuery = useStockMovementsQuery({
    ...(depotId ? { depot_id: depotId } : {}),
    ...(articleId ? { article_id: articleId } : {}),
    ...(typeFilter ? { type_mouvement: typeFilter } : {}),
    ...(sensFilter ? { sens: sensFilter } : {}),
    ...(dateFrom ? { date_from: dateFrom } : {}),
    ...(dateTo ? { date_to: dateTo } : {}),
    page,
    limit: 25
  });

  const reverseMut = useReverseStockMovementMutation();

  const reverseForm = useForm<ReverseFormValues>({
    resolver: zodResolver(reverseFormSchema),
    defaultValues: {
      motif: "",
      date_mouvement: ""
    }
  });

  const stockedArticles = React.useMemo(
    () =>
      (activeArticlesQuery.data ?? []).filter(
        (a) => (a.mode_gestion_stock ?? "NON_STOCKE") !== "NON_STOCKE"
      ),
    [activeArticlesQuery.data]
  );

  const openReverseDialog = (movement: StockMovementItem) => {
    reverseForm.reset({ motif: "", date_mouvement: "" });
    setReverseTarget(movement);
  };

  const resolveApiError = (err: unknown): string => {
    if (err instanceof ApiError) {
      const key = `errors:api.${err.code}`;
      const translated = t(key);
      return translated !== key ? translated : err.message;
    }
    return t("errors:api.UNKNOWN");
  };

  const onSubmitReverse = async (values: ReverseFormValues) => {
    if (!reverseTarget) return;
    try {
      const dateIso =
        values.date_mouvement && /^\d{4}-\d{2}-\d{2}$/.test(values.date_mouvement)
          ? `${values.date_mouvement}T12:00:00.000Z`
          : undefined;

      const res = await reverseMut.mutateAsync({
        id: reverseTarget.id,
        input: {
          motif: values.motif.trim(),
          ...(dateIso ? { date_mouvement: dateIso } : {})
        }
      });

      if (res.warnings.length > 0) {
        const first = res.warnings[0];
        toast.warning(t("inventory:stock.adjustment.negativeWarningTitle"), {
          description: t("inventory:stock.adjustment.negativeWarningDescription", {
            stock: first?.stock_apres ?? ""
          })
        });
      } else {
        toast.success(t("inventory:stock.movements.reversal.createdToast"));
      }
      setReverseTarget(null);
    } catch (err) {
      toast.error(resolveApiError(err));
    }
  };

  const rows = movementsQuery.data?.data ?? [];
  const meta = movementsQuery.data?.meta;

  const formatDateTime = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(isAr ? "ar-TN" : "fr-TN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-start">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("inventory:stock.movements.title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("inventory:stock.movements.subtitle")}</p>
        </div>

        <Can permission="stock:adjust">
          <Button type="button" onClick={() => setManualOpen(true)} className="gap-2">
            <SlidersHorizontal className="h-4 w-4" />
            <span>{t("inventory:stock.movements.manualMovementAction")}</span>
          </Button>
        </Can>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <select
              value={depotId}
              onChange={(e) => {
                setDepotId(e.target.value);
                setPage(1);
              }}
              aria-label={t("inventory:stock.movements.columns.warehouse")}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("inventory:stock.movements.allWarehouses")}</option>
              {(warehousesQuery.data ?? []).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} — {isAr && w.libelle_ar ? w.libelle_ar : w.libelle_fr}
                </option>
              ))}
            </select>

            <select
              value={articleId}
              onChange={(e) => {
                setArticleId(e.target.value);
                setPage(1);
              }}
              aria-label={t("inventory:stock.movements.columns.article")}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("inventory:stock.movements.allArticles")}</option>
              {(articlesQuery.data ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {isAr && a.designation_ar ? a.designation_ar : a.designation_fr}
                </option>
              ))}
            </select>

            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as StockMovementType | "");
                setPage(1);
              }}
              aria-label={t("inventory:stock.movements.columns.type")}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("inventory:stock.movements.allTypes")}</option>
              {MOVEMENT_TYPES.map((mt) => (
                <option key={mt} value={mt}>
                  {t(`inventory:stock.movements.types.${mt}`)}
                </option>
              ))}
            </select>

            <select
              value={sensFilter}
              onChange={(e) => {
                setSensFilter(e.target.value as StockMovementDirection | "");
                setPage(1);
              }}
              aria-label={t("inventory:stock.movements.columns.directionQty")}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("inventory:stock.movements.allDirections")}</option>
              <option value="ENTREE">{t("inventory:stock.movements.directions.ENTREE")}</option>
              <option value="SORTIE">{t("inventory:stock.movements.directions.SORTIE")}</option>
            </select>

            <div className="flex items-center gap-1.5">
              <Label htmlFor="mvt-from" className="shrink-0 text-xs text-muted-foreground">
                {t("inventory:stock.movements.dateFrom")}
              </Label>
              <Input
                id="mvt-from"
                type="date"
                dir="ltr"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="flex items-center gap-1.5">
              <Label htmlFor="mvt-to" className="shrink-0 text-xs text-muted-foreground">
                {t("inventory:stock.movements.dateTo")}
              </Label>
              <Input
                id="mvt-to"
                type="date"
                dir="ltr"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {movementsQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : movementsQuery.isError ? (
            <ErrorState onRetry={() => void movementsQuery.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState
              title={t("inventory:stock.movements.emptyTitle")}
              description={t("inventory:stock.movements.emptyDescription")}
            />
          ) : (
            <div className="space-y-4">
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-start">
                        {t("inventory:stock.movements.columns.date")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("inventory:stock.movements.columns.type")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("inventory:stock.movements.columns.warehouse")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("inventory:stock.movements.columns.article")}
                      </TableHead>
                      <TableHead className="text-end">
                        {t("inventory:stock.movements.columns.directionQty")}
                      </TableHead>
                      <TableHead className="text-end">
                        {t("inventory:stock.movements.columns.unitCost")}
                      </TableHead>
                      <TableHead className="text-end">
                        {t("inventory:stock.movements.columns.totalValue")}
                      </TableHead>
                      <TableHead className="text-end">
                        {t("inventory:stock.movements.columns.cumpAfter")}
                      </TableHead>
                      <TableHead className="text-end">
                        {t("inventory:stock.movements.columns.stockAfter")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("inventory:stock.movements.columns.sourceDoc")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("inventory:stock.movements.columns.motif")}
                      </TableHead>
                      <TableHead className="text-end">
                        {t("inventory:stock.movements.columns.actions")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((m) => {
                      const isEntry = m.sens === "ENTREE";
                      const canManuallyReverse =
                        MANUAL_MOVEMENT_TYPE_SET.has(m.type_mouvement) &&
                        !m.reversed_by_movement_id;

                      return (
                        <TableRow key={m.id}>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                            <span dir="ltr" className="tabular-nums">
                              {formatDateTime(m.date_mouvement)}
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col items-start gap-1">
                              <Badge variant={getMovementBadgeVariant(m.type_mouvement, m.sens)}>
                                {t(`inventory:stock.movements.types.${m.type_mouvement}`)}
                              </Badge>
                              {m.mouvement_origine_id && (
                                <span
                                  dir="ltr"
                                  className="font-mono text-[11px] text-muted-foreground tabular-nums"
                                >
                                  {t("inventory:stock.movements.reversal.reversesOrigin", {
                                    ref: m.mouvement_origine_id.slice(0, 8)
                                  })}
                                </span>
                              )}
                              {m.reversed_by_movement_id && (
                                <Badge variant="outline" className="text-[11px]">
                                  {t("inventory:stock.movements.reversal.reversedBadge")}
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-sm text-foreground">
                            {isAr && m.depot.libelle_ar ? m.depot.libelle_ar : m.depot.libelle_fr}
                          </TableCell>
                          <TableCell>
                            <div className="space-y-0.5">
                              <p dir="ltr" className="font-mono text-xs font-semibold tabular-nums">
                                {m.article.code}
                              </p>
                              <p className="max-w-[200px] truncate text-xs text-muted-foreground">
                                {isAr && m.article.designation_ar
                                  ? m.article.designation_ar
                                  : m.article.designation_fr}
                              </p>
                            </div>
                          </TableCell>
                          <TableCell className="text-end">
                            <span
                              dir="ltr"
                              className={`inline-flex items-center gap-1 font-mono text-sm font-semibold tabular-nums ${
                                isEntry ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"
                              }`}
                            >
                              {isEntry ? (
                                <ArrowDownLeft className="h-3.5 w-3.5" />
                              ) : (
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              )}
                              {isEntry ? `+${m.quantite}` : `-${m.quantite}`}
                            </span>
                          </TableCell>
                          <TableCell className="text-end">
                            <span dir="ltr" className="font-mono text-sm tabular-nums">
                              {m.cout_unitaire_tnd}
                            </span>
                          </TableCell>
                          <TableCell className="text-end">
                            <span dir="ltr" className="font-mono text-sm tabular-nums">
                              {m.valeur_totale_tnd}
                            </span>
                          </TableCell>
                          <TableCell className="text-end">
                            <span dir="ltr" className="font-mono text-sm tabular-nums">
                              {m.cump_apres_tnd}
                            </span>
                          </TableCell>
                          <TableCell className="text-end">
                            <span dir="ltr" className="font-mono text-sm font-medium tabular-nums">
                              {m.stock_apres}
                            </span>
                          </TableCell>
                          <TableCell>
                            {m.source_doc_id &&
                            m.source_doc_numero &&
                            isLinkableDocType(m.source_doc_type) ? (
                              <DocumentReferenceLink
                                item={{
                                  docType: m.source_doc_type,
                                  id: m.source_doc_id,
                                  numero: m.source_doc_numero
                                }}
                                showStatusBadge={false}
                                showRelationBadge={false}
                                compact
                              />
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                {m.source_doc_numero ?? "—"}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="max-w-[220px] text-xs text-muted-foreground">
                            <p className="truncate">{m.motif ?? "—"}</p>
                            {m.beneficiaire_ref && (
                              <p
                                dir="ltr"
                                className="truncate font-mono text-[11px] text-foreground/80"
                              >
                                {m.beneficiaire_ref}
                              </p>
                            )}
                          </TableCell>
                          <TableCell className="text-end">
                            {canManuallyReverse && (
                              <Can permission="stock:adjust">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => openReverseDialog(m)}
                                  className="gap-1.5"
                                >
                                  <RotateCcw className="h-3.5 w-3.5 rtl:rotate-180" />
                                  <span>{t("inventory:stock.movements.reversal.actionButton")}</span>
                                </Button>
                              </Can>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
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
        warehouses={activeWarehousesQuery.data ?? []}
        stockedArticles={stockedArticles}
        defaultDepotId={depotId}
      />

      <Dialog
        open={reverseTarget !== null}
        onOpenChange={(open) => {
          if (!open) setReverseTarget(null);
        }}
      >
        <DialogContent closeLabel={t("common:actions.close")}>
          <DialogHeader>
            <DialogTitle>{t("inventory:stock.movements.reversal.dialogTitle")}</DialogTitle>
            <DialogDescription>
              {t("inventory:stock.movements.reversal.dialogDescription")}
            </DialogDescription>
          </DialogHeader>

          {reverseTarget && (
            <form onSubmit={reverseForm.handleSubmit(onSubmitReverse)} className="space-y-4">
              <div className="rounded-md border border-border bg-muted/40 p-3 text-sm text-foreground">
                {t("inventory:stock.movements.reversal.originSummary", {
                  type: t(`inventory:stock.movements.types.${reverseTarget.type_mouvement}`),
                  article: reverseTarget.article.code,
                  qty: reverseTarget.quantite
                })}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rev-motif" required>
                  {t("inventory:stock.movements.reversal.motifLabel")}
                </Label>
                <Input
                  id="rev-motif"
                  aria-required="true"
                  placeholder={t("inventory:stock.movements.reversal.motifPlaceholder")}
                  disabled={reverseMut.isPending}
                  {...reverseForm.register("motif")}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rev-date">
                  {t("inventory:stock.movements.reversal.dateLabel")}
                </Label>
                <Input
                  id="rev-date"
                  type="date"
                  dir="ltr"
                  className="tabular-nums"
                  disabled={reverseMut.isPending}
                  {...reverseForm.register("date_mouvement")}
                />
              </div>

              <RequiredFieldsLegend />

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setReverseTarget(null)}
                  disabled={reverseMut.isPending}
                >
                  {t("common:actions.cancel")}
                </Button>
                <Button type="submit" disabled={reverseMut.isPending}>
                  {reverseMut.isPending
                    ? t("common:actions.saving")
                    : t("inventory:stock.movements.reversal.submit")}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
