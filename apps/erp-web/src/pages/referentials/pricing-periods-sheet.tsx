import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AlertCircle, CalendarClock, History, Info, Lock, Plus } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@repo/ui";
import { ErrorState } from "../../components/page-states.js";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import { Can } from "../../features/auth/can.js";
import {
  useOpenPricingPeriodMutation,
  usePricingDetailQuery
} from "../../features/referentials/pricing-hooks.js";
import type { VatRate } from "../../features/referentials/types.js";
import { ApiError } from "../../lib/api-client.js";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TND_AMOUNT_REGEX = /^\d+(\.\d{1,3})?$/;

function subtractOneCalendarDay(isoDate: string): string | null {
  if (!ISO_DATE_REGEX.test(isoDate)) return null;
  const [yStr, mStr, dStr] = isoDate.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  const prev = new Date(Date.UTC(y, m - 1, d - 1));
  return `${String(prev.getUTCFullYear()).padStart(4, "0")}-${String(prev.getUTCMonth() + 1).padStart(2, "0")}-${String(prev.getUTCDate()).padStart(2, "0")}`;
}

function normalizeToMillimes(raw: string): string {
  const trimmed = raw.trim().replace(",", ".");
  const [intPart = "0", decPart = ""] = trimmed.split(".");
  return `${intPart}.${decPart.padEnd(3, "0").slice(0, 3)}`;
}

const openPeriodFormSchema = z.object({
  date_debut: z.string().regex(ISO_DATE_REGEX),
  prix_unitaire_ht: z.string().trim().regex(TND_AMOUNT_REGEX),
  tva_id: z.string().uuid()
});

type OpenPeriodFormValues = z.infer<typeof openPeriodFormSchema>;

export interface PricingPeriodsSheetProps {
  pricingId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeVatRates: VatRate[];
}

export function PricingPeriodsSheet({
  pricingId,
  open,
  onOpenChange,
  activeVatRates
}: PricingPeriodsSheetProps) {
  const { t, i18n } = useTranslation(["referentials", "common", "errors"]);
  const isAr = i18n.language === "ar";

  const detailQuery = usePricingDetailQuery(open ? pricingId : null);
  const openPeriodMut = useOpenPricingPeriodMutation();

  const [showNewForm, setShowNewForm] = React.useState(false);
  const [apiError, setApiError] = React.useState<string | null>(null);

  const form = useForm<OpenPeriodFormValues>({
    resolver: zodResolver(openPeriodFormSchema),
    defaultValues: {
      date_debut: "",
      prix_unitaire_ht: "",
      tva_id: ""
    }
  });

  const watchedDateDebut = form.watch("date_debut");

  const detail = detailQuery.data ?? null;
  const currentPeriod = detail?.current_period ?? null;
  const closedPeriods = React.useMemo(
    () => (detail?.periods ?? []).filter((p) => p.date_fin !== null),
    [detail?.periods]
  );

  React.useEffect(() => {
    if (!open) {
      setShowNewForm(false);
      setApiError(null);
    }
  }, [open]);

  const handleOpenForm = () => {
    setApiError(null);
    const defaultVatId =
      currentPeriod?.tva_id ?? detail?.article.tva_defaut_id ?? activeVatRates[0]?.id ?? "";
    const todayIso = new Date().toISOString().slice(0, 10);
    form.reset({
      date_debut: todayIso,
      prix_unitaire_ht: currentPeriod?.prix_unitaire_ht ?? "0.000",
      tva_id: defaultVatId
    });
    setShowNewForm(true);
  };

  const resolveApiError = React.useCallback(
    (err: unknown): string => {
      if (err instanceof ApiError) {
        const key = `errors:api.${err.code}`;
        const translated = t(key);
        return translated !== key ? translated : err.message;
      }
      return t("errors:api.UNKNOWN");
    },
    [t]
  );

  const previewClosedDate = React.useMemo(
    () => subtractOneCalendarDay(watchedDateDebut),
    [watchedDateDebut]
  );

  const isDateBeforeOrEqualCurrent = Boolean(
    currentPeriod &&
      ISO_DATE_REGEX.test(watchedDateDebut) &&
      watchedDateDebut <= currentPeriod.date_debut
  );

  const onSubmit = form.handleSubmit(async (values) => {
    if (!pricingId) return;
    setApiError(null);
    try {
      await openPeriodMut.mutateAsync({
        pricingId,
        date_debut: values.date_debut,
        prix_unitaire_ht: normalizeToMillimes(values.prix_unitaire_ht),
        tva_id: values.tva_id
      });
      toast.success(t("referentials:pricing.toasts.periodOpened"));
      setShowNewForm(false);
    } catch (err) {
      setApiError(resolveApiError(err));
    }
  });

  const articleName = detail
    ? isAr && detail.article.designation_ar
      ? detail.article.designation_ar
      : detail.article.designation_fr
    : "";

  const entityLabel = detail?.secteur_zone
    ? isAr && detail.secteur_zone.libelle_ar
      ? detail.secteur_zone.libelle_ar
      : detail.secteur_zone.libelle_fr
    : t("referentials:pricing.labels.globalEntity");

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="end"
        closeLabel={t("common:actions.close")}
        className="w-full overflow-y-auto sm:max-w-2xl"
      >
        <SheetHeader className="text-start">
          <SheetTitle className="flex items-center gap-2">
            <History className="h-5 w-5 text-primary" />
            <span>{t("referentials:pricing.periodsSheet.title")}</span>
          </SheetTitle>
          {detail && (
            <SheetDescription className="flex flex-wrap items-center gap-2 text-start">
              <span dir="ltr" className="font-mono text-xs font-semibold text-foreground">
                {detail.article.code}
              </span>
              <span>— {articleName}</span>
              <Badge variant="outline">{entityLabel}</Badge>
            </SheetDescription>
          )}
        </SheetHeader>

        <div className="mt-6 space-y-6">
          {detailQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-40 w-full" />
            </div>
          ) : detailQuery.isError ? (
            <ErrorState onRetry={() => void detailQuery.refetch()} />
          ) : detail ? (
            <>
              {/* Période ouverte actuelle */}
              <Card className="border-primary/40 bg-primary/5">
                <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <CalendarClock className="h-4 w-4 text-primary" />
                    <span>{t("referentials:pricing.periodsSheet.currentPeriodTitle")}</span>
                  </CardTitle>
                  <Badge variant="success">
                    {t("referentials:pricing.labels.openPeriodBadge")}
                  </Badge>
                </CardHeader>
                <CardContent>
                  {currentPeriod ? (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                      <div>
                        <p className="text-xs text-muted-foreground">
                          {t("referentials:pricing.periodsSheet.columns.priceHt")}
                        </p>
                        <p
                          dir="ltr"
                          className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground"
                        >
                          {currentPeriod.prix_unitaire_ht}{" "}
                          <span className="text-xs font-normal text-muted-foreground">TND</span>
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          {t("referentials:pricing.periodsSheet.columns.vat")}
                        </p>
                        <p dir="ltr" className="mt-1 font-mono text-sm font-medium tabular-nums">
                          {currentPeriod.tva.code} ({currentPeriod.tva.taux}%)
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          {t("referentials:pricing.periodsSheet.columns.startDate")}
                        </p>
                        <p dir="ltr" className="mt-1 font-mono text-sm tabular-nums">
                          {currentPeriod.date_debut}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          {t("referentials:pricing.periodsSheet.columns.endDate")}
                        </p>
                        <Badge variant="secondary" className="mt-1">
                          {t("referentials:pricing.labels.openDateFin")}
                        </Badge>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {t("referentials:pricing.periodsSheet.noOpenPeriod")}
                    </p>
                  )}
                </CardContent>
              </Card>

              {/* Action / Formulaire "+ Ouvrir une nouvelle période" */}
              <Can permission="price_lists:manage">
                {!showNewForm ? (
                  <div className="flex justify-end">
                    <Button type="button" onClick={handleOpenForm} className="gap-2">
                      <Plus className="h-4 w-4" />
                      <span>{t("referentials:pricing.actions.openNewPeriod")}</span>
                    </Button>
                  </div>
                ) : (
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">
                        {t("referentials:pricing.periodsSheet.newPeriodFormTitle")}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <form onSubmit={onSubmit} className="space-y-4">
                        {apiError && (
                          <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>{apiError}</span>
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                          <div className="space-y-1.5">
                            <Label htmlFor="new-period-date-debut" required>
                              {t("referentials:pricing.periodsSheet.startDateLabel")}
                            </Label>
                            <Input
                              id="new-period-date-debut"
                              type="date"
                              dir="ltr"
                              aria-required="true"
                              className="tabular-nums"
                              {...form.register("date_debut")}
                            />
                          </div>

                          <div className="space-y-1.5">
                            <Label htmlFor="new-period-price-ht" required>
                              {t("referentials:pricing.periodsSheet.priceHtLabel")}
                            </Label>
                            <Input
                              id="new-period-price-ht"
                              type="text"
                              inputMode="decimal"
                              dir="ltr"
                              placeholder="0.000"
                              aria-required="true"
                              className="font-mono tabular-nums"
                              {...form.register("prix_unitaire_ht")}
                            />
                          </div>

                          <div className="space-y-1.5">
                            <Label htmlFor="new-period-tva" required>
                              {t("referentials:pricing.periodsSheet.vatLabel")}
                            </Label>
                            <select
                              id="new-period-tva"
                              aria-required="true"
                              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              {...form.register("tva_id")}
                            >
                              {activeVatRates.map((vat) => (
                                <option key={vat.id} value={vat.id}>
                                  {vat.code} — {vat.taux}% ({isAr && vat.libelle_ar ? vat.libelle_ar : vat.libelle})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {/* Aperçu temps réel de la clôture automatique J-1 */}
                        {currentPeriod && previewClosedDate && !isDateBeforeOrEqualCurrent && (
                          <div className="flex items-start gap-2 rounded-md border border-sky-500/40 bg-sky-500/10 p-3 text-sm text-sky-700 dark:text-sky-300">
                            <Info className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>
                              {t("referentials:pricing.periodsSheet.autoClosePreview", {
                                date: previewClosedDate
                              })}
                            </span>
                          </div>
                        )}

                        {currentPeriod && isDateBeforeOrEqualCurrent && (
                          <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>
                              {t("referentials:pricing.periodsSheet.invalidDatePreview", {
                                currentStartDate: currentPeriod.date_debut
                              })}
                            </span>
                          </div>
                        )}

                        <RequiredFieldsLegend />

                        <div className="flex items-center justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                              setShowNewForm(false);
                              setApiError(null);
                            }}
                          >
                            {t("common:actions.cancel")}
                          </Button>
                          <Button
                            type="submit"
                            disabled={openPeriodMut.isPending || isDateBeforeOrEqualCurrent}
                          >
                            {openPeriodMut.isPending
                              ? t("common:actions.saving")
                              : t("referentials:pricing.periodsSheet.submitNewPeriod")}
                          </Button>
                        </div>
                      </form>
                    </CardContent>
                  </Card>
                )}
              </Can>

              <Separator />

              {/* Tableau en lecture seule des périodes clôturées */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Lock className="h-4 w-4 text-muted-foreground" />
                    <span>{t("referentials:pricing.periodsSheet.closedPeriodsTitle")}</span>
                  </h3>
                  <Badge variant="outline" className="text-xs">
                    {t("referentials:pricing.labels.readOnlyHistory")}
                  </Badge>
                </div>

                {closedPeriods.length === 0 ? (
                  <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                    {t("referentials:pricing.periodsSheet.closedPeriodsEmpty")}
                  </p>
                ) : (
                  <div className="rounded-md border border-border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>
                            {t("referentials:pricing.periodsSheet.columns.startDate")}
                          </TableHead>
                          <TableHead>
                            {t("referentials:pricing.periodsSheet.columns.endDate")}
                          </TableHead>
                          <TableHead>
                            {t("referentials:pricing.periodsSheet.columns.priceHt")}
                          </TableHead>
                          <TableHead>
                            {t("referentials:pricing.periodsSheet.columns.vat")}
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {closedPeriods.map((period) => (
                          <TableRow key={period.id}>
                            <TableCell dir="ltr" className="font-mono text-sm tabular-nums">
                              {period.date_debut}
                            </TableCell>
                            <TableCell dir="ltr" className="font-mono text-sm tabular-nums">
                              {period.date_fin}
                            </TableCell>
                            <TableCell
                              dir="ltr"
                              className="font-mono text-sm font-medium tabular-nums"
                            >
                              {period.prix_unitaire_ht}
                            </TableCell>
                            <TableCell dir="ltr" className="font-mono text-sm tabular-nums">
                              {period.tva.code} ({period.tva.taux}%)
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
