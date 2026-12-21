import * as React from "react";
import { useTranslation } from "react-i18next";
import { CheckCircle2, Download, FileSpreadsheet, Loader2, Printer, RotateCcw, Truck } from "lucide-react";
import {
  Badge,
  Button,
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
  SheetTitle
} from "@repo/ui";
import { RequiredFieldsLegend } from "../../../components/required-fields-legend.js";
import { apiRequestBlob } from "../../../lib/api-client.js";
import type { CreateInvoiceFromOrderPayload, SalesOrderDto } from "../types.js";

// ============================================================================
// 1. Validate Invoice Confirmation Dialog (Irreversible Legal Freeze)
// ============================================================================

export interface PreviewScheduleRow {
  numero_tranche: number;
  pourcentage: string;
  date_echeance: string;
  montant_tnd: string;
}

interface ValidateInvoiceConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  referenceFacture: string;
  netAPayerTtc: string;
  schedulePreview: PreviewScheduleRow[];
  isPending: boolean;
  onConfirm: () => Promise<void>;
}

export function ValidateInvoiceConfirmDialog({
  open,
  onOpenChange,
  referenceFacture,
  netAPayerTtc,
  schedulePreview,
  isPending,
  onConfirm
}: ValidateInvoiceConfirmDialogProps) {
  const { t } = useTranslation(["sales", "common"]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" closeLabel={t("common:actions.close")}>
        <DialogHeader className="text-start">
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <span>{t("sales:invoices.modals.validate.title")}</span>
          </DialogTitle>
          <DialogDescription>
            {t("sales:invoices.modals.validate.description", { reference: referenceFacture })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="flex items-center justify-between rounded-md border border-border bg-muted/40 px-4 py-3">
            <span className="text-sm font-medium text-muted-foreground">
              {t("sales:invoices.summary.netToPayTtc")}
            </span>
            <span dir="ltr" className="text-lg font-bold text-foreground tabular-nums">
              {netAPayerTtc} TND
            </span>
          </div>

          {schedulePreview.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("sales:invoices.modals.validate.scheduleTitle")}
              </p>
              <div className="overflow-hidden rounded-md border border-border">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50">
                    <tr>
                      <th className="px-3 py-1.5 text-start font-medium">
                        {t("sales:invoices.schedule.tranche")}
                      </th>
                      <th className="px-3 py-1.5 text-start font-medium">
                        {t("sales:invoices.schedule.dueDate")}
                      </th>
                      <th className="px-3 py-1.5 text-end font-medium">
                        {t("sales:invoices.schedule.amount")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {schedulePreview.map((row) => (
                      <tr key={row.numero_tranche}>
                        <td className="px-3 py-1.5">
                          #{row.numero_tranche} ({row.pourcentage}%)
                        </td>
                        <td dir="ltr" className="px-3 py-1.5 tabular-nums">
                          {row.date_echeance}
                        </td>
                        <td dir="ltr" className="px-3 py-1.5 text-end font-medium tabular-nums">
                          {row.montant_tnd} TND
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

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
            onClick={() => void onConfirm()}
            disabled={isPending}
            className="gap-2 bg-emerald-600 text-white hover:bg-emerald-700"
          >
            {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{t("sales:invoices.modals.validate.confirm")}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================================
// 2. Cancel Validation Dialog (Mandatory Motif >= 10 chars)
// ============================================================================

interface CancelInvoiceValidationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  referenceFacture: string;
  isPending: boolean;
  onConfirm: (motif: string) => Promise<void>;
}

export function CancelInvoiceValidationDialog({
  open,
  onOpenChange,
  referenceFacture,
  isPending,
  onConfirm
}: CancelInvoiceValidationDialogProps) {
  const { t } = useTranslation(["sales", "common"]);
  const [motif, setMotif] = React.useState("");

  React.useEffect(() => {
    if (open) setMotif("");
  }, [open]);

  const trimmed = motif.trim();
  const isValid = trimmed.length >= 10;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" closeLabel={t("common:actions.close")}>
        <DialogHeader className="text-start">
          <DialogTitle className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
            <RotateCcw className="h-5 w-5" />
            <span>{t("sales:invoices.modals.cancelValidation.title")}</span>
          </DialogTitle>
          <DialogDescription>
            {t("sales:invoices.modals.cancelValidation.description", {
              reference: referenceFacture
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 py-2">
          <Label htmlFor="cancel-validation-motif" required>
            {t("sales:invoices.modals.cancelValidation.motifLabel")}
          </Label>
          <textarea
            id="cancel-validation-motif"
            rows={3}
            aria-required="true"
            value={motif}
            onChange={(e) => setMotif(e.target.value)}
            placeholder={t("sales:invoices.modals.cancelValidation.motifPlaceholder")}
            className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <p className="text-xs text-muted-foreground">
            {t("sales:invoices.modals.cancelValidation.minLengthHint")}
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
            onClick={() => void onConfirm(trimmed)}
            className="gap-2"
          >
            {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{t("sales:invoices.modals.cancelValidation.confirm")}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================================
// 3. Invoice PDF Preview Sheet
// ============================================================================

interface InvoicePdfPreviewSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoiceId: string | null;
  referenceFacture: string;
}

export function InvoicePdfPreviewSheet({
  open,
  onOpenChange,
  invoiceId,
  referenceFacture
}: InvoicePdfPreviewSheetProps) {
  const { t, i18n } = useTranslation(["sales", "common"]);
  const [blobUrl, setBlobUrl] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState(false);
  const iframeRef = React.useRef<HTMLIFrameElement | null>(null);

  React.useEffect(() => {
    if (!open || !invoiceId) {
      return;
    }

    let cancelled = false;
    let currentUrl: string | null = null;
    setLoading(true);
    setError(false);

    const lang = i18n.language === "ar" ? "ar" : "fr";
    void apiRequestBlob(`/api/sales/invoices/${invoiceId}/pdf?lang=${lang}`)
      .then((blob) => {
        if (cancelled) return;
        currentUrl = URL.createObjectURL(blob);
        setBlobUrl(currentUrl);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (currentUrl) URL.revokeObjectURL(currentUrl);
      setBlobUrl(null);
    };
  }, [open, invoiceId, i18n.language]);

  const handleDownload = () => {
    if (!blobUrl) return;
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = `Facture_${referenceFacture}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handlePrint = () => {
    iframeRef.current?.contentWindow?.print();
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="end"
        closeLabel={t("common:actions.close")}
        className="flex w-full flex-col sm:max-w-4xl"
      >
        <SheetHeader className="flex flex-row items-start justify-between gap-4 pe-8">
          <div className="space-y-1 text-start">
            <SheetTitle dir="ltr" className="tabular-nums">
              {t("sales:invoices.pdfSheet.title", { reference: referenceFacture })}
            </SheetTitle>
            <SheetDescription>{t("sales:invoices.pdfSheet.description")}</SheetDescription>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handlePrint}
              disabled={!blobUrl}
              className="gap-1.5"
            >
              <Printer className="h-4 w-4" />
              <span>{t("sales:quotes.actions.printPdf")}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleDownload}
              disabled={!blobUrl}
              className="gap-1.5"
            >
              <Download className="h-4 w-4" />
              <span>{t("sales:quotes.actions.downloadPdf")}</span>
            </Button>
          </div>
        </SheetHeader>

        <div className="mt-4 flex-1 overflow-hidden rounded-md border border-border bg-muted/30">
          {loading && (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <span>{t("sales:invoices.pdfSheet.loading")}</span>
            </div>
          )}
          {!loading && error && (
            <div className="flex h-full items-center justify-center p-6 text-sm text-destructive">
              {t("sales:invoices.pdfSheet.error")}
            </div>
          )}
          {!loading && !error && blobUrl && (
            <iframe
              ref={iframeRef}
              src={blobUrl}
              title={referenceFacture}
              className="h-full min-h-[70vh] w-full border-0"
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ============================================================================
// 4. Create Invoice From Order Dialog (Full or Partial Quantities)
// ============================================================================

interface CreateInvoiceFromOrderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: SalesOrderDto | null;
  isPending: boolean;
  onConfirm: (orderId: string, payload: CreateInvoiceFromOrderPayload) => Promise<void>;
}

function toMilli(raw: string): number {
  const [i = "0", f = ""] = raw.trim().split(".");
  return Number(i) * 1000 + Number(f.padEnd(3, "0").slice(0, 3));
}

function fromMilli(m: number): string {
  const safe = Math.max(0, Math.round(m));
  return `${Math.floor(safe / 1000)}.${String(safe % 1000).padStart(3, "0")}`;
}

export function CreateInvoiceFromOrderDialog({
  open,
  onOpenChange,
  order,
  isPending,
  onConfirm
}: CreateInvoiceFromOrderDialogProps) {
  const { t } = useTranslation(["sales", "common"]);
  const [dateFacture, setDateFacture] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [qtyMap, setQtyMap] = React.useState<Record<string, string>>({});

  const summary = order?.billing_summary;
  const hasUninvoicedBls = Boolean(summary?.has_uninvoiced_delivered_lines);
  const hasDirectRemaining = summary ? summary.has_direct_remaining_lines : true;
  const [mode, setMode] = React.useState<"DELIVERED_ONLY" | "ORDER_REMAINING">(
    hasUninvoicedBls ? "DELIVERED_ONLY" : "ORDER_REMAINING"
  );

  const billableLines = React.useMemo(() => {
    if (!order) return [];
    return order.lignes
      .map((line) => {
        const remainingMilli =
          toMilli(line.qte_commandee) - toMilli(line.qte_facturee) - toMilli(line.qte_soldee);
        return {
          line,
          remainingMilli,
          remainingStr: fromMilli(remainingMilli)
        };
      })
      .filter((item) => item.remainingMilli > 0);
  }, [order]);

  React.useEffect(() => {
    if (open && order) {
      setDateFacture(new Date().toISOString().slice(0, 10));
      setMode(order.billing_summary?.has_uninvoiced_delivered_lines ? "DELIVERED_ONLY" : "ORDER_REMAINING");
      const next: Record<string, string> = {};
      for (const item of billableLines) {
        next[item.line.id] = item.remainingStr;
      }
      setQtyMap(next);
    }
  }, [open, order, billableLines]);

  const selectedLinesPayload = React.useMemo(() => {
    const out: Array<{ commande_ligne_id: string; quantite: string }> = [];
    for (const item of billableLines) {
      const raw = (qtyMap[item.line.id] ?? "0").trim();
      const valMilli = toMilli(raw);
      if (valMilli > 0) {
        out.push({
          commande_ligne_id: item.line.id,
          quantite: fromMilli(valMilli)
        });
      }
    }
    return out;
  }, [billableLines, qtyMap]);

  const hasOverflow = React.useMemo(() => {
    if (mode === "DELIVERED_ONLY") return false;
    return billableLines.some((item) => {
      const valMilli = toMilli(qtyMap[item.line.id] ?? "0");
      return valMilli > item.remainingMilli;
    });
  }, [billableLines, qtyMap, mode]);

  if (!order) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl" closeLabel={t("common:actions.close")}>
        <DialogHeader className="text-start">
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-primary" />
            <span>{t("sales:invoices.modals.fromOrder.title")}</span>
          </DialogTitle>
          <DialogDescription>
            {t("sales:invoices.modals.fromOrder.description", {
              numero: order.numero_commande,
              client: order.client?.raison_sociale ?? "-"
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {hasUninvoicedBls && summary && (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setMode("DELIVERED_ONLY")}
                className={`w-full rounded-lg border p-3.5 text-start transition-colors ${
                  mode === "DELIVERED_ONLY"
                    ? "border-primary bg-primary/5 ring-1 ring-primary"
                    : "border-border bg-card hover:bg-muted/40"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-medium text-foreground">
                    <Truck className="h-4 w-4 text-primary" />
                    <span>{t("sales:invoices.modals.fromOrder.modeDeliveredRecommended")}</span>
                  </div>
                  <Badge variant="secondary" dir="ltr" className="tabular-nums">
                    {summary.delivered_pct}% {t("sales:invoices.modals.fromOrder.deliveredPctLabel")}
                  </Badge>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {t("sales:invoices.modals.fromOrder.modeDeliveredHint")}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {summary.uninvoiced_delivery_notes.map((bl) => (
                    <Badge key={bl.id} variant="outline" dir="ltr" className="font-mono text-[11px] tabular-nums">
                      {bl.numero_bl} ({bl.date_livraison})
                    </Badge>
                  ))}
                </div>
              </button>

              {hasDirectRemaining && (
                <button
                  type="button"
                  onClick={() => setMode("ORDER_REMAINING")}
                  className={`w-full rounded-lg border p-3 text-start transition-colors ${
                    mode === "ORDER_REMAINING"
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : "border-border bg-card hover:bg-muted/40"
                  }`}
                >
                  <div className="text-sm font-medium text-foreground">
                    {t("sales:invoices.modals.fromOrder.modeRemainingSecondary")}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("sales:invoices.modals.fromOrder.modeRemainingHint")}
                  </p>
                </button>
              )}
            </div>
          )}

          <div className="max-w-xs space-y-1.5">
            <Label htmlFor="from-order-invoice-date">
              {t("sales:invoices.header.dateFacture")}
            </Label>
            <Input
              id="from-order-invoice-date"
              type="date"
              dir="ltr"
              value={dateFacture}
              onChange={(e) => setDateFacture(e.target.value)}
            />
          </div>

          {mode === "ORDER_REMAINING" && (
            <>
              <div className="max-h-72 overflow-y-auto rounded-md border border-border">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50">
                    <tr>
                      <th className="px-3 py-2 text-start font-medium">
                        {t("sales:quotes.lines.article")}
                      </th>
                      <th className="px-3 py-2 text-end font-medium">
                        {t("sales:invoices.modals.fromOrder.remainingQty")}
                      </th>
                      <th className="px-3 py-2 text-end font-medium">
                        {t("sales:invoices.modals.fromOrder.invoiceQty")}
                        <RequiredMark />
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {billableLines.map(({ line, remainingMilli, remainingStr }) => {
                      const val = qtyMap[line.id] ?? remainingStr;
                      const exceeded = toMilli(val) > remainingMilli;
                      return (
                        <tr key={line.id}>
                          <td className="px-3 py-2">
                            <div className="font-medium text-foreground">
                              {line.designation_snapshot_fr}
                            </div>
                            <div dir="ltr" className="font-mono text-[11px] text-muted-foreground">
                              {line.code_article_snapshot} • {line.prix_unitaire_ht} TND
                            </div>
                          </td>
                          <td dir="ltr" className="px-3 py-2 text-end tabular-nums text-muted-foreground">
                            {remainingStr} {line.unite_code_snapshot}
                          </td>
                          <td className="px-3 py-2 text-end">
                            <Input
                              type="text"
                              dir="ltr"
                              aria-required="true"
                              value={val}
                              onChange={(e) =>
                                setQtyMap((prev) => ({ ...prev, [line.id]: e.target.value }))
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

              {hasOverflow && (
                <p className="text-xs font-medium text-destructive">
                  {t("sales:invoices.modals.fromOrder.overflowWarning")}
                </p>
              )}
            </>
          )}
        </div>

        {mode === "ORDER_REMAINING" && <RequiredFieldsLegend />}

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
            disabled={
              isPending ||
              (mode === "ORDER_REMAINING" && (selectedLinesPayload.length === 0 || hasOverflow))
            }
            onClick={() =>
              void onConfirm(
                order.id,
                mode === "DELIVERED_ONLY"
                  ? { mode: "DELIVERED_ONLY", date_facture: dateFacture }
                  : {
                      mode: "ORDER_REMAINING",
                      date_facture: dateFacture,
                      lignes: selectedLinesPayload
                    }
              )
            }
            className="gap-2"
          >
            {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{t("sales:invoices.modals.fromOrder.confirm")}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
