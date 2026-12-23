import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CreditCard, Plus } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  cn
} from "@repo/ui";
import { usePermissions } from "../../features/auth/use-permissions.js";
import {
  getDocumentStatusBadgeVariant,
  type InvoiceLinkedPaymentItem
} from "../../lib/document-links.js";
import { DocumentReferenceLink } from "./document-reference-link.js";

export interface InvoiceLinkedPaymentsSectionProps {
  invoiceId: string;
  invoiceStatus: string;
  reliquatTnd: string;
  reglementsLies?: InvoiceLinkedPaymentItem[] | undefined;
}

export function InvoiceLinkedPaymentsSection({
  invoiceId,
  invoiceStatus,
  reliquatTnd,
  reglementsLies = []
}: InvoiceLinkedPaymentsSectionProps) {
  const { t } = useTranslation(["common", "payments"]);
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();

  const hasRemaining = Number(reliquatTnd) > 0;
  const canRecordPayment =
    invoiceStatus === "VALIDEE" && hasRemaining && hasPermission("payment:create");

  return (
    <Card className="border-border bg-card">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 py-3">
        <div className="flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <CardTitle className="text-base">
            {t("common:linkedDocuments.invoicePayments.title")}
          </CardTitle>
          <Badge variant="secondary" className="tabular-nums">
            {reglementsLies.length}
          </Badge>
        </div>
        {canRecordPayment ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => navigate(`/treasury/payments/new?invoiceId=${encodeURIComponent(invoiceId)}`)}
          >
            <Plus className="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
            {t("common:linkedDocuments.invoicePayments.recordAction")}
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="pt-0">
        {reglementsLies.length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">
            {t("common:linkedDocuments.invoicePayments.empty")}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("common:linkedDocuments.invoicePayments.columns.number")}</TableHead>
                  <TableHead>{t("common:linkedDocuments.invoicePayments.columns.date")}</TableHead>
                  <TableHead>{t("common:linkedDocuments.invoicePayments.columns.mode")}</TableHead>
                  <TableHead className="text-end">
                    {t("common:linkedDocuments.invoicePayments.columns.amount")}
                  </TableHead>
                  <TableHead>
                    {t("common:linkedDocuments.invoicePayments.columns.paymentStatus")}
                  </TableHead>
                  <TableHead>
                    {t("common:linkedDocuments.invoicePayments.columns.allocationStatus")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {reglementsLies.map((pay) => {
                  const isCancelled = pay.statutLettrage === "ANNULE";
                  const hasRs = Number(pay.montantRsTnd) > 0;
                  return (
                    <TableRow
                      key={pay.allocationId}
                      className={cn(isCancelled && "bg-muted/30 opacity-75")}
                    >
                      <TableCell>
                        <DocumentReferenceLink
                          item={{
                            docType: "PAYMENT",
                            id: pay.reglementId,
                            numero: pay.numeroReglement,
                            date: pay.dateReglement,
                            statut: pay.statutReglement,
                            montantTnd: pay.montantImputeTnd,
                            relationStatut: pay.statutLettrage,
                            extra: {
                              modePaiement: pay.modePaiement,
                              numeroPiece: pay.numeroPiece,
                              montantRsTnd: pay.montantRsTnd
                            }
                          }}
                          showStatusBadge={false}
                          showRelationBadge={false}
                          compact
                        />
                      </TableCell>
                      <TableCell>
                        <span dir="ltr" className="font-mono text-xs tabular-nums">
                          {pay.dateReglement}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="text-xs font-medium">
                            {t(`payments:modes.${pay.modePaiement}`, {
                              defaultValue: pay.modePaiement
                            })}
                          </span>
                          {pay.numeroPiece ? (
                            <span
                              dir="ltr"
                              className="font-mono text-[11px] text-muted-foreground tabular-nums"
                            >
                              {pay.numeroPiece}
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="text-end">
                        <div className="flex flex-col items-end">
                          <span
                            dir="ltr"
                            className={cn(
                              "font-mono text-sm font-medium tabular-nums",
                              isCancelled && "line-through text-muted-foreground"
                            )}
                          >
                            {pay.montantImputeTnd} TND
                          </span>
                          {hasRs ? (
                            <span className="text-[11px] text-muted-foreground">
                              {t("common:linkedDocuments.invoicePayments.rsMention", {
                                amount: pay.montantRsTnd
                              })}
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={getDocumentStatusBadgeVariant(pay.statutReglement)}>
                          {t(`common:linkedDocuments.statuses.${pay.statutReglement}`, {
                            defaultValue: pay.statutReglement
                          })}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={getDocumentStatusBadgeVariant(pay.statutLettrage)}
                          title={pay.motifAnnulation ?? undefined}
                        >
                          {t(`common:linkedDocuments.relations.${pay.statutLettrage}`, {
                            defaultValue: pay.statutLettrage
                          })}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
