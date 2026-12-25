import * as React from "react";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Package,
  TrendingDown,
  TrendingUp
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  cn
} from "@repo/ui";
import { EmptyState, ErrorState } from "../../../../components/page-states.js";
import type { SupportedLanguage } from "../../../../i18n/config.js";
import { formatLocalizedDate } from "../../../../lib/format.js";
import { useClient360AnalyticsQuery } from "../hooks.js";
import type { Client360AnalyticsPeriod, Client360MonthlyCaPoint } from "../types.js";

function formatTnd(val: string): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return val;
  return num.toLocaleString("fr-TN", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3
  });
}

function formatQty(val: string): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return val;
  return num.toLocaleString("fr-TN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3
  });
}

function formatMonthShort(ym: string, lang: SupportedLanguage): string {
  const [yStr, mStr] = ym.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return ym;
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-TN" : "fr-TN", {
    month: "short",
    timeZone: "UTC"
  }).format(dt);
}

function MonthlyCaChart({
  data,
  lang
}: {
  data: readonly Client360MonthlyCaPoint[];
  lang: SupportedLanguage;
}) {
  const { t } = useTranslation("referentials");
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);

  const valuesN = data.map((d) => Math.max(0, Number(d.caNetNTnd) || 0));
  const valuesN1 = data.map((d) => Math.max(0, Number(d.caNetN1Tnd) || 0));
  const maxVal = Math.max(1, ...valuesN, ...valuesN1);

  const chartWidth = 760;
  const chartHeight = 220;
  const padTop = 18;
  const padBottom = 34;
  const padLeft = 12;
  const padRight = 12;
  const innerWidth = chartWidth - padLeft - padRight;
  const innerHeight = chartHeight - padTop - padBottom;
  const groupWidth = innerWidth / Math.max(1, data.length);
  const barWidth = Math.min(20, Math.max(8, groupWidth * 0.34));
  const barGap = 4;

  const hovered = hoveredIdx !== null ? data[hoveredIdx] ?? null : null;

  return (
    <div className="space-y-3">
      {/* Legend + Hover detail bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-foreground">
            <span className="h-2.5 w-2.5 rounded-sm bg-primary" aria-hidden="true" />
            <span>{t("client360.analytics.chart.seriesN")}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <span className="h-2.5 w-2.5 rounded-sm bg-muted-foreground/35" aria-hidden="true" />
            <span>{t("client360.analytics.chart.seriesN1")}</span>
          </span>
        </div>

        {hovered ? (
          <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-xs">
            <span dir="ltr" className="font-mono font-semibold text-foreground tabular-nums">
              {hovered.mois}
            </span>
            <span className="text-foreground">
              {t("client360.analytics.chart.seriesN")}:{" "}
              <strong dir="ltr" className="font-mono tabular-nums">
                {formatTnd(hovered.caNetNTnd)} TND
              </strong>
            </span>
            <span className="text-muted-foreground">
              {t("client360.analytics.chart.seriesN1")}:{" "}
              <strong dir="ltr" className="font-mono tabular-nums">
                {formatTnd(hovered.caNetN1Tnd)} TND
              </strong>
            </span>
          </div>
        ) : (
          <span className="text-muted-foreground">
            {t("client360.analytics.chart.hoverHint")}
          </span>
        )}
      </div>

      {/* Responsive SVG Bar Chart */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          className="h-56 w-full min-w-[540px]"
          role="img"
          aria-label={t("client360.analytics.chart.title")}
        >
          {/* Horizontal grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = padTop + innerHeight * (1 - ratio);
            return (
              <line
                key={ratio}
                x1={padLeft}
                x2={chartWidth - padRight}
                y1={y}
                y2={y}
                className="stroke-border"
                strokeWidth={1}
                strokeDasharray={ratio === 0 ? undefined : "3 3"}
              />
            );
          })}

          {data.map((point, idx) => {
            const valN = valuesN[idx] ?? 0;
            const valN1 = valuesN1[idx] ?? 0;
            const hN = (valN / maxVal) * innerHeight;
            const hN1 = (valN1 / maxVal) * innerHeight;
            const groupCenterX = padLeft + groupWidth * idx + groupWidth / 2;
            const xN1 = groupCenterX - barWidth - barGap / 2;
            const xN = groupCenterX + barGap / 2;
            const isHovered = hoveredIdx === idx;

            return (
              <g
                key={point.mois}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                {/* Invisible hit area for smooth hover */}
                <rect
                  x={padLeft + groupWidth * idx}
                  y={padTop}
                  width={groupWidth}
                  height={innerHeight + padBottom}
                  fill="transparent"
                />

                {isHovered ? (
                  <rect
                    x={padLeft + groupWidth * idx + 2}
                    y={padTop}
                    width={Math.max(0, groupWidth - 4)}
                    height={innerHeight}
                    rx={4}
                    className="fill-muted/50"
                  />
                ) : null}

                {/* N-1 Bar */}
                <rect
                  x={xN1}
                  y={padTop + innerHeight - hN1}
                  width={barWidth}
                  height={Math.max(valN1 > 0 ? 2 : 0, hN1)}
                  rx={3}
                  className="fill-muted-foreground/35 transition-opacity"
                />

                {/* N Bar */}
                <rect
                  x={xN}
                  y={padTop + innerHeight - hN}
                  width={barWidth}
                  height={Math.max(valN > 0 ? 2 : 0, hN)}
                  rx={3}
                  className={cn(
                    "fill-primary transition-opacity",
                    hoveredIdx !== null && !isHovered && "opacity-60"
                  )}
                />

                {/* Month Label */}
                <text
                  x={groupCenterX}
                  y={chartHeight - 10}
                  textAnchor="middle"
                  className="fill-muted-foreground text-[11px]"
                >
                  {formatMonthShort(point.mois, lang)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

interface AnalyticsTabProps {
  clientId: string;
  enabled: boolean;
}

export function AnalyticsTab({ clientId, enabled }: AnalyticsTabProps) {
  const { t, i18n } = useTranslation(["referentials", "common"]);
  const lang: SupportedLanguage = i18n.language === "ar" ? "ar" : "fr";
  const isAr = lang === "ar";

  const [period, setPeriod] = React.useState<Client360AnalyticsPeriod>("12m");

  const query = useClient360AnalyticsQuery(clientId, { period, topLimit: 10 }, enabled);

  if (query.isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
        <Skeleton className="h-72 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <ErrorState
        title={t("referentials:client360.analytics.errorTitle")}
        description={query.error instanceof Error ? query.error.message : t("common:errors.generic")}
        onRetry={() => void query.refetch()}
      />
    );
  }

  const data = query.data;
  const behavior = data.comportementPaiement;

  const dsoBadgeVariant: "success" | "warning" | "danger" | "secondary" =
    behavior.ecartDsoJours === null
      ? "secondary"
      : behavior.ecartDsoJours <= 0
        ? "success"
        : behavior.ecartDsoJours <= 10
          ? "warning"
          : "danger";

  const variationNum = data.variationPourcent !== null ? Number(data.variationPourcent) : null;

  return (
    <div className="space-y-4">
      {/* Period Selector Bar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            {t("referentials:client360.tabs.analytics")}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t("referentials:client360.analytics.subtitle")}
          </p>
        </div>
        <div
          role="group"
          aria-label={t("referentials:client360.analytics.periodAria")}
          className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 p-1 self-start sm:self-auto"
        >
          {(["12m", "current_year", "all"] as const).map((p) => (
            <Button
              key={p}
              type="button"
              size="sm"
              variant={period === p ? "default" : "ghost"}
              className="h-7 px-2.5 text-xs"
              onClick={() => setPeriod(p)}
            >
              {t(`referentials:client360.analytics.periods.${p}`)}
            </Button>
          ))}
        </div>
      </div>

      {/* Row 1: 4 Payment Behavior & DSO Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Real DSO */}
        <Card className="border-border bg-card">
          <CardContent className="space-y-1.5 p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{t("referentials:client360.analytics.payment.dsoLabel")}</span>
              <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
            </div>
            {behavior.nbFacturesAnalysees === 0 || behavior.dsoReelJours === null ? (
              <p className="text-sm font-medium text-muted-foreground">
                {t("referentials:client360.analytics.payment.insufficientData")}
              </p>
            ) : (
              <>
                <p dir="ltr" className="text-2xl font-bold text-foreground tabular-nums">
                  {behavior.dsoReelJours}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    {t("referentials:client360.analytics.payment.daysUnit")}
                  </span>
                </p>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {behavior.delaiContractuelJours !== null && behavior.ecartDsoJours !== null ? (
                    <Badge variant={dsoBadgeVariant} className="text-[11px] tabular-nums">
                      {t("referentials:client360.analytics.payment.vsContractual", {
                        contractual: behavior.delaiContractuelJours,
                        diff:
                          behavior.ecartDsoJours > 0
                            ? `+${behavior.ecartDsoJours}`
                            : String(behavior.ecartDsoJours)
                      })}
                    </Badge>
                  ) : (
                    <span className="text-muted-foreground">
                      {t("referentials:client360.analytics.payment.analyzedCount", {
                        count: behavior.nbFacturesAnalysees
                      })}
                    </span>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Card 2: Punctuality */}
        <Card className="border-border bg-card">
          <CardContent className="space-y-1.5 p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{t("referentials:client360.analytics.payment.punctualityLabel")}</span>
              <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden="true" />
            </div>
            {behavior.nbFacturesAnalysees === 0 || behavior.tauxPaiementATempsPourcent === null ? (
              <p className="text-sm font-medium text-muted-foreground">
                {t("referentials:client360.analytics.payment.insufficientData")}
              </p>
            ) : (
              <>
                <p dir="ltr" className="text-2xl font-bold text-foreground tabular-nums">
                  {behavior.tauxPaiementATempsPourcent}%
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("referentials:client360.analytics.payment.analyzedCount", {
                    count: behavior.nbFacturesAnalysees
                  })}
                </p>
              </>
            )}
          </CardContent>
        </Card>

        {/* Card 3: Average Late Days */}
        <Card className="border-border bg-card">
          <CardContent className="space-y-1.5 p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{t("referentials:client360.analytics.payment.avgLateLabel")}</span>
              <Clock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </div>
            {behavior.nbFacturesAnalysees === 0 || behavior.retardMoyenJours === null ? (
              <p className="text-sm font-medium text-muted-foreground">
                {t("referentials:client360.analytics.payment.insufficientData")}
              </p>
            ) : (
              <>
                <p dir="ltr" className="text-2xl font-bold text-foreground tabular-nums">
                  {behavior.retardMoyenJours}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    {t("referentials:client360.analytics.payment.daysUnit")}
                  </span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("referentials:client360.analytics.payment.avgLateHint")}
                </p>
              </>
            )}
          </CardContent>
        </Card>

        {/* Card 4: Bounced Incidents (12m) */}
        <Card className="border-border bg-card">
          <CardContent className="space-y-1.5 p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{t("referentials:client360.analytics.payment.bouncedLabel")}</span>
              <AlertTriangle
                className={cn(
                  "h-4 w-4",
                  behavior.nbIncidentsImpayes12m > 0 ? "text-destructive" : "text-muted-foreground"
                )}
                aria-hidden="true"
              />
            </div>
            <p
              dir="ltr"
              className={cn(
                "text-2xl font-bold tabular-nums",
                behavior.nbIncidentsImpayes12m > 0 ? "text-destructive" : "text-foreground"
              )}
            >
              {behavior.nbIncidentsImpayes12m}
            </p>
            <p dir="ltr" className="font-mono text-xs text-muted-foreground tabular-nums">
              {formatTnd(behavior.montantIncidentsImpayes12mTnd)} TND
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Monthly Net Revenue Chart (N vs N-1) */}
      <Card className="border-border bg-card">
        <CardHeader className="flex flex-col gap-2 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <BarChart3 className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{t("referentials:client360.analytics.chart.title")}</span>
            </CardTitle>
            <CardDescription>{t("referentials:client360.analytics.chart.subtitle")}</CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span dir="ltr" className="font-mono text-sm font-semibold text-foreground tabular-nums">
              {formatTnd(data.totalCaNetNTnd)} TND
            </span>
            {variationNum !== null ? (
              <Badge
                variant={variationNum >= 0 ? "success" : "danger"}
                className="gap-1 tabular-nums"
              >
                {variationNum >= 0 ? (
                  <TrendingUp className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <TrendingDown className="h-3 w-3" aria-hidden="true" />
                )}
                <span dir="ltr">{data.variationPourcent}%</span>
              </Badge>
            ) : null}
          </div>
        </CardHeader>
        <CardContent>
          <MonthlyCaChart data={data.evolutionCaMensuel} lang={lang} />
        </CardContent>
      </Card>

      {/* Row 3: Top Purchased Articles */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Package className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>{t("referentials:client360.analytics.topArticles.title")}</span>
          </CardTitle>
          <CardDescription>
            {t("referentials:client360.analytics.topArticles.subtitle")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data.topArticles.length === 0 ? (
            <EmptyState
              title={t("referentials:client360.analytics.topArticles.emptyTitle")}
              description={t("referentials:client360.analytics.topArticles.emptyDescription")}
            />
          ) : (
            <div className="overflow-x-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("referentials:client360.analytics.topArticles.columns.code")}</TableHead>
                    <TableHead>
                      {t("referentials:client360.analytics.topArticles.columns.designation")}
                    </TableHead>
                    <TableHead className="text-end">
                      {t("referentials:client360.analytics.topArticles.columns.netQty")}
                    </TableHead>
                    <TableHead className="text-end">
                      {t("referentials:client360.analytics.topArticles.columns.caNetHt")}
                    </TableHead>
                    <TableHead className="w-40">
                      {t("referentials:client360.analytics.topArticles.columns.share")}
                    </TableHead>
                    <TableHead className="text-end">
                      {t("referentials:client360.analytics.topArticles.columns.lastPurchase")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.topArticles.map((art) => (
                    <TableRow key={art.articleId}>
                      <TableCell dir="ltr" className="font-mono text-xs font-semibold tabular-nums">
                        {art.code}
                      </TableCell>
                      <TableCell className="font-medium">
                        {isAr && art.designationAr ? art.designationAr : art.designation}
                      </TableCell>
                      <TableCell dir="ltr" className="text-end font-mono text-xs tabular-nums">
                        {formatQty(art.quantiteNette)}
                      </TableCell>
                      <TableCell
                        dir="ltr"
                        className="text-end font-mono text-xs font-semibold tabular-nums"
                      >
                        {formatTnd(art.caNetHtTnd)} TND
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-primary"
                              style={{ width: `${Math.min(100, Math.max(0, art.partCaPourcent))}%` }}
                            />
                          </div>
                          <span dir="ltr" className="w-11 text-end font-mono text-xs tabular-nums">
                            {art.partCaPourcent}%
                          </span>
                        </div>
                      </TableCell>
                      <TableCell dir="ltr" className="text-end text-xs text-muted-foreground tabular-nums">
                        {formatLocalizedDate(art.derniereDateAchat, lang)}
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
