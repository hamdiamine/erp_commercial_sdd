import * as React from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { CheckCircle2, Download, Info, Loader2, RotateCcw } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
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
import { DocumentReferenceLink } from "../../../../components/document-links/document-reference-link.js";
import { EmptyState, ErrorState } from "../../../../components/page-states.js";
import { formatLocalizedDate } from "../../../../lib/format.js";
import type { SupportedLanguage } from "../../../../i18n/config.js";
import { downloadClientStatementPdf, useClient360StatementQuery } from "../hooks.js";

function formatTnd(val: string): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return val;
  return num.toLocaleString("fr-TN", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3
  });
}

interface StatementTabProps {
  clientId: string;
  enabled: boolean;
}

export function StatementTab({ clientId, enabled }: StatementTabProps) {
  const { t, i18n } = useTranslation(["referentials", "common"]);
  const lang: SupportedLanguage = i18n.language === "ar" ? "ar" : "fr";

  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [isExportingPdf, setIsExportingPdf] = React.useState(false);

  const handleExportPdf = async () => {
    setIsExportingPdf(true);
    try {
      await downloadClientStatementPdf({
        clientId,
        ...(dateFrom ? { dateFrom } : {}),
        ...(dateTo ? { dateTo } : {}),
        lang
      });
    } catch {
      toast.error(t("referentials:client360.statement.exportPdfError"));
    } finally {
      setIsExportingPdf(false);
    }
  };

  const query = useClient360StatementQuery(
    clientId,
    {
      ...(dateFrom ? { dateFrom } : {}),
      ...(dateTo ? { dateTo } : {}),
      page,
      limit: 50
    },
    enabled
  );

  const resetFilters = () => {
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

  if (query.isLoading) {
    return (
      <Card className="border-border bg-card">
        <CardContent className="space-y-3 p-4">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-48 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (query.isError) {
    return (
      <ErrorState
        title={t("referentials:client360.statement.errorTitle")}
        description={query.error instanceof Error ? query.error.message : t("common:errors.generic")}
        onRetry={() => void query.refetch()}
      />
    );
  }

  const data = query.data;
  if (!data) return null;

  const hasAdvances = Number(data.avancesNonLettreesTnd) > 0;

  return (
    <Card className="border-border bg-card">
      <CardContent className="space-y-4 p-4">
        {/* Filtres de période + indicateur de réconciliation */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label htmlFor="stmt-date-from" className="text-xs">
                {t("referentials:client360.statement.dateFrom")}
              </Label>
              <Input
                id="stmt-date-from"
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                className="h-8 w-40 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="stmt-date-to" className="text-xs">
                {t("referentials:client360.statement.dateTo")}
              </Label>
              <Input
                id="stmt-date-to"
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                className="h-8 w-40 text-xs"
              />
            </div>
            {(dateFrom || dateTo) ? (
              <Button type="button" variant="ghost" size="sm" onClick={resetFilters}>
                <RotateCcw className="me-1 h-3.5 w-3.5" aria-hidden="true" />
                {t("common:actions.reset")}
              </Button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isExportingPdf}
              onClick={() => void handleExportPdf()}
              className="gap-1.5"
            >
              {isExportingPdf ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{t("referentials:client360.statement.exportPdf")}</span>
            </Button>
            {data.isReconciled ? (
              <Badge variant="success" className="gap-1">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                {t("referentials:client360.statement.reconciledBadge")}
              </Badge>
            ) : (
              <Badge variant="info" className="gap-1">
                <Info className="h-3 w-3" aria-hidden="true" />
                {t("referentials:client360.statement.periodCutoffBadge")}
              </Badge>
            )}
            {hasAdvances ? (
              <Badge variant="secondary" className="gap-1">
                <span>{t("referentials:client360.statement.unallocatedAdvances")}:</span>
                <span dir="ltr" className="font-mono tabular-nums">
                  {formatTnd(data.avancesNonLettreesTnd)} TND
                </span>
              </Badge>
            ) : null}
          </div>
        </div>

        {/* Tableau du relevé */}
        <div className="overflow-x-auto rounded-md border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-start">
                  {t("referentials:client360.statement.columns.date")}
                </TableHead>
                <TableHead className="text-start">
                  {t("referentials:client360.statement.columns.type")}
                </TableHead>
                <TableHead className="text-start">
                  {t("referentials:client360.statement.columns.reference")}
                </TableHead>
                <TableHead className="text-start">
                  {t("referentials:client360.statement.columns.label")}
                </TableHead>
                <TableHead className="text-end">
                  {t("referentials:client360.statement.columns.debit")}
                </TableHead>
                <TableHead className="text-end">
                  {t("referentials:client360.statement.columns.credit")}
                </TableHead>
                <TableHead className="text-end">
                  {t("referentials:client360.statement.columns.balance")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {/* Ligne Solde initial */}
              <TableRow className="bg-muted/40 font-medium">
                <TableCell colSpan={6} className="text-start text-xs text-muted-foreground">
                  {t("referentials:client360.statement.openingBalance")}
                </TableCell>
                <TableCell className="whitespace-nowrap text-end font-mono text-xs tabular-nums">
                  <span dir="ltr">{formatTnd(data.soldeInitialTnd)} TND</span>
                </TableCell>
              </TableRow>

              {data.lignes.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8">
                    <EmptyState
                      title={t("referentials:client360.statement.emptyTitle")}
                      description={t("referentials:client360.statement.emptyDescription")}
                    />
                  </TableCell>
                </TableRow>
              ) : (
                data.lignes.map((line) => (
                  <TableRow key={line.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      <span dir="ltr" className="tabular-nums">
                        {formatLocalizedDate(line.date, lang)}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      <Badge variant="outline">
                        {t(`referentials:client360.statement.movementTypes.${line.typeMouvement}`, {
                          defaultValue: line.typeMouvement
                        })}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <DocumentReferenceLink
                        item={{
                          docType: line.docType,
                          id: line.docId,
                          numero: line.numero,
                          date: line.date,
                          statut: line.statut
                        }}
                        showStatusBadge={false}
                        compact
                      />
                    </TableCell>
                    <TableCell className="max-w-xs">
                      <div className="truncate text-xs text-foreground">{line.libelle}</div>
                      {line.note ? (
                        <div className="truncate text-[11px] text-muted-foreground">
                          {line.note}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-end font-mono text-xs tabular-nums">
                      {Number(line.debitTnd) > 0 ? (
                        <span dir="ltr">{formatTnd(line.debitTnd)}</span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-end font-mono text-xs tabular-nums">
                      {Number(line.creditTnd) > 0 ? (
                        <span dir="ltr" className="text-emerald-600 dark:text-emerald-400">
                          {formatTnd(line.creditTnd)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-end font-mono text-xs font-semibold tabular-nums">
                      <span dir="ltr">{formatTnd(line.soldeProgressifTnd)}</span>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
            <tfoot className="border-t border-border bg-muted/50 font-medium">
              <TableRow className="font-semibold">
                <TableCell colSpan={4} className="text-start text-xs">
                  {t("referentials:client360.statement.closingTotals")}
                </TableCell>
                <TableCell className="whitespace-nowrap text-end font-mono text-xs tabular-nums">
                  <span dir="ltr">{formatTnd(data.totalDebitTnd)} TND</span>
                </TableCell>
                <TableCell className="whitespace-nowrap text-end font-mono text-xs tabular-nums">
                  <span dir="ltr">{formatTnd(data.totalCreditTnd)} TND</span>
                </TableCell>
                <TableCell className="whitespace-nowrap text-end font-mono text-xs tabular-nums">
                  <span dir="ltr">{formatTnd(data.soldeFinalTnd)} TND</span>
                </TableCell>
              </TableRow>
            </tfoot>
          </Table>
        </div>

        {/* Pagination */}
        {data.pagination.totalPages > 1 ? (
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {t("common:pagination.pageOf", {
                page: data.pagination.page,
                totalPages: data.pagination.totalPages,
                defaultValue: `${data.pagination.page} / ${data.pagination.totalPages}`
              })}
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                {t("common:actions.previous")}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= data.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                {t("common:actions.next")}
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
