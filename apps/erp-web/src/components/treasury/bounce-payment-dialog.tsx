import * as React from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Switch
} from "@repo/ui";
import type { UnpaidHandlingPolicy, WithholdingCertStatus } from "../../features/treasury/types.js";
import { RequiredFieldsLegend } from "../required-fields-legend.js";

export interface BounceTargetInfo {
  id: string;
  reference: string;
  amountTnd: string;
  snapshotPolicy: UnpaidHandlingPolicy | null;
  withholdingStatus: WithholdingCertStatus | null;
}

export interface BouncePaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: BounceTargetInfo | null;
  activeTenantPolicy: UnpaidHandlingPolicy;
  isPending?: boolean;
  onConfirm: (payload: {
    date_rejet: string;
    motif_rejet: string;
    frais_rejet_tnd: string;
    debiter_frais_bancaires: boolean;
  }) => Promise<void>;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function BouncePaymentDialog({
  open,
  onOpenChange,
  target,
  activeTenantPolicy,
  isPending = false,
  onConfirm
}: BouncePaymentDialogProps) {
  const { t } = useTranslation(["treasury", "common"]);
  const [dateRejet, setDateRejet] = React.useState(todayIso);
  const [motifRejet, setMotifRejet] = React.useState("");
  const [fraisRejet, setFraisRejet] = React.useState("0.000");
  const [debitFees, setDebitFees] = React.useState(true);

  React.useEffect(() => {
    if (open) {
      setDateRejet(todayIso());
      setMotifRejet("");
      setFraisRejet("0.000");
      setDebitFees(true);
    }
  }, [open]);

  if (!target) return null;

  const effectivePolicy: UnpaidHandlingPolicy = target.snapshotPolicy ?? activeTenantPolicy;

  let impactMessage: string;
  if (effectivePolicy === "SUIVI_PIECE") {
    impactMessage = t("treasury:dialogs.impactSuiviPiece", { amount: target.amountTnd });
  } else if (target.withholdingStatus === "RECU") {
    impactMessage = t("treasury:dialogs.impactReopenRsReceived", { amount: target.amountTnd });
  } else if (target.withholdingStatus === "EN_ATTENTE") {
    impactMessage = t("treasury:dialogs.impactReopenRsPending");
  } else {
    impactMessage = t("treasury:dialogs.impactReopenNoRs");
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dateRejet || motifRejet.trim().length < 5) return;
    await onConfirm({
      date_rejet: dateRejet,
      motif_rejet: motifRejet.trim(),
      frais_rejet_tnd: fraisRejet.trim() || "0.000",
      debiter_frais_bancaires: debitFees
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t("common:actions.close")}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="h-5 w-5" />
            <span>{t("treasury:dialogs.bounceTitle")}</span>
          </DialogTitle>
          <DialogDescription>
            {t("treasury:dialogs.bounceDescription", {
              ref: target.reference,
              amount: target.amountTnd
            })}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs text-foreground">
            {impactMessage}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bounce-date-rejet" required>
              {t("treasury:dialogs.dateRejet")}
            </Label>
            <Input
              id="bounce-date-rejet"
              type="date"
              value={dateRejet}
              onChange={(e) => setDateRejet(e.target.value)}
              dir="ltr"
              className="tabular-nums"
              aria-required="true"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bounce-motif-rejet" required>
              {t("treasury:dialogs.motifRejetText")}
            </Label>
            <Input
              id="bounce-motif-rejet"
              value={motifRejet}
              onChange={(e) => setMotifRejet(e.target.value)}
              placeholder={t("treasury:dialogs.motifRejetPlaceholder")}
              minLength={5}
              aria-required="true"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bounce-frais-rejet">{t("treasury:dialogs.fraisRejet")}</Label>
            <Input
              id="bounce-frais-rejet"
              value={fraisRejet}
              onChange={(e) => setFraisRejet(e.target.value)}
              dir="ltr"
              className="font-mono tabular-nums"
              placeholder="0.000"
            />
          </div>

          <div className="flex items-center justify-between rounded-md border border-border p-3">
            <Label htmlFor="bounce-debit-fees" className="text-sm font-normal">
              {t("treasury:dialogs.debitBankFees")}
            </Label>
            <Switch
              id="bounce-debit-fees"
              checked={debitFees}
              onCheckedChange={setDebitFees}
            />
          </div>

          <RequiredFieldsLegend />

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("common:actions.cancel")}
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={isPending || !dateRejet || motifRejet.trim().length < 5}
            >
              {t("treasury:dialogs.confirmBounce")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
