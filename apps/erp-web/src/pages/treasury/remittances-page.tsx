import * as React from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { FileSpreadsheet, Landmark, Printer, Wallet } from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@repo/ui";
import { EmptyState, ErrorState } from "../../components/page-states.js";
import { usePermissions } from "../../features/auth/use-permissions.js";
import { openRemittancePdf, useRemittances } from "../../features/treasury/treasury-hooks.js";
import type { RemittanceStatus } from "../../features/treasury/types.js";
import { getApiErrorTranslationKey } from "../../lib/api-client.js";

export function RemittancesPage() {
  const { t, i18n } = useTranslation(["treasury", "common", "errors"]);
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("remittance:manage");
  const lang: "fr" | "ar" = i18n.language === "ar" ? "ar" : "fr";

  const [statusFilter, setStatusFilter] = React.useState<"" | RemittanceStatus>("");
  const [page, setPage] = React.useState(1);

  const query = useRemittances({
    page,
    limit: 20,
    ...(statusFilter ? { statut: statusFilter } : {})
  });

  const items = query.data?.data ?? [];
  const meta = query.data?.meta;

  const handlePrintPdf = async (id: string) => {
    try {
      await openRemittancePdf(id, lang);
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error), { defaultValue: t("errors:api.UNKNOWN") }));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-start">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-primary" />
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {t("treasury:remittances.title")}
            </h1>
          </div>
          <p className="text-sm text-muted-foreground">{t("treasury:remittances.subtitle")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate("/treasury/portfolio")}
            className="gap-1.5"
          >
            <Wallet className="h-4 w-4" />
            <span>{t("treasury:portfolio.title")}</span>
          </Button>
          {canManage && (
            <Button
              type="button"
              onClick={() => navigate("/treasury/remittances/new")}
              className="gap-1.5"
            >
              <Landmark className="h-4 w-4" />
              <span>{t("treasury:remittances.newRemittance")}</span>
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-wrap gap-2">
            {(["", "BROUILLON", "REMIS", "CLOTURE"] as const).map((st) => (
              <Button
                key={st || "ALL"}
                type="button"
                size="sm"
                variant={statusFilter === st ? "default" : "outline"}
                onClick={() => {
                  setStatusFilter(st);
                  setPage(1);
                }}
              >
                {st ? t(`treasury:remittances.statuses.${st}`) : t("treasury:portfolio.tabs.TOUS")}
              </Button>
            ))}
          </div>
        </CardHeader>

        <CardContent>
          {query.isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : query.isError ? (
            <ErrorState onRetry={() => void query.refetch()} />
          ) : items.length === 0 ? (
            <EmptyState
              title={t("treasury:remittances.empty.title")}
              description={t("treasury:remittances.empty.description")}
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-start">N°</TableHead>
                    <TableHead className="text-start">
                      {t("treasury:remittances.form.dateRemise")}
                    </TableHead>
                    <TableHead className="text-start">
                      {t("treasury:remittances.form.bankAccount")}
                    </TableHead>
                    <TableHead className="text-start">
                      {t("treasury:remittances.form.type")}
                    </TableHead>
                    <TableHead className="text-end">
                      {t("treasury:portfolio.table.amount")}
                    </TableHead>
                    <TableHead className="text-start">
                      {t("treasury:portfolio.table.status")}
                    </TableHead>
                    <TableHead className="text-end">
                      {t("treasury:portfolio.table.actions")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((rem) => (
                    <TableRow key={rem.id}>
                      <TableCell className="text-start">
                        <span dir="ltr" className="font-mono text-xs font-semibold tabular-nums">
                          {rem.numero_bordereau}
                        </span>
                      </TableCell>
                      <TableCell className="text-start">
                        <span dir="ltr" className="font-mono text-xs tabular-nums">
                          {rem.date_remise}
                        </span>
                      </TableCell>
                      <TableCell className="text-start text-sm">
                        <div className="font-medium text-foreground">
                          {rem.compte_banque.banque_nom ?? rem.compte_banque.libelle_fr}
                        </div>
                        {rem.compte_banque.rib_iban && (
                          <div dir="ltr" className="font-mono text-[11px] text-muted-foreground">
                            {rem.compte_banque.rib_iban}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-start text-sm">
                        {t(`treasury:remittances.types.${rem.type_bordereau}`)}
                      </TableCell>
                      <TableCell className="text-end">
                        <div dir="ltr" className="font-mono text-sm font-semibold tabular-nums">
                          {rem.montant_total_tnd} TND
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {t("treasury:portfolio.kpis.piecesCount", { count: rem.nb_pieces })}
                        </div>
                      </TableCell>
                      <TableCell className="text-start">
                        <Badge
                          variant={
                            rem.statut === "CLOTURE"
                              ? "secondary"
                              : rem.statut === "REMIS"
                                ? "default"
                                : "outline"
                          }
                        >
                          {t(`treasury:remittances.statuses.${rem.statut}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-end">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void handlePrintPdf(rem.id)}
                            className="gap-1"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            <span>PDF</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="default"
                            onClick={() => navigate(`/treasury/remittances/${rem.id}`)}
                          >
                            {t("treasury:portfolio.actions.openPayment")}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {meta && meta.total_pages > 1 && (
            <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Page {meta.page} / {meta.total_pages} ({meta.total})
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  {t("common:actions.previous")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page >= meta.total_pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  {t("common:actions.next")}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
