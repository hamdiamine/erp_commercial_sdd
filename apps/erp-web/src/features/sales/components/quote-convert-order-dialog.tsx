import * as React from "react";
import { useTranslation } from "react-i18next";
import { ArrowRightCircle, Loader2 } from "lucide-react";
import { toast } from "sonner";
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
  RequiredMark
} from "@repo/ui";
import { RequiredFieldsLegend } from "../../../components/required-fields-legend.js";
import { getApiErrorTranslationKey } from "../../../lib/api-client.js";
import { useConvertQuoteToOrderMutation } from "../orders-hooks.js";
import type { SalesOrderDto, SalesQuoteDto } from "../types.js";

interface QuoteConvertOrderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quote: SalesQuoteDto;
  onConverted?: (order: SalesOrderDto) => void;
}

interface LineSelectionState {
  checked: boolean;
  quantite: string;
  maxQty: number;
}

function parseQty(raw: string): number {
  const n = Number.parseFloat(raw.replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

export function QuoteConvertOrderDialog({
  open,
  onOpenChange,
  quote,
  onConverted
}: QuoteConvertOrderDialogProps) {
  const { t, i18n } = useTranslation(["sales", "common", "errors"]);
  const isAr = i18n.language === "ar";
  const convertMutation = useConvertQuoteToOrderMutation();

  const remainingLines = React.useMemo(
    () =>
      quote.lignes.filter((line) => {
        const rem = parseQty(line.qte_reliquat ?? line.quantite);
        return rem > 0;
      }),
    [quote.lignes]
  );

  const [referenceBcClient, setReferenceBcClient] = React.useState("");
  const [selections, setSelections] = React.useState<Record<string, LineSelectionState>>({});

  React.useEffect(() => {
    if (!open) return;
    setReferenceBcClient("");
    const initial: Record<string, LineSelectionState> = {};
    for (const line of remainingLines) {
      const remStr = line.qte_reliquat ?? line.quantite;
      initial[line.id] = {
        checked: true,
        quantite: remStr,
        maxQty: parseQty(remStr)
      };
    }
    setSelections(initial);
  }, [open, remainingLines]);

  const selectedEntries = React.useMemo(
    () =>
      remainingLines
        .map((line) => ({ line, state: selections[line.id] }))
        .filter(
          (entry): entry is { line: (typeof remainingLines)[number]; state: LineSelectionState } =>
            Boolean(entry.state?.checked)
        ),
    [remainingLines, selections]
  );

  const hasInvalidQty = selectedEntries.some(({ state }) => {
    const qty = parseQty(state.quantite);
    return qty <= 0 || qty > state.maxQty + 1e-9;
  });

  const isFullRemainingConversion =
    selectedEntries.length === remainingLines.length &&
    selectedEntries.every(({ state }) => Math.abs(parseQty(state.quantite) - state.maxQty) < 1e-6);

  const handleToggleLine = (lineId: string, checked: boolean) => {
    setSelections((prev) => {
      const current = prev[lineId];
      if (!current) return prev;
      return {
        ...prev,
        [lineId]: { ...current, checked }
      };
    });
  };

  const handleQtyChange = (lineId: string, rawValue: string) => {
    setSelections((prev) => {
      const current = prev[lineId];
      if (!current) return prev;
      return {
        ...prev,
        [lineId]: { ...current, quantite: rawValue, checked: true }
      };
    });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (selectedEntries.length === 0 || hasInvalidQty) return;

    const bcRef = referenceBcClient.trim() || null;
    try {
      const order = await convertMutation.mutateAsync({
        quoteId: quote.id,
        payload: {
          ...(bcRef ? { reference_bc_client: bcRef } : {}),
          ...(!isFullRemainingConversion
            ? {
                lines: selectedEntries.map(({ line, state }) => ({
                  devisLigneId: line.id,
                  quantite: Math.round(parseQty(state.quantite) * 1000) / 1000
                }))
              }
            : {})
        }
      });
      toast.success(t("sales:quotes.toasts.convertedToOrder", { numero: order.numero_commande }));
      onOpenChange(false);
      onConverted?.(order);
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t("common:actions.close")} className="sm:max-w-2xl">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>
              {t("sales:quotes.convertModal.title", { numero: quote.numero_devis })}
            </DialogTitle>
            <DialogDescription>{t("sales:quotes.convertModal.description")}</DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="quote-convert-bc-client">
              {t("sales:quotes.convertModal.bcClientLabel")}
            </Label>
            <Input
              id="quote-convert-bc-client"
              dir="ltr"
              value={referenceBcClient}
              onChange={(e) => setReferenceBcClient(e.target.value)}
              placeholder={t("sales:quotes.convertModal.bcClientPlaceholder")}
              maxLength={100}
              className="font-mono"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{t("sales:quotes.convertModal.linesTitle")}</span>
              <span>
                {t("sales:quotes.convertModal.selectedCount", {
                  selected: selectedEntries.length,
                  total: remainingLines.length
                })}
              </span>
            </div>

            <div className="max-h-72 overflow-y-auto rounded-md border border-border">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-muted/80 text-muted-foreground">
                  <tr className="border-b border-border">
                    <th className="w-9 px-2 py-2 text-center" />
                    <th className="px-2 py-2 text-start">{t("sales:quotes.lines.article")}</th>
                    <th className="w-24 px-2 py-2 text-end">
                      {t("sales:quotes.convertModal.remainingCol")}
                    </th>
                    <th className="w-32 px-2 py-2 text-end">
                      {t("sales:quotes.convertModal.qtyToOrderCol")}
                      <RequiredMark />
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {remainingLines.map((line) => {
                    const st = selections[line.id] ?? {
                      checked: true,
                      quantite: line.qte_reliquat ?? line.quantite,
                      maxQty: parseQty(line.qte_reliquat ?? line.quantite)
                    };
                    const qtyNum = parseQty(st.quantite);
                    const isOver = st.checked && (qtyNum <= 0 || qtyNum > st.maxQty + 1e-9);
                    return (
                      <tr key={line.id} className="hover:bg-muted/30">
                        <td className="px-2 py-2 text-center">
                          <input
                            type="checkbox"
                            checked={st.checked}
                            onChange={(e) => handleToggleLine(line.id, e.target.checked)}
                            className="h-4 w-4 rounded border-input accent-primary"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <p className="font-medium text-foreground">
                            {isAr && line.designation_snapshot_ar
                              ? line.designation_snapshot_ar
                              : line.designation_snapshot_fr}
                          </p>
                          <p dir="ltr" className="font-mono text-[11px] text-muted-foreground">
                            {line.code_article_snapshot} · {line.prix_unitaire_ht} TND
                          </p>
                        </td>
                        <td className="px-2 py-2 text-end">
                          <span dir="ltr" className="font-mono text-muted-foreground tabular-nums">
                            {line.qte_reliquat ?? line.quantite} {line.unite_code_snapshot}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-end">
                          <Input
                            type="number"
                            step="any"
                            min="0.001"
                            max={st.maxQty}
                            dir="ltr"
                            disabled={!st.checked}
                            aria-required={st.checked}
                            value={st.quantite}
                            onChange={(e) => handleQtyChange(line.id, e.target.value)}
                            className={`h-8 text-end font-mono text-xs tabular-nums ${
                              isOver ? "border-destructive focus-visible:ring-destructive" : ""
                            }`}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {hasInvalidQty && (
              <p className="text-xs text-destructive">
                {t("sales:quotes.convertModal.invalidQtyError")}
              </p>
            )}
          </div>

          <RequiredFieldsLegend />

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("common:actions.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={
                selectedEntries.length === 0 || hasInvalidQty || convertMutation.isPending
              }
              className="gap-1.5"
            >
              {convertMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRightCircle className="h-4 w-4" />
              )}
              <span>{t("sales:quotes.convertModal.confirm")}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
