import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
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
  Input,
  Label
} from "@repo/ui";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import { useCreateManualStockMovementMutation } from "../../features/inventory/hooks.js";
import type { ManualStockMovementType, Warehouse } from "../../features/inventory/types.js";
import { ApiError } from "../../lib/api-client.js";

export interface StockedArticleOption {
  id: string;
  code: string;
  designation_fr: string;
  designation_ar?: string | null;
}

const MANUAL_MOVEMENT_TYPES: readonly ManualStockMovementType[] = [
  "INITIALISATION",
  "CONSOMMATION",
  "AJUSTEMENT_ENTREE",
  "AJUSTEMENT_SORTIE"
];

const DECIMAL_3_REGEX = /^\d+(\.\d{1,3})?$/;

const manualMovementFormSchema = z
  .object({
    depot_id: z.string().uuid(),
    article_id: z.string().uuid(),
    type_mouvement: z.enum([
      "INITIALISATION",
      "CONSOMMATION",
      "AJUSTEMENT_ENTREE",
      "AJUSTEMENT_SORTIE"
    ]),
    quantite: z.string().trim().regex(DECIMAL_3_REGEX),
    cout_unitaire_tnd: z.union([z.string().trim().regex(DECIMAL_3_REGEX), z.literal("")]).optional(),
    motif: z.string().trim().max(500).optional(),
    beneficiaire_ref: z.string().trim().max(150).optional(),
    date_mouvement: z.string().optional()
  })
  .superRefine((data, ctx) => {
    if (data.type_mouvement === "INITIALISATION") {
      if (!data.cout_unitaire_tnd || data.cout_unitaire_tnd.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["cout_unitaire_tnd"],
          message: "ERR-STK-INIT-COST-REQUIRED"
        });
      }
    } else if (!data.motif || data.motif.trim().length < 5) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["motif"],
        message: "MOTIF_REQUIRED"
      });
    }
  });

type ManualMovementFormValues = z.infer<typeof manualMovementFormSchema>;

export interface ManualStockMovementDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  warehouses: Warehouse[];
  stockedArticles: StockedArticleOption[];
  defaultDepotId?: string;
}

export function ManualStockMovementDialog({
  open,
  onOpenChange,
  warehouses,
  stockedArticles,
  defaultDepotId
}: ManualStockMovementDialogProps) {
  const { t, i18n } = useTranslation(["inventory", "common", "errors"]);
  const isAr = i18n.language === "ar";
  const createMut = useCreateManualStockMovementMutation();

  const defaultWarehouse = React.useMemo(
    () => warehouses.find((w) => w.est_defaut) ?? warehouses[0] ?? null,
    [warehouses]
  );

  const form = useForm<ManualMovementFormValues>({
    resolver: zodResolver(manualMovementFormSchema),
    defaultValues: {
      depot_id: "",
      article_id: "",
      type_mouvement: "INITIALISATION",
      quantite: "",
      cout_unitaire_tnd: "",
      motif: "",
      beneficiaire_ref: "",
      date_mouvement: ""
    }
  });

  React.useEffect(() => {
    if (open) {
      form.reset({
        depot_id: defaultDepotId || defaultWarehouse?.id || "",
        article_id: stockedArticles[0]?.id ?? "",
        type_mouvement: "INITIALISATION",
        quantite: "",
        cout_unitaire_tnd: "",
        motif: "",
        beneficiaire_ref: "",
        date_mouvement: ""
      });
    }
  }, [open, defaultDepotId, defaultWarehouse?.id, stockedArticles, form]);

  const watchedType = form.watch("type_mouvement");
  const isInit = watchedType === "INITIALISATION";
  const isConsumption = watchedType === "CONSOMMATION";
  const isEntryType = watchedType === "INITIALISATION" || watchedType === "AJUSTEMENT_ENTREE";
  const isMotifRequired = !isInit;

  const resolveApiError = (err: unknown): string => {
    if (err instanceof ApiError) {
      const key = `errors:api.${err.code}`;
      const translated = t(key);
      return translated !== key ? translated : err.message;
    }
    return t("errors:api.UNKNOWN");
  };

  const onSubmit = async (values: ManualMovementFormValues) => {
    try {
      const dateIso =
        values.date_mouvement && /^\d{4}-\d{2}-\d{2}$/.test(values.date_mouvement)
          ? `${values.date_mouvement}T12:00:00.000Z`
          : undefined;

      const res = await createMut.mutateAsync({
        depot_id: values.depot_id,
        article_id: values.article_id,
        type_mouvement: values.type_mouvement,
        quantite: values.quantite,
        ...(isEntryType && values.cout_unitaire_tnd?.trim()
          ? { cout_unitaire_tnd: values.cout_unitaire_tnd.trim() }
          : {}),
        ...(values.motif?.trim() ? { motif: values.motif.trim() } : {}),
        ...(isConsumption && values.beneficiaire_ref?.trim()
          ? { beneficiaire_ref: values.beneficiaire_ref.trim() }
          : {}),
        ...(dateIso ? { date_mouvement: dateIso } : {})
      });

      if (res.warnings.length > 0) {
        const first = res.warnings[0];
        toast.warning(t("inventory:stock.adjustment.negativeWarningTitle"), {
          description: t("inventory:stock.adjustment.negativeWarningDescription", {
            stock: first?.stock_apres ?? ""
          })
        });
      } else {
        toast.success(t("inventory:stock.adjustment.createdToast"));
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(resolveApiError(err));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t("common:actions.close")}>
        <DialogHeader>
          <DialogTitle>{t("inventory:stock.adjustment.title")}</DialogTitle>
          <DialogDescription>{t("inventory:stock.adjustment.description")}</DialogDescription>
        </DialogHeader>

        {stockedArticles.length === 0 ? (
          <p className="rounded-md border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
            {t("inventory:stock.adjustment.noStockedArticles")}
          </p>
        ) : (
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="man-mvt-type" required>
                {t("inventory:stock.adjustment.movementType")}
              </Label>
              <select
                id="man-mvt-type"
                aria-required="true"
                disabled={createMut.isPending}
                {...form.register("type_mouvement")}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {MANUAL_MOVEMENT_TYPES.map((mt) => (
                  <option key={mt} value={mt}>
                    {t(`inventory:stock.movements.types.${mt}`)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="man-mvt-depot" required>
                {t("inventory:stock.adjustment.warehouse")}
              </Label>
              <select
                id="man-mvt-depot"
                aria-required="true"
                disabled={createMut.isPending}
                {...form.register("depot_id")}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">{t("inventory:stock.adjustment.selectWarehouse")}</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} — {isAr && w.libelle_ar ? w.libelle_ar : w.libelle_fr}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="man-mvt-article" required>
                {t("inventory:stock.adjustment.article")}
              </Label>
              <select
                id="man-mvt-article"
                aria-required="true"
                disabled={createMut.isPending}
                {...form.register("article_id")}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">{t("inventory:stock.adjustment.selectArticle")}</option>
                {stockedArticles.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {isAr && a.designation_ar ? a.designation_ar : a.designation_fr}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="man-mvt-qty" required>
                  {t("inventory:stock.adjustment.quantity")}
                </Label>
                <Input
                  id="man-mvt-qty"
                  type="number"
                  step="0.001"
                  min="0.001"
                  dir="ltr"
                  className="tabular-nums"
                  aria-required="true"
                  disabled={createMut.isPending}
                  {...form.register("quantite")}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="man-mvt-date">
                  {t("inventory:stock.adjustment.dateMouvement")}
                </Label>
                <Input
                  id="man-mvt-date"
                  type="date"
                  dir="ltr"
                  className="tabular-nums"
                  disabled={createMut.isPending}
                  {...form.register("date_mouvement")}
                />
              </div>
            </div>

            {isEntryType && (
              <div className="space-y-1.5">
                <Label htmlFor="man-mvt-cost" required={isInit}>
                  {t("inventory:stock.adjustment.unitCost")}
                </Label>
                <Input
                  id="man-mvt-cost"
                  type="number"
                  step="0.001"
                  min="0"
                  dir="ltr"
                  className="tabular-nums"
                  aria-required={isInit}
                  disabled={createMut.isPending}
                  {...form.register("cout_unitaire_tnd")}
                />
                <p className="text-xs text-muted-foreground">
                  {isInit
                    ? t("inventory:stock.adjustment.unitCostRequiredHint")
                    : t("inventory:stock.adjustment.unitCostOptionalHint")}
                </p>
              </div>
            )}

            {isConsumption && (
              <div className="space-y-1.5">
                <Label htmlFor="man-mvt-beneficiary">
                  {t("inventory:stock.adjustment.beneficiaryRef")}
                </Label>
                <Input
                  id="man-mvt-beneficiary"
                  placeholder={t("inventory:stock.adjustment.beneficiaryRefPlaceholder")}
                  disabled={createMut.isPending}
                  {...form.register("beneficiaire_ref")}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="man-mvt-motif" required={isMotifRequired}>
                {t("inventory:stock.adjustment.motif")}
              </Label>
              <Input
                id="man-mvt-motif"
                aria-required={isMotifRequired}
                placeholder={
                  isInit
                    ? t("inventory:stock.adjustment.initMotifPlaceholder")
                    : t("inventory:stock.adjustment.motifPlaceholder")
                }
                disabled={createMut.isPending}
                {...form.register("motif")}
              />
            </div>

            <RequiredFieldsLegend />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={createMut.isPending}
              >
                {t("common:actions.cancel")}
              </Button>
              <Button type="submit" disabled={createMut.isPending}>
                {createMut.isPending
                  ? t("common:actions.saving")
                  : t("inventory:stock.adjustment.submit")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
