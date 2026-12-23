import * as React from "react";
import { useTranslation } from "react-i18next";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Label,
  Skeleton,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@repo/ui";
import { DocumentReferenceLink } from "../../../../components/document-links/document-reference-link.js";
import { EmptyState, ErrorState } from "../../../../components/page-states.js";
import { usePermissions } from "../../../auth/use-permissions.js";
import { useCreditNotesListQuery } from "../../../sales/credit-notes-hooks.js";
import { useInvoicesListQuery } from "../../../sales/invoices-hooks.js";
import { formatLocalizedDate } from "../../../../lib/format.js";
import type { SupportedLanguage } from "../../../../i18n/config.js";
import type { BillingSubTab } from "../types.js";

function formatTnd(val: string): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return `${val} TND`;
  return `${num.toLocaleString("fr-TN", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3
  })} TND`;
}

interface BillingTabProps {
  clientId: string;
  enabled: boolean;
  subTab: BillingSubTab;
  onSubTabChange: (sub: BillingSubTab) => void;
  openInvoicesOnly: boolean;
  onOpenInvoicesOnlyChange: (v: boolean) => void;
  overdueInvoicesOnly: boolean;
  onOverdueInvoicesOnlyChange: (v: boolean) => void;
  counts: {
    factures: number | null;
    avoirs: number | null;
  };
}

export function BillingTab({
  clientId,
  enabled,
  subTab,
  onSubTabChange,
  openInvoicesOnly,
  onOpenInvoicesOnlyChange,
  overdueInvoicesOnly,
  onOverdueInvoicesOnlyChange,
  counts
}: BillingTabProps) {
  const { t, i18n } = useTranslation(["referentials", "common"]);
  const lang: SupportedLanguage = i18n.language === "ar" ? "ar" : "fr";
  const { hasAnyPermission } = usePermissions();

  const canInvoices = hasAnyPermission([
    "sales:read",
    "sales.invoices.read",
    "invoice:create",
    "sales.invoices.write",
    "invoice:validate",
    "sales.invoices.validate"
  ]);
  const canCreditNotes = hasAnyPermission([
    "sales:read",
    "sales.credit_notes.read",
    "credit_note:create",
    "sales.credit_notes.write",
    "credit_note:validate",
    "sales.credit_notes.validate"
  ]);

  const [invPage, setInvPage] = React.useState(1);
  const [cnPage, setCnPage] = React.useState(1);

  const invoicesQuery = useInvoicesListQuery(
    {
      clientId,
      page: invPage,
      limit: 15,
      ...(openInvoicesOnly ? { openOnly: true } : {}),
      ...(overdueInvoicesOnly ? { echuesUniquement: true } : {})
    },
    enabled && canInvoices && subTab === "invoices"
  );

  const creditNotesQuery = useCreditNotesListQuery(
    { clientId, page: cnPage, limit: 15 },
    enabled && canCreditNotes && subTab === "creditNotes"
  );

  return (
    <Card className="border-border bg-card">
      <CardContent className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist">
            {canInvoices ? (
              <Button
                type="button"
                role="tab"
                aria-selected={subTab === "invoices"}
                variant={subTab === "invoices" ? "default" : "outline"}
                size="sm"
                onClick={() => onSubTabChange("invoices")}
              >
                <span>{t("referentials:client360.billing.invoices")}</span>
                {counts.factures !== null ? (
                  <Badge variant="secondary" className="ms-1.5 px-1.5 py-0 text-[10px] tabular-nums">
                    {counts.factures}
                  </Badge>
                ) : null}
              </Button>
            ) : null}
            {canCreditNotes ? (
              <Button
                type="button"
                role="tab"
                aria-selected={subTab === "creditNotes"}
                variant={subTab === "creditNotes" ? "default" : "outline"}
                size="sm"
                onClick={() => onSubTabChange("creditNotes")}
              >
                <span>{t("referentials:client360.billing.creditNotes")}</span>
                {counts.avoirs !== null ? (
                  <Badge variant="secondary" className="ms-1.5 px-1.5 py-0 text-[10px] tabular-nums">
                    {counts.avoirs}
                  </Badge>
                ) : null}
              </Button>
            ) : null}
          </div>

          {subTab === "invoices" ? (
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <Switch
                  id="c360-open-invoices"
                  checked={openInvoicesOnly}
                  onCheckedChange={(v) => {
                    onOpenInvoicesOnlyChange(v);
                    if (!v) onOverdueInvoicesOnlyChange(false);
                    setInvPage(1);
                  }}
                />
                <Label htmlFor="c360-open-invoices" className="cursor-pointer text-xs">
                  {t("referentials:client360.billing.openOnly")}
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  id="c360-overdue-invoices"
                  checked={overdueInvoicesOnly}
                  onCheckedChange={(v) => {
                    onOverdueInvoicesOnlyChange(v);
                    if (v) onOpenInvoicesOnlyChange(true);
                    setInvPage(1);
                  }}
                />
                <Label htmlFor="c360-overdue-invoices" className="cursor-pointer text-xs">
                  {t("referentials:client360.billing.overdueOnly")}
                </Label>
              </div>
            </div>
          ) : null}
        </div>

        {/* INVOICES */}
        {subTab === "invoices" && canInvoices ? (
          invoicesQuery.isLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : invoicesQuery.isError ? (
            <ErrorState
              title={t("common:errors.loadFailed")}
              description={invoicesQuery.error instanceof Error ? invoicesQuery.error.message : t("common:errors.generic")}
              onRetry={() => void invoicesQuery.refetch()}
            />
          ) : (invoicesQuery.data?.data.length ?? 0) === 0 ? (
            <EmptyState
              title={t("referentials:client360.billing.emptyInvoices")}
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
                      <TableHead className="text-start">{t("referentials:client360.billing.dueDate")}</TableHead>
                      <TableHead className="text-end">{t("referentials:client360.billing.netPayable")}</TableHead>
                      <TableHead className="text-end">{t("referentials:client360.billing.remaining")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {invoicesQuery.data!.data.map((inv) => (
                      <TableRow key={inv.id}>
                        <TableCell>
                          <DocumentReferenceLink
                            item={{
                              docType: "INVOICE",
                              id: inv.id,
                              numero: inv.reference_facture,
                              date: inv.date_facture,
                              statut: inv.statut_facture,
                              montantTnd: inv.net_a_payer_ttc
                            }}
                            compact
                          />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          <span dir="ltr" className="tabular-nums">{formatLocalizedDate(inv.date_facture, lang)}</span>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          <span dir="ltr" className="tabular-nums">{formatLocalizedDate(inv.date_echeance, lang)}</span>
                        </TableCell>
                        <TableCell className="text-end font-mono text-xs tabular-nums">
                          <span dir="ltr">{formatTnd(inv.net_a_payer_ttc)}</span>
                        </TableCell>
                        <TableCell className="text-end font-mono text-xs font-semibold tabular-nums">
                          <span dir="ltr" className={Number(inv.reliquat_tnd) > 0 ? "text-destructive" : "text-muted-foreground"}>
                            {formatTnd(inv.reliquat_tnd)}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {invoicesQuery.data!.meta.total_pages > 1 ? (
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="outline" disabled={invPage <= 1} onClick={() => setInvPage((p) => p - 1)}>
                    {t("common:actions.previous")}
                  </Button>
                  <Button size="sm" variant="outline" disabled={invPage >= invoicesQuery.data!.meta.total_pages} onClick={() => setInvPage((p) => p + 1)}>
                    {t("common:actions.next")}
                  </Button>
                </div>
              ) : null}
            </div>
          )
        ) : null}

        {/* CREDIT NOTES */}
        {subTab === "creditNotes" && canCreditNotes ? (
          creditNotesQuery.isLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : creditNotesQuery.isError ? (
            <ErrorState
              title={t("common:errors.loadFailed")}
              description={creditNotesQuery.error instanceof Error ? creditNotesQuery.error.message : t("common:errors.generic")}
              onRetry={() => void creditNotesQuery.refetch()}
            />
          ) : (creditNotesQuery.data?.data.length ?? 0) === 0 ? (
            <EmptyState
              title={t("referentials:client360.billing.emptyCreditNotes")}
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
                      <TableHead className="text-start">{t("referentials:client360.billing.creditNoteType")}</TableHead>
                      <TableHead className="text-end">{t("referentials:client360.columns.totalTtc")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {creditNotesQuery.data!.data.map((cn) => (
                      <TableRow key={cn.id}>
                        <TableCell>
                          <DocumentReferenceLink
                            item={{
                              docType: "CREDIT_NOTE",
                              id: cn.id,
                              numero: cn.reference_avoir,
                              date: cn.date_avoir,
                              statut: cn.statut,
                              montantTnd: cn.montant_ttc
                            }}
                            compact
                          />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          <span dir="ltr" className="tabular-nums">{formatLocalizedDate(cn.date_avoir, lang)}</span>
                        </TableCell>
                        <TableCell className="text-xs">
                          <Badge variant="outline">{cn.type_avoir}</Badge>
                        </TableCell>
                        <TableCell className="text-end font-mono text-xs tabular-nums">
                          <span dir="ltr">{formatTnd(cn.montant_ttc)}</span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {creditNotesQuery.data!.meta.totalPages > 1 ? (
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="outline" disabled={cnPage <= 1} onClick={() => setCnPage((p) => p - 1)}>
                    {t("common:actions.previous")}
                  </Button>
                  <Button size="sm" variant="outline" disabled={cnPage >= creditNotesQuery.data!.meta.totalPages} onClick={() => setCnPage((p) => p + 1)}>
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
