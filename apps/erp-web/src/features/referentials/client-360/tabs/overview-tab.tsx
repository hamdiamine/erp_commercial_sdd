import * as React from "react";
import { useTranslation } from "react-i18next";
import { Activity, CheckCircle2 } from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@repo/ui";
import { DocumentReferenceLink } from "../../../../components/document-links/document-reference-link.js";
import { EmptyState } from "../../../../components/page-states.js";
import { formatLocalizedDate } from "../../../../lib/format.js";
import type { SupportedLanguage } from "../../../../i18n/config.js";
import {
  Client360AlertsBanner,
  Client360MiniAging,
  type Client360AlertActions
} from "../client-360-aging-alerts.js";
import type { Client360DashboardResponse } from "../types.js";

function formatTnd(val: string | null | undefined): string {
  if (!val) return "—";
  const num = Number(val);
  if (!Number.isFinite(num)) return `${val} TND`;
  return `${num.toLocaleString("fr-TN", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3
  })} TND`;
}

interface OverviewTabProps {
  dashboard: Client360DashboardResponse;
  actions: Client360AlertActions;
}

export function OverviewTab({ dashboard, actions }: OverviewTabProps) {
  const { t, i18n } = useTranslation(["referentials", "common"]);
  const lang: SupportedLanguage = i18n.language === "ar" ? "ar" : "fr";

  const hasAnyAlert =
    dashboard.alertes.impayesOuverts.nb > 0 ||
    dashboard.alertes.blNonFactures.nb > 0 ||
    dashboard.alertes.devisExpirantBientot.nb > 0 ||
    dashboard.alertes.certificatsRsEnAttente.nb > 0 ||
    dashboard.alertes.alertePlafond.active;

  return (
    <div className="space-y-4">
      {/* Mini Balance Âgée */}
      <Client360MiniAging
        balanceAgee={dashboard.balanceAgee}
        onOpenOpenInvoices={actions.onOpenOpenInvoices}
      />

      {/* Alertes détaillées (ou état sain) */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">
            {t("referentials:client360.alerts.title")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {hasAnyAlert ? (
            <Client360AlertsBanner alertes={dashboard.alertes} actions={actions} />
          ) : (
            <div className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t("referentials:client360.alerts.none")}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 10 dernières activités / documents */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Activity className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            {t("referentials:client360.recentActivity.title")}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {dashboard.activiteRecente.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title={t("referentials:client360.recentActivity.emptyTitle")}
                description={t("referentials:client360.recentActivity.emptyDescription")}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-start">
                      {t("referentials:client360.recentActivity.columns.date")}
                    </TableHead>
                    <TableHead className="text-start">
                      {t("referentials:client360.recentActivity.columns.document")}
                    </TableHead>
                    <TableHead className="text-end">
                      {t("referentials:client360.recentActivity.columns.amount")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dashboard.activiteRecente.map((item) => (
                    <TableRow key={`${item.docType}-${item.id}`}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        <span dir="ltr" className="tabular-nums">
                          {item.date ? formatLocalizedDate(item.date, lang) : "—"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <DocumentReferenceLink
                          item={item}
                          showTypePrefix
                          showStatusBadge
                          compact
                        />
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-end font-mono text-sm tabular-nums">
                        <span dir="ltr">{formatTnd(item.montantTnd)}</span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
