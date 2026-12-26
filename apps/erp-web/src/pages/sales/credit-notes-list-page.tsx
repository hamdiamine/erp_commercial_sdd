import * as React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef
} from "@tanstack/react-table";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  FileMinus2,
  FileText,
  Layers,
  Plus,
  RefreshCw,
  Search
} from "lucide-react";
import { toast } from "sonner";
import {
  Button,
  Card,
  CardContent,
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
import { Can } from "../../features/auth/can.js";
import {
  useCreditNotesListQuery,
  useValidateCreditNoteMutation
} from "../../features/sales/credit-notes-hooks.js";
import {
  CreditNotePdfPreviewSheet,
  ValidateCreditNoteConfirmDialog
} from "../../features/sales/components/credit-note-modals.js";
import {
  CreditNoteStatusBadge,
  CreditNoteTypeBadge
} from "../../features/sales/components/credit-note-status-badge.js";
import type { CreditNoteStatus, SalesCreditNoteDto } from "../../features/sales/types.js";
import { ApiError } from "../../lib/api-client.js";

type CreditNoteFilterTab = "ALL" | "EN_COURS" | "EN_VALIDATION" | "VALIDEE";

function subtractTnd(a: string, b: string): string {
  const toMilli = (v: string) => {
    const [i = "0", f = ""] = v.split(".");
    return BigInt(i) * 1000n + BigInt(f.padEnd(3, "0").slice(0, 3));
  };
  const diff = toMilli(a) - toMilli(b);
  const clamped = diff > 0n ? diff : 0n;
  const intPart = clamped / 1000n;
  const fracPart = (clamped % 1000n).toString().padStart(3, "0");
  return `${intPart.toString()}.${fracPart}`;
}

export function CreditNotesListPage() {
  const { t } = useTranslation(["sales", "common", "errors"]);
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = React.useState<CreditNoteFilterTab>("ALL");
  const [clientId, setClientId] = React.useState("");
  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [dateFrom, setDateFrom] = React.useState("");
  const [dateTo, setDateTo] = React.useState("");
  const [page, setPage] = React.useState(1);

  const [validateTarget, setValidateTarget] = React.useState<SalesCreditNoteDto | null>(null);
  const [pdfTarget, setPdfTarget] = React.useState<SalesCreditNoteDto | null>(null);

  React.useEffect(() => {
    const handle = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(handle);
  }, [searchInput]);

  const statusFilter: CreditNoteStatus | "" =
    activeTab === "ALL" ? "" : activeTab;

  const listQuery = useCreditNotesListQuery({
    page,
    limit: 20,
    ...(debouncedSearch ? { q: debouncedSearch } : {}),
    ...(clientId ? { clientId } : {}),
    ...(statusFilter ? { statut: statusFilter } : {}),
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {})
  });

  const validateMutation = useValidateCreditNoteMutation();

  const handleConfirmValidate = async () => {
    if (!validateTarget) return;
    try {
      const validated = await validateMutation.mutateAsync(validateTarget.id);
      toast.success(
        t("sales:creditNotes.toasts.validated", { reference: validated.reference_avoir })
      );
      setValidateTarget(null);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : t("errors:unexpected");
      toast.error(msg);
    }
  };

  const columns = React.useMemo<ColumnDef<SalesCreditNoteDto>[]>(
    () => [
      {
        id: "reference",
        header: () => t("sales:creditNotes.table.reference"),
        cell: ({ row }) => {
          const cnRow = row.original;
          return (
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => navigate(`/sales/credit-notes/${cnRow.id}`)}
                dir="ltr"
                className="font-mono text-sm font-semibold text-primary hover:underline tabular-nums"
              >
                {cnRow.reference_avoir}
              </button>
              <div className="text-xs text-muted-foreground">
                {t(`sales:creditNotes.nature.${cnRow.nature_avoir}`)}
              </div>
            </div>
          );
        }
      },
      {
        id: "type",
        header: () => t("sales:creditNotes.table.type"),
        cell: ({ row }) => <CreditNoteTypeBadge type={row.original.type_avoir} />
      },
      {
        id: "invoices",
        header: () => t("sales:creditNotes.table.originInvoices"),
        cell: ({ row }) => {
          const links = row.original.factures;
          if (links.length === 0) return <span className="text-xs text-muted-foreground">-</span>;
          return (
            <div className="flex flex-wrap gap-1">
              {links.map((link) => (
                <Link
                  key={link.id}
                  to={`/sales/invoices/${link.facture_id}`}
                  dir="ltr"
                  className="inline-flex items-center rounded border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-xs text-primary hover:bg-primary/10 tabular-nums"
                >
                  {link.reference_facture ?? link.facture_id.slice(0, 8)}
                </Link>
              ))}
            </div>
          );
        }
      },
      {
        id: "client",
        header: () => t("sales:creditNotes.table.client"),
        cell: ({ row }) => {
          const c = row.original.client;
          return (
            <div className="min-w-0">
              <div className="truncate font-medium text-foreground">{c.raison_sociale}</div>
              <div dir="ltr" className="text-xs text-muted-foreground tabular-nums">
                {c.code_client} • {c.matricule_fiscal}
              </div>
            </div>
          );
        }
      },
      {
        id: "date",
        header: () => t("sales:creditNotes.table.date"),
        cell: ({ row }) => (
          <span dir="ltr" className="text-xs text-foreground tabular-nums">
            {row.original.date_avoir}
          </span>
        )
      },
      {
        id: "total",
        header: () => (
          <div className="text-end">{t("sales:creditNotes.table.totalCredited")}</div>
        ),
        cell: ({ row }) => (
          <div className="text-end">
            <div dir="ltr" className="font-semibold text-foreground tabular-nums">
              {row.original.montant_ttc} TND
            </div>
            {row.original.rembourser_timbre && (
              <div className="text-[11px] text-muted-foreground">
                {t("sales:creditNotes.table.stampRefunded")}
              </div>
            )}
          </div>
        )
      },
      {
        id: "status",
        header: () => t("sales:creditNotes.table.status"),
        cell: ({ row }) => <CreditNoteStatusBadge status={row.original.statut} />
      },
      {
        id: "actions",
        header: () => <div className="text-end">{t("common:actions.actions")}</div>,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => navigate(`/sales/credit-notes/${item.id}`)}
                className="h-8 gap-1 px-2.5 text-xs"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>{t("sales:creditNotes.actions.openControl")}</span>
              </Button>

              {item.statut === "EN_VALIDATION" && (
                <Can anyOf={["credit_note:validate", "sales.credit_notes.validate"]}>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setValidateTarget(item)}
                    className="h-8 gap-1 bg-emerald-600 px-2.5 text-xs text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{t("sales:creditNotes.actions.validate")}</span>
                  </Button>
                </Can>
              )}

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setPdfTarget(item)}
                title={t("sales:creditNotes.actions.previewPdf")}
                className="h-8 px-2 text-xs"
              >
                <FileText className="h-4 w-4" />
              </Button>
            </div>
          );
        }
      }
    ],
    [navigate, t]
  );

  const table = useReactTable({
    data: listQuery.data?.data ?? [],
    columns,
    getCoreRowModel: getCoreRowModel()
  });

  const kpis = listQuery.data?.kpis;
  const meta = listQuery.data?.meta;

  const tabs: Array<{ id: CreditNoteFilterTab; count?: number }> = [
    { id: "ALL" },
    { id: "EN_COURS", ...(kpis ? { count: kpis.en_cours_count } : {}) },
    { id: "EN_VALIDATION", ...(kpis ? { count: kpis.en_validation_count } : {}) },
    { id: "VALIDEE" }
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-start">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("sales:creditNotes.list.title")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("sales:creditNotes.list.subtitle")}
          </p>
        </div>

        <Can anyOf={["credit_note:create", "sales.credit_notes.write"]}>
          <Button
            type="button"
            onClick={() => navigate("/sales/credit-notes/new")}
            className="gap-2"
          >
            <Plus className="h-4 w-4" />
            <span>{t("sales:creditNotes.actions.newCreditNote")}</span>
          </Button>
        </Can>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div className="space-y-1 text-start">
              <p className="text-xs font-medium text-muted-foreground">
                {t("sales:creditNotes.kpis.inProgress")}
              </p>
              {listQuery.isLoading ? (
                <Skeleton className="h-7 w-16" />
              ) : (
                <p dir="ltr" className="text-2xl font-bold tabular-nums text-foreground">
                  {kpis?.en_cours_count ?? 0}
                </p>
              )}
            </div>
            <div className="rounded-lg bg-sky-500/10 p-2.5 text-sky-600 dark:text-sky-400">
              <FileMinus2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div className="space-y-1 text-start">
              <p className="text-xs font-medium text-muted-foreground">
                {t("sales:creditNotes.kpis.pendingValidation")}
              </p>
              {listQuery.isLoading ? (
                <Skeleton className="h-7 w-16" />
              ) : (
                <p dir="ltr" className="text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                  {kpis?.en_validation_count ?? 0}
                </p>
              )}
            </div>
            <div className="rounded-lg bg-amber-500/10 p-2.5 text-amber-600 dark:text-amber-400">
              <Clock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div className="space-y-1 text-start">
              <p className="text-xs font-medium text-muted-foreground">
                {t("sales:creditNotes.kpis.monthValidatedTotal")}
              </p>
              {listQuery.isLoading ? (
                <Skeleton className="h-7 w-28" />
              ) : (
                <p dir="ltr" className="text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {kpis?.total_valides_mois_tnd ?? "0.000"} TND
                </p>
              )}
            </div>
            <div className="rounded-lg bg-emerald-500/10 p-2.5 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div className="space-y-1 text-start">
              <p className="text-xs font-medium text-muted-foreground">
                {t("sales:creditNotes.kpis.fullVsPartial")}
              </p>
              {listQuery.isLoading ? (
                <Skeleton className="h-7 w-24" />
              ) : (
                <p dir="ltr" className="text-xl font-bold tabular-nums text-foreground">
                  {kpis?.full_count ?? 0} / {kpis?.partial_count ?? 0}
                </p>
              )}
            </div>
            <div className="rounded-lg bg-primary/10 p-2.5 text-primary">
              <Layers className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter Tabs + Search + Period */}
      <Card>
        <CardContent className="space-y-4 p-4">
          <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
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
                  <span>{t(`sales:creditNotes.tabs.${tab.id}`)}</span>
                  {tab.count !== undefined && (
                    <span
                      dir="ltr"
                      className={cn(
                        "rounded px-1.5 py-0.2 text-[11px] tabular-nums",
                        active ? "bg-primary-foreground/20" : "bg-background/80"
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
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={t("sales:creditNotes.list.searchPlaceholder")}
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

            <div className="flex items-center gap-2">
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                aria-label={t("sales:creditNotes.list.dateFrom")}
                className="w-40"
              />
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                aria-label={t("sales:creditNotes.list.dateTo")}
                className="w-40"
              />
            </div>
          </div>

          {/* DataTable with 4 Mandatory UI States */}
          {listQuery.isLoading ? (
            <div className="space-y-2 py-4">
              {Array.from({ length: 5 }).map((_, idx) => (
                <Skeleton key={idx} className="h-12 w-full" />
              ))}
            </div>
          ) : listQuery.isError ? (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
              <AlertCircle className="h-8 w-8 text-destructive" />
              <p className="text-sm text-muted-foreground">
                {listQuery.error instanceof Error
                  ? listQuery.error.message
                  : t("common:states.error")}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void listQuery.refetch()}
                className="gap-1.5"
              >
                <RefreshCw className="h-4 w-4" />
                <span>{t("common:actions.retry")}</span>
              </Button>
            </div>
          ) : (listQuery.data?.data.length ?? 0) === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
              <FileMinus2 className="h-10 w-10 text-muted-foreground/50" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-foreground">
                  {t("sales:creditNotes.list.emptyTitle")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("sales:creditNotes.list.emptySubtitle")}
                </p>
              </div>
              <Can anyOf={["credit_note:create", "sales.credit_notes.write"]}>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => navigate("/sales/credit-notes/new")}
                  className="gap-1.5"
                >
                  <Plus className="h-4 w-4" />
                  <span>{t("sales:creditNotes.actions.newCreditNote")}</span>
                </Button>
              </Can>
            </div>
          ) : (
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
          )}

          {meta && meta.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
              <span>
                {t("common:pagination.pageOf", { page: meta.page, totalPages: meta.totalPages })}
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
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  {t("common:actions.next")}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modals */}
      <ValidateCreditNoteConfirmDialog
        open={Boolean(validateTarget)}
        onOpenChange={(open) => {
          if (!open) setValidateTarget(null);
        }}
        referenceAvoir={validateTarget?.reference_avoir ?? ""}
        montantTtc={validateTarget?.montant_ttc ?? "0.000"}
        clientName={validateTarget?.client.raison_sociale ?? ""}
        encoursAvant={validateTarget?.client.encours_consomme_tnd ?? "0.000"}
        encoursApres={
          validateTarget
            ? subtractTnd(validateTarget.client.encours_consomme_tnd, validateTarget.montant_ttc)
            : "0.000"
        }
        impacts={
          validateTarget
            ? validateTarget.factures.map((f) => ({
                reference_facture: f.reference_facture ?? f.facture_id,
                reliquat_avant: f.reliquat_tnd ?? "0.000",
                montant_impute: f.montant_impute_tnd,
                reliquat_apres: subtractTnd(f.reliquat_tnd ?? "0.000", f.montant_impute_tnd)
              }))
            : []
        }
        isPending={validateMutation.isPending}
        onConfirm={handleConfirmValidate}
      />

      <CreditNotePdfPreviewSheet
        open={Boolean(pdfTarget)}
        onOpenChange={(open) => {
          if (!open) setPdfTarget(null);
        }}
        creditNoteId={pdfTarget?.id ?? null}
        referenceAvoir={pdfTarget?.reference_avoir ?? ""}
      />
    </div>
  );
}
