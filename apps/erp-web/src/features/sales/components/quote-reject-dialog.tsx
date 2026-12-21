import * as React from "react";
import { useTranslation } from "react-i18next";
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
  Textarea
} from "@repo/ui";
import { RequiredFieldsLegend } from "../../../components/required-fields-legend.js";
import { getApiErrorTranslationKey } from "../../../lib/api-client.js";
import { useReasonsDunningQuery } from "../../referentials/reasons-dunning-hooks.js";
import { useRejectQuoteMutation } from "../quotes-hooks.js";

interface QuoteRejectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quoteId: string;
  numeroDevis: string;
  onRejected?: () => void;
}

export function QuoteRejectDialog({
  open,
  onOpenChange,
  quoteId,
  numeroDevis,
  onRejected
}: QuoteRejectDialogProps) {
  const { t, i18n } = useTranslation(["sales", "common", "errors"]);
  const isAr = i18n.language === "ar";
  const [motifId, setMotifId] = React.useState("");
  const [commentaire, setCommentaire] = React.useState("");

  const reasonsQuery = useReasonsDunningQuery({
    categorie_usage: "MOTIF_REJET",
    statut: "ACTIF"
  });
  const rejectMutation = useRejectQuoteMutation();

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
      await rejectMutation.mutateAsync({
        id: quoteId,
        motif_rejet_id: motifId,
        commentaire: commentaire.trim() || null
      });
      toast.success(t("sales:quotes.toasts.rejected", { numero: numeroDevis }));
      onOpenChange(false);
      onRejected?.();
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t("common:actions.close")} className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{t("sales:quotes.rejectModal.title", { numero: numeroDevis })}</DialogTitle>
            <DialogDescription>{t("sales:quotes.rejectModal.description")}</DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="quote-reject-reason" required>
              {t("sales:quotes.rejectModal.reasonLabel")}
            </Label>
            {reasons.length === 0 ? (
              <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {t("sales:quotes.rejectModal.noReasons")}
              </p>
            ) : (
              <select
                id="quote-reject-reason"
                value={motifId}
                onChange={(e) => setMotifId(e.target.value)}
                required
                aria-required="true"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">{t("sales:quotes.rejectModal.reasonPlaceholder")}</option>
                {reasons.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} — {isAr && r.libelle_ar ? r.libelle_ar : r.libelle_fr}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="quote-reject-comment">
              {t("sales:quotes.rejectModal.commentLabel")}
            </Label>
            <Textarea
              id="quote-reject-comment"
              value={commentaire}
              onChange={(e) => setCommentaire(e.target.value)}
              placeholder={t("sales:quotes.rejectModal.commentPlaceholder")}
              rows={3}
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
              variant="destructive"
              disabled={!motifId || rejectMutation.isPending}
            >
              {t("sales:quotes.rejectModal.confirm")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
