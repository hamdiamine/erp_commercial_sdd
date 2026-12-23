import * as React from "react";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  Briefcase,
  Clock,
  FileCheck2,
  Gauge,
  Info,
  TrendingDown,
  TrendingUp,
  Wallet
} from "lucide-react";
import { Card, CardContent, cn } from "@repo/ui";
import type { Client360DashboardResponse } from "./types.js";

function formatTnd(val: string | null | undefined): string {
  if (val === null || val === undefined) return "—";
  const num = Number(val);
  if (!Number.isFinite(num)) return `${val} TND`;
  return `${num.toLocaleString("fr-TN", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3
  })} TND`;
}

interface Client360KpisProps {
  kpis: Client360DashboardResponse["kpis"];
  permissionsScope: Client360DashboardResponse["permissionsScope"];
  canSeeSales: boolean;
  canSeeTreasury: boolean;
}

export function Client360Kpis({
  kpis,
  permissionsScope,
  canSeeSales,
  canSeeTreasury
}: Client360KpisProps) {
  const { t } = useTranslation(["referentials", "common"]);

  const showSalesKpi = canSeeSales && permissionsScope.sales && kpis.caNetPeriodeTnd !== null;
  const showTreasuryKpis =
    canSeeTreasury &&
    permissionsScope.treasury &&
    kpis.portefeuilleEnCoursTnd !== null &&
    kpis.rsEnAttenteTnd !== null;

  const hasOverdue = Number(kpis.echuEnRetardTnd) > 0;
  const hasBounced = Number(kpis.dontImpayesTnd) > 0;
  const cappedPct = Math.min(100, Math.max(0, kpis.tauxUtilisationPlafond));
  const isCreditCritical = kpis.tauxUtilisationPlafond > 100;
  const isCreditWarning = !isCreditCritical && kpis.tauxUtilisationPlafond >= 85;
  const variationNum = kpis.caVariationPct ? Number(kpis.caVariationPct) : null;

  return (
    <section
      aria-label={t("referentials:client360.kpis.sectionAria")}
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
    >
      {/* 1. CA Net (période) */}
      {showSalesKpi ? (
        <Card className="border-border bg-card">
          <CardContent className="p-3.5">
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="truncate font-medium">
                {t("referentials:client360.kpis.caNet")}
              </span>
              <TrendingUp className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            </div>
            <div
              dir="ltr"
              className="mt-1.5 text-lg font-semibold tracking-tight text-foreground tabular-nums"
            >
              {formatTnd(kpis.caNetPeriodeTnd)}
            </div>
            <div className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
              {variationNum !== null ? (
                <span
                  dir="ltr"
                  className={cn(
                    "inline-flex items-center gap-0.5 font-medium tabular-nums",
                    variationNum >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"
                  )}
                >
                  {variationNum >= 0 ? (
                    <TrendingUp className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <TrendingDown className="h-3 w-3" aria-hidden="true" />
                  )}
                  {kpis.caVariationPct}%
                </span>
              ) : null}
              <span className="truncate">
                {variationNum !== null
                  ? t("referentials:client360.kpis.vsPreviousPeriod")
                  : t("referentials:client360.kpis.currentPeriod")}
              </span>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* 2. Créance ouverte exigible */}
      <Card className="border-border bg-card">
        <CardContent className="p-3.5">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="truncate font-medium">
              {t("referentials:client360.kpis.openReceivable")}
            </span>
            <span
              title={t("referentials:client360.kpis.openReceivableTooltip")}
              className="inline-flex cursor-help text-muted-foreground"
            >
              <Wallet className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </span>
          </div>
          <div
            dir="ltr"
            className="mt-1.5 text-lg font-semibold tracking-tight text-foreground tabular-nums"
          >
            {formatTnd(kpis.creanceOuverteTnd)}
          </div>
          <p className="mt-1 truncate text-[11px] text-muted-foreground" title={t("referentials:client360.kpis.openReceivableTooltip")}>
            {t("referentials:client360.kpis.openReceivableSub")}
          </p>
        </CardContent>
      </Card>

      {/* 3. Échu / En retard */}
      <Card
        className={cn(
          "border-border bg-card",
          hasOverdue && "border-destructive/40"
        )}
      >
        <CardContent className="p-3.5">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="truncate font-medium">
              {t("referentials:client360.kpis.overdue")}
            </span>
            {hasOverdue ? (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-destructive" aria-hidden="true" />
            ) : (
              <Clock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            )}
          </div>
          <div
            dir="ltr"
            className={cn(
              "mt-1.5 text-lg font-semibold tracking-tight tabular-nums",
              hasOverdue ? "text-destructive" : "text-foreground"
            )}
          >
            {formatTnd(kpis.echuEnRetardTnd)}
          </div>
          <p className="mt-1 truncate text-[11px] text-muted-foreground">
            {hasBounced ? (
              <span className="text-destructive">
                {t("referentials:client360.kpis.includingBounced")}{" "}
                <span dir="ltr" className="font-medium tabular-nums">
                  {formatTnd(kpis.dontImpayesTnd)}
                </span>
              </span>
            ) : (
              t("referentials:client360.kpis.noBounced")
            )}
          </p>
        </CardContent>
      </Card>

      {/* 4. Portefeuille en cours (strictement séparé de la créance ouverte) */}
      {showTreasuryKpis ? (
        <Card className="border-border bg-card">
          <CardContent className="p-3.5">
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="truncate font-medium">
                {t("referentials:client360.kpis.portfolioInProgress")}
              </span>
              <span
                title={t("referentials:client360.kpis.portfolioTooltip")}
                className="inline-flex cursor-help text-muted-foreground"
              >
                <Briefcase className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </span>
            </div>
            <div
              dir="ltr"
              className="mt-1.5 text-lg font-semibold tracking-tight text-foreground tabular-nums"
            >
              {formatTnd(kpis.portefeuilleEnCoursTnd)}
            </div>
            <p className="mt-1 truncate text-[11px] text-muted-foreground" title={t("referentials:client360.kpis.portfolioTooltip")}>
              {t("referentials:client360.kpis.portfolioCount", {
                count: kpis.nbPiecesPortefeuille ?? 0
              })}
            </p>
          </CardContent>
        </Card>
      ) : null}

      {/* 5. Plafond / Encours disponible */}
      <Card
        className={cn(
          "border-border bg-card",
          isCreditCritical && "border-destructive/50",
          isCreditWarning && "border-amber-500/50"
        )}
      >
        <CardContent className="p-3.5">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="truncate font-medium">
              {t("referentials:client360.kpis.creditAvailable")}
            </span>
            <Gauge className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          </div>
          <div
            dir="ltr"
            className={cn(
              "mt-1.5 text-lg font-semibold tracking-tight tabular-nums",
              isCreditCritical ? "text-destructive" : "text-foreground"
            )}
          >
            {formatTnd(kpis.encoursDisponibleTnd)}
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                isCreditCritical
                  ? "bg-destructive"
                  : isCreditWarning
                    ? "bg-amber-500"
                    : "bg-primary"
              )}
              style={{ width: `${cappedPct}%` }}
            />
          </div>
          <div className="mt-1 flex items-center justify-between gap-1 text-[10px] text-muted-foreground">
            <span dir="ltr" className="truncate tabular-nums">
              {kpis.tauxUtilisationPlafond.toFixed(1)}% / {formatTnd(kpis.plafondCreditTnd)}
            </span>
            <span
              className="inline-flex shrink-0 cursor-help items-center gap-0.5"
              title={t(
                `referentials:client360.kpis.encoursLiberationTooltip.${kpis.encoursLiberationMode}`
              )}
            >
              <Info className="h-3 w-3" aria-hidden="true" />
            </span>
          </div>
        </CardContent>
      </Card>

      {/* 6. Certificats RS en attente */}
      {showTreasuryKpis ? (
        <Card className="border-border bg-card">
          <CardContent className="p-3.5">
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="truncate font-medium">
                {t("referentials:client360.kpis.rsPending")}
              </span>
              <FileCheck2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </div>
            <div
              dir="ltr"
              className="mt-1.5 text-lg font-semibold tracking-tight text-foreground tabular-nums"
            >
              {formatTnd(kpis.rsEnAttenteTnd)}
            </div>
            <p className="mt-1 truncate text-[11px] text-muted-foreground">
              {t("referentials:client360.kpis.rsPendingCount", {
                count: kpis.nbCertificatsRsEnAttente ?? 0
              })}
            </p>
          </CardContent>
        </Card>
      ) : null}
    </section>
  );
}
