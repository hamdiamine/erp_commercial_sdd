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
import { useDeliveryNotesListQuery } from "../../../sales/delivery-notes-hooks.js";
import { useOrdersListQuery } from "../../../sales/orders-hooks.js";
import { useQuotesListQuery } from "../../../sales/quotes-hooks.js";
import { formatLocalizedDate } from "../../../../lib/format.js";
import type { SupportedLanguage } from "../../../../i18n/config.js";
import type { SalesSubTab } from "../types.js";

function formatTnd(val: string): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return `${val} TND`;
  return `${num.toLocaleString("fr-TN", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3
  })} TND`;
}

interface SalesCycleTabProps {
  clientId: string;
  enabled: boolean;
  subTab: SalesSubTab;
  onSubTabChange: (sub: SalesSubTab) => void;
  unbilledBlOnly: boolean;
  onUnbilledBlOnlyChange: (v: boolean) => void;
  counts: {
    devis: number | null;
    commandes: number | null;
    bonsLivraison: number | null;
  };
}

export function SalesCycleTab({
  clientId,
  enabled,
  subTab,
  onSubTabChange,
  unbilledBlOnly,
  onUnbilledBlOnlyChange,
  counts
}: SalesCycleTabProps) {
  const { t, i18n } = useTranslation(["referentials", "common"]);
  const lang: SupportedLanguage = i18n.language === "ar" ? "ar" : "fr";
  const { hasAnyPermission } = usePermissions();

  const canQuotes = hasAnyPermission(["sales:read", "quote:create", "quote:validate"]);
  const canOrders = hasAnyPermission([
    "sales:read",
    "sales.orders.read",
    "order:create",
    "sales.orders.write"
  ]);
  const canDelivery = hasAnyPermission([
    "sales:read",
    "sales.delivery_notes.read",
    "delivery_note:create",
    "sales.delivery_notes.write"
  ]);

  const [quotesPage, setQuotesPage] = React.useState(1);
  const [ordersPage, setOrdersPage] = React.useState(1);
  const [blPage, setBlPage] = React.useState(1);

  const quotesQuery = useQuotesListQuery(
    { client_id: clientId, page: quotesPage, limit: 15 },
    enabled && canQuotes && subTab === "quotes"
  );
  const ordersQuery = useOrdersListQuery(
    { client_id: clientId, page: ordersPage, limit: 15 },
    enabled && canOrders && subTab === "orders"
  );
  const blQuery = useDeliveryNotesListQuery(
    {
      clientId,
      page: blPage,
      limit: 15,
      ...(unbilledBlOnly ? { nonFacturesUniquement: true } : {})
    },
    enabled && canDelivery && subTab === "deliveryNotes"
  );

  const subTabs: Array<{ id: SalesSubTab; label: string; count: number | null; visible: boolean }> =
    (
      [
        { id: "quotes" as const, label: t("referentials:client360.sales.quotes"), count: counts.devis, visible: canQuotes },
        { id: "orders" as const, label: t("referentials:client360.sales.orders"), count: counts.commandes, visible: canOrders },
        { id: "deliveryNotes" as const, label: t("referentials:client360.sales.deliveryNotes"), count: counts.bonsLivraison, visible: canDelivery }
      ] satisfies Array<{ id: SalesSubTab; label: string; count: number | null; visible: boolean }>
    ).filter((s) => s.visible);

  return (
    <Card className="border-border bg-card">
      <CardContent className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist">
            {subTabs.map((tab) => (
              <Button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={subTab === tab.id}
                variant={subTab === tab.id ? "default" : "outline"}
                size="sm"
                onClick={() => onSubTabChange(tab.id)}
              >
                <span>{tab.label}</span>
                {tab.count !== null ? (
                  <Badge variant="secondary" className="ms-1.5 px-1.5 py-0 text-[10px] tabular-nums">
                    {tab.count}
                  </Badge>
                ) : null}
              </Button>
            ))}
          </div>

          {subTab === "deliveryNotes" ? (
            <div className="flex items-center gap-2">
              <Switch
                id="c360-unbilled-bl"
                checked={unbilledBlOnly}
                onCheckedChange={(v) => {
                  onUnbilledBlOnlyChange(v);
                  setBlPage(1);
                }}
              />
              <Label htmlFor="c360-unbilled-bl" className="cursor-pointer text-xs">
                {t("referentials:client360.sales.unbilledOnly")}
              </Label>
            </div>
          ) : null}
        </div>

        {/* QUOTES */}
        {subTab === "quotes" && canQuotes ? (
          quotesQuery.isLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : quotesQuery.isError ? (
            <ErrorState
              title={t("common:errors.loadFailed")}
              description={quotesQuery.error instanceof Error ? quotesQuery.error.message : t("common:errors.generic")}
              onRetry={() => void quotesQuery.refetch()}
            />
          ) : (quotesQuery.data?.data.length ?? 0) === 0 ? (
            <EmptyState
              title={t("referentials:client360.sales.emptyQuotes")}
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
                      <TableHead className="text-start">{t("referentials:client360.sales.expirationDate")}</TableHead>
                      <TableHead className="text-end">{t("referentials:client360.columns.totalTtc")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {quotesQuery.data!.data.map((q) => (
                      <TableRow key={q.id}>
                        <TableCell>
                          <DocumentReferenceLink
                            item={{
                              docType: "QUOTE",
                              id: q.id,
                              numero: q.numero_devis,
                              date: q.date_devis,
                              statut: q.statut,
                              montantTnd: q.total_ttc
                            }}
                            compact
                          />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          <span dir="ltr" className="tabular-nums">{formatLocalizedDate(q.date_devis, lang)}</span>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          <span dir="ltr" className="tabular-nums">{formatLocalizedDate(q.date_expiration, lang)}</span>
                        </TableCell>
                        <TableCell className="text-end font-mono text-xs tabular-nums">
                          <span dir="ltr">{formatTnd(q.total_ttc)}</span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {quotesQuery.data!.meta.total_pages > 1 ? (
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="outline" disabled={quotesPage <= 1} onClick={() => setQuotesPage((p) => p - 1)}>
                    {t("common:actions.previous")}
                  </Button>
                  <Button size="sm" variant="outline" disabled={quotesPage >= quotesQuery.data!.meta.total_pages} onClick={() => setQuotesPage((p) => p + 1)}>
                    {t("common:actions.next")}
                  </Button>
                </div>
              ) : null}
            </div>
          )
        ) : null}

        {/* ORDERS */}
        {subTab === "orders" && canOrders ? (
          ordersQuery.isLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : ordersQuery.isError ? (
            <ErrorState
              title={t("common:errors.loadFailed")}
              description={ordersQuery.error instanceof Error ? ordersQuery.error.message : t("common:errors.generic")}
              onRetry={() => void ordersQuery.refetch()}
            />
          ) : (ordersQuery.data?.data.length ?? 0) === 0 ? (
            <EmptyState
              title={t("referentials:client360.sales.emptyOrders")}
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
                      <TableHead className="text-start">{t("referentials:client360.sales.bcClientRef")}</TableHead>
                      <TableHead className="text-end">{t("referentials:client360.columns.totalTtc")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ordersQuery.data!.data.map((o) => (
                      <TableRow key={o.id}>
                        <TableCell>
                          <DocumentReferenceLink
                            item={{
                              docType: "ORDER",
                              id: o.id,
                              numero: o.numero_commande,
                              date: o.date_commande,
                              statut: o.statut,
                              montantTnd: o.total_ttc
                            }}
                            compact
                          />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          <span dir="ltr" className="tabular-nums">{formatLocalizedDate(o.date_commande, lang)}</span>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          <span dir="ltr" className="font-mono">{o.reference_bc_client ?? "—"}</span>
                        </TableCell>
                        <TableCell className="text-end font-mono text-xs tabular-nums">
                          <span dir="ltr">{formatTnd(o.total_ttc)}</span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {ordersQuery.data!.meta.total_pages > 1 ? (
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="outline" disabled={ordersPage <= 1} onClick={() => setOrdersPage((p) => p - 1)}>
                    {t("common:actions.previous")}
                  </Button>
                  <Button size="sm" variant="outline" disabled={ordersPage >= ordersQuery.data!.meta.total_pages} onClick={() => setOrdersPage((p) => p + 1)}>
                    {t("common:actions.next")}
                  </Button>
                </div>
              ) : null}
            </div>
          )
        ) : null}

        {/* DELIVERY NOTES */}
        {subTab === "deliveryNotes" && canDelivery ? (
          blQuery.isLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : blQuery.isError ? (
            <ErrorState
              title={t("common:errors.loadFailed")}
              description={blQuery.error instanceof Error ? blQuery.error.message : t("common:errors.generic")}
              onRetry={() => void blQuery.refetch()}
            />
          ) : (blQuery.data?.data.length ?? 0) === 0 ? (
            <EmptyState
              title={t("referentials:client360.sales.emptyDeliveryNotes")}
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
                      <TableHead className="text-end">{t("referentials:client360.columns.totalTtc")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {blQuery.data!.data.map((bl) => (
                      <TableRow key={bl.id}>
                        <TableCell>
                          <DocumentReferenceLink
                            item={{
                              docType: "DELIVERY_NOTE",
                              id: bl.id,
                              numero: bl.numero_bl,
                              date: bl.date_livraison,
                              statut: bl.statut,
                              montantTnd: bl.montant_ttc
                            }}
                            compact
                          />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          <span dir="ltr" className="tabular-nums">{formatLocalizedDate(bl.date_livraison, lang)}</span>
                        </TableCell>
                        <TableCell className="text-end font-mono text-xs tabular-nums">
                          <span dir="ltr">{formatTnd(bl.montant_ttc)}</span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {blQuery.data!.meta.totalPages > 1 ? (
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="outline" disabled={blPage <= 1} onClick={() => setBlPage((p) => p - 1)}>
                    {t("common:actions.previous")}
                  </Button>
                  <Button size="sm" variant="outline" disabled={blPage >= blQuery.data!.meta.totalPages} onClick={() => setBlPage((p) => p + 1)}>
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
