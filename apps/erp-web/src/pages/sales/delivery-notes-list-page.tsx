import * as React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  Loader2,
  Plus,
  Receipt,
  Search,
  Truck,
  X
} from "lucide-react";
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
  TableRow
} from "@repo/ui";
import { Can } from "../../features/auth/can.js";
import { ClientCombobox } from "../../components/client-combobox.js";
import { SplitButton } from "../../components/ui/split-button.js";
import { usePermissions } from "../../features/auth/use-permissions.js";
import { PullOrdersToDeliveryNoteDialog } from "../../features/sales/components/sales-pull-modals.js";
import {
  useDeliveryNotesListQuery,
  useValidateDeliveryNoteMutation
} from "../../features/sales/delivery-notes-hooks.js";
import { useCreateInvoiceFromDeliveryNotesMutation } from "../../features/sales/invoices-hooks.js";
import { DeliveryNotePdfPreviewSheet } from "../../features/sales/components/delivery-note-modals.js";
import {
  DeliveryNoteStatusBadge,
  DeliveryNoteTypeBadge
} from "../../features/sales/components/delivery-note-status-badge.js";
import type {
  DeliveryNoteDto,
  DeliveryNoteStatus,
  DeliveryNoteType
} from "../../features/sales/types.js";
import { ApiError } from "../../lib/api-client.js";

type QuickTab = "ALL" | "BROUILLON" | "TO_INVOICE" | "FACTURE" | "ANNULE";

export function DeliveryNotesListPage() {
  const { t } = useTranslation(["sales", "common", "errors"]);
  const navigate = useNavigate();
  const { permissions } = usePermissions();

  const [tab, setTab] = React.useState<QuickTab>("ALL");
  const [typeFilter, setTypeFilter] = React.useState<DeliveryNoteType | "">("");
  const [clientId, setClientId] = React.useState("");
  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [page, setPage] = React.useState(1);

  const [selectedMap, setSelectedMap] = React.useState<Record<string, DeliveryNoteDto>>({});
  const [pullOrdersOpen, setPullOrdersOpen] = React.useState(false);
  const [pdfPreview, setPdfPreview] = React.useState<{
    open: boolean;
    id: string | null;
    numero: string;
    valued: boolean;
  }>({ open: false, id: null, numero: "", valued: false });

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const statusFilter: DeliveryNoteStatus | "" =
    tab === "BROUILLON"
      ? "BROUILLON"
      : tab === "FACTURE"
        ? "FACTURE"
        : tab === "ANNULE"
          ? "ANNULE"
          : "";

  const listQuery = useDeliveryNotesListQuery({
    page,
    limit: 20,
    ...(debouncedSearch ? { q: debouncedSearch } : {}),
    ...(clientId ? { clientId } : {}),
    ...(statusFilter ? { statut: statusFilter } : {}),
    ...(tab === "TO_INVOICE" ? { nonFacturesUniquement: true } : {}),
    ...(typeFilter ? { typeDocument: typeFilter } : {})
  });

  const validateMutation = useValidateDeliveryNoteMutation();
  const consolidateMutation = useCreateInvoiceFromDeliveryNotesMutation();

  const canValidate =
    permissions.includes("delivery_note:validate") ||
    permissions.includes("sales.delivery_notes.validate");
  const canCreateInvoice =
    permissions.includes("invoice:create") || permissions.includes("sales.invoices.write");

  const items = listQuery.data?.data ?? [];
  const kpis = listQuery.data?.kpis;
  const meta = listQuery.data?.meta;

  const selectedList = React.useMemo(() => Object.values(selectedMap), [selectedMap]);
  const selectedClientIds = React.useMemo(
    () => new Set(selectedList.map((b) => b.client_id)),
    [selectedList]
  );
  const hasMixedClients = selectedClientIds.size > 1;

  const isInvoiceable = (bl: DeliveryNoteDto) =>
    bl.statut === "VALIDE" || bl.statut === "FACTURE_PARTIELLEMENT";

  const toggleSelect = (bl: DeliveryNoteDto) => {
    if (!isInvoiceable(bl)) return;
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[bl.id]) {
        delete next[bl.id];
      } else {
        next[bl.id] = bl;
      }
      return next;
    });
  };

  const handleApiError = (error: unknown) => {
    if (error instanceof ApiError) {
      const translated = t(`errors:api.${error.code}`, { defaultValue: error.message });
      toast.error(translated);
    } else {
      toast.error(t("errors:api.UNKNOWN"));
    }
  };

  const handleValidate = async (bl: DeliveryNoteDto) => {
    try {
      const validated = await validateMutation.mutateAsync(bl.id);
      toast.success(
        t("sales:deliveryNotes.toasts.validated", { numero: validated.numero_bl })
      );
    } catch (error) {
      handleApiError(error);
    }
  };

  const handleInvoiceDeliveryNotes = async (ids: string[]) => {
    if (ids.length === 0) return;
    try {
      const created = await consolidateMutation.mutateAsync({ deliveryNoteIds: ids });
      toast.success(t("sales:deliveryNotes.toasts.invoiced"));
      setSelectedMap({});
      navigate(`/sales/invoices/${created.id}`);
    } catch (error) {
      handleApiError(error);
    }
  };

  return (
    <div className="space-y-6 pb-20">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {t("sales:deliveryNotes.title")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("sales:deliveryNotes.subtitle")}
          </p>
        </div>

        <Can anyOf={["delivery_note:create", "sales.delivery_notes.write"]}>
          <SplitButton
            label={t("sales:deliveryNotes.newButton")}
            icon={<Plus className="h-4 w-4" />}
            onPrimaryClick={() => navigate("/sales/delivery-notes/new")}
            menuAriaLabel={t("sales:deliveryNotes.newMenuAria")}
            className="self-start sm:self-auto"
            items={[
              {
                id: "blank",
                label: t("sales:deliveryNotes.splitMenu.blank"),
                icon: <Plus className="h-4 w-4" />,
                onSelect: () => navigate("/sales/delivery-notes/new")
              },
              {
                id: "from-orders",
                label: t("sales:deliveryNotes.splitMenu.fromOrders"),
                description: t("sales:deliveryNotes.splitMenu.fromOrdersHint"),
                icon: <ClipboardCheck className="h-4 w-4" />,
                separatorBefore: true,
                onSelect: () => setPullOrdersOpen(true)
              }
            ]}
          />
        </Can>
      </div>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">
              {t("sales:deliveryNotes.kpis.drafts")}
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums" dir="ltr">
              {kpis ? kpis.nb_brouillons : "—"}
            </p>
          </CardContent>
        </Card>

        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
              {t("sales:deliveryNotes.kpis.toInvoice")}
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-400" dir="ltr">
              {kpis ? kpis.nb_valides_a_facturer : "—"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">
              {t("sales:deliveryNotes.kpis.invoicedMonth")}
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400" dir="ltr">
              {kpis ? kpis.nb_factures_mois : "—"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">
              {t("sales:deliveryNotes.kpis.unbilledAmount")}
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums" dir="ltr">
              {kpis ? `${kpis.montant_ttc_non_facture_tnd} TND` : "—"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Quick Tabs + Type Filter + Search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-muted/40 p-1">
          {(
            [
              ["ALL", t("sales:deliveryNotes.tabs.all")],
              ["BROUILLON", t("sales:deliveryNotes.tabs.drafts")],
              ["TO_INVOICE", t("sales:deliveryNotes.tabs.toInvoice")],
              ["FACTURE", t("sales:deliveryNotes.tabs.invoiced")],
              ["ANNULE", t("sales:deliveryNotes.tabs.cancelled")]
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              type="button"
              size="sm"
              variant={tab === key ? "default" : "ghost"}
              onClick={() => {
                setTab(key);
                setPage(1);
              }}
            >
              {label}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5">
            <Button
              type="button"
              size="sm"
              variant={typeFilter === "" ? "secondary" : "ghost"}
              onClick={() => {
                setTypeFilter("");
                setPage(1);
              }}
            >
              {t("sales:deliveryNotes.filters.allTypes")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={typeFilter === "BON_LIVRAISON" ? "secondary" : "ghost"}
              onClick={() => {
                setTypeFilter("BON_LIVRAISON");
                setPage(1);
              }}
            >
              <Truck className="me-1.5 h-3.5 w-3.5" />
              {t("sales:deliveryNotes.filters.typeBl")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={typeFilter === "PV_RECEPTION" ? "secondary" : "ghost"}
              onClick={() => {
                setTypeFilter("PV_RECEPTION");
                setPage(1);
              }}
            >
              <ClipboardCheck className="me-1.5 h-3.5 w-3.5" />
              {t("sales:deliveryNotes.filters.typePv")}
            </Button>
          </div>

          <ClientCombobox
            value={clientId}
            allowClear
            className="w-full sm:w-64"
            triggerClassName="h-10"
            onChange={(nextId) => {
              setClientId(nextId);
              setPage(1);
            }}
          />

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t("sales:deliveryNotes.filters.searchPlaceholder")}
              className="ps-9"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {listQuery.isLoading ? (
            <div className="space-y-3 p-6">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : listQuery.isError ? (
            <div className="flex flex-col items-center justify-center gap-3 p-10 text-center">
              <p className="text-sm text-destructive">{t("common:states.error")}</p>
              <Button variant="outline" size="sm" onClick={() => void listQuery.refetch()}>
                {t("common:actions.retry")}
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 p-12 text-center">
              <Truck className="h-10 w-10 text-muted-foreground/50" />
              <p className="font-medium text-foreground">{t("sales:deliveryNotes.empty.title")}</p>
              <p className="text-sm text-muted-foreground">
                {t("sales:deliveryNotes.empty.description")}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10" />
                    <TableHead>{t("sales:deliveryNotes.columns.number")}</TableHead>
                    <TableHead>{t("sales:deliveryNotes.columns.type")}</TableHead>
                    <TableHead>{t("sales:deliveryNotes.columns.client")}</TableHead>
                    <TableHead>{t("sales:deliveryNotes.columns.order")}</TableHead>
                    <TableHead>{t("sales:deliveryNotes.columns.date")}</TableHead>
                    <TableHead>{t("sales:deliveryNotes.columns.status")}</TableHead>
                    <TableHead className="text-end">{t("sales:deliveryNotes.columns.totalTtc")}</TableHead>
                    <TableHead className="text-end">{t("sales:deliveryNotes.columns.actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((bl) => {
                    const selectable = isInvoiceable(bl) && canCreateInvoice;
                    const checked = Boolean(selectedMap[bl.id]);
                    return (
                      <TableRow key={bl.id} className={checked ? "bg-primary/5" : undefined}>
                        <TableCell>
                          <input
                            type="checkbox"
                            aria-label={bl.numero_bl}
                            disabled={!selectable}
                            checked={checked}
                            onChange={() => toggleSelect(bl)}
                            className="h-4 w-4 rounded border-border accent-primary disabled:opacity-30"
                          />
                        </TableCell>
                        <TableCell className="font-medium">
                          <Link
                            to={`/sales/delivery-notes/${bl.id}`}
                            className="text-primary hover:underline tabular-nums"
                            dir="ltr"
                          >
                            {bl.numero_bl}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <DeliveryNoteTypeBadge type={bl.type_document} />
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-foreground">
                            {bl.client?.raison_sociale ?? String(bl.client_snapshot.raison_sociale ?? "-")}
                          </div>
                          <div className="text-xs text-muted-foreground tabular-nums" dir="ltr">
                            {bl.client?.matricule_fiscal ?? String(bl.client_snapshot.matricule_fiscal ?? "")}
                          </div>
                        </TableCell>
                        <TableCell>
                          {bl.commande ? (
                            <Link
                              to={`/sales/orders/${bl.commande.id}`}
                              className="text-xs font-medium text-primary hover:underline tabular-nums"
                              dir="ltr"
                            >
                              {bl.commande.numero_commande}
                            </Link>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="tabular-nums" dir="ltr">
                          {bl.date_livraison}
                        </TableCell>
                        <TableCell>
                          <DeliveryNoteStatusBadge status={bl.statut} />
                        </TableCell>
                        <TableCell className="text-end font-medium tabular-nums" dir="ltr">
                          {bl.montant_ttc} TND
                        </TableCell>
                        <TableCell className="text-end">
                          <div className="flex flex-wrap items-center justify-end gap-1">
                            <Button asChild size="sm" variant="ghost">
                              <Link to={`/sales/delivery-notes/${bl.id}`}>
                                {t("sales:deliveryNotes.actions.open")}
                              </Link>
                            </Button>

                            {bl.statut === "BROUILLON" && canValidate && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={validateMutation.isPending}
                                onClick={() => void handleValidate(bl)}
                              >
                                <CheckCircle2 className="me-1 h-3.5 w-3.5 text-emerald-600" />
                                {t("sales:deliveryNotes.actions.validate")}
                              </Button>
                            )}

                            {isInvoiceable(bl) && canCreateInvoice && (
                              <Button
                                type="button"
                                size="sm"
                                variant="default"
                                disabled={consolidateMutation.isPending}
                                onClick={() => void handleInvoiceDeliveryNotes([bl.id])}
                              >
                                <Receipt className="me-1 h-3.5 w-3.5" />
                                {t("sales:deliveryNotes.actions.invoice")}
                              </Button>
                            )}

                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              title={t("sales:deliveryNotes.actions.pdfUnvalued")}
                              onClick={() =>
                                setPdfPreview({
                                  open: true,
                                  id: bl.id,
                                  numero: bl.numero_bl,
                                  valued: false
                                })
                              }
                            >
                              <FileText className="me-1 h-3.5 w-3.5" />
                              {t("sales:deliveryNotes.actions.pdfUnvalued")}
                            </Button>

                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              title={t("sales:deliveryNotes.actions.pdfValued")}
                              onClick={() =>
                                setPdfPreview({
                                  open: true,
                                  id: bl.id,
                                  numero: bl.numero_bl,
                                  valued: true
                                })
                              }
                            >
                              <FileSpreadsheet className="me-1 h-3.5 w-3.5" />
                              {t("sales:deliveryNotes.actions.pdfValued")}
                            </Button>
                          </div>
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

      {/* Pagination */}
      {meta && meta.totalPages > 1 && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span dir="ltr" className="tabular-nums">
            {meta.page} / {meta.totalPages} ({meta.total})
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              {t("common:actions.previous")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              {t("common:actions.next")}
            </Button>
          </div>
        </div>
      )}

      {/* Floating Multi-BL Consolidation Bar */}
      {selectedList.length > 0 && (
        <div className="fixed inset-x-0 bottom-4 z-40 mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-card px-4 py-3 shadow-xl">
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-foreground">
              {t("sales:deliveryNotes.consolidation.selectedCount", {
                count: selectedList.length
              })}
            </p>
            {hasMixedClients && (
              <p className="text-xs font-medium text-destructive">
                {t("sales:deliveryNotes.consolidation.mixedClientsWarning")}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setSelectedMap({})}
            >
              <X className="me-1 h-4 w-4" />
              {t("sales:deliveryNotes.consolidation.clearSelection")}
            </Button>

            <Button
              type="button"
              size="sm"
              disabled={hasMixedClients || consolidateMutation.isPending}
              onClick={() =>
                void handleInvoiceDeliveryNotes(selectedList.map((b) => b.id))
              }
            >
              {consolidateMutation.isPending ? (
                <Loader2 className="me-2 h-4 w-4 animate-spin" />
              ) : (
                <Receipt className="me-2 h-4 w-4" />
              )}
              {t("sales:deliveryNotes.actions.invoiceSelected", {
                count: selectedList.length
              })}
            </Button>
          </div>
        </div>
      )}

      <DeliveryNotePdfPreviewSheet
        open={pdfPreview.open}
        onOpenChange={(open) => setPdfPreview((prev) => ({ ...prev, open }))}
        deliveryNoteId={pdfPreview.id}
        numeroBl={pdfPreview.numero}
        initialValued={pdfPreview.valued}
      />

      <PullOrdersToDeliveryNoteDialog
        open={pullOrdersOpen}
        onOpenChange={setPullOrdersOpen}
      />
    </div>
  );
}
