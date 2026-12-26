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
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Eye,
  FileCheck2,
  FileMinus2,
  FileSpreadsheet,
  FileText,
  Plus,
  RefreshCw,
  Search,
  TrendingUp,
  Truck,
  Wallet
} from "lucide-react";
import { toast } from "sonner";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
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
import { Can } from "../../features/auth/can.js";
import { ClientCombobox } from "../../components/client-combobox.js";
import { SplitButton } from "../../components/ui/split-button.js";
import {
  InvoicePdfPreviewSheet,
  ValidateInvoiceConfirmDialog
} from "../../features/sales/components/invoice-modals.js";
import {
  PullDeliveryNotesToInvoiceDialog,
  PullOrderToInvoiceDialog,
  PullQuoteToInvoiceDialog
} from "../../features/sales/components/sales-pull-modals.js";
import {
  InvoiceStatusBadge,
  SettlementStatusBadge
} from "../../features/sales/components/invoice-status-badge.js";
import {
  useDuplicateInvoiceMutation,
  useInvoicesListQuery,
  useValidateInvoiceMutation,
  type ListInvoicesFilters
} from "../../features/sales/invoices-hooks.js";
import type { SalesInvoiceDto } from "../../features/sales/types.js";
import { getApiErrorTranslationKey } from "../../lib/api-client.js";

type InvoiceFilterTab =
  | "ALL"
  | "EN_COURS"
  | "EN_VALIDATION"
  | "VALIDEE"
  | "UNPAID_OVERDUE"
  | "PAID"
  | "CANCELLED_BY_CREDIT_NOTE";

export function InvoicesListPage() {
  const { t } = useTranslation(["sales", "common", "errors"]);
  const navigate = useNavigate();

  const [tab, setTab] = React.useState<InvoiceFilterTab>("ALL");
  const [clientId, setClientId] = React.useState("");
  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [page, setPage] = React.useState(1);

  const [pdfTarget, setPdfTarget] = React.useState<SalesInvoiceDto | null>(null);
  const [validateTarget, setValidateTarget] = React.useState<SalesInvoiceDto | null>(null);
  const [pullQuoteOpen, setPullQuoteOpen] = React.useState(false);
  const [pullOrderOpen, setPullOrderOpen] = React.useState(false);
  const [pullBlsOpen, setPullBlsOpen] = React.useState(false);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const filters = React.useMemo<ListInvoicesFilters>(() => {
    const f: ListInvoicesFilters = {
      page,
      limit: 20,
      ...(debouncedSearch ? { q: debouncedSearch } : {}),
      ...(clientId ? { clientId } : {}),
      ...(dateFrom ? { dateFrom } : {}),
      ...(dateTo ? { dateTo } : {})
    };
    if (tab === "EN_COURS") f.statutFacture = "EN_COURS";
    else if (tab === "EN_VALIDATION") f.statutFacture = "EN_VALIDATION";
    else if (tab === "VALIDEE") f.statutFacture = "VALIDEE";
    else if (tab === "UNPAID_OVERDUE") f.echuesUniquement = true;
    else if (tab === "PAID") f.statutReglement = "REGLEE_TOTALEMENT";
    else if (tab === "CANCELLED_BY_CREDIT_NOTE") f.statutFacture = "ANNULEE_PAR_AVOIR";
    return f;
  }, [page, debouncedSearch, clientId, dateFrom, dateTo, tab]);

  const invoicesQuery = useInvoicesListQuery(filters);
  const validateMutation = useValidateInvoiceMutation();
  const duplicateMutation = useDuplicateInvoiceMutation();

  const handleDuplicate = React.useCallback(
    async (invoiceId: string) => {
      try {
        const created = await duplicateMutation.mutateAsync(invoiceId);
        toast.success(t("sales:invoices.toasts.duplicated"));
        navigate(`/sales/invoices/${created.id}`);
      } catch (err) {
        toast.error(t(getApiErrorTranslationKey(err)));
      }
    },
    [duplicateMutation, navigate, t]
  );

  const handleConfirmValidate = async () => {
    if (!validateTarget) return;
    try {
      const validated = await validateMutation.mutateAsync(validateTarget.id);
      toast.success(
        t("sales:invoices.toasts.validated", { reference: validated.reference_facture })
      );
      setValidateTarget(null);
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  const columns = React.useMemo<ColumnDef<SalesInvoiceDto>[]>(
    () => [
      {
        id: "reference",
        header: () => t("sales:invoices.table.reference"),
        cell: ({ row }) => {
          const inv = row.original;
          return (
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => navigate(`/sales/invoices/${inv.id}`)}
                dir="ltr"
                className="font-mono text-sm font-semibold text-primary hover:underline tabular-nums"
              >
                {inv.reference_facture}
              </button>
              {inv.commande && (
                <div className="text-[11px] text-muted-foreground">
                  {t("sales:invoices.table.fromOrder")}{" "}
                  <span dir="ltr" className="font-mono tabular-nums">
                    {inv.commande.numero_commande}
                  </span>
                </div>
              )}
              {!inv.commande && inv.devis && (
                <div className="text-[11px] text-muted-foreground">
                  {t("sales:invoices.table.fromQuote")}{" "}
                  <span dir="ltr" className="font-mono tabular-nums">
                    {inv.devis.numero_devis}
                  </span>
                </div>
              )}
            </div>
          );
        }
      },
      {
        id: "client",
        header: () => t("sales:invoices.table.client"),
        cell: ({ row }) => {
          const inv = row.original;
          const name = inv.client?.raison_sociale ?? inv.client_snapshot.raison_sociale;
          const mf = inv.client?.matricule_fiscal ?? inv.client_snapshot.matricule_fiscal;
          return (
            <div className="max-w-[240px] space-y-0.5">
              <div className="truncate font-medium text-foreground">{name}</div>
              <div dir="ltr" className="truncate font-mono text-xs text-muted-foreground">
                {mf}
              </div>
            </div>
          );
        }
      },
      {
        id: "dates",
        header: () => t("sales:invoices.table.dates"),
        cell: ({ row }) => {
          const inv = row.original;
          return (
            <div className="space-y-0.5 text-xs">
              <div dir="ltr" className="tabular-nums text-foreground">
                {inv.date_facture}
              </div>
              <div
                dir="ltr"
                className={cn(
                  "flex items-center gap-1 tabular-nums",
                  inv.est_echue
                    ? "font-semibold text-rose-600 dark:text-rose-400"
                    : "text-muted-foreground"
                )}
              >
                {inv.est_echue && <AlertTriangle className="h-3.5 w-3.5 shrink-0" />}
                <span>{inv.date_echeance}</span>
              </div>
            </div>
          );
        }
      },
      {
        id: "amounts",
        header: () => (
          <div className="text-end">{t("sales:invoices.table.totalAndBalance")}</div>
        ),
        cell: ({ row }) => {
          const inv = row.original;
          const hasCreditNotes = Number(inv.montant_avoirs_tnd) > 0;
          return (
            <div className="space-y-0.5 text-end">
              <div
                dir="ltr"
                className={cn(
                  "font-semibold tabular-nums",
                  inv.statut_facture === "ANNULEE_PAR_AVOIR"
                    ? "text-muted-foreground line-through"
                    : "text-foreground"
                )}
              >
                {inv.net_a_payer_ttc} TND
              </div>
              {hasCreditNotes && (
                <div
                  dir="ltr"
                  className="text-[11px] font-medium text-violet-700 dark:text-violet-300 tabular-nums"
                >
                  {t("sales:invoices.table.credited")}: -{inv.montant_avoirs_tnd} TND
                </div>
              )}
              {(inv.statut_facture === "VALIDEE" || inv.statut_facture === "ANNULEE_PAR_AVOIR") && (
                <div
                  dir="ltr"
                  className={cn(
                    "text-xs tabular-nums",
                    inv.est_echue
                      ? "font-medium text-rose-600 dark:text-rose-400"
                      : "text-muted-foreground"
                  )}
                >
                  {t("sales:invoices.table.reliquat")}: {inv.reliquat_tnd} TND
                </div>
              )}
            </div>
          );
        }
      },
      {
        id: "status",
        header: () => t("sales:invoices.table.status"),
        cell: ({ row }) => {
          const inv = row.original;
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <InvoiceStatusBadge status={inv.statut_facture} />
              {inv.statut_facture === "VALIDEE" && (
                <SettlementStatusBadge
                  status={inv.statut_reglement}
                  overdue={inv.est_echue}
                />
              )}
            </div>
          );
        }
      },
      {
        id: "actions",
        header: () => <div className="text-end">{t("common:actions.actions")}</div>,
        cell: ({ row }) => {
          const inv = row.original;
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => navigate(`/sales/invoices/${inv.id}`)}
                className="h-8 gap-1 px-2.5 text-xs"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>{t("sales:invoices.actions.openControl")}</span>
              </Button>

              {inv.statut_facture === "EN_VALIDATION" && (
                <Can anyOf={["invoice:validate", "sales.invoices.validate"]}>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setValidateTarget(inv)}
                    className="h-8 gap-1 bg-emerald-600 px-2.5 text-xs text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{t("sales:invoices.actions.validate")}</span>
                  </Button>
                </Can>
              )}

              {inv.statut_facture === "VALIDEE" && Number(inv.reliquat_tnd) > 0 && (
                <Can permission="payment:create">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => navigate(`/treasury/payments/new?invoiceId=${inv.id}`)}
                    className="h-8 gap-1 bg-emerald-600 px-2.5 text-xs text-white hover:bg-emerald-700"
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    <span>{t("payments:actions.collect")}</span>
                  </Button>
                </Can>
              )}

              {inv.statut_facture === "VALIDEE" && Number(inv.reliquat_tnd) > 0 && (
                <Can anyOf={["credit_note:create", "sales.credit_notes.write"]}>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1 px-2.5 text-xs"
                      >
                        <FileMinus2 className="h-3.5 w-3.5" />
                        <span>{t("sales:invoices.actions.createCreditNote")}</span>
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onSelect={() =>
                          navigate(`/sales/credit-notes/new?invoiceId=${inv.id}&type=FULL`)
                        }
                      >
                        {t("sales:creditNotes.actions.createFullCreditNote")}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() =>
                          navigate(`/sales/credit-notes/new?invoiceId=${inv.id}&type=PARTIAL`)
                        }
                      >
                        {t("sales:creditNotes.actions.createPartialCreditNote")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </Can>
              )}

              {(inv.statut_facture === "ANNULEE_PAR_AVOIR" ||
                inv.statut_facture === "VALIDEE" ||
                inv.statut_facture === "ANNULEE") && (
                <Can anyOf={["invoice:create", "sales.invoices.write"]}>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={duplicateMutation.isPending}
                    onClick={() => void handleDuplicate(inv.id)}
                    title={t("sales:invoices.actions.duplicate")}
                    className="h-8 gap-1 px-2.5 text-xs"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{t("sales:invoices.actions.duplicateShort")}</span>
                  </Button>
                </Can>
              )}

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setPdfTarget(inv)}
                title={t("sales:invoices.actions.previewPdf")}
                className="h-8 px-2 text-xs"
              >
                <FileText className="h-4 w-4" />
              </Button>
            </div>
          );
        }
      }
    ],
    [duplicateMutation.isPending, handleDuplicate, navigate, t]
  );

  const table = useReactTable({
    data: invoicesQuery.data?.data ?? [],
    columns,
    getCoreRowModel: getCoreRowModel()
  });

  const kpis = invoicesQuery.data?.kpis;
  const meta = invoicesQuery.data?.meta;

  const tabs: Array<{ id: InvoiceFilterTab; count?: number }> = [
    { id: "ALL" },
    { id: "EN_COURS", ...(kpis ? { count: kpis.en_cours_count } : {}) },
    { id: "EN_VALIDATION", ...(kpis ? { count: kpis.en_validation_count } : {}) },
    { id: "VALIDEE" },
    { id: "UNPAID_OVERDUE" },
    { id: "PAID" },
    {
      id: "CANCELLED_BY_CREDIT_NOTE",
      ...(kpis && kpis.annulees_par_avoir_count > 0
        ? { count: kpis.annulees_par_avoir_count }
        : {})
    }
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-start">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("sales:invoices.title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("sales:invoices.subtitle")}</p>
        </div>

        <Can anyOf={["invoice:create", "sales.invoices.write"]}>
          <SplitButton
            label={t("sales:invoices.newInvoice")}
            icon={<Plus className="h-4 w-4" />}
            onPrimaryClick={() => navigate("/sales/invoices/new")}
            menuAriaLabel={t("sales:invoices.newInvoiceMenuAria")}
            className="self-start sm:self-auto"
            items={[
              {
                id: "blank",
                label: t("sales:invoices.splitMenu.blank"),
                icon: <Plus className="h-4 w-4" />,
                onSelect: () => navigate("/sales/invoices/new")
              },
              {
                id: "from-quote",
                label: t("sales:invoices.splitMenu.fromQuote"),
                description: t("sales:invoices.splitMenu.fromQuoteHint"),
                icon: <FileText className="h-4 w-4" />,
                separatorBefore: true,
                onSelect: () => setPullQuoteOpen(true)
              },
              {
                id: "from-order",
                label: t("sales:invoices.splitMenu.fromOrder"),
                description: t("sales:invoices.splitMenu.fromOrderHint"),
                icon: <ClipboardList className="h-4 w-4" />,
                onSelect: () => setPullOrderOpen(true)
              },
              {
                id: "from-bls",
                label: t("sales:invoices.splitMenu.fromDeliveryNotes"),
                description: t("sales:invoices.splitMenu.fromDeliveryNotesHint"),
                icon: <Truck className="h-4 w-4" />,
                onSelect: () => setPullBlsOpen(true)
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
              {t("sales:invoices.kpis.inProgress")}
            </CardTitle>
            <FileSpreadsheet className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          </CardHeader>
          <CardContent>
            <p dir="ltr" className="text-2xl font-bold text-foreground tabular-nums">
              {kpis?.en_cours_count ?? 0}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("sales:invoices.statuses.EN_COURS")}
            </p>
          </CardContent>
        </Card>

        <Card
          className={cn(
            (kpis?.en_validation_count ?? 0) > 0 && "border-amber-500/50 bg-amber-500/5"
          )}
        >
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-amber-700 dark:text-amber-400">
              {t("sales:invoices.kpis.toValidate")}
            </CardTitle>
            <Clock className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <p dir="ltr" className="text-2xl font-bold text-foreground tabular-nums">
              {kpis?.en_validation_count ?? 0}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("sales:invoices.statuses.EN_VALIDATION")}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {t("sales:invoices.kpis.monthValidatedCa")}
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </CardHeader>
          <CardContent>
            <p dir="ltr" className="text-2xl font-bold text-foreground tabular-nums">
              {kpis?.ca_valide_mois_ttc ?? "0.000"} TND
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("sales:invoices.kpis.monthValidatedHint")}
            </p>
          </CardContent>
        </Card>

        <Card
          className={cn(
            kpis && Number(kpis.reliquat_impaye_echu_tnd) > 0 && "border-rose-500/50 bg-rose-500/5"
          )}
        >
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-rose-700 dark:text-rose-400">
              {t("sales:invoices.kpis.overdueUnpaid")}
            </CardTitle>
            <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
          </CardHeader>
          <CardContent>
            <p
              dir="ltr"
              className="text-2xl font-bold text-rose-700 dark:text-rose-400 tabular-nums"
            >
              {kpis?.reliquat_impaye_echu_tnd ?? "0.000"} TND
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("sales:invoices.kpis.overdueHint")}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Quick Filter Tabs + Search + Table */}
      <Card>
        <CardContent className="space-y-4 p-4">
          <div className="flex flex-wrap items-center gap-1.5 border-b border-border pb-3">
            {tabs.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setPage(1);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                    active
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <span>{t(`sales:invoices.tabs.${item.id}`)}</span>
                  {item.count !== undefined && (
                    <span
                      dir="ltr"
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                        active ? "bg-primary-foreground/20 text-primary-foreground" : "bg-background text-foreground"
                      )}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={t("sales:invoices.searchPlaceholder")}
                className="ps-9"
              />
            </div>

            <ClientCombobox
              value={clientId}
              allowClear
              className="w-full md:w-64"
              onChange={(nextId) => {
                setClientId(nextId);
                setPage(1);
              }}
            />

            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="date"
                dir="ltr"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                aria-label={t("sales:invoices.filters.dateFrom")}
                className="h-9 w-36 text-xs"
              />
              <span className="text-xs text-muted-foreground">—</span>
              <Input
                type="date"
                dir="ltr"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                aria-label={t("sales:invoices.filters.dateTo")}
                className="h-9 w-36 text-xs"
              />
            </div>
          </div>

          {/* 4 Required UI States */}
          {invoicesQuery.isLoading ? (
            <div className="space-y-2 py-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : invoicesQuery.isError ? (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
              <p className="text-sm text-destructive">
                {t(getApiErrorTranslationKey(invoicesQuery.error))}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void invoicesQuery.refetch()}
                className="gap-2"
              >
                <RefreshCw className="h-4 w-4" />
                <span>{t("common:actions.retry")}</span>
              </Button>
            </div>
          ) : (invoicesQuery.data?.data.length ?? 0) === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
              <FileCheck2 className="h-10 w-10 text-muted-foreground/50" />
              <p className="text-sm font-medium text-foreground">
                {t("sales:invoices.empty.title")}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("sales:invoices.empty.description")}
              </p>
            </div>
          ) : (
            <>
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
                      <TableRow key={row.id}>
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
                <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
                  <span dir="ltr" className="tabular-nums">
                    {t("common:pagination.pageOf", {
                      page: meta.page,
                      totalPages: meta.total_pages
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
                      {t("common:pagination.previous")}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page >= meta.total_pages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      {t("common:pagination.next")}
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <InvoicePdfPreviewSheet
        open={Boolean(pdfTarget)}
        onOpenChange={(open) => {
          if (!open) setPdfTarget(null);
        }}
        invoiceId={pdfTarget?.id ?? null}
        referenceFacture={pdfTarget?.reference_facture ?? ""}
      />

      <ValidateInvoiceConfirmDialog
        open={Boolean(validateTarget)}
        onOpenChange={(open) => {
          if (!open) setValidateTarget(null);
        }}
        referenceFacture={validateTarget?.reference_facture ?? ""}
        netAPayerTtc={validateTarget?.net_a_payer_ttc ?? "0.000"}
        schedulePreview={
          validateTarget?.echeancier.map((e) => ({
            numero_tranche: e.numero_tranche,
            pourcentage: e.pourcentage,
            date_echeance: e.date_echeance,
            montant_tnd: e.montant_tnd
          })) ?? []
        }
        isPending={validateMutation.isPending}
        onConfirm={handleConfirmValidate}
      />

      <PullQuoteToInvoiceDialog
        open={pullQuoteOpen}
        onOpenChange={setPullQuoteOpen}
      />

      <PullOrderToInvoiceDialog
        open={pullOrderOpen}
        onOpenChange={setPullOrderOpen}
      />

      <PullDeliveryNotesToInvoiceDialog
        open={pullBlsOpen}
        onOpenChange={setPullBlsOpen}
      />
    </div>
  );
}
