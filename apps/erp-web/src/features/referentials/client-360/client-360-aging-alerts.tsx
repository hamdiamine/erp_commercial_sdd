import * as React from "react";
import { useTranslation } from "react-i18next";
import {
  AlertCircle,
  AlertTriangle,
  Clock,
  FileCheck2,
  Gauge,
  Truck
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, cn } from "@repo/ui";
import type { Client360DashboardResponse } from "./types.js";

function formatTnd(val: string): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return `${val} TND`;
  return `${num.toLocaleString("fr-TN", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3
  })} TND`;
}

export interface Client360AlertActions {
  onOpenImpayes: () => void;
  onOpenUnbilledBl: () => void;
  onOpenQuotes: () => void;
  onOpenPendingRs: () => void;
  onOpenOpenInvoices: (overdueOnly: boolean) => void;
}

interface Client360AgingAndAlertsProps {
  alertes: Client360DashboardResponse["alertes"];
  balanceAgee: Client360DashboardResponse["balanceAgee"];
  actions: Client360AlertActions;
  compact?: boolean;
}

export function Client360AlertsBanner({
  alertes,
  actions
}: Pick<Client360AgingAndAlertsProps, "alertes" | "actions">) {
  const { t } = useTranslation(["referentials"]);

  const items: Array<{
    key: string;
    severity: "danger" | "warning" | "info";
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    detail?: string;
    onClick?: () => void;
  }> = [];

  if (alertes.impayesOuverts.nb > 0) {
    items.push({
      key: "impayes",
      severity: "danger",
      icon: AlertCircle,
      label: t("referentials:client360.alerts.bouncedOpen", {
        count: alertes.impayesOuverts.nb
      }),
      detail: formatTnd(alertes.impayesOuverts.montantTnd),
      onClick: actions.onOpenImpayes
    });
  }

  if (alertes.alertePlafond.active) {
    items.push({
      key: "plafond",
      severity: alertes.alertePlafond.niveau === "CRITICAL" ? "danger" : "warning",
      icon: Gauge,
      label:
        alertes.alertePlafond.niveau === "CRITICAL"
          ? t("referentials:client360.alerts.creditExceeded", {
              ratio: alertes.alertePlafond.ratioPct.toFixed(1)
            })
          : t("referentials:client360.alerts.creditNearLimit", {
              ratio: alertes.alertePlafond.ratioPct.toFixed(1)
            })
    });
  }

  if (alertes.blNonFactures.nb > 0) {
    items.push({
      key: "bl",
      severity: "warning",
      icon: Truck,
      label: t("referentials:client360.alerts.unbilledBl", {
        count: alertes.blNonFactures.nb
      }),
      detail: formatTnd(alertes.blNonFactures.montantEstimeTnd),
      onClick: actions.onOpenUnbilledBl
    });
  }

  if (alertes.devisExpirantBientot.nb > 0) {
    items.push({
      key: "devis",
      severity: "warning",
      icon: Clock,
      label: t("referentials:client360.alerts.expiringQuotes", {
        count: alertes.devisExpirantBientot.nb
      }),
      detail: formatTnd(alertes.devisExpirantBientot.montantTnd),
      onClick: actions.onOpenQuotes
    });
  }

  if (alertes.certificatsRsEnAttente.nb > 0) {
    items.push({
      key: "rs",
      severity: "info",
      icon: FileCheck2,
      label: t("referentials:client360.alerts.pendingRs", {
        count: alertes.certificatsRsEnAttente.nb
      }),
      detail: formatTnd(alertes.certificatsRsEnAttente.montantTnd),
      onClick: actions.onOpenPendingRs
    });
  }

  if (items.length === 0) return null;

  return (
    <div
      role="region"
      aria-label={t("referentials:client360.alerts.sectionAria")}
      className="flex flex-wrap gap-2"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const tone =
          item.severity === "danger"
            ? "border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/15"
            : item.severity === "warning"
              ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/15"
              : "border-primary/30 bg-primary/10 text-primary hover:bg-primary/15";

        const content = (
          <>
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="font-medium">{item.label}</span>
            {item.detail ? (
              <span dir="ltr" className="font-mono text-xs font-semibold tabular-nums">
                ({item.detail})
              </span>
            ) : null}
          </>
        );

        if (item.onClick) {
          return (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                tone
              )}
            >
              {content}
            </button>
          );
        }

        return (
          <div
            key={item.key}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs",
              tone
            )}
          >
            {content}
          </div>
        );
      })}
    </div>
  );
}

export function Client360MiniAging({
  balanceAgee,
  onOpenOpenInvoices
}: {
  balanceAgee: Client360DashboardResponse["balanceAgee"];
  onOpenOpenInvoices: (overdueOnly: boolean) => void;
}) {
  const { t } = useTranslation(["referentials"]);
  const totalNum = Number(balanceAgee.totalTnd);

  const buckets = [
    {
      key: "nonEchu" as const,
      label: t("referentials:client360.aging.nonEchu"),
      data: balanceAgee.tranches.nonEchu,
      barClass: "bg-emerald-500",
      textClass: "text-foreground",
      overdue: false
    },
    {
      key: "j0_30" as const,
      label: t("referentials:client360.aging.j0_30"),
      data: balanceAgee.tranches.j0_30,
      barClass: "bg-amber-400",
      textClass: "text-amber-700 dark:text-amber-300",
      overdue: true
    },
    {
      key: "j31_60" as const,
      label: t("referentials:client360.aging.j31_60"),
      data: balanceAgee.tranches.j31_60,
      barClass: "bg-orange-500",
      textClass: "text-orange-700 dark:text-orange-300",
      overdue: true
    },
    {
      key: "j61_90" as const,
      label: t("referentials:client360.aging.j61_90"),
      data: balanceAgee.tranches.j61_90,
      barClass: "bg-rose-500",
      textClass: "text-rose-700 dark:text-rose-300",
      overdue: true
    },
    {
      key: "plus90" as const,
      label: t("referentials:client360.aging.plus90"),
      data: balanceAgee.tranches.plus90,
      barClass: "bg-destructive",
      textClass: "text-destructive",
      overdue: true
    }
  ];

  return (
    <Card className="border-border bg-card">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <AlertTriangle className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          {t("referentials:client360.aging.title")}
        </CardTitle>
        <span dir="ltr" className="text-xs font-semibold text-foreground tabular-nums">
          {t("referentials:client360.aging.total")}: {formatTnd(balanceAgee.totalTnd)}
        </span>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Horizontal segmented progress bar */}
        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
          {totalNum > 0
            ? buckets.map((b) => {
                const val = Number(b.data.montantTnd);
                if (val <= 0) return null;
                const widthPct = (val / totalNum) * 100;
                return (
                  <div
                    key={b.key}
                    className={cn("h-full transition-all", b.barClass)}
                    style={{ width: `${widthPct}%` }}
                    title={`${b.label}: ${formatTnd(b.data.montantTnd)}`}
                  />
                );
              })
            : null}
        </div>

        {/* 5 clickable bucket tiles */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {buckets.map((b) => (
            <button
              key={b.key}
              type="button"
              onClick={() => onOpenOpenInvoices(b.overdue)}
              className="flex flex-col items-start rounded-md border border-border bg-muted/30 p-2.5 text-start transition-colors hover:border-primary/50 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                  <span className={cn("h-2 w-2 rounded-full", b.barClass)} aria-hidden="true" />
                  {b.label}
                </span>
                <span className="text-[10px] text-muted-foreground tabular-nums">
                  ({b.data.count})
                </span>
              </div>
              <span
                dir="ltr"
                className={cn("mt-1 text-sm font-semibold tabular-nums", b.textClass)}
              >
                {formatTnd(b.data.montantTnd)}
              </span>
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
