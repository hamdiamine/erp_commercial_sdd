import * as React from "react";
import { useTranslation } from "react-i18next";
import {
  Badge,
  Button,
  Card,
  CardContent,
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
import { usePayments, usePortfolio } from "../../../treasury/treasury-hooks.js";
import type { PortfolioTabStatus, WithholdingCertStatus } from "../../../treasury/types.js";
import { formatLocalizedDate } from "../../../../lib/format.js";
import type { SupportedLanguage } from "../../../../i18n/config.js";
import type { TreasurySubTab } from "../types.js";

function formatTnd(val: string): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return `${val} TND`;
  return `${num.toLocaleString("fr-TN", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3
  })} TND`;
}

const rsBadgeVariant: Record<WithholdingCertStatus, "warning" | "success" | "danger"> = {
  EN_ATTENTE: "warning",
  RECU: "success",
  ANNULE: "danger"
};

interface TreasuryTabProps {
  clientId: string;
  enabled: boolean;
  subTab: TreasurySubTab;
  onSubTabChange: (sub: TreasurySubTab) => void;
  portfolioStatus: PortfolioTabStatus;
  onPortfolioStatusChange: (status: PortfolioTabStatus) => void;
  rsStatus: WithholdingCertStatus | "ALL";
  onRsStatusChange: (status: WithholdingCertStatus | "ALL") => void;
  counts: {
    reglements: number | null;
    portefeuille: number | null;
    certificatsRs: number | null;
  };
}

export function TreasuryTab({
  clientId,
  enabled,
  subTab,
  onSubTabChange,
  portfolioStatus,
  onPortfolioStatusChange,
  rsStatus,
  onRsStatusChange,
  counts
}: TreasuryTabProps) {
  const { t, i18n } = useTranslation(["referentials", "common", "payments"]);
  const lang: SupportedLanguage = i18n.language === "ar" ? "ar" : "fr";

  const [payPage, setPayPage] = React.useState(1);
  const [portPage, setPortPage] = React.useState(1);
  const [rsPage, setRsPage] = React.useState(1);

  const paymentsQuery = usePayments(
    { client_id: clientId, page: payPage, limit: 15 },
    enabled && subTab === "payments"
  );

  const portfolioQuery = usePortfolio(
    { client_id: clientId, statut: portfolioStatus, page: portPage, limit: 15 },
    enabled && subTab === "portfolio"
  );

  const rsQuery = usePayments(
    {
      client_id: clientId,
      page: rsPage,
      limit: 15,
      ...(rsStatus === "ALL"
        ? { has_withholding_tax: true }
        : { withholding_cert_status: rsStatus })
    },
    enabled && subTab === "withholding"
  );

  return (
    <Card className="border-border bg-card">
      <CardContent className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist">
            <Button
              type="button"
              role="tab"
              aria-selected={subTab === "payments"}
              variant={subTab === "payments" ? "default" : "outline"}
              size="sm"
              onClick={() => onSubTabChange("payments")}
            >
              <span>{t("referentials:client360.treasury.payments")}</span>
              {counts.reglements !== null ? (
                <Badge variant="secondary" className="ms-1.5 px-1.5 py-0 text-[10px] tabular-nums">
                  {counts.reglements}
                </Badge>
              ) : null}
            </Button>
            <Button
              type="button"
              role="tab"
              aria-selected={subTab === "portfolio"}
              variant={subTab === "portfolio" ? "default" : "outline"}
              size="sm"
              onClick={() => onSubTabChange("portfolio")}
            >
              <span>{t("referentials:client360.treasury.portfolio")}</span>
              {counts.portefeuille !== null ? (
                <Badge variant="secondary" className="ms-1.5 px-1.5 py-0 text-[10px] tabular-nums">
                  {counts.portefeuille}
                </Badge>
              ) : null}
            </Button>
            <Button
              type="button"
              role="tab"
              aria-selected={subTab === "withholding"}
              variant={subTab === "withholding" ? "default" : "outline"}
              size="sm"
              onClick={() => onSubTabChange("withholding")}
            >
              <span>{t("referentials:client360.treasury.withholding")}</span>
              {counts.certificatsRs !== null ? (
                <Badge variant="secondary" className="ms-1.5 px-1.5 py-0 text-[10px] tabular-nums">
                  {counts.certificatsRs}
                </Badge>
              ) : null}
            </Button>
          </div>

          {subTab === "portfolio" ? (
            <div className="flex flex-wrap items-center gap-1">
              {(
                ["TOUS", "EN_PORTEFEUILLE", "REMIS_EN_BANQUE", "IMPAYE", "REGULARISE", "ENCAISSE"] as const
              ).map((st) => (
                <Button
                  key={st}
                  type="button"
                  size="sm"
                  variant={portfolioStatus === st ? "secondary" : "ghost"}
                  className="h-7 px-2 text-xs"
                  onClick={() => {
                    onPortfolioStatusChange(st);
                    setPortPage(1);
                  }}
                >
                  {t(`referentials:client360.treasury.portfolioStatuses.${st}`)}
                </Button>
              ))}
            </div>
          ) : null}

          {subTab === "withholding" ? (
            <div className="flex flex-wrap items-center gap-1">
              {(["ALL", "EN_ATTENTE", "RECU", "ANNULE"] as const).map((st) => (
                <Button
                  key={st}
                  type="button"
                  size="sm"
                  variant={rsStatus === st ? "secondary" : "ghost"}
                  className="h-7 px-2 text-xs"
                  onClick={() => {
                    onRsStatusChange(st);
                    setRsPage(1);
                  }}
                >
                  {t(`referentials:client360.treasury.rsStatuses.${st}`)}
                </Button>
              ))}
            </div>
          ) : null}
        </div>

        {/* PAYMENTS */}
        {subTab === "payments" ? (
          paymentsQuery.isLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : paymentsQuery.isError ? (
            <ErrorState
              title={t("common:errors.loadFailed")}
              description={paymentsQuery.error instanceof Error ? paymentsQuery.error.message : t("common:errors.generic")}
              onRetry={() => void paymentsQuery.refetch()}
            />
          ) : (paymentsQuery.data?.data.length ?? 0) === 0 ? (
            <EmptyState
              title={t("referentials:client360.treasury.emptyPayments")}
              description={t("referentials:client360.sales.emptyDescription")}
            />
          ) : (
            <div className="space-y-3">
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-start">{t("referentials:client360.columns.reference")}</TableHead>
                      <TableHead className="text-start">{t("referentials:client360.columns.date")}</TableHead>
                      <TableHead className="text-start">{t("referentials:client360.treasury.method")}</TableHead>
                      <TableHead className="text-end">{t("referentials:client360.treasury.netAmount")}</TableHead>
                      <TableHead className="text-end">{t("referentials:client360.treasury.rsAmount")}</TableHead>
                      <TableHead className="text-end">{t("referentials:client360.treasury.unallocated")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paymentsQuery.data!.data.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell>
                          <DocumentReferenceLink
                            item={{
                              docType: "PAYMENT",
                              id: p.id,
                              numero: p.numero_reglement,
                              date: p.date_reglement,
                              statut: p.statut,
                              montantTnd: p.montant_total_tnd
                            }}
                            compact
                          />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          <span dir="ltr" className="tabular-nums">{formatLocalizedDate(p.date_reglement, lang)}</span>
                        </TableCell>
                        <TableCell className="text-xs">
                          <span>{t(`payments:methods.${p.mode_reglement}`, { defaultValue: p.mode_reglement })}</span>
                          {p.reference_piece ? (
                            <span dir="ltr" className="ms-1.5 font-mono text-muted-foreground">
                              #{p.reference_piece}
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-end font-mono text-xs tabular-nums">
                          <span dir="ltr">{formatTnd(p.montant_encaisse_tnd)}</span>
                        </TableCell>
                        <TableCell className="text-end font-mono text-xs tabular-nums">
                          <span dir="ltr">{formatTnd(p.montant_rs_tnd)}</span>
                        </TableCell>
                        <TableCell className="text-end font-mono text-xs tabular-nums">
                          <span dir="ltr">{formatTnd(p.solde_non_lettre_tnd)}</span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {paymentsQuery.data!.meta.total_pages > 1 ? (
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="outline" disabled={payPage <= 1} onClick={() => setPayPage((p) => p - 1)}>
                    {t("common:actions.previous")}
                  </Button>
                  <Button size="sm" variant="outline" disabled={payPage >= paymentsQuery.data!.meta.total_pages} onClick={() => setPayPage((p) => p + 1)}>
                    {t("common:actions.next")}
                  </Button>
                </div>
              ) : null}
            </div>
          )
        ) : null}

        {/* PORTFOLIO (CHEQUES & TRAITES) with direct DocumentReferenceLink to Remittance */}
        {subTab === "portfolio" ? (
          portfolioQuery.isLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : portfolioQuery.isError ? (
            <ErrorState
              title={t("common:errors.loadFailed")}
              description={portfolioQuery.error instanceof Error ? portfolioQuery.error.message : t("common:errors.generic")}
              onRetry={() => void portfolioQuery.refetch()}
            />
          ) : (portfolioQuery.data?.data.length ?? 0) === 0 ? (
            <EmptyState
              title={t("referentials:client360.treasury.emptyPortfolio")}
              description={t("referentials:client360.sales.emptyDescription")}
            />
          ) : (
            <div className="space-y-3">
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-start">{t("referentials:client360.columns.reference")}</TableHead>
                      <TableHead className="text-start">{t("referentials:client360.treasury.pieceRef")}</TableHead>
                      <TableHead className="text-start">{t("referentials:client360.billing.dueDate")}</TableHead>
                      <TableHead className="text-start">{t("referentials:client360.treasury.remittance")}</TableHead>
                      <TableHead className="text-end">{t("referentials:client360.treasury.netAmount")}</TableHead>
                      <TableHead className="text-end">{t("referentials:client360.treasury.bouncedRemaining")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {portfolioQuery.data!.data.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell>
                          <DocumentReferenceLink
                            item={{
                              docType: "PAYMENT",
                              id: item.id,
                              numero: item.numero_reglement,
                              date: item.date_reglement,
                              statut: item.statut,
                              montantTnd: item.montant_encaisse_tnd
                            }}
                            compact
                          />
                        </TableCell>
                        <TableCell className="text-xs">
                          <span dir="ltr" className="font-mono">{item.reference_piece ?? "—"}</span>
                          {item.banque_emettrice ? (
                            <span className="ms-1.5 text-muted-foreground">({item.banque_emettrice})</span>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          <span dir="ltr" className="tabular-nums">
                            {item.date_echeance_piece ? formatLocalizedDate(item.date_echeance_piece, lang) : "—"}
                          </span>
                        </TableCell>
                        <TableCell>
                          {item.active_remittance ? (
                            <DocumentReferenceLink
                              item={{
                                docType: "REMITTANCE",
                                id: item.active_remittance.bordereau_id,
                                numero: item.active_remittance.numero_bordereau,
                                statut: item.active_remittance.statut_bordereau
                              }}
                              compact
                            />
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-end font-mono text-xs tabular-nums">
                          <span dir="ltr">{formatTnd(item.montant_encaisse_tnd)}</span>
                        </TableCell>
                        <TableCell className="text-end font-mono text-xs font-semibold tabular-nums">
                          <span dir="ltr" className={Number(item.reliquat_impaye_tnd) > 0 ? "text-destructive" : "text-muted-foreground"}>
                            {formatTnd(item.reliquat_impaye_tnd)}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {portfolioQuery.data!.meta.total_pages > 1 ? (
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="outline" disabled={portPage <= 1} onClick={() => setPortPage((p) => p - 1)}>
                    {t("common:actions.previous")}
                  </Button>
                  <Button size="sm" variant="outline" disabled={portPage >= portfolioQuery.data!.meta.total_pages} onClick={() => setPortPage((p) => p + 1)}>
                    {t("common:actions.next")}
                  </Button>
                </div>
              ) : null}
            </div>
          )
        ) : null}

        {/* WITHHOLDING CERTIFICATES (RS) */}
        {subTab === "withholding" ? (
          rsQuery.isLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : rsQuery.isError ? (
            <ErrorState
              title={t("common:errors.loadFailed")}
              description={rsQuery.error instanceof Error ? rsQuery.error.message : t("common:errors.generic")}
              onRetry={() => void rsQuery.refetch()}
            />
          ) : (rsQuery.data?.data.length ?? 0) === 0 ? (
            <EmptyState
              title={t("referentials:client360.treasury.emptyRs")}
              description={t("referentials:client360.sales.emptyDescription")}
            />
          ) : (
            <div className="space-y-3">
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-start">{t("referentials:client360.treasury.payment")}</TableHead>
                      <TableHead className="text-start">{t("referentials:client360.treasury.certificateNumber")}</TableHead>
                      <TableHead className="text-start">{t("referentials:client360.treasury.certificateStatus")}</TableHead>
                      <TableHead className="text-end">{t("referentials:client360.treasury.rsRate")}</TableHead>
                      <TableHead className="text-end">{t("referentials:client360.treasury.rsAmount")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rsQuery.data!.data
                      .filter((p) => p.withholding_tax !== null)
                      .map((p) => {
                        const rs = p.withholding_tax!;
                        return (
                          <TableRow key={rs.id}>
                            <TableCell>
                              <DocumentReferenceLink
                                item={{
                                  docType: "PAYMENT",
                                  id: p.id,
                                  numero: p.numero_reglement,
                                  date: p.date_reglement,
                                  statut: p.statut
                                }}
                                compact
                              />
                            </TableCell>
                            <TableCell className="text-xs">
                              <span dir="ltr" className="font-mono">
                                {rs.numero_certificat_rs ?? "—"}
                              </span>
                            </TableCell>
                            <TableCell>
                              <Badge variant={rsBadgeVariant[rs.statut_certificat]}>
                                {t(`referentials:client360.treasury.rsStatuses.${rs.statut_certificat}`)}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-end font-mono text-xs tabular-nums">
                              <span dir="ltr">{rs.taux_rs_pct}%</span>
                            </TableCell>
                            <TableCell className="text-end font-mono text-xs font-semibold tabular-nums">
                              <span dir="ltr">{formatTnd(rs.montant_rs_tnd)}</span>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                  </TableBody>
                </Table>
              </div>
              {rsQuery.data!.meta.total_pages > 1 ? (
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="outline" disabled={rsPage <= 1} onClick={() => setRsPage((p) => p - 1)}>
                    {t("common:actions.previous")}
                  </Button>
                  <Button size="sm" variant="outline" disabled={rsPage >= rsQuery.data!.meta.total_pages} onClick={() => setRsPage((p) => p + 1)}>
                    {t("common:actions.next")}
                  </Button>
                </div>
              ) : null}
            </div>
          )
        ) : null}
      </CardContent>
    </Card>
  );
}
