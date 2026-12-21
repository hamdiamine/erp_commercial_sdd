import * as React from "react";
import { useTranslation } from "react-i18next";
import { Loader2, Unlock } from "lucide-react";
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
import { useUnlockExpiredQuoteMutation } from "../quotes-hooks.js";

interface QuoteUnlockExpiredDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quoteId: string;
  numeroDevis: string;
  dateExpiration: string;
  onUnlocked?: () => void;
}

export function QuoteUnlockExpiredDialog({
  open,
  onOpenChange,
  quoteId,
  numeroDevis,
  dateExpiration,
  onUnlocked
}: QuoteUnlockExpiredDialogProps) {
  const { t } = useTranslation(["sales", "common", "errors"]);
  const [motif, setMotif] = React.useState("");
  const unlockMutation = useUnlockExpiredQuoteMutation();

  React.useEffect(() => {
    if (open) setMotif("");
  }, [open]);

  const trimmed = motif.trim();
  const isValid = trimmed.length >= 10;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isValid) return;
    try {
      await unlockMutation.mutateAsync({ id: quoteId, motif: trimmed });
      toast.success(t("sales:quotes.toasts.expirationUnlocked", { numero: numeroDevis }));
      onOpenChange(false);
      onUnlocked?.();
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
              {t("sales:quotes.unlockExpiredModal.title", { numero: numeroDevis })}
            </DialogTitle>
            <DialogDescription>
              {t("sales:quotes.unlockExpiredModal.description", { date: dateExpiration })}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="quote-unlock-expired-motif" required>
              {t("sales:quotes.unlockExpiredModal.reasonLabel")}
            </Label>
            <Textarea
              id="quote-unlock-expired-motif"
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              placeholder={t("sales:quotes.unlockExpiredModal.reasonPlaceholder")}
              rows={3}
              maxLength={1000}
              required
              aria-required="true"
            />
            <p className="text-[11px] text-muted-foreground">
              {t("sales:quotes.unlockExpiredModal.minCharsHint", {
                current: trimmed.length,
                min: 10
              })}
            </p>
          </div>

          <RequiredFieldsLegend />

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("common:actions.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={!isValid || unlockMutation.isPending}
              className="gap-1.5"
            >
              {unlockMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Unlock className="h-4 w-4" />
              )}
              <span>{t("sales:quotes.unlockExpiredModal.confirm")}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
