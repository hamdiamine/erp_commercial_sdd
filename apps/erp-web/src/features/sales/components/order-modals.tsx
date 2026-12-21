import * as React from "react";
import { useTranslation } from "react-i18next";
import { Download, Loader2, Printer } from "lucide-react";
import { toast } from "sonner";
import {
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
import { RequiredFieldsLegend } from "../../../components/required-fields-legend.js";
import { apiRequestBlob, getApiErrorTranslationKey } from "../../../lib/api-client.js";
import { useReasonsDunningQuery } from "../../referentials/reasons-dunning-hooks.js";
import {
  useCloseOrderMutation,
  useRequestCancelOrderMutation,
  useUnblockOrderMutation,
  useValidateCancelOrderMutation
} from "../orders-hooks.js";
import type { SalesOrderDto } from "../types.js";

// ============================================================================
// 1. Unblock Credit Modal (min 10 chars reason)
// ============================================================================
export function OrderUnblockDialog({
  open,
  onOpenChange,
  order,
  onSuccess
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: SalesOrderDto;
  onSuccess?: () => void;
}) {
  const { t } = useTranslation(["sales", "common", "errors"]);
  const [motif, setMotif] = React.useState("");
  const unblockMutation = useUnblockOrderMutation();

  React.useEffect(() => {
    if (open) setMotif("");
  }, [open]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (motif.trim().length < 10) return;
    try {
      await unblockMutation.mutateAsync({ id: order.id, motif_deblocage: motif.trim() });
      toast.success(t("sales:orders.toasts.unblocked", { numero: order.numero_commande }));
      onOpenChange(false);
      onSuccess?.();
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t("common:actions.close")} className="sm:max-w-lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>
              {t("sales:orders.modals.unblockTitle", { numero: order.numero_commande })}
            </DialogTitle>
            <DialogDescription>{t("sales:orders.modals.unblockDescription")}</DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-muted/40 p-3 text-xs">
            <div>
              <p className="text-muted-foreground">{t("sales:orders.modals.currentConsumed")}</p>
              <p dir="ltr" className="font-mono font-semibold text-foreground tabular-nums">
                {order.client?.encours_consomme_tnd ?? "0.000"} TND
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">{t("sales:orders.modals.authorizedLimit")}</p>
              <p dir="ltr" className="font-mono font-semibold text-foreground tabular-nums">
                {order.client?.encours_autorise_tnd ?? "0.000"} TND
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">{t("sales:orders.modals.orderAmount")}</p>
              <p dir="ltr" className="font-mono font-semibold text-foreground tabular-nums">
                {order.total_ttc} TND
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">{t("sales:orders.modals.excessAmount")}</p>
              <p dir="ltr" className="font-mono font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                {order.depassement_encours_tnd ?? "0.000"} TND
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="order-unblock-reason" required>
              {t("sales:orders.modals.unblockReasonLabel")}
            </Label>
            <Textarea
              id="order-unblock-reason"
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              placeholder={t("sales:orders.modals.unblockReasonPlaceholder")}
              rows={3}
              required
              aria-required="true"
              minLength={10}
              maxLength={1000}
            />
          </div>

          <RequiredFieldsLegend />

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("common:actions.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={motif.trim().length < 10 || unblockMutation.isPending}
            >
              {t("sales:orders.modals.unblockConfirm")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================================
// 2. Close (Solde Manuel) Modal
// ============================================================================
export function OrderCloseDialog({
  open,
  onOpenChange,
  order,
  onSuccess
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: SalesOrderDto;
  onSuccess?: () => void;
}) {
  const { t, i18n } = useTranslation(["sales", "common", "errors"]);
  const isAr = i18n.language === "ar";
  const [motifId, setMotifId] = React.useState("");
  const [commentaire, setCommentaire] = React.useState("");

  const reasonsQuery = useReasonsDunningQuery({
    categorie_usage: "MOTIF_SOLDE_CMD",
    statut: "ACTIF"
  });
  const closeMutation = useCloseOrderMutation();
  const reasons = reasonsQuery.data ?? [];

  React.useEffect(() => {
    if (open) {
      setMotifId(reasons[0]?.id ?? "");
      setCommentaire("");
    }
  }, [open, reasons]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!motifId) return;
    try {
      await closeMutation.mutateAsync({
        id: order.id,
        motif_solde_annul_id: motifId,
        commentaire: commentaire.trim() || null
      });
      toast.success(t("sales:orders.toasts.closed", { numero: order.numero_commande }));
      onOpenChange(false);
      onSuccess?.();
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t("common:actions.close")} className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>
              {t("sales:orders.modals.closeTitle", { numero: order.numero_commande })}
            </DialogTitle>
            <DialogDescription>{t("sales:orders.modals.closeDescription")}</DialogDescription>
          </DialogHeader>

          <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs">
            <span className="text-muted-foreground">{t("sales:orders.modals.releasedCredit")} : </span>
            <span dir="ltr" className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {order.total_ttc} TND
            </span>
          </div>

          <div className="space-y-2">
            <Label htmlFor="order-close-reason" required>
              {t("sales:orders.modals.reasonLabel")}
            </Label>
            {reasons.length === 0 ? (
              <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {t("sales:orders.modals.noReasons")}
              </p>
            ) : (
              <select
                id="order-close-reason"
                value={motifId}
                onChange={(e) => setMotifId(e.target.value)}
                required
                aria-required="true"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground"
              >
                <option value="">{t("sales:orders.modals.reasonPlaceholder")}</option>
                {reasons.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} — {isAr && r.libelle_ar ? r.libelle_ar : r.libelle_fr}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="order-close-comment">{t("sales:orders.modals.commentLabel")}</Label>
            <Textarea
              id="order-close-comment"
              value={commentaire}
              onChange={(e) => setCommentaire(e.target.value)}
              placeholder={t("sales:orders.modals.commentPlaceholder")}
              rows={3}
            />
          </div>

          <RequiredFieldsLegend />

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("common:actions.cancel")}
            </Button>
            <Button type="submit" disabled={!motifId || closeMutation.isPending}>
              {t("sales:orders.modals.closeConfirm")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================================
// 3. Request Cancel Modal
// ============================================================================
export function OrderCancelRequestDialog({
  open,
  onOpenChange,
  order,
  onSuccess
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: SalesOrderDto;
  onSuccess?: () => void;
}) {
  const { t, i18n } = useTranslation(["sales", "common", "errors"]);
  const isAr = i18n.language === "ar";
  const [motifId, setMotifId] = React.useState("");
  const [commentaire, setCommentaire] = React.useState("");

  const reasonsQuery = useReasonsDunningQuery({
    categorie_usage: "MOTIF_SOLDE_CMD",
    statut: "ACTIF"
  });
  const requestCancelMutation = useRequestCancelOrderMutation();
  const reasons = reasonsQuery.data ?? [];

  React.useEffect(() => {
    if (open) {
      setMotifId(reasons[0]?.id ?? "");
      setCommentaire("");
    }
  }, [open, reasons]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!motifId) return;
    try {
      await requestCancelMutation.mutateAsync({
        id: order.id,
        motif_solde_annul_id: motifId,
        commentaire: commentaire.trim() || null
      });
      toast.success(t("sales:orders.toasts.cancelRequested", { numero: order.numero_commande }));
      onOpenChange(false);
      onSuccess?.();
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t("common:actions.close")} className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>
              {t("sales:orders.modals.requestCancelTitle", { numero: order.numero_commande })}
            </DialogTitle>
            <DialogDescription>
              {t("sales:orders.modals.requestCancelDescription")}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="order-cancel-reason" required>
              {t("sales:orders.modals.reasonLabel")}
            </Label>
            {reasons.length === 0 ? (
              <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {t("sales:orders.modals.noReasons")}
              </p>
            ) : (
              <select
                id="order-cancel-reason"
                value={motifId}
                onChange={(e) => setMotifId(e.target.value)}
                required
                aria-required="true"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground"
              >
                <option value="">{t("sales:orders.modals.reasonPlaceholder")}</option>
                {reasons.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} — {isAr && r.libelle_ar ? r.libelle_ar : r.libelle_fr}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="order-cancel-comment">{t("sales:orders.modals.commentLabel")}</Label>
            <Textarea
              id="order-cancel-comment"
              value={commentaire}
              onChange={(e) => setCommentaire(e.target.value)}
              placeholder={t("sales:orders.modals.commentPlaceholder")}
              rows={3}
            />
          </div>

          <RequiredFieldsLegend />

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("common:actions.cancel")}
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={!motifId || requestCancelMutation.isPending}
            >
              {t("sales:orders.modals.requestCancelConfirm")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================================
// 4. Decide Cancel Modal (Supervisor Approve / Refuse)
// ============================================================================
export function OrderCancelDecideDialog({
  open,
  onOpenChange,
  order,
  onSuccess
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: SalesOrderDto;
  onSuccess?: () => void;
}) {
  const { t } = useTranslation(["sales", "common", "errors"]);
  const [commentaire, setCommentaire] = React.useState("");
  const validateCancelMutation = useValidateCancelOrderMutation();

  React.useEffect(() => {
    if (open) setCommentaire("");
  }, [open]);

  const handleDecision = async (decision: "VALIDER" | "REFUSER") => {
    try {
      await validateCancelMutation.mutateAsync({
        id: order.id,
        decision,
        commentaire: commentaire.trim() || null
      });
      toast.success(
        decision === "VALIDER"
          ? t("sales:orders.toasts.cancelApproved", { numero: order.numero_commande })
          : t("sales:orders.toasts.cancelRefused", { numero: order.numero_commande })
      );
      onOpenChange(false);
      onSuccess?.();
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t("common:actions.close")} className="sm:max-w-md">
        <div className="space-y-4">
          <DialogHeader>
            <DialogTitle>
              {t("sales:orders.modals.decideCancelTitle", { numero: order.numero_commande })}
            </DialogTitle>
            <DialogDescription>
              {t("sales:orders.modals.decideCancelDescription")}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="order-decide-comment">{t("sales:orders.modals.commentLabel")}</Label>
            <Textarea
              id="order-decide-comment"
              value={commentaire}
              onChange={(e) => setCommentaire(e.target.value)}
              placeholder={t("sales:orders.modals.commentPlaceholder")}
              rows={3}
            />
          </div>

          <DialogFooter className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={validateCancelMutation.isPending}
              onClick={() => void handleDecision("REFUSER")}
            >
              {t("sales:orders.modals.refuseCancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={validateCancelMutation.isPending}
              onClick={() => void handleDecision("VALIDER")}
            >
              {t("sales:orders.modals.approveCancel")}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================================
// 5. Order PDF Preview Sheet
// ============================================================================
export function OrderPdfPreviewSheet({
  open,
  onOpenChange,
  orderId,
  numeroCommande
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderId: string | null;
  numeroCommande: string;
}) {
  const { t, i18n } = useTranslation(["sales", "common"]);
  const [blobUrl, setBlobUrl] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState(false);
  const iframeRef = React.useRef<HTMLIFrameElement | null>(null);

  React.useEffect(() => {
    if (!open || !orderId) return;
    let cancelled = false;
    let currentUrl: string | null = null;
    setLoading(true);
    setError(false);

    const lang = i18n.language === "ar" ? "ar" : "fr";
    void apiRequestBlob(`/api/sales/orders/${orderId}/pdf?lang=${lang}`)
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
  }, [open, orderId, i18n.language]);

  const handleDownload = () => {
    if (!blobUrl) return;
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = `${numeroCommande}.pdf`;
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
        <SheetHeader className="flex flex-row items-start justify-between gap-4 pe-8">
          <div className="space-y-1 text-start">
            <SheetTitle dir="ltr" className="tabular-nums">
              {t("sales:orders.pdfSheet.title", { numero: numeroCommande })}
            </SheetTitle>
            <SheetDescription>{t("sales:orders.pdfSheet.description")}</SheetDescription>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => iframeRef.current?.contentWindow?.print()}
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
              <span>{t("sales:quotes.pdfSheet.loading")}</span>
            </div>
          )}
          {!loading && error && (
            <div className="flex h-full items-center justify-center p-6 text-sm text-destructive">
              {t("sales:quotes.pdfSheet.error")}
            </div>
          )}
          {!loading && !error && blobUrl && (
            <iframe
              ref={iframeRef}
              src={blobUrl}
              title={numeroCommande}
              className="h-full min-h-[70vh] w-full border-0"
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
