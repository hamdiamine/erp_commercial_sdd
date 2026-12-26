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
  AlertTriangle,
  ArrowRightCircle,
  CheckCircle2,
  Clock,
  CopyPlus,
  ExternalLink,
  FileText,
  Plus,
  Search,
  XCircle
} from "lucide-react";
import { toast } from "sonner";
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
import { ClientCombobox } from "../../components/client-combobox.js";
import { EmptyState, ErrorState } from "../../components/page-states.js";
import { Can } from "../../features/auth/can.js";
import { QuoteConvertOrderDialog } from "../../features/sales/components/quote-convert-order-dialog.js";
import { QuotePdfPreviewSheet } from "../../features/sales/components/quote-pdf-preview-sheet.js";
import { QuoteRejectDialog } from "../../features/sales/components/quote-reject-dialog.js";
import { QuoteStatusBadge } from "../../features/sales/components/quote-status-badge.js";
import {
  useQuotesListQuery,
  useReviseQuoteMutation,
  useValidateQuoteMutation
} from "../../features/sales/quotes-hooks.js";
import type { QuoteStatus, SalesQuoteDto } from "../../features/sales/types.js";
import { getApiErrorTranslationKey } from "../../lib/api-client.js";

type FilterTab =
  | "ALL"
  | "EN_COURS"
  | "EN_VALIDATION"
  | "VALIDE"
  | "CONVERTI_PARTIELLEMENT"
  | "REJETE"
  | "EXPIRE";

export function QuotesListPage() {
  const { t } = useTranslation(["sales", "common", "errors"]);
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = React.useState<FilterTab>("ALL");
  const [clientId, setClientId] = React.useState("");
  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [page, setPage] = React.useState(1);

  const [rejectTarget, setRejectTarget] = React.useState<SalesQuoteDto | null>(null);
  const [convertTarget, setConvertTarget] = React.useState<SalesQuoteDto | null>(null);
  const [pdfTarget, setPdfTarget] = React.useState<SalesQuoteDto | null>(null);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const quotesQuery = useQuotesListQuery({
    page,
    limit: 20,
    ...(debouncedSearch ? { q: debouncedSearch } : {}),
    ...(clientId ? { client_id: clientId } : {}),
    ...(activeTab !== "ALL" ? { statut: activeTab as QuoteStatus } : {}),
    ...(dateFrom ? { date_from: dateFrom } : {}),
    ...(dateTo ? { date_to: dateTo } : {})
  });

  const validateMutation = useValidateQuoteMutation();
  const reviseMutation = useReviseQuoteMutation();

  const handleValidate = React.useCallback(
    async (quote: SalesQuoteDto) => {
      try {
        const res = await validateMutation.mutateAsync(quote.id);
        toast.success(
          res.fiche_tarif_generee_id
            ? t("sales:quotes.toasts.validatedWithPriceList", { numero: quote.numero_devis })
            : t("sales:quotes.toasts.validated", { numero: quote.numero_devis })
        );
      } catch (error) {
        toast.error(t(getApiErrorTranslationKey(error)));
      }
    },
    [t, validateMutation]
  );

  const handleRevise = React.useCallback(
    async (quote: SalesQuoteDto) => {
      try {
        const revised = await reviseMutation.mutateAsync(quote.id);
        toast.success(t("sales:quotes.toasts.revised", { version: revised.version_num }));
        navigate(`/sales/quotes/${revised.id}`);
      } catch (error) {
        toast.error(t(getApiErrorTranslationKey(error)));
      }
    },
    [navigate, reviseMutation, t]
  );

  const columns = React.useMemo<ColumnDef<SalesQuoteDto>[]>(
    () => [
      {
        id: "numero",
        header: () => t("sales:quotes.table.number"),
        cell: ({ row }) => {
          const q = row.original;
          return (
            <button
              type="button"
              onClick={() => navigate(`/sales/quotes/${q.id}`)}
              className="flex items-center gap-2 text-start hover:underline"
            >
              <span dir="ltr" className="font-mono text-sm font-semibold text-primary tabular-nums">
                {q.numero_devis}
              </span>
              <Badge variant="outline" dir="ltr" className="px-1.5 py-0 text-[11px] tabular-nums">
                v{q.version_num}
              </Badge>
            </button>
          );
        }
      },
      {
        id: "client",
        header: () => t("sales:quotes.table.client"),
        cell: ({ row }) => {
          const q = row.original;
          return (
            <div className="min-w-0">
              <p className="truncate font-medium text-foreground">
                {q.client?.raison_sociale ?? "-"}
              </p>
              <p dir="ltr" className="text-xs text-muted-foreground tabular-nums">
                {q.client?.code_client} · {q.client?.matricule_fiscal}
              </p>
            </div>
          );
        }
      },
      {
        id: "dates",
        header: () => t("sales:quotes.table.dates"),
        cell: ({ row }) => {
          const q = row.original;
          return (
            <div className="space-y-0.5 text-xs">
              <p dir="ltr" className="font-medium text-foreground tabular-nums">
                {q.date_devis}
              </p>
              <p dir="ltr" className="text-muted-foreground tabular-nums">
                {t("sales:quotes.table.expiresOn", { date: q.date_expiration })}
              </p>
            </div>
          );
        }
      },
      {
        id: "total_ttc",
        header: () => <div className="text-end">{t("sales:quotes.table.totalTtc")}</div>,
        cell: ({ row }) => {
          const q = row.original;
          return (
            <div className="flex flex-col items-end gap-1">
              <span dir="ltr" className="font-semibold text-foreground tabular-nums">
                {q.total_ttc} TND
              </span>
              {q.alerte_encours && (
                <Badge variant="warning" className="gap-1 px-1.5 py-0 text-[10px]">
                  <AlertTriangle className="h-3 w-3" />
                  <span>{t("sales:quotes.table.creditAlertBadge")}</span>
                </Badge>
              )}
            </div>
          );
        }
      },
      {
        id: "statut",
        header: () => t("sales:quotes.table.status"),
        cell: ({ row }) => {
          const q = row.original;
          const ordersCount = q.commandes?.length ?? 0;
          return (
            <div className="flex flex-col items-start gap-1">
              <QuoteStatusBadge status={q.statut} />
              {ordersCount > 0 && (
                <span className="text-[11px] text-muted-foreground">
                  {t("sales:quotes.table.ordersCreatedCount", { count: ordersCount })}
                </span>
              )}
            </div>
          );
        }
      },
      {
        id: "actions",
        header: () => <div className="text-end">{t("sales:quotes.table.actions")}</div>,
        cell: ({ row }) => {
          const q = row.original;
          const todayStr = new Date().toISOString().slice(0, 10);
          const isExpired = q.is_expired ?? (q.statut === "EXPIRE" || q.date_expiration < todayStr);
          const hasRemaining = q.lignes.some(
            (l) => Number.parseFloat(l.qte_reliquat ?? l.quantite) > 0
          );
          const canConvert =
            hasRemaining &&
            ((q.statut === "VALIDE" || q.statut === "CONVERTI_PARTIELLEMENT") &&
              (!isExpired || q.expiration_debloquee) ||
              (q.statut === "EXPIRE" && q.expiration_debloquee));
          const canRevise =
            q.statut === "VALIDE" || q.statut === "REJETE" || q.statut === "EXPIRE";
          return (
            <div className="flex flex-wrap items-center justify-end gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => navigate(`/sales/quotes/${q.id}`)}
                title={t("sales:quotes.actions.open")}
                className="h-8 gap-1 px-2 text-xs"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">{t("sales:quotes.actions.open")}</span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setPdfTarget(q)}
                title={t("sales:quotes.actions.previewPdf")}
                className="h-8 gap-1 px-2 text-xs"
              >
                <FileText className="h-3.5 w-3.5" />
                <span className="hidden 2xl:inline">{t("sales:quotes.actions.previewPdf")}</span>
              </Button>

              {canConvert && (
                <Can anyOf={["order:create", "sales.orders.write"]}>
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    onClick={() => setConvertTarget(q)}
                    className="h-8 gap-1 px-2 text-xs"
                  >
                    <ArrowRightCircle className="h-3.5 w-3.5" />
                    <span>{t("sales:quotes.actions.convertToOrder")}</span>
                  </Button>
                </Can>
              )}

              {canRevise && (
                <Can permission="quote:create">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleRevise(q)}
                    disabled={reviseMutation.isPending}
                    className="h-8 gap-1 px-2 text-xs"
                  >
                    <CopyPlus className="h-3.5 w-3.5" />
                    <span>{t("sales:quotes.actions.revise", { next: q.version_num + 1 })}</span>
                  </Button>
                </Can>
              )}

              {q.statut === "EN_VALIDATION" && (
                <Can permission="quote:validate">
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    onClick={() => void handleValidate(q)}
                    disabled={validateMutation.isPending}
                    className="h-8 gap-1 px-2 text-xs"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{t("sales:quotes.actions.validate")}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => setRejectTarget(q)}
                    className="h-8 gap-1 px-2 text-xs"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    <span>{t("sales:quotes.actions.reject")}</span>
                  </Button>
                </Can>
              )}
            </div>
          );
        }
      }
    ],
    [
      handleRevise,
      handleValidate,
      navigate,
      reviseMutation.isPending,
      t,
      validateMutation.isPending
    ]
  );

  const table = useReactTable({
    data: quotesQuery.data?.data ?? [],
    columns,
    getCoreRowModel: getCoreRowModel()
  });

  const kpis = quotesQuery.data?.kpis;
  const meta = quotesQuery.data?.meta;

  const tabs: Array<{ id: FilterTab; count?: number }> = [
    { id: "ALL", ...(kpis ? { count: kpis.total_count } : {}) },
    { id: "EN_COURS", ...(kpis ? { count: kpis.en_cours_count } : {}) },
    { id: "EN_VALIDATION", ...(kpis ? { count: kpis.a_valider_count } : {}) },
    { id: "VALIDE", ...(kpis ? { count: kpis.valides_count } : {}) },
    {
      id: "CONVERTI_PARTIELLEMENT",
      ...(kpis ? { count: kpis.convertis_partiellement_count } : {})
    },
    { id: "REJETE", ...(kpis ? { count: kpis.rejetes_count } : {}) },
    { id: "EXPIRE", ...(kpis ? { count: kpis.expires_count } : {}) }
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-start">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("sales:quotes.title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("sales:quotes.subtitle")}</p>
        </div>

        <Can permission="quote:create">
          <Button
            type="button"
            onClick={() => navigate("/sales/quotes/new")}
            className="gap-2 self-start sm:self-auto"
          >
            <Plus className="h-4 w-4" />
            <span>{t("sales:quotes.newQuote")}</span>
          </Button>
        </Can>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {t("sales:quotes.kpis.inProgress")}
            </CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p dir="ltr" className="text-2xl font-bold text-foreground tabular-nums">
              {kpis?.montant_en_cours_tnd ?? "0.000"} TND
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("sales:quotes.kpis.countLabel", { count: kpis?.en_cours_count ?? 0 })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {t("sales:quotes.kpis.pendingValidation")}
            </CardTitle>
            <Clock className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <p dir="ltr" className="text-2xl font-bold text-foreground tabular-nums">
              {kpis?.a_valider_count ?? 0}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("sales:quotes.tabs.EN_VALIDATION")}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {t("sales:quotes.kpis.validatedMonth")}
            </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </CardHeader>
          <CardContent>
            <p dir="ltr" className="text-2xl font-bold text-foreground tabular-nums">
              {kpis?.montant_valide_mois_tnd ?? "0.000"} TND
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("sales:quotes.kpis.countLabel", { count: kpis?.valides_count ?? 0 })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {t("sales:quotes.kpis.expired")}
            </CardTitle>
            <AlertTriangle className="h-4 w-4 text-rose-500" />
          </CardHeader>
          <CardContent>
            <p dir="ltr" className="text-2xl font-bold text-foreground tabular-nums">
              {kpis?.expires_count ?? 0}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{t("sales:quotes.tabs.EXPIRE")}</p>
          </CardContent>
        </Card>
      </div>

      {/* Quick Filter Tabs + Search & Date Filters */}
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
                  <span>{t(`sales:quotes.tabs.${tab.id}`)}</span>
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
                placeholder={t("sales:quotes.searchPlaceholder")}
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

          {/* Table States */}
          {quotesQuery.isLoading ? (
            <div className="space-y-2 py-2">
              {Array.from({ length: 6 }).map((_, idx) => (
                <Skeleton key={idx} className="h-11 w-full" />
              ))}
            </div>
          ) : quotesQuery.isError ? (
            <ErrorState onRetry={() => void quotesQuery.refetch()} />
          ) : (quotesQuery.data?.data.length ?? 0) === 0 ? (
            <EmptyState
              title={t("sales:quotes.emptyTitle")}
              description={t("sales:quotes.emptyDescription")}
            />
          ) : (
            <div className="space-y-4">
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    {table.getHeaderGroups().map((headerGroup) => (
                      <TableRow key={headerGroup.id}>
                        {headerGroup.headers.map((header) => (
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

      {/* Convert to Order Modal */}
      {convertTarget && (
        <QuoteConvertOrderDialog
          open={Boolean(convertTarget)}
          onOpenChange={(open) => {
            if (!open) setConvertTarget(null);
          }}
          quote={convertTarget}
          onConverted={(order) => navigate(`/sales/orders/${order.id}`)}
        />
      )}

      {/* Reject Modal */}
      {rejectTarget && (
        <QuoteRejectDialog
          open={Boolean(rejectTarget)}
          onOpenChange={(open) => {
            if (!open) setRejectTarget(null);
          }}
          quoteId={rejectTarget.id}
          numeroDevis={rejectTarget.numero_devis}
        />
      )}

      {/* PDF Preview Sheet */}
      <QuotePdfPreviewSheet
        open={Boolean(pdfTarget)}
        onOpenChange={(open) => {
          if (!open) setPdfTarget(null);
        }}
        quoteId={pdfTarget?.id ?? null}
        numeroDevis={pdfTarget?.numero_devis ?? ""}
        versionNum={pdfTarget?.version_num ?? 1}
      />
    </div>
  );
}
