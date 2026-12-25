import * as React from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Eye, Lock, ShieldAlert } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@repo/ui";
import { EmptyState, ErrorState } from "../../components/page-states.js";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import { Can } from "../../features/auth/can.js";
import {
  useCloseStockFiscalYearMutation,
  useStockClosingDetailQuery,
  useStockClosingsQuery
} from "../../features/inventory/hooks.js";
import { ApiError } from "../../lib/api-client.js";

export function StockClosingsPage() {
  const { t, i18n } = useTranslation(["inventory", "common", "errors"]);
  const isAr = i18n.language === "ar";

  const closingsQuery = useStockClosingsQuery();
  const closeMutation = useCloseStockFiscalYearMutation();

  const [selectedYear, setSelectedYear] = React.useState<number | null>(null);
  const [detailPage, setDetailPage] = React.useState(1);
  const [closeOpen, setCloseOpen] = React.useState(false);
  const [exerciceInput, setExerciceInput] = React.useState(() =>
    String(new Date().getFullYear() - 1)
  );
  const [dateClotureInput, setDateClotureInput] = React.useState(
    () => `${new Date().getFullYear() - 1}-12-31`
  );

  const detailQuery = useStockClosingDetailQuery(selectedYear, {
    page: detailPage,
    limit: 25
  });

  const lockDate = closingsQuery.data?.date_verrouillage_stock ?? null;
  const rows = closingsQuery.data?.data ?? [];

  const handleCloseFiscalYear = async (e: React.FormEvent) => {
    e.preventDefault();
    const year = Number(exerciceInput);
    if (!Number.isInteger(year) || year < 2000 || year > 2100) return;

    try {
      await closeMutation.mutateAsync({
        exercice: year,
        ...(dateClotureInput ? { date_cloture: dateClotureInput } : {})
      });
      toast.success(t("inventory:stock.closings.toasts.closed", { year }));
      setCloseOpen(false);
      setSelectedYear(year);
      setDetailPage(1);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : "UNKNOWN";
      toast.error(t(`errors:codes.${code}`, { defaultValue: t("errors:codes.UNKNOWN") }));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-start">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("inventory:stock.closings.title")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("inventory:stock.closings.subtitle")}
          </p>
        </div>

        <Can permission="stock:close_period">
          <Button type="button" onClick={() => setCloseOpen(true)} className="gap-2">
            <Lock className="h-4 w-4" />
            <span>{t("inventory:stock.closings.closeAction")}</span>
          </Button>
        </Can>
      </div>

      {/* Active Lock Banner */}
      <Card>
        <CardContent className="flex items-start gap-3 pt-5">
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <div className="space-y-1 text-start">
            <p className="text-sm font-medium text-muted-foreground">
              {t("inventory:stock.closings.activeLockTitle")}
            </p>
            {lockDate ? (
              <>
                <p dir="ltr" className="font-mono text-lg font-bold tabular-nums text-foreground">
                  {lockDate}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("inventory:stock.closings.lockActiveHint", { date: lockDate })}
                </p>
              </>
            ) : (
              <p className="text-sm text-foreground">
                {t("inventory:stock.closings.noLockActive")}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Closings History */}
      <Card>
        <CardContent className="pt-6">
          {closingsQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : closingsQuery.isError ? (
            <ErrorState onRetry={() => void closingsQuery.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState
              title={t("inventory:stock.closings.emptyTitle")}
              description={t("inventory:stock.closings.emptyDescription")}
            />
          ) : (
            <div className="overflow-x-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-start">
                      {t("inventory:stock.closings.columns.fiscalYear")}
                    </TableHead>
                    <TableHead className="text-start">
                      {t("inventory:stock.closings.columns.closingDate")}
                    </TableHead>
                    <TableHead className="text-end">
                      {t("inventory:stock.closings.columns.linesCount")}
                    </TableHead>
                    <TableHead className="text-end">
                      {t("inventory:stock.closings.columns.totalValue")}
                    </TableHead>
                    <TableHead className="text-end">
                      {t("inventory:stock.closings.columns.actions")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.exercice}>
                      <TableCell>
                        <Badge variant="success">
                          <span dir="ltr" className="font-mono tabular-nums">
                            {row.exercice}
                          </span>
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span dir="ltr" className="font-mono text-sm tabular-nums">
                          {row.date_cloture}
                        </span>
                      </TableCell>
                      <TableCell className="text-end">
                        <span dir="ltr" className="font-mono text-sm tabular-nums">
                          {row.nb_lignes}
                        </span>
                      </TableCell>
                      <TableCell className="text-end">
                        <span dir="ltr" className="font-mono text-sm font-semibold tabular-nums">
                          {row.valeur_totale_tnd} TND
                        </span>
                      </TableCell>
                      <TableCell className="text-end">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSelectedYear(row.exercice);
                            setDetailPage(1);
                          }}
                          className="gap-1.5"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{t("inventory:stock.closings.viewSnapshot")}</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Selected Year Frozen Snapshot */}
      {selectedYear !== null && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {t("inventory:stock.closings.snapshotTitle", { year: selectedYear })}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {detailQuery.isLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : detailQuery.isError ? (
              <ErrorState onRetry={() => void detailQuery.refetch()} />
            ) : (
              <div className="space-y-4">
                <div className="overflow-x-auto rounded-md border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-start">
                          {t("inventory:stock.closings.columns.article")}
                        </TableHead>
                        <TableHead className="text-start">
                          {t("inventory:stock.closings.columns.warehouse")}
                        </TableHead>
                        <TableHead className="text-end">
                          {t("inventory:stock.closings.columns.closingQty")}
                        </TableHead>
                        <TableHead className="text-end">
                          {t("inventory:stock.closings.columns.closingCump")}
                        </TableHead>
                        <TableHead className="text-end">
                          {t("inventory:stock.closings.columns.closingValue")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(detailQuery.data?.data ?? []).map((line) => (
                        <TableRow key={line.id}>
                          <TableCell>
                            <div className="space-y-0.5">
                              <p dir="ltr" className="font-mono text-xs font-semibold tabular-nums">
                                {line.article.code}
                              </p>
                              <p className="text-sm text-foreground">
                                {isAr && line.article.designation_ar
                                  ? line.article.designation_ar
                                  : line.article.designation_fr}
                              </p>
                            </div>
                          </TableCell>
                          <TableCell>
                            {isAr && line.depot.libelle_ar
                              ? line.depot.libelle_ar
                              : line.depot.libelle_fr}
                          </TableCell>
                          <TableCell className="text-end">
                            <span dir="ltr" className="font-mono text-sm tabular-nums">
                              {line.qte_cloture}
                            </span>
                          </TableCell>
                          <TableCell className="text-end">
                            <span dir="ltr" className="font-mono text-sm tabular-nums">
                              {line.cump_cloture_tnd}
                            </span>
                          </TableCell>
                          <TableCell className="text-end">
                            <span dir="ltr" className="font-mono text-sm font-semibold tabular-nums">
                              {line.valeur_cloture_tnd}
                            </span>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {detailQuery.data?.meta && detailQuery.data.meta.total_pages > 1 && (
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={detailPage <= 1}
                      onClick={() => setDetailPage((p) => Math.max(1, p - 1))}
                    >
                      {t("common:actions.previous")}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={detailPage >= detailQuery.data.meta.total_pages}
                      onClick={() => setDetailPage((p) => p + 1)}
                    >
                      {t("common:actions.next")}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Strong Confirmation Close Dialog */}
      <Dialog open={closeOpen} onOpenChange={setCloseOpen}>
        <DialogContent closeLabel={t("common:actions.close")}>
          <form onSubmit={(e) => void handleCloseFiscalYear(e)} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-destructive" />
                <span>{t("inventory:stock.closings.dialog.title")}</span>
              </DialogTitle>
              <DialogDescription>
                {t("inventory:stock.closings.dialog.description")}
              </DialogDescription>
            </DialogHeader>

            <RequiredFieldsLegend />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="close-year" required>
                  {t("inventory:stock.closings.dialog.fiscalYearLabel")}
                </Label>
                <Input
                  id="close-year"
                  type="number"
                  min={2000}
                  max={2100}
                  required
                  aria-required="true"
                  dir="ltr"
                  value={exerciceInput}
                  onChange={(e) => {
                    const y = e.target.value;
                    setExerciceInput(y);
                    if (/^\d{4}$/.test(y)) {
                      setDateClotureInput(`${y}-12-31`);
                    }
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="close-date" required>
                  {t("inventory:stock.closings.dialog.closingDateLabel")}
                </Label>
                <Input
                  id="close-date"
                  type="date"
                  required
                  aria-required="true"
                  value={dateClotureInput}
                  onChange={(e) => setDateClotureInput(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCloseOpen(false)}>
                {t("common:actions.cancel")}
              </Button>
              <Button type="submit" variant="destructive" disabled={closeMutation.isPending}>
                {t("inventory:stock.closings.dialog.confirm")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
