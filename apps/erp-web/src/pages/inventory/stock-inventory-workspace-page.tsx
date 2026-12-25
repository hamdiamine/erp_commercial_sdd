import * as React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, ClipboardCheck, Save, XCircle } from "lucide-react";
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
  useCancelStockInventoryMutation,
  useCreateStockInventoryMutation,
  useStockInventoryQuery,
  useUpdateInventoryCountsMutation,
  useValidateStockInventoryMutation,
  useWarehousesQuery
} from "../../features/inventory/hooks.js";
import type {
  StockInventoryScope,
  StockInventoryStatus
} from "../../features/inventory/types.js";
import { ApiError } from "../../lib/api-client.js";

const statusVariant: Record<StockInventoryStatus, "secondary" | "warning" | "success" | "danger"> =
  {
    BROUILLON: "secondary",
    EN_COURS: "warning",
    VALIDE: "success",
    ANNULE: "danger"
  };

interface LineDraft {
  qte_comptee: string;
  motif_ecart: string;
}

export function StockInventoryWorkspacePage() {
  const { id } = useParams<{ id?: string }>();
  const isNew = !id;
  const navigate = useNavigate();
  const { t, i18n } = useTranslation(["inventory", "common", "errors"]);
  const isAr = i18n.language === "ar";

  const inventoryQuery = useStockInventoryQuery(id ?? null);
  const warehousesQuery = useWarehousesQuery({ statut: "ACTIF" });

  const createMutation = useCreateStockInventoryMutation();
  const saveCountsMutation = useUpdateInventoryCountsMutation();
  const validateMutation = useValidateStockInventoryMutation();
  const cancelMutation = useCancelStockInventoryMutation();

  const [depotId, setDepotId] = React.useState("");
  const [dateInventaire, setDateInventaire] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [portee, setPortee] = React.useState<StockInventoryScope>("COMPLET");
  const [notes, setNotes] = React.useState("");

  const [drafts, setDrafts] = React.useState<Record<string, LineDraft>>({});
  const [validateOpen, setValidateOpen] = React.useState(false);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [cancelMotif, setCancelMotif] = React.useState("");

  const countInputRefs = React.useRef<Array<HTMLInputElement | null>>([]);

  const inventory = inventoryQuery.data;
  const isEditable =
    inventory?.statut === "BROUILLON" || inventory?.statut === "EN_COURS";
  const warehouses = React.useMemo(() => warehousesQuery.data ?? [], [warehousesQuery.data]);

  React.useEffect(() => {
    if (isNew && !depotId && warehouses.length > 0) {
      const def = warehouses.find((w) => w.est_defaut) ?? warehouses[0];
      if (def) setDepotId(def.id);
    }
  }, [isNew, depotId, warehouses]);

  React.useEffect(() => {
    if (inventory) {
      const next: Record<string, LineDraft> = {};
      for (const l of inventory.lignes) {
        next[l.article_id] = {
          qte_comptee: l.qte_comptee ?? "",
          motif_ecart: l.motif_ecart ?? ""
        };
      }
      setDrafts(next);
    }
  }, [inventory]);

  const summary = React.useMemo(() => {
    const lines = inventory?.lignes ?? [];
    let counted = 0;
    let plusCount = 0;
    let minusCount = 0;
    let zeroCount = 0;
    let posVal = 0;
    let negVal = 0;

    for (const l of lines) {
      const raw = drafts[l.article_id]?.qte_comptee ?? "";
      if (raw.trim() === "") continue;
      const parsed = Number(raw);
      if (!Number.isFinite(parsed) || parsed < 0) continue;
      counted += 1;
      const theo = Number(l.qte_theorique);
      const diff = Number((parsed - theo).toFixed(3));
      const cump = Number(l.cout_unitaire_tnd ?? l.cump_reference_tnd);
      if (diff > 0) {
        plusCount += 1;
        posVal += diff * cump;
      } else if (diff < 0) {
        minusCount += 1;
        negVal += Math.abs(diff) * cump;
      } else {
        zeroCount += 1;
      }
    }

    return {
      total: lines.length,
      counted,
      plusCount,
      minusCount,
      zeroCount,
      posVal: posVal.toFixed(3),
      negVal: negVal.toFixed(3)
    };
  }, [inventory, drafts]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!depotId) return;
    try {
      const created = await createMutation.mutateAsync({
        depot_id: depotId,
        date_inventaire: dateInventaire,
        portee,
        notes: notes.trim() || null
      });
      toast.success(t("inventory:stock.inventories.toasts.created"));
      navigate(`/stock/inventories/${created.id}`, { replace: true });
    } catch (err) {
      const code = err instanceof ApiError ? err.code : "UNKNOWN";
      toast.error(t(`errors:codes.${code}`, { defaultValue: t("errors:codes.UNKNOWN") }));
    }
  };

  const handleSaveCounts = async () => {
    if (!id || !inventory) return;
    const payloadLines = inventory.lignes
      .filter((l) => {
        const raw = drafts[l.article_id]?.qte_comptee ?? "";
        return raw.trim() !== "" && Number(raw) >= 0;
      })
      .map((l) => ({
        article_id: l.article_id,
        qte_comptee: Number(drafts[l.article_id]!.qte_comptee).toFixed(3),
        motif_ecart: drafts[l.article_id]?.motif_ecart.trim() || null
      }));

    if (payloadLines.length === 0) return;

    try {
      await saveCountsMutation.mutateAsync({
        id,
        input: { lignes: payloadLines }
      });
      toast.success(t("inventory:stock.inventories.toasts.countsSaved"));
    } catch (err) {
      const code = err instanceof ApiError ? err.code : "UNKNOWN";
      toast.error(t(`errors:codes.${code}`, { defaultValue: t("errors:codes.UNKNOWN") }));
    }
  };

  const handleValidate = async () => {
    if (!id) return;
    try {
      // Save unsaved counts first if any are filled
      if (isEditable && summary.counted > 0) {
        await handleSaveCounts();
      }
      await validateMutation.mutateAsync(id);
      toast.success(t("inventory:stock.inventories.toasts.validated"));
      setValidateOpen(false);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : "UNKNOWN";
      toast.error(t(`errors:codes.${code}`, { defaultValue: t("errors:codes.UNKNOWN") }));
    }
  };

  const handleCancel = async () => {
    if (!id || cancelMotif.trim().length < 3) return;
    try {
      await cancelMutation.mutateAsync({ id, motif: cancelMotif.trim() });
      toast.success(t("inventory:stock.inventories.toasts.cancelled"));
      setCancelOpen(false);
      setCancelMotif("");
    } catch (err) {
      const code = err instanceof ApiError ? err.code : "UNKNOWN";
      toast.error(t(`errors:codes.${code}`, { defaultValue: t("errors:codes.UNKNOWN") }));
    }
  };

  if (isNew) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => navigate("/stock/inventories")}
            className="gap-1.5"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
            <span>{t("inventory:stock.inventories.actions.backToList")}</span>
          </Button>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {t("inventory:stock.inventories.createTitle")}
          </h1>
        </div>

        <form onSubmit={(e) => void handleCreate(e)}>
          <Card>
            <CardContent className="space-y-4 pt-6">
              <RequiredFieldsLegend />

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="inv-depot" required>
                    {t("inventory:stock.inventories.fields.warehouse")}
                  </Label>
                  <select
                    id="inv-depot"
                    value={depotId}
                    required
                    aria-required="true"
                    onChange={(e) => setDepotId(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">
                      {t("inventory:stock.inventories.fields.selectWarehouse")}
                    </option>
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.code} — {isAr && w.libelle_ar ? w.libelle_ar : w.libelle_fr}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="inv-date" required>
                    {t("inventory:stock.inventories.fields.dateInventaire")}
                  </Label>
                  <Input
                    id="inv-date"
                    type="date"
                    value={dateInventaire}
                    required
                    aria-required="true"
                    onChange={(e) => setDateInventaire(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="inv-scope" required>
                    {t("inventory:stock.inventories.fields.scope")}
                  </Label>
                  <select
                    id="inv-scope"
                    value={portee}
                    required
                    aria-required="true"
                    onChange={(e) => setPortee(e.target.value as StockInventoryScope)}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="COMPLET">
                      {t("inventory:stock.inventories.scopes.COMPLET")}
                    </option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="inv-notes">{t("inventory:stock.inventories.fields.notes")}</Label>
                <Input
                  id="inv-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="flex justify-end">
                <Can permission="stock_inventory:create">
                  <Button
                    type="submit"
                    disabled={createMutation.isPending || !depotId}
                    className="gap-1.5"
                  >
                    <ClipboardCheck className="h-4 w-4" />
                    <span>{t("inventory:stock.inventories.actions.create")}</span>
                  </Button>
                </Can>
              </div>
            </CardContent>
          </Card>
        </form>
      </div>
    );
  }

  if (inventoryQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (inventoryQuery.isError || !inventory) {
    return <ErrorState onRetry={() => void inventoryQuery.refetch()} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => navigate("/stock/inventories")}
            className="gap-1.5"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
            <span>{t("inventory:stock.inventories.actions.backToList")}</span>
          </Button>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              {t("inventory:stock.inventories.detailTitle", {
                numero: inventory.numero_inventaire
              })}
            </h1>
            <Badge variant={statusVariant[inventory.statut]}>
              {t(`inventory:stock.inventories.statuses.${inventory.statut}`)}
            </Badge>
          </div>
        </div>

        {isEditable && (
          <div className="flex flex-wrap items-center gap-2">
            <Can permission="stock_inventory:create">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCancelOpen(true)}
                className="gap-1.5 text-destructive"
              >
                <XCircle className="h-4 w-4" />
                <span>{t("inventory:stock.inventories.actions.cancel")}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={saveCountsMutation.isPending}
                onClick={() => void handleSaveCounts()}
                className="gap-1.5"
              >
                <Save className="h-4 w-4" />
                <span>{t("inventory:stock.inventories.actions.saveCounts")}</span>
              </Button>
            </Can>
            <Can permission="stock_inventory:validate">
              <Button
                type="button"
                disabled={summary.counted < summary.total || validateMutation.isPending}
                onClick={() => setValidateOpen(true)}
                className="gap-1.5"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{t("inventory:stock.inventories.actions.validate")}</span>
              </Button>
            </Can>
          </div>
        )}
      </div>

      {/* KPIs Summary */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("inventory:stock.inventories.kpis.countedLines")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p dir="ltr" className="text-2xl font-bold tabular-nums text-foreground">
              {summary.counted} / {summary.total}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("inventory:stock.inventories.kpis.positiveVariance")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p dir="ltr" className="text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              +{summary.posVal} TND ({summary.plusCount})
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("inventory:stock.inventories.kpis.negativeVariance")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p dir="ltr" className="text-2xl font-bold tabular-nums text-destructive">
              -{summary.negVal} TND ({summary.minusCount})
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Keyboard-first Counting Grid */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>
              {t("inventory:stock.inventories.columns.warehouse")}:{" "}
              <strong className="text-foreground">
                {isAr && inventory.depot.libelle_ar
                  ? inventory.depot.libelle_ar
                  : inventory.depot.libelle_fr}
              </strong>
            </span>
            <span dir="ltr" className="font-mono tabular-nums">
              {inventory.date_inventaire}
            </span>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-md border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-start">
                    {t("inventory:stock.inventories.columns.article")}
                  </TableHead>
                  <TableHead className="text-end">
                    {t("inventory:stock.inventories.columns.theoreticalQty")}
                  </TableHead>
                  <TableHead className="text-end">
                    <Label required={isEditable}>
                      {t("inventory:stock.inventories.columns.countedQty")}
                    </Label>
                  </TableHead>
                  <TableHead className="text-end">
                    {t("inventory:stock.inventories.columns.variance")}
                  </TableHead>
                  <TableHead className="text-end">
                    {t("inventory:stock.inventories.columns.cump")}
                  </TableHead>
                  <TableHead className="text-end">
                    {t("inventory:stock.inventories.columns.varianceValue")}
                  </TableHead>
                  <TableHead className="text-start">
                    {t("inventory:stock.inventories.columns.reason")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {inventory.lignes.map((line, index) => {
                  const draft = drafts[line.article_id] ?? { qte_comptee: "", motif_ecart: "" };
                  const hasVal = draft.qte_comptee.trim() !== "" && Number.isFinite(Number(draft.qte_comptee));
                  const diff = hasVal
                    ? Number((Number(draft.qte_comptee) - Number(line.qte_theorique)).toFixed(3))
                    : null;
                  const cump = Number(line.cout_unitaire_tnd ?? line.cump_reference_tnd);
                  const valEcart = diff !== null ? (diff * cump).toFixed(3) : null;

                  return (
                    <TableRow key={line.id}>
                      <TableCell>
                        <div className="space-y-0.5">
                          <p dir="ltr" className="font-mono text-xs font-semibold tabular-nums">
                            {line.code_article_snapshot}
                          </p>
                          <p className="text-sm text-foreground">
                            {isAr && line.designation_snapshot_ar
                              ? line.designation_snapshot_ar
                              : line.designation_snapshot_fr}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell className="text-end">
                        <span dir="ltr" className="font-mono text-sm tabular-nums">
                          {line.qte_theorique}
                        </span>
                      </TableCell>
                      <TableCell className="text-end">
                        {isEditable ? (
                          <Input
                            ref={(el) => {
                              countInputRefs.current[index] = el;
                            }}
                            type="number"
                            step="0.001"
                            min="0"
                            dir="ltr"
                            aria-required="true"
                            value={draft.qte_comptee}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDrafts((prev) => ({
                                ...prev,
                                [line.article_id]: {
                                  qte_comptee: val,
                                  motif_ecart: prev[line.article_id]?.motif_ecart ?? ""
                                }
                              }));
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                const nextEl = countInputRefs.current[index + 1];
                                if (nextEl) {
                                  nextEl.focus();
                                  nextEl.select();
                                }
                              }
                            }}
                            className="ms-auto w-28 text-end font-mono tabular-nums"
                          />
                        ) : (
                          <span dir="ltr" className="font-mono text-sm font-semibold tabular-nums">
                            {line.qte_comptee ?? "—"}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-end">
                        {diff === null ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          <Badge
                            variant={
                              diff > 0 ? "success" : diff < 0 ? "danger" : "secondary"
                            }
                          >
                            <span dir="ltr" className="font-mono tabular-nums">
                              {diff > 0 ? `+${diff.toFixed(3)}` : diff.toFixed(3)}
                            </span>
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-end">
                        <span dir="ltr" className="font-mono text-sm tabular-nums text-muted-foreground">
                          {line.cout_unitaire_tnd ?? line.cump_reference_tnd}
                        </span>
                      </TableCell>
                      <TableCell className="text-end">
                        <span dir="ltr" className="font-mono text-sm tabular-nums">
                          {valEcart ?? "—"}
                        </span>
                      </TableCell>
                      <TableCell>
                        {isEditable ? (
                          <Input
                            value={draft.motif_ecart}
                            placeholder={t("inventory:stock.inventories.fields.reasonPlaceholder")}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDrafts((prev) => ({
                                ...prev,
                                [line.article_id]: {
                                  qte_comptee: prev[line.article_id]?.qte_comptee ?? "",
                                  motif_ecart: val
                                }
                              }));
                            }}
                            className="min-w-40"
                          />
                        ) : (
                          <span className="text-sm text-muted-foreground">
                            {line.motif_ecart ?? "—"}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Validate Confirmation Dialog */}
      <Dialog open={validateOpen} onOpenChange={setValidateOpen}>
        <DialogContent closeLabel={t("common:actions.close")}>
          <DialogHeader>
            <DialogTitle>{t("inventory:stock.inventories.validateDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("inventory:stock.inventories.validateDialog.description", {
                plusCount: summary.plusCount,
                minusCount: summary.minusCount,
                zeroCount: summary.zeroCount
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setValidateOpen(false)}>
              {t("common:actions.cancel")}
            </Button>
            <Button
              type="button"
              disabled={validateMutation.isPending}
              onClick={() => void handleValidate()}
            >
              {t("inventory:stock.inventories.validateDialog.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Dialog */}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent closeLabel={t("common:actions.close")}>
          <DialogHeader>
            <DialogTitle>{t("inventory:stock.inventories.cancelDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("inventory:stock.inventories.cancelDialog.description")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <RequiredFieldsLegend />
            <div className="space-y-1.5">
              <Label htmlFor="inv-cancel-motif" required>
                {t("inventory:stock.inventories.cancelDialog.motifLabel")}
              </Label>
              <Input
                id="inv-cancel-motif"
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
              {t("inventory:stock.inventories.cancelDialog.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
