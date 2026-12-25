import * as React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Plus,
  Save,
  Trash2,
  XCircle
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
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
import { ErrorState } from "../../components/page-states.js";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import { Can } from "../../features/auth/can.js";
import {
  useCancelStockTransferMutation,
  useCreateStockTransferMutation,
  useStockLevelsQuery,
  useStockTransferQuery,
  useUpdateStockTransferMutation,
  useValidateStockTransferMutation,
  useWarehousesQuery
} from "../../features/inventory/hooks.js";
import type { StockTransferStatus, StockWarning } from "../../features/inventory/types.js";
import { useCatalogItemsListQuery } from "../../features/referentials/catalog-hooks.js";
import { ApiError } from "../../lib/api-client.js";

const statusVariant: Record<StockTransferStatus, "secondary" | "success" | "danger"> = {
  BROUILLON: "secondary",
  VALIDE: "success",
  ANNULE: "danger"
};

interface EditableLine {
  key: string;
  article_id: string;
  quantite: string;
}

export function StockTransferWorkspacePage() {
  const { id } = useParams<{ id?: string }>();
  const isNew = !id;
  const navigate = useNavigate();
  const { t, i18n } = useTranslation(["inventory", "common", "errors"]);
  const isAr = i18n.language === "ar";

  const transferQuery = useStockTransferQuery(id ?? null);
  const warehousesQuery = useWarehousesQuery({ statut: "ACTIF" });
  const articlesQuery = useCatalogItemsListQuery("ACTIF");

  const createMutation = useCreateStockTransferMutation();
  const updateMutation = useUpdateStockTransferMutation();
  const validateMutation = useValidateStockTransferMutation();
  const cancelMutation = useCancelStockTransferMutation();

  const [sourceId, setSourceId] = React.useState("");
  const [destId, setDestId] = React.useState("");
  const [dateTransfert, setDateTransfert] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [motif, setMotif] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [lines, setLines] = React.useState<EditableLine[]>([
    { key: "line-1", article_id: "", quantite: "1.000" }
  ]);
  const [validationWarnings, setValidationWarnings] = React.useState<StockWarning[]>([]);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [cancelMotif, setCancelMotif] = React.useState("");

  const transfer = transferQuery.data;
  const isEditable = isNew || transfer?.statut === "BROUILLON";

  const warehouses = React.useMemo(() => warehousesQuery.data ?? [], [warehousesQuery.data]);
  const stockedArticles = React.useMemo(
    () =>
      (articlesQuery.data ?? []).filter(
        (a) => (a.mode_gestion_stock ?? "NON_STOCKE") !== "NON_STOCKE"
      ),
    [articlesQuery.data]
  );

  // Load source warehouse stock levels so user sees available qty per article
  const sourceLevelsQuery = useStockLevelsQuery({
    ...(sourceId ? { depot_id: sourceId } : {}),
    limit: 100
  });
  const availableByArticle = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const row of sourceLevelsQuery.data?.data ?? []) {
      map.set(row.article_id, row.qte_disponible);
    }
    return map;
  }, [sourceLevelsQuery.data]);

  // Pre-fill default warehouse on create
  React.useEffect(() => {
    if (isNew && !sourceId && warehouses.length > 0) {
      const def = warehouses.find((w) => w.est_defaut) ?? warehouses[0];
      if (def) setSourceId(def.id);
    }
  }, [isNew, sourceId, warehouses]);

  // Populate form when editing/viewing existing transfer
  React.useEffect(() => {
    if (transfer) {
      setSourceId(transfer.depot_source_id);
      setDestId(transfer.depot_destination_id);
      setDateTransfert(transfer.date_transfert);
      setMotif(transfer.motif ?? "");
      setNotes(transfer.notes ?? "");
      setLines(
        transfer.lignes.map((l) => ({
          key: l.id,
          article_id: l.article_id,
          quantite: l.quantite
        }))
      );
    }
  }, [transfer]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceId || !destId) return;
    if (sourceId === destId) {
      toast.error(t("inventory:stock.transfers.toasts.sameWarehouseError"));
      return;
    }
    const validLines = lines.filter((l) => l.article_id && Number(l.quantite) > 0);
    if (validLines.length === 0) return;

    const payload = {
      depot_source_id: sourceId,
      depot_destination_id: destId,
      date_transfert: dateTransfert,
      motif: motif.trim() || null,
      notes: notes.trim() || null,
      lignes: validLines.map((l) => ({
        article_id: l.article_id,
        quantite: l.quantite
      }))
    };

    try {
      if (isNew) {
        const created = await createMutation.mutateAsync(payload);
        toast.success(t("inventory:stock.transfers.toasts.created"));
        navigate(`/stock/transfers/${created.id}`, { replace: true });
      } else if (id) {
        await updateMutation.mutateAsync({
          id,
          ...payload,
          ...(transfer?.version_lock ? { version_lock: transfer.version_lock } : {})
        });
        toast.success(t("inventory:stock.transfers.toasts.updated"));
      }
    } catch (err) {
      const code = err instanceof ApiError ? err.code : "UNKNOWN";
      toast.error(t(`errors:codes.${code}`, { defaultValue: t("errors:codes.UNKNOWN") }));
    }
  };

  const handleValidate = async () => {
    if (!id) return;
    try {
      const res = await validateMutation.mutateAsync(id);
      setValidationWarnings(res.warnings);
      toast.success(t("inventory:stock.transfers.toasts.validated"));
    } catch (err) {
      const code = err instanceof ApiError ? err.code : "UNKNOWN";
      toast.error(t(`errors:codes.${code}`, { defaultValue: t("errors:codes.UNKNOWN") }));
    }
  };

  const handleCancel = async () => {
    if (!id || cancelMotif.trim().length < 3) return;
    try {
      await cancelMutation.mutateAsync({ id, motif: cancelMotif.trim() });
      toast.success(t("inventory:stock.transfers.toasts.cancelled"));
      setCancelOpen(false);
      setCancelMotif("");
    } catch (err) {
      const code = err instanceof ApiError ? err.code : "UNKNOWN";
      toast.error(t(`errors:codes.${code}`, { defaultValue: t("errors:codes.UNKNOWN") }));
    }
  };

  if (!isNew && transferQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!isNew && transferQuery.isError) {
    return <ErrorState onRetry={() => void transferQuery.refetch()} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => navigate("/stock/transfers")}
            className="gap-1.5"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
            <span>{t("inventory:stock.transfers.actions.backToList")}</span>
          </Button>
          <div className="space-y-0.5 text-start">
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-foreground">
                {isNew
                  ? t("inventory:stock.transfers.createTitle")
                  : t("inventory:stock.transfers.detailTitle", {
                      numero: transfer?.numero_transfert ?? ""
                    })}
              </h1>
              {transfer && (
                <Badge variant={statusVariant[transfer.statut]}>
                  {t(`inventory:stock.transfers.statuses.${transfer.statut}`)}
                </Badge>
              )}
            </div>
          </div>
        </div>

        {!isNew && transfer?.statut === "BROUILLON" && (
          <div className="flex items-center gap-2">
            <Can permission="stock_transfer:create">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCancelOpen(true)}
                className="gap-1.5 text-destructive"
              >
                <XCircle className="h-4 w-4" />
                <span>{t("inventory:stock.transfers.actions.cancel")}</span>
              </Button>
            </Can>
            <Can permission="stock_transfer:validate">
              <Button
                type="button"
                onClick={() => void handleValidate()}
                disabled={validateMutation.isPending}
                className="gap-1.5"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{t("inventory:stock.transfers.actions.validate")}</span>
              </Button>
            </Can>
          </div>
        )}
      </div>

      {validationWarnings.length > 0 && (
        <Card className="border-amber-500/50 bg-amber-500/10">
          <CardContent className="flex items-start gap-3 pt-4">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-foreground">
                {t("inventory:stock.adjustment.negativeWarningTitle")}
              </p>
              {validationWarnings.map((w, idx) => (
                <p key={idx} className="text-muted-foreground">
                  {t("inventory:stock.adjustment.negativeWarningDescription", {
                    stock: w.stock_apres
                  })}
                </p>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
        <Card>
          <CardContent className="space-y-4 pt-6">
            {isEditable && <RequiredFieldsLegend />}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="trf-source" required={isEditable}>
                  {t("inventory:stock.transfers.fields.sourceWarehouse")}
                </Label>
                <select
                  id="trf-source"
                  value={sourceId}
                  disabled={!isEditable}
                  required
                  aria-required="true"
                  onChange={(e) => {
                    const next = e.target.value;
                    setSourceId(next);
                    if (next && next === destId) setDestId("");
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                >
                  <option value="">{t("inventory:stock.transfers.fields.selectWarehouse")}</option>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} — {isAr && w.libelle_ar ? w.libelle_ar : w.libelle_fr}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="trf-dest" required={isEditable}>
                  {t("inventory:stock.transfers.fields.destinationWarehouse")}
                </Label>
                <select
                  id="trf-dest"
                  value={destId}
                  disabled={!isEditable}
                  required
                  aria-required="true"
                  onChange={(e) => setDestId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                >
                  <option value="">{t("inventory:stock.transfers.fields.selectWarehouse")}</option>
                  {warehouses
                    .filter((w) => w.id !== sourceId)
                    .map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.code} — {isAr && w.libelle_ar ? w.libelle_ar : w.libelle_fr}
                      </option>
                    ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="trf-date" required={isEditable}>
                  {t("inventory:stock.transfers.fields.dateTransfert")}
                </Label>
                <Input
                  id="trf-date"
                  type="date"
                  value={dateTransfert}
                  disabled={!isEditable}
                  required
                  aria-required="true"
                  onChange={(e) => setDateTransfert(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="trf-motif">{t("inventory:stock.transfers.fields.motif")}</Label>
                <Input
                  id="trf-motif"
                  value={motif}
                  disabled={!isEditable}
                  placeholder={t("inventory:stock.transfers.fields.motifPlaceholder")}
                  onChange={(e) => setMotif(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="trf-notes">{t("inventory:stock.transfers.fields.notes")}</Label>
                <Input
                  id="trf-notes"
                  value={notes}
                  disabled={!isEditable}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base">
              {t("inventory:stock.transfers.columns.linesCount")}
            </CardTitle>
            {isEditable && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setLines((prev) => [
                    ...prev,
                    { key: `line-${Date.now()}`, article_id: "", quantite: "1.000" }
                  ])
                }
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" />
                <span>{t("inventory:stock.transfers.actions.addLine")}</span>
              </Button>
            )}
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-start">
                      <Label required={isEditable}>
                        {t("inventory:stock.transfers.columns.article")}
                      </Label>
                    </TableHead>
                    {isEditable && (
                      <TableHead className="text-end">
                        {t("inventory:stock.transfers.columns.availableSource")}
                      </TableHead>
                    )}
                    <TableHead className="text-end">
                      <Label required={isEditable}>
                        {t("inventory:stock.transfers.columns.quantity")}
                      </Label>
                    </TableHead>
                    {!isEditable && (
                      <>
                        <TableHead className="text-end">
                          {t("inventory:stock.transfers.columns.unitCost")}
                        </TableHead>
                        <TableHead className="text-end">
                          {t("inventory:stock.transfers.columns.totalValue")}
                        </TableHead>
                      </>
                    )}
                    {isEditable && <TableHead className="w-12" />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isEditable
                    ? lines.map((line, index) => (
                        <TableRow key={line.key}>
                          <TableCell>
                            <select
                              value={line.article_id}
                              required
                              aria-required="true"
                              onChange={(e) => {
                                const val = e.target.value;
                                setLines((prev) =>
                                  prev.map((l, i) =>
                                    i === index ? { ...l, article_id: val } : l
                                  )
                                );
                              }}
                              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <option value="">
                                {t("inventory:stock.transfers.fields.selectArticle")}
                              </option>
                              {stockedArticles.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.code} —{" "}
                                  {isAr && a.designation_ar ? a.designation_ar : a.designation_fr}
                                </option>
                              ))}
                            </select>
                          </TableCell>
                          <TableCell className="text-end">
                            <span dir="ltr" className="font-mono text-sm tabular-nums text-muted-foreground">
                              {line.article_id
                                ? (availableByArticle.get(line.article_id) ?? "0.000")
                                : "—"}
                            </span>
                          </TableCell>
                          <TableCell className="text-end">
                            <Input
                              type="number"
                              step="0.001"
                              min="0.001"
                              required
                              aria-required="true"
                              dir="ltr"
                              value={line.quantite}
                              onChange={(e) => {
                                const val = e.target.value;
                                setLines((prev) =>
                                  prev.map((l, i) =>
                                    i === index ? { ...l, quantite: val } : l
                                  )
                                );
                              }}
                              className="ms-auto w-32 text-end font-mono tabular-nums"
                            />
                          </TableCell>
                          <TableCell className="text-end">
                            {lines.length > 1 && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  setLines((prev) => prev.filter((_, i) => i !== index))
                                }
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    : (transfer?.lignes ?? []).map((l) => (
                        <TableRow key={l.id}>
                          <TableCell>
                            <div className="space-y-0.5">
                              <p dir="ltr" className="font-mono text-xs font-semibold tabular-nums">
                                {l.code_article_snapshot}
                              </p>
                              <p className="text-sm text-foreground">
                                {isAr && l.designation_snapshot_ar
                                  ? l.designation_snapshot_ar
                                  : l.designation_snapshot_fr}
                              </p>
                            </div>
                          </TableCell>
                          <TableCell className="text-end">
                            <span dir="ltr" className="font-mono text-sm tabular-nums">
                              {l.quantite}
                            </span>
                          </TableCell>
                          <TableCell className="text-end">
                            <span dir="ltr" className="font-mono text-sm tabular-nums">
                              {l.cout_unitaire_tnd}
                            </span>
                          </TableCell>
                          <TableCell className="text-end">
                            <span dir="ltr" className="font-mono text-sm font-semibold tabular-nums">
                              {l.valeur_totale_tnd}
                            </span>
                          </TableCell>
                        </TableRow>
                      ))}
                </TableBody>
              </Table>
            </div>

            {isEditable && (
              <div className="mt-4 flex justify-end">
                <Can permission="stock_transfer:create">
                  <Button
                    type="submit"
                    disabled={createMutation.isPending || updateMutation.isPending}
                    className="gap-1.5"
                  >
                    <Save className="h-4 w-4" />
                    <span>{t("inventory:stock.transfers.actions.saveDraft")}</span>
                  </Button>
                </Can>
              </div>
            )}
          </CardContent>
        </Card>
      </form>

      {transfer?.movements && transfer.movements.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {t("inventory:stock.transfers.generatedMovements")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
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
                      {t("inventory:stock.movements.columns.cumpAfter")}
                    </TableHead>
                    <TableHead className="text-end">
                      {t("inventory:stock.movements.columns.stockAfter")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transfer.movements.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell>
                        <Badge variant={m.sens === "ENTREE" ? "success" : "warning"}>
                          {t(`inventory:stock.movements.types.${m.type_mouvement}`)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {isAr && m.depot_libelle_ar ? m.depot_libelle_ar : m.depot_libelle_fr}
                      </TableCell>
                      <TableCell>
                        <span dir="ltr" className="font-mono text-xs tabular-nums">
                          {m.article_code}
                        </span>
                      </TableCell>
                      <TableCell className="text-end">
                        <span dir="ltr" className="font-mono text-sm tabular-nums">
                          {m.sens === "ENTREE" ? "+" : "-"}
                          {m.quantite}
                        </span>
                      </TableCell>
                      <TableCell className="text-end">
                        <span dir="ltr" className="font-mono text-sm tabular-nums">
                          {m.cout_unitaire_tnd}
                        </span>
                      </TableCell>
                      <TableCell className="text-end">
                        <span dir="ltr" className="font-mono text-sm tabular-nums">
                          {m.cump_apres_tnd}
                        </span>
                      </TableCell>
                      <TableCell className="text-end">
                        <span dir="ltr" className="font-mono text-sm font-semibold tabular-nums">
                          {m.stock_apres}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent closeLabel={t("common:actions.close")}>
          <DialogHeader>
            <DialogTitle>{t("inventory:stock.transfers.cancelDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("inventory:stock.transfers.cancelDialog.description")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <RequiredFieldsLegend />
            <div className="space-y-1.5">
              <Label htmlFor="trf-cancel-motif" required>
                {t("inventory:stock.transfers.cancelDialog.motifLabel")}
              </Label>
              <Input
                id="trf-cancel-motif"
                value={cancelMotif}
                required
                aria-required="true"
                onChange={(e) => setCancelMotif(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCancelOpen(false)}>
              {t("common:actions.cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={cancelMotif.trim().length < 3 || cancelMutation.isPending}
              onClick={() => void handleCancel()}
            >
              {t("inventory:stock.transfers.cancelDialog.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
