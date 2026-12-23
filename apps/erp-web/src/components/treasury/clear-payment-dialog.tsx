import * as React from "react";
import { useTranslation } from "react-i18next";
import { CheckCircle2 } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label
} from "@repo/ui";
import { RequiredFieldsLegend } from "../required-fields-legend.js";

export interface ClearPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  batchCount?: number;
  isPending?: boolean;
  onConfirm: (payload: { date_encaissement: string; frais_bancaires_tnd: string }) => Promise<void>;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function ClearPaymentDialog({
  open,
  onOpenChange,
  batchCount,
  isPending = false,
  onConfirm
}: ClearPaymentDialogProps) {
  const { t } = useTranslation(["treasury", "common"]);
  const [dateEncaissement, setDateEncaissement] = React.useState(todayIso);
  const [fraisBancaires, setFraisBancaires] = React.useState("0.000");

  React.useEffect(() => {
    if (open) {
      setDateEncaissement(todayIso());
      setFraisBancaires("0.000");
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dateEncaissement) return;
    await onConfirm({
      date_encaissement: dateEncaissement,
      frais_bancaires_tnd: fraisBancaires.trim() || "0.000"
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t("common:actions.close")}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <span>
              {batchCount && batchCount > 1
                ? t("treasury:dialogs.clearBatchTitle", { count: batchCount })
                : t("treasury:dialogs.clearTitle")}
            </span>
          </DialogTitle>
          <DialogDescription>{t("treasury:dialogs.clearDescription")}</DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="clear-date-encaissement" required>
              {t("treasury:dialogs.dateEncaissement")}
            </Label>
            <Input
              id="clear-date-encaissement"
              type="date"
              value={dateEncaissement}
              onChange={(e) => setDateEncaissement(e.target.value)}
              dir="ltr"
              className="tabular-nums"
              aria-required="true"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="clear-frais-bancaires">{t("treasury:dialogs.fraisBancaires")}</Label>
            <Input
              id="clear-frais-bancaires"
              value={fraisBancaires}
              onChange={(e) => setFraisBancaires(e.target.value)}
              dir="ltr"
              className="font-mono tabular-nums"
              placeholder="0.000"
            />
          </div>

          <RequiredFieldsLegend />

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("common:actions.cancel")}
            </Button>
            <Button type="submit" disabled={isPending || !dateEncaissement}>
              {t("treasury:dialogs.confirmClear")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
