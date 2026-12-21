import * as React from "react";
import { useTranslation } from "react-i18next";
import { Download, Loader2, PackagePlus, Printer } from "lucide-react";
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  RequiredMark,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Textarea
} from "@repo/ui";
import { RequiredFieldsLegend } from "../../../components/required-fields-legend.js";
import {
  fetchDeliveryNotePdfBlob,
  useDeliverableOrderLinesQuery
} from "../delivery-notes-hooks.js";
import type { DeliverableOrderLineDto } from "../types.js";

export function CancelDeliveryNoteDialog({
  open,
  onOpenChange,
  numeroBl,
  isPending,
  onConfirm
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  numeroBl: string;
  isPending: boolean;
  onConfirm: (motif: string) => void;
}) {
  const { t } = useTranslation(["sales", "common"]);
  const [motif, setMotif] = React.useState("");

  React.useEffect(() => {
    if (!open) setMotif("");
  }, [open]);

  const trimmed = motif.trim();
  const isValid = trimmed.length >= 10;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" closeLabel={t("common:actions.close")}>
        <DialogHeader>
          <DialogTitle>
            {t("sales:deliveryNotes.modals.cancelTitle", { numero: numeroBl })}
          </DialogTitle>
          <DialogDescription>
            {t("sales:deliveryNotes.modals.cancelDescription")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 py-2">
          <Label htmlFor="bl-cancel-reason" required>
            {t("sales:deliveryNotes.modals.cancelReasonLabel")}
          </Label>
          <Textarea
            id="bl-cancel-reason"
            value={motif}
            onChange={(e) => setMotif(e.target.value)}
            placeholder={t("sales:deliveryNotes.modals.cancelReasonPlaceholder")}
            aria-required="true"
            rows={4}
          />
          <p className="text-xs text-muted-foreground" dir="ltr">
            {trimmed.length} / 10 min
          </p>
        </div>

        <RequiredFieldsLegend />

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            {t("common:actions.cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={!isValid || isPending}
            onClick={() => onConfirm(trimmed)}
          >
            {isPending && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
            {t("sales:deliveryNotes.modals.cancelConfirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DeliveryNotePdfPreviewSheet({
  open,
  onOpenChange,
  deliveryNoteId,
  numeroBl,
  initialValued
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deliveryNoteId: string | null;
  numeroBl: string;
  initialValued: boolean;
}) {
  const { t, i18n } = useTranslation(["sales", "common"]);
  const lang: "fr" | "ar" = i18n.language === "ar" ? "ar" : "fr";
  const [valued, setValued] = React.useState(initialValued);
  const [pdfUrl, setPdfUrl] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState(false);
  const iframeRef = React.useRef<HTMLIFrameElement | null>(null);

  React.useEffect(() => {
    setValued(initialValued);
  }, [initialValued, deliveryNoteId]);

  React.useEffect(() => {
    if (!open || !deliveryNoteId) {
      return;
    }
    let active = true;
    let objectUrl: string | null = null;

    setLoading(true);
    setError(false);

    fetchDeliveryNotePdfBlob(deliveryNoteId, lang, valued)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setPdfUrl(objectUrl);
      })
      .catch(() => {
        if (!active) return;
        setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [open, deliveryNoteId, lang, valued]);

  const handlePrint = () => {
    iframeRef.current?.contentWindow?.focus();
    iframeRef.current?.contentWindow?.print();
  };

  const handleDownload = () => {
    if (!pdfUrl) return;
    const link = document.createElement("a");
    link.href = pdfUrl;
    link.download = `${numeroBl}_${valued ? "valorise" : "non_valorise"}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="end"
        closeLabel={t("common:actions.close")}
        className="flex w-full flex-col sm:max-w-4xl"
      >
        <SheetHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pe-6">
            <div>
              <SheetTitle>
                {t("sales:deliveryNotes.modals.pdfTitle", { numero: numeroBl })}
              </SheetTitle>
              <SheetDescription>
                {valued
                  ? t("sales:deliveryNotes.modals.pdfModeValued")
                  : t("sales:deliveryNotes.modals.pdfModeUnvalued")}
              </SheetDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-md border border-border bg-muted p-0.5">
                <Button
                  type="button"
                  size="sm"
                  variant={!valued ? "default" : "ghost"}
                  onClick={() => setValued(false)}
                >
                  {t("sales:deliveryNotes.modals.pdfModeUnvalued")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={valued ? "default" : "ghost"}
                  onClick={() => setValued(true)}
                >
                  {t("sales:deliveryNotes.modals.pdfModeValued")}
                </Button>
              </div>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handlePrint}
                disabled={!pdfUrl || loading}
              >
                <Printer className="me-1.5 h-4 w-4" />
                {t("sales:invoices.modals.pdf.print")}
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleDownload}
                disabled={!pdfUrl || loading}
              >
                <Download className="me-1.5 h-4 w-4" />
                {t("sales:deliveryNotes.modals.pdfDownload")}
              </Button>
            </div>
          </div>
        </SheetHeader>

        <div className="mt-4 flex-1 overflow-hidden rounded-md border border-border bg-muted/30">
          {loading ? (
            <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              {t("common:states.loading")}
            </div>
          ) : error || !pdfUrl ? (
            <div className="flex h-full items-center justify-center text-sm text-destructive">
              {t("common:states.error")}
            </div>
          ) : (
            <iframe
              ref={iframeRef}
              title={numeroBl}
              src={pdfUrl}
              className="h-full w-full border-0"
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ============================================================================
// Import Deliverable Order Lines Dialog (Multi-Order BL N:M)
// ============================================================================

export interface ImportedDeliverableLineSelection {
  line: DeliverableOrderLineDto;
  qte_livree: string;
}

function parseQtyMilli(raw: string): number {
  const cleaned = raw.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return 0;
  const [i = "0", f = ""] = cleaned.split(".");
  return Number.parseInt(`${i}${f.slice(0, 3).padEnd(3, "0")}`, 10) || 0;
}

function formatQtyMilli(m: number): string {
  const safe = Math.max(0, Math.round(m));
  return `${Math.floor(safe / 1000)}.${String(safe % 1000).padStart(3, "0")}`;
}

export function ImportOrderLinesDialog({
  open,
  onOpenChange,
  clientId,
  existingOrderLineIds,
  onImport
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientId: string;
  existingOrderLineIds: string[];
  onImport: (selections: ImportedDeliverableLineSelection[]) => void;
}) {
  const { t } = useTranslation(["sales", "common"]);
  const deliverableQuery = useDeliverableOrderLinesQuery(clientId, open && Boolean(clientId));
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [qtyMap, setQtyMap] = React.useState<Record<string, string>>({});

  const existingSet = React.useMemo(
    () => new Set(existingOrderLineIds),
    [existingOrderLineIds]
  );

  const availableLines = React.useMemo(
    () =>
      (deliverableQuery.data?.data ?? []).filter(
        (line) => !existingSet.has(line.commande_ligne_id)
      ),
    [deliverableQuery.data, existingSet]
  );

  const groupedByOrder = React.useMemo(() => {
    const groups = new Map<
      string,
      {
        commande_id: string;
        numero_commande: string;
        reference_bc_client: string | null;
        date_commande: string;
        lines: DeliverableOrderLineDto[];
      }
    >();
    for (const line of availableLines) {
      let group = groups.get(line.commande_id);
      if (!group) {
        group = {
          commande_id: line.commande_id,
          numero_commande: line.numero_commande,
          reference_bc_client: line.reference_bc_client,
          date_commande: line.date_commande,
          lines: []
        };
        groups.set(line.commande_id, group);
      }
      group.lines.push(line);
    }
    return Array.from(groups.values());
  }, [availableLines]);

  React.useEffect(() => {
    if (open) {
      setSelectedIds(new Set());
      const nextQty: Record<string, string> = {};
      for (const line of availableLines) {
        nextQty[line.commande_ligne_id] = line.qte_restante_a_livrer;
      }
      setQtyMap(nextQty);
    }
  }, [open, availableLines]);

  const toggleLine = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const toggleOrderGroup = (lines: DeliverableOrderLineDto[], checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const l of lines) {
        if (checked) next.add(l.commande_ligne_id);
        else next.delete(l.commande_ligne_id);
      }
      return next;
    });
  };

  const hasOverflow = React.useMemo(() => {
    for (const line of availableLines) {
      if (!selectedIds.has(line.commande_ligne_id)) continue;
      const val = parseQtyMilli(qtyMap[line.commande_ligne_id] ?? line.qte_restante_a_livrer);
      const max = parseQtyMilli(line.qte_restante_a_livrer);
      if (val <= 0 || val > max) return true;
    }
    return false;
  }, [availableLines, selectedIds, qtyMap]);

  const handleConfirm = () => {
    const selections: ImportedDeliverableLineSelection[] = [];
    for (const line of availableLines) {
      if (!selectedIds.has(line.commande_ligne_id)) continue;
      const val = parseQtyMilli(qtyMap[line.commande_ligne_id] ?? line.qte_restante_a_livrer);
      if (val > 0) {
        selections.push({ line, qte_livree: formatQtyMilli(val) });
      }
    }
    if (selections.length > 0) {
      onImport(selections);
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl" closeLabel={t("common:actions.close")}>
        <DialogHeader className="text-start">
          <DialogTitle className="flex items-center gap-2">
            <PackagePlus className="h-5 w-5 text-primary" />
            <span>{t("sales:deliveryNotes.modals.importOrdersTitle")}</span>
          </DialogTitle>
          <DialogDescription>
            {t("sales:deliveryNotes.modals.importOrdersDescription")}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[60vh] space-y-4 overflow-y-auto py-2 pe-1">
          {deliverableQuery.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{t("common:states.loading")}</span>
            </div>
          ) : groupedByOrder.length === 0 ? (
            <div className="rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              {t("sales:deliveryNotes.modals.importOrdersEmpty")}
            </div>
          ) : (
            groupedByOrder.map((group) => {
              const allChecked = group.lines.every((l) =>
                selectedIds.has(l.commande_ligne_id)
              );
              return (
                <div
                  key={group.commande_id}
                  className="overflow-hidden rounded-md border border-border"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/50 px-3 py-2">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        checked={allChecked}
                        onCheckedChange={(checked) =>
                          toggleOrderGroup(group.lines, Boolean(checked))
                        }
                        aria-label={group.numero_commande}
                      />
                      <span
                        dir="ltr"
                        className="font-mono text-xs font-semibold text-foreground tabular-nums"
                      >
                        {group.numero_commande}
                      </span>
                      {group.reference_bc_client && (
                        <Badge variant="secondary" dir="ltr" className="text-[11px] tabular-nums">
                          {t("sales:orders.fields.referenceBcClient")}: {group.reference_bc_client}
                        </Badge>
                      )}
                    </div>
                    <span dir="ltr" className="text-xs text-muted-foreground tabular-nums">
                      {group.date_commande}
                    </span>
                  </div>

                  <table className="w-full text-xs">
                    <thead className="border-t border-border bg-muted/20">
                      <tr>
                        <th className="w-9 px-3 py-1.5" />
                        <th className="px-2 py-1.5 text-start font-medium">
                          {t("sales:quotes.lines.article")}
                        </th>
                        <th className="px-2 py-1.5 text-end font-medium">
                          {t("sales:deliveryNotes.modals.importRemainingQty")}
                        </th>
                        <th className="px-3 py-1.5 text-end font-medium">
                          {t("sales:deliveryNotes.modals.importQtyToDeliver")}
                          <RequiredMark />
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {group.lines.map((line) => {
                        const checked = selectedIds.has(line.commande_ligne_id);
                        const qtyVal =
                          qtyMap[line.commande_ligne_id] ?? line.qte_restante_a_livrer;
                        const maxM = parseQtyMilli(line.qte_restante_a_livrer);
                        const curM = parseQtyMilli(qtyVal);
                        const exceeded = checked && (curM <= 0 || curM > maxM);

                        return (
                          <tr
                            key={line.commande_ligne_id}
                            className={checked ? "bg-primary/5" : undefined}
                          >
                            <td className="px-3 py-2">
                              <Checkbox
                                checked={checked}
                                onCheckedChange={(c) =>
                                  toggleLine(line.commande_ligne_id, Boolean(c))
                                }
                                aria-label={line.code_article_snapshot}
                              />
                            </td>
                            <td className="px-2 py-2">
                              <div className="font-medium text-foreground">
                                {line.designation_snapshot_fr}
                              </div>
                              <div
                                dir="ltr"
                                className="font-mono text-[11px] text-muted-foreground tabular-nums"
                              >
                                {line.code_article_snapshot} • {line.prix_unitaire_ht} TND
                              </div>
                            </td>
                            <td
                              dir="ltr"
                              className="px-2 py-2 text-end text-muted-foreground tabular-nums"
                            >
                              {line.qte_restante_a_livrer} {line.unite_code_snapshot}
                            </td>
                            <td className="px-3 py-2 text-end">
                              <Input
                                type="text"
                                dir="ltr"
                                disabled={!checked}
                                aria-required={checked}
                                value={qtyVal}
                                onChange={(e) =>
                                  setQtyMap((prev) => ({
                                    ...prev,
                                    [line.commande_ligne_id]: e.target.value
                                  }))
                                }
                                className={`ms-auto h-8 w-28 text-end tabular-nums ${
                                  exceeded ? "border-destructive text-destructive" : ""
                                }`}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              );
            })
          )}
        </div>

        <RequiredFieldsLegend />

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t("common:actions.cancel")}
          </Button>
          <Button
            type="button"
            disabled={selectedIds.size === 0 || hasOverflow}
            onClick={handleConfirm}
          >
            {t("sales:deliveryNotes.modals.importOrdersConfirm", { count: selectedIds.size })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
