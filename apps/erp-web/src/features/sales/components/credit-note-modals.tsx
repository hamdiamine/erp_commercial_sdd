import * as React from "react";
import { useTranslation } from "react-i18next";
import { CheckCircle2, Download, Loader2, Printer, RotateCcw } from "lucide-react";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Label,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Textarea
} from "@repo/ui";
import { apiRequestBlob } from "../../../lib/api-client.js";
import type {
  CreditNoteLinkedDeliveryNoteDto,
  CreditNoteLinkedOrderDto,
  CreditNoteLinkedQuoteDto
} from "../types.js";

export interface CreditNoteValidationImpactRow {
  reference_facture: string;
  reliquat_avant: string;
  montant_impute: string;
  reliquat_apres: string;
}

interface ValidateCreditNoteConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  referenceAvoir: string;
  montantTtc: string;
  clientName: string;
  encoursAvant: string;
  encoursApres: string;
  impacts: CreditNoteValidationImpactRow[];
  isPending: boolean;
  onConfirm: () => Promise<void>;
}

export function ValidateCreditNoteConfirmDialog({
  open,
  onOpenChange,
  referenceAvoir,
  montantTtc,
  clientName,
  encoursAvant,
  encoursApres,
  impacts,
  isPending,
  onConfirm
}: ValidateCreditNoteConfirmDialogProps) {
  const { t } = useTranslation(["sales", "common"]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl" closeLabel={t("common:actions.close")}>
        <DialogHeader className="text-start">
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <span>{t("sales:creditNotes.modals.validate.title")}</span>
          </DialogTitle>
          <DialogDescription>
            {t("sales:creditNotes.modals.validate.description", { reference: referenceAvoir })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="flex items-center justify-between rounded-md border border-border bg-muted/40 px-4 py-3">
            <span className="text-sm font-medium text-muted-foreground">
              {t("sales:creditNotes.summary.totalCreditTtc")}
            </span>
            <span dir="ltr" className="text-lg font-bold text-foreground tabular-nums">
              {montantTtc} TND
            </span>
          </div>

          <div className="rounded-md border border-border bg-card p-3 text-xs">
            <p className="mb-1.5 font-semibold text-foreground">
              {t("sales:creditNotes.modals.validate.customerImpactTitle", { client: clientName })}
            </p>
            <div className="flex items-center justify-between text-muted-foreground">
              <span>{t("sales:creditNotes.modals.validate.encoursBefore")}</span>
              <span dir="ltr" className="font-mono tabular-nums text-foreground">
                {encoursAvant} TND
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between text-muted-foreground">
              <span>{t("sales:creditNotes.modals.validate.encoursAfter")}</span>
              <span
                dir="ltr"
                className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400"
              >
                {encoursApres} TND
              </span>
            </div>
          </div>

          {impacts.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("sales:creditNotes.modals.validate.invoicesImpactTitle")}
              </p>
              <div className="overflow-hidden rounded-md border border-border">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50">
                    <tr>
                      <th className="px-3 py-1.5 text-start font-medium">
                        {t("sales:creditNotes.allocations.invoiceRef")}
                      </th>
                      <th className="px-3 py-1.5 text-end font-medium">
                        {t("sales:creditNotes.allocations.balanceBefore")}
                      </th>
                      <th className="px-3 py-1.5 text-end font-medium">
                        {t("sales:creditNotes.allocations.imputedAmount")}
                      </th>
                      <th className="px-3 py-1.5 text-end font-medium">
                        {t("sales:creditNotes.allocations.balanceAfter")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {impacts.map((row) => (
                      <tr key={row.reference_facture}>
                        <td className="px-3 py-1.5 font-mono" dir="ltr">
                          {row.reference_facture}
                        </td>
                        <td className="px-3 py-1.5 text-end tabular-nums" dir="ltr">
                          {row.reliquat_avant}
                        </td>
                        <td className="px-3 py-1.5 text-end font-medium tabular-nums" dir="ltr">
                          - {row.montant_impute}
                        </td>
                        <td
                          className="px-3 py-1.5 text-end font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums"
                          dir="ltr"
                        >
                          {row.reliquat_apres}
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
            className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
          >
            {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{t("sales:creditNotes.modals.validate.confirm")}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface CreditNotePdfPreviewSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  creditNoteId: string | null;
  referenceAvoir: string;
}

export function CreditNotePdfPreviewSheet({
  open,
  onOpenChange,
  creditNoteId,
  referenceAvoir
}: CreditNotePdfPreviewSheetProps) {
  const { t, i18n } = useTranslation(["sales", "common"]);
  const [blobUrl, setBlobUrl] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const lang = i18n.language === "ar" ? "ar" : "fr";

  React.useEffect(() => {
    if (!open || !creditNoteId) return;
    let active = true;
    let createdUrl: string | null = null;

    setLoading(true);
    setError(null);

    apiRequestBlob(`/api/sales/credit-notes/${creditNoteId}/pdf?lang=${lang}`)
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setBlobUrl(createdUrl);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : t("common:states.error"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
      setBlobUrl(null);
    };
  }, [open, creditNoteId, lang, t]);

  const handleDownload = () => {
    if (!blobUrl) return;
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = `${referenceAvoir || "avoir"}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handlePrint = () => {
    if (!blobUrl) return;
    const win = window.open(blobUrl, "_blank");
    if (win) {
      win.focus();
      win.print();
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="end"
        className="flex w-full flex-col sm:max-w-4xl"
        closeLabel={t("common:actions.close")}
      >
        <SheetHeader className="text-start">
          <div className="flex flex-wrap items-center justify-between gap-2 pe-8">
            <div>
              <SheetTitle>{t("sales:creditNotes.modals.pdf.title")}</SheetTitle>
              <SheetDescription dir="ltr" className="font-mono">
                {referenceAvoir}
              </SheetDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handlePrint}
                disabled={!blobUrl}
                className="gap-1.5"
              >
                <Printer className="h-4 w-4" />
                <span>{t("sales:creditNotes.modals.pdf.print")}</span>
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleDownload}
                disabled={!blobUrl}
                className="gap-1.5"
              >
                <Download className="h-4 w-4" />
                <span>{t("sales:creditNotes.modals.pdf.download")}</span>
              </Button>
            </div>
          </div>
        </SheetHeader>

        <div className="mt-4 flex-1 overflow-hidden rounded-md border border-border bg-muted/30">
          {loading && (
            <div className="flex h-full min-h-[420px] items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>{t("common:states.loading")}</span>
            </div>
          )}
          {!loading && error && (
            <div className="flex h-full min-h-[420px] items-center justify-center p-6 text-sm text-destructive">
              {error}
            </div>
          )}
          {!loading && !error && blobUrl && (
            <iframe
              title={referenceAvoir}
              src={blobUrl}
              className="h-full min-h-[540px] w-full border-0"
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

interface ReopenCreditNoteSourcesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  referenceAvoir: string;
  deliveryNotes: CreditNoteLinkedDeliveryNoteDto[];
  orders: CreditNoteLinkedOrderDto[];
  quotes: CreditNoteLinkedQuoteDto[];
  isPending: boolean;
  onConfirm: (motif: string) => Promise<void>;
}

export function ReopenCreditNoteSourcesDialog({
  open,
  onOpenChange,
  referenceAvoir,
  deliveryNotes,
  orders,
  quotes,
  isPending,
  onConfirm
}: ReopenCreditNoteSourcesDialogProps) {
  const { t } = useTranslation(["sales", "common"]);
  const [motif, setMotif] = React.useState("");

  React.useEffect(() => {
    if (open) {
      setMotif("");
    }
  }, [open]);

  const trimmed = motif.trim();
  const isValid = trimmed.length >= 10;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" closeLabel={t("common:actions.close")}>
        <DialogHeader className="text-start">
          <DialogTitle className="flex items-center gap-2">
            <RotateCcw className="h-5 w-5 text-primary" />
            <span>{t("sales:creditNotes.modals.reopenSources.title")}</span>
          </DialogTitle>
          <DialogDescription>
            {t("sales:creditNotes.modals.reopenSources.description", {
              reference: referenceAvoir
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2 text-start">
          <div className="space-y-2 rounded-md border border-border bg-muted/30 p-3 text-xs">
            <p className="font-semibold text-foreground">
              {t("sales:creditNotes.modals.reopenSources.previewTitle")}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {deliveryNotes.map((dn) => (
                <Badge key={dn.id} variant="outline" className="gap-1 bg-card">
                  <span dir="ltr" className="font-mono tabular-nums">
                    {dn.numero_bl}
                  </span>
                </Badge>
              ))}
              {orders.map((ord) => (
                <Badge key={ord.id} variant="outline" className="gap-1 bg-card">
                  <span dir="ltr" className="font-mono tabular-nums">
                    {ord.numero_commande}
                  </span>
                </Badge>
              ))}
              {quotes.map((q) => (
                <Badge key={q.id} variant="outline" className="gap-1 bg-card">
                  <span dir="ltr" className="font-mono tabular-nums">
                    {q.numero_devis}
                  </span>
                </Badge>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reopen-sources-motif" required>
              {t("sales:creditNotes.modals.reopenSources.motifLabel")}
            </Label>
            <Textarea
              id="reopen-sources-motif"
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              placeholder={t("sales:creditNotes.modals.reopenSources.motifPlaceholder")}
              rows={3}
              aria-required="true"
              aria-invalid={motif.length > 0 && !isValid}
            />
            <p className="text-xs text-muted-foreground">
              {t("sales:creditNotes.modals.reopenSources.motifHint")}
            </p>
          </div>

          <p className="text-xs text-muted-foreground">
            <span className="me-1 text-destructive" aria-hidden="true">
              *
            </span>
            {t("common:form.requiredFieldsLegend")}
          </p>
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
            disabled={!isValid || isPending}
            onClick={() => void onConfirm(trimmed)}
            className="gap-1.5"
          >
            {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{t("sales:creditNotes.modals.reopenSources.confirm")}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
