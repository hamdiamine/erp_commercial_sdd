import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef
} from "@tanstack/react-table";
import {
  AlertOctagon,
  ClipboardList,
  Clock,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Plus,
  Search,
  ShieldAlert,
  TrendingUp,
  Truck,
  Unlock
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  cn
} from "@repo/ui";
import { toast } from "sonner";
import { ClientCombobox } from "../../components/client-combobox.js";
import { EmptyState, ErrorState } from "../../components/page-states.js";
import { SplitButton } from "../../components/ui/split-button.js";
import { Can } from "../../features/auth/can.js";
import { CreateInvoiceFromOrderDialog } from "../../features/sales/components/invoice-modals.js";
import { PullQuoteToOrderDialog } from "../../features/sales/components/sales-pull-modals.js";
import { useCreateInvoiceFromOrderMutation } from "../../features/sales/invoices-hooks.js";
import {
  OrderCancelDecideDialog,
  OrderPdfPreviewSheet,
  OrderUnblockDialog
} from "../../features/sales/components/order-modals.js";
import { OrderStatusBadge } from "../../features/sales/components/order-status-badge.js";
import { useOrdersListQuery } from "../../features/sales/orders-hooks.js";
import type {
  CreateInvoiceFromOrderPayload,
  OrderStatus,
  SalesOrderDto
} from "../../features/sales/types.js";
import { getApiErrorTranslationKey } from "../../lib/api-client.js";

type OrderFilterTab =
  | "ALL"
  | "EN_COURS"
  | "BLOQUEE_ENCOURS"
  | "LIVREE_PARTIELLEMENT"
  | "EN_ANNULATION"
  | "CLOSED_CANCELLED";

export function OrdersListPage() {
  const { t } = useTranslation(["sales", "common"]);
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = React.useState<OrderFilterTab>("ALL");
  const [clientId, setClientId] = React.useState("");
  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [page, setPage] = React.useState(1);

  const [unblockTarget, setUnblockTarget] = React.useState<SalesOrderDto | null>(null);
  const [decideCancelTarget, setDecideCancelTarget] = React.useState<SalesOrderDto | null>(null);
  const [pdfTarget, setPdfTarget] = React.useState<SalesOrderDto | null>(null);
  const [invoiceTarget, setInvoiceTarget] = React.useState<SalesOrderDto | null>(null);
  const [pullQuoteOpen, setPullQuoteOpen] = React.useState(false);
  const createInvoiceFromOrderMutation = useCreateInvoiceFromOrderMutation();

  const handleConfirmCreateInvoice = async (
    orderId: string,
    payload: CreateInvoiceFromOrderPayload
  ) => {
    try {
      const created = await createInvoiceFromOrderMutation.mutateAsync({ orderId, payload });
      toast.success(
        t("sales:invoices.toasts.created", { reference: created.reference_facture })
      );
      setInvoiceTarget(null);
      navigate(`/sales/invoices/${created.id}`);
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const queryStatut: OrderStatus | "" =
    activeTab === "ALL" || activeTab === "CLOSED_CANCELLED" ? "" : (activeTab as OrderStatus);

  const ordersQuery = useOrdersListQuery({
    page,
    limit: 20,
    ...(debouncedSearch ? { q: debouncedSearch } : {}),
    ...(clientId ? { client_id: clientId } : {}),
    ...(queryStatut ? { statut: queryStatut } : {}),
    ...(dateFrom ? { date_from: dateFrom } : {}),
    ...(dateTo ? { date_to: dateTo } : {})
  });

  const displayedOrders = React.useMemo(() => {
    const rows = ordersQuery.data?.data ?? [];
    if (activeTab === "CLOSED_CANCELLED") {
      return rows.filter((o) => o.statut === "SOLDEE" || o.statut === "ANNULEE");
    }
    return rows;
  }, [activeTab, ordersQuery.data?.data]);

  const columns = React.useMemo<ColumnDef<SalesOrderDto>[]>(
    () => [
      {
        id: "numero",
        header: () => t("sales:orders.table.number"),
        cell: ({ row }) => {
          const o = row.original;
          return (
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => navigate(`/sales/orders/${o.id}`)}
                className="font-mono text-sm font-semibold text-primary hover:underline tabular-nums"
                dir="ltr"
              >
                {o.numero_commande}
              </button>
              {o.reference_bc_client && (
                <p
                  dir="ltr"
                  className="truncate font-mono text-[11px] text-muted-foreground tabular-nums"
                >
                  {t("sales:orders.table.bcClientPrefix", { ref: o.reference_bc_client })}
                </p>
              )}
            </div>
          );
        }
      },
      {
        id: "origine",
        header: () => t("sales:orders.table.origin"),
        cell: ({ row }) => {
          const o = row.original;
          if (o.devis) {
            return (
              <button
                type="button"
                onClick={() => navigate(`/sales/quotes/${o.devis!.id}`)}
                className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/5 px-2 py-0.5 text-xs font-medium text-primary hover:bg-primary/15"
              >
                <span dir="ltr" className="font-mono tabular-nums">
                  {t("sales:orders.table.originQuote", { numero: o.devis.numero_devis })}
                </span>
              </button>
            );
          }
          return <Badge variant="outline">{t("sales:orders.table.originDirect")}</Badge>;
        }
      },
      {
        id: "client",
        header: () => t("sales:orders.table.client"),
        cell: ({ row }) => {
          const o = row.original;
          return (
            <div className="min-w-0">
              <p className="truncate font-medium text-foreground">
                {o.client?.raison_sociale ?? "-"}
              </p>
              <p dir="ltr" className="text-xs text-muted-foreground tabular-nums">
                {o.client?.code_client} · {o.client?.matricule_fiscal}
              </p>
            </div>
          );
        }
      },
      {
        id: "dates",
        header: () => t("sales:orders.table.dates"),
        cell: ({ row }) => {
          const o = row.original;
          return (
            <div className="space-y-0.5 text-xs">
              <p dir="ltr" className="font-medium text-foreground tabular-nums">
                {o.date_commande}
              </p>
              <p dir="ltr" className="text-muted-foreground tabular-nums">
                {t("sales:orders.table.deliveryOn", { date: o.date_livraison_prevue })}
              </p>
            </div>
          );
        }
      },
      {
        id: "total_ttc",
        header: () => <div className="text-end">{t("sales:orders.table.totalTtc")}</div>,
        cell: ({ row }) => (
          <div className="text-end">
            <span dir="ltr" className="font-semibold text-foreground tabular-nums">
              {row.original.total_ttc} TND
            </span>
          </div>
        )
      },
      {
        id: "statut",
        header: () => t("sales:orders.table.status"),
        cell: ({ row }) => <OrderStatusBadge status={row.original.statut} />
      },
      {
        id: "actions",
        header: () => <div className="text-end">{t("sales:orders.table.actions")}</div>,
        cell: ({ row }) => {
          const o = row.original;
          return (
            <div className="flex flex-wrap items-center justify-end gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => navigate(`/sales/orders/${o.id}`)}
                className="h-8 gap-1 px-2 text-xs"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">{t("sales:orders.actions.open")}</span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setPdfTarget(o)}
                className="h-8 gap-1 px-2 text-xs"
              >
                <FileText className="h-3.5 w-3.5" />
                <span className="hidden 2xl:inline">{t("sales:orders.actions.previewPdf")}</span>
              </Button>

              {o.statut === "BLOQUEE_ENCOURS" && (
                <Can anyOf={["order:unblock_credit", "sales.orders.unblock"]}>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => setUnblockTarget(o)}
                    className="h-8 gap-1 px-2 text-xs"
                  >
                    <Unlock className="h-3.5 w-3.5" />
                    <span>{t("sales:orders.actions.unblock")}</span>
                  </Button>
                </Can>
              )}

              {o.statut === "EN_ANNULATION" && (
                <Can anyOf={["order:close_cancel", "sales.orders.cancel.validate"]}>
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    onClick={() => setDecideCancelTarget(o)}
                    className="h-8 gap-1 px-2 text-xs"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    <span>{t("sales:orders.actions.validateCancel")}</span>
                  </Button>
                </Can>
              )}

              {(o.statut === "EN_COURS" || o.statut === "LIVREE_PARTIELLEMENT") &&
                o.lignes.some(
                  (l) =>
                    Number(l.qte_commandee) - Number(l.qte_livree) - Number(l.qte_soldee) > 0
                ) && (
                  <Can anyOf={["delivery_note:create", "sales.delivery_notes.write"]}>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => navigate(`/sales/delivery-notes/new?orderId=${o.id}`)}
                      className="h-8 gap-1 px-2 text-xs"
                    >
                      <Truck className="h-3.5 w-3.5" />
                      <span>{t("sales:deliveryNotes.deliverFromOrder")}</span>
                    </Button>
                  </Can>
                )}

              {(o.statut === "EN_COURS" ||
                o.statut === "LIVREE_PARTIELLEMENT" ||
                o.statut === "LIVREE") &&
                o.lignes.some(
                  (l) =>
                    Number(l.qte_commandee) - Number(l.qte_facturee) - Number(l.qte_soldee) > 0
                ) && (
                  <Can anyOf={["invoice:create", "sales.invoices.write"]}>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setInvoiceTarget(o)}
                      className="h-8 gap-1 px-2 text-xs"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      <span>{t("sales:orders.actions.invoice")}</span>
                    </Button>
                  </Can>
                )}
            </div>
          );
        }
      }
    ],
    [navigate, t]
  );

  const table = useReactTable({
    data: displayedOrders,
    columns,
    getCoreRowModel: getCoreRowModel()
  });

  const kpis = ordersQuery.data?.kpis;
  const meta = ordersQuery.data?.meta;

  const tabs: Array<{ id: OrderFilterTab; count?: number }> = [
    { id: "ALL", ...(kpis ? { count: kpis.total_count } : {}) },
    { id: "EN_COURS", ...(kpis ? { count: kpis.en_cours_count } : {}) },
    { id: "BLOQUEE_ENCOURS", ...(kpis ? { count: kpis.bloquees_encours_count } : {}) },
    { id: "LIVREE_PARTIELLEMENT", ...(kpis ? { count: kpis.livrees_part_count } : {}) },
    { id: "EN_ANNULATION", ...(kpis ? { count: kpis.en_annulation_count } : {}) },
    { id: "CLOSED_CANCELLED", ...(kpis ? { count: kpis.soldees_annulees_count } : {}) }
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-start">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("sales:orders.title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("sales:orders.subtitle")}</p>
        </div>

        <Can anyOf={["order:create", "sales.orders.write"]}>
          <SplitButton
            label={t("sales:orders.newOrder")}
            icon={<Plus className="h-4 w-4" />}
            onPrimaryClick={() => navigate("/sales/orders/new")}
            menuAriaLabel={t("sales:orders.newOrderMenuAria")}
            className="self-start sm:self-auto"
            items={[
              {
                id: "blank",
                label: t("sales:orders.splitMenu.blank"),
                icon: <Plus className="h-4 w-4" />,
                onSelect: () => navigate("/sales/orders/new")
              },
              {
                id: "from-quote",
                label: t("sales:orders.splitMenu.fromQuote"),
                description: t("sales:orders.splitMenu.fromQuoteHint"),
                icon: <FileText className="h-4 w-4" />,
                separatorBefore: true,
                onSelect: () => setPullQuoteOpen(true)
              }
            ]}
          />
        </Can>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {t("sales:orders.kpis.inProgress")}
            </CardTitle>
            <ClipboardList className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p dir="ltr" className="text-2xl font-bold text-foreground tabular-nums">
              {kpis?.montant_en_cours_tnd ?? "0.000"} TND
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("sales:orders.kpis.countLabel", { count: kpis?.en_cours_count ?? 0 })}
            </p>
          </CardContent>
        </Card>

        <Card
          className={cn(
            (kpis?.bloquees_encours_count ?? 0) > 0 && "border-rose-500/50 bg-rose-500/5"
          )}
        >
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-rose-700 dark:text-rose-400">
              {t("sales:orders.kpis.creditBlocked")}
            </CardTitle>
            <AlertOctagon className="h-4 w-4 text-rose-600 dark:text-rose-400" />
          </CardHeader>
          <CardContent>
            <p
              dir="ltr"
              className="text-2xl font-bold text-rose-700 dark:text-rose-400 tabular-nums"
            >
              {kpis?.bloquees_encours_count ?? 0}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("sales:orders.statuses.BLOQUEE_ENCOURS")}
            </p>
          </CardContent>
        </Card>

        <Card
          className={cn(
            (kpis?.en_annulation_count ?? 0) > 0 && "border-amber-500/50 bg-amber-500/5"
          )}
        >
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-amber-700 dark:text-amber-400">
              {t("sales:orders.kpis.pendingCancel")}
            </CardTitle>
            <Clock className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <p dir="ltr" className="text-2xl font-bold text-foreground tabular-nums">
              {kpis?.en_annulation_count ?? 0}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("sales:orders.statuses.EN_ANNULATION")}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {t("sales:orders.kpis.monthTotal")}
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </CardHeader>
          <CardContent>
            <p dir="ltr" className="text-2xl font-bold text-foreground tabular-nums">
              {kpis?.montant_mois_tnd ?? "0.000"} TND
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("sales:orders.kpis.countLabel", { count: kpis?.total_count ?? 0 })}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filter Tabs + Table */}
      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-wrap items-center gap-1.5 border-b border-border pb-3">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setPage(1);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <span>{t(`sales:orders.tabs.${tab.id}`)}</span>
                  {tab.count !== undefined && (
                    <span
                      dir="ltr"
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px] tabular-nums",
                        active ? "bg-primary-foreground/20" : "bg-background text-foreground"
                      )}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={t("sales:orders.searchPlaceholder")}
                className="ps-9"
              />
            </div>

            <ClientCombobox
              value={clientId}
              allowClear
              className="w-full md:w-64"
              triggerClassName="h-10"
              onChange={(nextId) => {
                setClientId(nextId);
                setPage(1);
              }}
            />

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-muted-foreground">{t("sales:quotes.dateFrom")}</span>
                <Input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setPage(1);
                  }}
                  dir="ltr"
                  className="w-36 tabular-nums"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-muted-foreground">{t("sales:quotes.dateTo")}</span>
                <Input
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setPage(1);
                  }}
                  dir="ltr"
                  className="w-36 tabular-nums"
                />
              </div>
              {(searchInput || clientId || dateFrom || dateTo || activeTab !== "ALL") && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearchInput("");
                    setDebouncedSearch("");
                    setClientId("");
                    setDateFrom("");
                    setDateTo("");
                    setActiveTab("ALL");
                    setPage(1);
                  }}
                >
                  {t("sales:quotes.resetFilters")}
                </Button>
              )}
            </div>
          </div>

          {ordersQuery.isLoading ? (
            <div className="space-y-2 py-2">
              {Array.from({ length: 6 }).map((_, idx) => (
                <Skeleton key={idx} className="h-11 w-full" />
              ))}
            </div>
          ) : ordersQuery.isError ? (
            <ErrorState onRetry={() => void ordersQuery.refetch()} />
          ) : displayedOrders.length === 0 ? (
            <EmptyState
              title={t("sales:orders.emptyTitle")}
              description={t("sales:orders.emptyDescription")}
            />
          ) : (
            <div className="space-y-4">
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    {table.getHeaderGroups().map((hg) => (
                      <TableRow key={hg.id}>
                        {hg.headers.map((header) => (
                          <TableHead key={header.id}>
                            {header.isPlaceholder
                              ? null
                              : flexRender(header.column.columnDef.header, header.getContext())}
                          </TableHead>
                        ))}
                      </TableRow>
                    ))}
                  </TableHeader>
                  <TableBody>
                    {table.getRowModel().rows.map((row) => (
                      <TableRow key={row.id} className="hover:bg-muted/40">
                        {row.getVisibleCells().map((cell) => (
                          <TableCell key={cell.id}>
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {meta && meta.total_pages > 1 && (
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    {t("common:states.pagination", {
                      page: meta.page,
                      totalPages: meta.total_pages,
                      total: meta.total
                    })}
                  </span>
                  <div className="flex items-center gap-2">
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
                      disabled={page >= meta.total_pages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      {t("common:actions.next")}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {unblockTarget && (
        <OrderUnblockDialog
          open={Boolean(unblockTarget)}
          onOpenChange={(open) => {
            if (!open) setUnblockTarget(null);
          }}
          order={unblockTarget}
        />
      )}

      {decideCancelTarget && (
        <OrderCancelDecideDialog
          open={Boolean(decideCancelTarget)}
          onOpenChange={(open) => {
            if (!open) setDecideCancelTarget(null);
          }}
          order={decideCancelTarget}
        />
      )}

      <OrderPdfPreviewSheet
        open={Boolean(pdfTarget)}
        onOpenChange={(open) => {
          if (!open) setPdfTarget(null);
        }}
        orderId={pdfTarget?.id ?? null}
        numeroCommande={pdfTarget?.numero_commande ?? ""}
      />

      <CreateInvoiceFromOrderDialog
        open={Boolean(invoiceTarget)}
        onOpenChange={(open) => {
          if (!open) setInvoiceTarget(null);
        }}
        order={invoiceTarget}
        isPending={createInvoiceFromOrderMutation.isPending}
        onConfirm={handleConfirmCreateInvoice}
      />

      <PullQuoteToOrderDialog
        open={pullQuoteOpen}
        onOpenChange={setPullQuoteOpen}
      />
    </div>
  );
}
