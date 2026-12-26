import * as React from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  calculateDocumentTotals,
  type CustomerFiscalProfileInput,
  type FiscalDocumentResult,
  type FiscalLineInput
} from "@repo/fiscal-tn";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  FileText,
  Info,
  Loader2,
  Plus,
  Save,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Truck,
  Unlock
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
  Label,
  RequiredMark,
  Separator,
  Skeleton,
  Textarea,
  cn
} from "@repo/ui";
import { ErrorState } from "../../components/page-states.js";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import { WarehouseCombobox } from "../../components/warehouse-combobox.js";
import { LinkedDocumentsBar } from "../../components/document-links/linked-documents-bar.js";
import { Can } from "../../features/auth/can.js";
import { useWarehousesQuery } from "../../features/inventory/hooks.js";
import { useCatalogItemsListQuery } from "../../features/referentials/catalog-hooks.js";
import { useCustomersQuery } from "../../features/referentials/customers-hooks.js";
import { useGeneralParametersQuery } from "../../features/referentials/parameters-hooks.js";
import { usePaymentTermsQuery } from "../../features/referentials/payment-terms-hooks.js";
import { usePenaltyFormulasQuery } from "../../features/referentials/penalty-formulas-hooks.js";
import type { ArticleService, Customer } from "../../features/referentials/types.js";
import { useVatRatesQuery } from "../../features/referentials/vat-hooks.js";
import { CreateInvoiceFromOrderDialog } from "../../features/sales/components/invoice-modals.js";
import { useCreateInvoiceFromOrderMutation } from "../../features/sales/invoices-hooks.js";
import {
  OrderCancelDecideDialog,
  OrderCancelRequestDialog,
  OrderCloseDialog,
  OrderPdfPreviewSheet,
  OrderUnblockDialog
} from "../../features/sales/components/order-modals.js";
import { OrderStatusBadge } from "../../features/sales/components/order-status-badge.js";
import {
  ArticleCombobox,
  CustomerCombobox
} from "../../features/sales/components/quote-comboboxes.js";
import {
  useCreateOrderMutation,
  useOrderDetailQuery,
  useUpdateOrderMutation
} from "../../features/sales/orders-hooks.js";
import { resolveSalesPricingApi } from "../../features/sales/quotes-hooks.js";
import type {
  CreateInvoiceFromOrderPayload,
  OrderStatus,
  SalesQuoteLinePayload,
  TariffSource
} from "../../features/sales/types.js";
import { getApiErrorTranslationKey } from "../../lib/api-client.js";

interface EditableOrderLine {
  localId: string;
  article_id: string;
  code_article: string;
  designation_fr: string;
  designation_ar: string | null;
  designation_complementaire: string;
  unite_code: string;
  qte_commandee: string;
  qte_livree: string;
  qte_reliquat: string;
  prix_unitaire_ht: string;
  tarif_source: TariffSource;
  taux_remise_pct: string;
  remise_max_pct: string | null;
  soumis_fodec: boolean;
  tva_id: string;
  tva_code: string;
  taux_tva: string;
  resolving: boolean;
}

function createEmptyOrderLine(): EditableOrderLine {
  return {
    localId: crypto.randomUUID(),
    article_id: "",
    code_article: "",
    designation_fr: "",
    designation_ar: null,
    designation_complementaire: "",
    unite_code: "",
    qte_commandee: "1.000",
    qte_livree: "0.000",
    qte_reliquat: "1.000",
    prix_unitaire_ht: "0.000",
    tarif_source: "MANUEL",
    taux_remise_pct: "0.00",
    remise_max_pct: null,
    soumis_fodec: false,
    tva_id: "",
    tva_code: "TVA-19",
    taux_tva: "19.00",
    resolving: false
  };
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function millimesToTnd(millimes: number): string {
  const neg = millimes < 0;
  const abs = Math.abs(millimes);
  return `${neg ? "-" : ""}${String(Math.floor(abs / 1000))}.${String(abs % 1000).padStart(3, "0")}`;
}

function decimalToMillimes(raw: string): number {
  const cleaned = raw.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return 0;
  const [i = "0", f = ""] = cleaned.split(".");
  return Number.parseInt(`${i}${f.slice(0, 3).padEnd(3, "0")}`, 10) || 0;
}

function normalizeTndInput(raw: string): string {
  const cleaned = raw.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return "0.000";
  const [i = "0", f = ""] = cleaned.split(".");
  return `${i}.${f.slice(0, 3).padEnd(3, "0")}`;
}

function normalizeQtyInput(raw: string): string {
  const cleaned = raw.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,3})?$/.test(cleaned)) return "1.000";
  const [i = "1", f = ""] = cleaned.split(".");
  return `${i}.${f.slice(0, 3).padEnd(3, "0")}`;
}

function pctToBps(raw: string): number {
  const num = Number.parseFloat(raw.replace(",", "."));
  if (Number.isNaN(num) || num < 0) return 0;
  return Math.min(10_000, Math.round(num * 100));
}

function OrderStepper({ status }: { status: OrderStatus }) {
  const { t } = useTranslation("sales");
  const steps = [
    { key: "created", active: status === "BLOQUEE_ENCOURS", done: status !== "BLOQUEE_ENCOURS" },
    {
      key: "active",
      active: status === "EN_COURS" || status === "LIVREE_PARTIELLEMENT",
      done: status === "LIVREE" || status === "SOLDEE"
    },
    { key: "closed", active: status === "LIVREE" || status === "SOLDEE", done: status === "SOLDEE" }
  ];

  return (
    <div className="hidden items-center gap-2 lg:flex">
      {steps.map((step, idx) => (
        <React.Fragment key={step.key}>
          <div className="flex items-center gap-1.5 text-xs">
            <span
              className={cn(
                "flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold",
                step.done
                  ? "bg-emerald-600 text-white"
                  : step.active
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground"
              )}
            >
              {step.done ? <Check className="h-3 w-3" /> : idx + 1}
            </span>
            <span
              className={cn(
                step.active ? "font-semibold text-foreground" : "text-muted-foreground"
              )}
            >
              {t(`orders.stepper.${step.key}`)}
            </span>
          </div>
          {idx < steps.length - 1 && <div className="h-px w-5 bg-border" />}
        </React.Fragment>
      ))}
    </div>
  );
}

export function OrderWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const isNew = !id;
  const navigate = useNavigate();
  const { t, i18n } = useTranslation(["sales", "common", "errors"]);
  const isAr = i18n.language === "ar";

  const orderQuery = useOrderDetailQuery(id, !isNew);
  const customersQuery = useCustomersQuery({ limit: 100 });
  const articlesQuery = useCatalogItemsListQuery("ACTIF");
  const paymentTermsQuery = usePaymentTermsQuery({ statut: "ACTIF" });
  const penaltyFormulasQuery = usePenaltyFormulasQuery({ statut: "ACTIF" });
  const vatRatesQuery = useVatRatesQuery({ statut: "ACTIF" });
  const generalParamsQuery = useGeneralParametersQuery({});
  const warehousesQuery = useWarehousesQuery({ statut: "ACTIF" });

  const createMutation = useCreateOrderMutation();
  const updateMutation = useUpdateOrderMutation();

  const [searchParams] = useSearchParams();
  const prefillClientId = searchParams.get("clientId") ?? "";

  const [clientId, setClientId] = React.useState(isNew ? prefillClientId : "");
  const [depotId, setDepotId] = React.useState("");
  const [dateCommande, setDateCommande] = React.useState(todayIso());
  const [dateLivraison, setDateLivraison] = React.useState(todayIso());
  const [modalitePaiementId, setModalitePaiementId] = React.useState("");
  const [formulePenaliteId, setFormulePenaliteId] = React.useState("");
  const [referenceBcClient, setReferenceBcClient] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [lines, setLines] = React.useState<EditableOrderLine[]>([createEmptyOrderLine()]);
  const [initializedId, setInitializedId] = React.useState<string | null>(null);

  const [unblockOpen, setUnblockOpen] = React.useState(false);
  const [closeOpen, setCloseOpen] = React.useState(false);
  const [requestCancelOpen, setRequestCancelOpen] = React.useState(false);
  const [decideCancelOpen, setDecideCancelOpen] = React.useState(false);
  const [pdfOpen, setPdfOpen] = React.useState(false);
  const [invoiceModalOpen, setInvoiceModalOpen] = React.useState(false);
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
      setInvoiceModalOpen(false);
      navigate(`/sales/invoices/${created.id}`);
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  const articleTriggerRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});

  const customers = React.useMemo(() => customersQuery.data?.data ?? [], [customersQuery.data]);

  React.useEffect(() => {
    if (!isNew || !prefillClientId || modalitePaiementId) return;
    const found = customers.find((c) => c.id === prefillClientId);
    if (found?.modalite_paiement_id) {
      setModalitePaiementId(found.modalite_paiement_id);
    }
  }, [isNew, prefillClientId, customers, modalitePaiementId]);
  const articles = React.useMemo(() => articlesQuery.data ?? [], [articlesQuery.data]);
  const paymentTerms = paymentTermsQuery.data ?? [];
  const penaltyFormulas = penaltyFormulasQuery.data ?? [];
  const vatRates = vatRatesQuery.data ?? [];

  const order = orderQuery.data;
  const currentStatus: OrderStatus = order?.statut ?? "EN_COURS";
  const isEditable = isNew || currentStatus === "EN_COURS";

  const tenantFiscalConfig = React.useMemo(() => {
    const params = generalParamsQuery.data ?? [];
    let fodecRateBps = 100;
    let stampDutyMillimes = 1000;
    for (const p of params) {
      const val =
        p.valeur_numerique !== null
          ? Math.round(Number(p.valeur_numerique))
          : p.valeur_string !== null
            ? Number.parseInt(p.valeur_string, 10)
            : Number.NaN;
      if (Number.isSafeInteger(val) && val >= 0) {
        if (p.code === "FODEC_RATE_BPS" && val <= 10000) fodecRateBps = val;
        if (p.code === "STAMP_DUTY_MILLIMES") stampDutyMillimes = val;
      }
    }
    return {
      currency: "TND" as const,
      fodec_rate_bps: fodecRateBps,
      stamp_duty_millimes: stampDutyMillimes
    };
  }, [generalParamsQuery.data]);

  React.useEffect(() => {
    if (!isNew || depotId) return;
    const def = (warehousesQuery.data ?? []).find((w) => w.est_defaut) ?? warehousesQuery.data?.[0];
    if (def) setDepotId(def.id);
  }, [isNew, depotId, warehousesQuery.data]);

  React.useEffect(() => {
    if (!order || initializedId === order.id) return;
    setClientId(order.client_id);
    setDepotId(order.depot_id ?? "");
    setDateCommande(order.date_commande);
    setDateLivraison(order.date_livraison_prevue);
    setModalitePaiementId(order.modalite_paiement_id);
    setFormulePenaliteId(order.formule_penalite_id ?? "");
    setReferenceBcClient(order.reference_bc_client ?? "");
    setNotes(order.notes ?? "");
    setLines(
      order.lignes.length > 0
        ? order.lignes.map((l) => ({
            localId: l.id,
            article_id: l.article_id,
            code_article: l.code_article_snapshot,
            designation_fr: l.designation_snapshot_fr,
            designation_ar: l.designation_snapshot_ar,
            designation_complementaire: l.designation_complementaire ?? "",
            unite_code: l.unite_code_snapshot,
            qte_commandee: l.qte_commandee,
            qte_livree: l.qte_livree,
            qte_reliquat: l.qte_reliquat,
            prix_unitaire_ht: l.prix_unitaire_ht,
            tarif_source: l.tarif_source,
            taux_remise_pct: l.taux_remise_pct,
            remise_max_pct: null,
            soumis_fodec: l.soumis_fodec,
            tva_id: l.tva_id,
            tva_code: l.tva_code_snapshot,
            taux_tva: l.taux_tva_theorique,
            resolving: false
          }))
        : [createEmptyOrderLine()]
    );
    setInitializedId(order.id);
  }, [order, initializedId]);

  const selectedCustomer = React.useMemo(
    () => customers.find((c) => c.id === clientId) ?? null,
    [customers, clientId]
  );

  const isCustomerBlocked =
    selectedCustomer !== null &&
    (selectedCustomer.statut === "BLOQUE_RECOUVREMENT" ||
      selectedCustomer.statut === "CONTENTIEUX" ||
      selectedCustomer.statut === "INACTIF");

  const liveFiscal = React.useMemo<FiscalDocumentResult | null>(() => {
    const validLines: FiscalLineInput[] = [];
    for (const line of lines) {
      if (!line.article_id) continue;
      const qtyStr = line.qte_commandee.trim().replace(",", ".");
      if (!/^\d+(\.\d{1,3})?$/.test(qtyStr) || decimalToMillimes(qtyStr) <= 0) continue;
      validLines.push({
        line_id: line.localId,
        quantity: qtyStr,
        unit_price_ht_millimes: decimalToMillimes(line.prix_unitaire_ht),
        discount: { type: "PERCENT", value: pctToBps(line.taux_remise_pct) },
        fodec_applicable: line.soumis_fodec,
        vat_code: line.tva_code || "TVA-19",
        vat_rate_bps: pctToBps(line.taux_tva)
      });
    }
    if (validLines.length === 0) return null;

    const customerProfile: CustomerFiscalProfileInput = {
      fodec_exempt: selectedCustomer?.fodec_exempt ?? false,
      stamp_duty_exempt: selectedCustomer?.stamp_duty_exempt ?? false,
      vat_suspension:
        selectedCustomer?.exonere_tva &&
        selectedCustomer.vat_suspension_cert_number &&
        selectedCustomer.vat_suspension_valid_from &&
        selectedCustomer.vat_suspension_valid_until
          ? {
              certificate_number: selectedCustomer.vat_suspension_cert_number,
              ...(selectedCustomer.vat_suspension_po_ref
                ? { purchase_order_ref: selectedCustomer.vat_suspension_po_ref }
                : {}),
              valid_from: selectedCustomer.vat_suspension_valid_from,
              valid_until: selectedCustomer.vat_suspension_valid_until
            }
          : null
    };

    try {
      return calculateDocumentTotals({
        document_type: "QUOTE",
        document_date: dateCommande,
        tenant_config: tenantFiscalConfig,
        customer: customerProfile,
        lines: validLines
      });
    } catch {
      return null;
    }
  }, [dateCommande, lines, selectedCustomer, tenantFiscalConfig]);

  const creditExposure = React.useMemo(() => {
    if (!selectedCustomer) return null;
    const autorise = decimalToMillimes(selectedCustomer.encours_autorise_tnd);
    const consomme = decimalToMillimes(selectedCustomer.encours_consomme_tnd);
    const orderTtc = isNew ? (liveFiscal?.totals.total_ttc_millimes ?? 0) : 0;
    const projected = consomme + orderTtc;
    const ratioPct = autorise > 0 ? Math.round((projected / autorise) * 100) : projected > 0 ? 100 : 0;
    return {
      autoriseStr: millimesToTnd(autorise),
      consommeStr: millimesToTnd(consomme),
      projectedStr: millimesToTnd(projected),
      exceeded: projected > autorise,
      ratioPct
    };
  }, [isNew, liveFiscal, selectedCustomer]);

  const resolveLinePricing = React.useCallback(
    async (localId: string, targetClientId: string, articleId: string, quantite: string, docDate: string) => {
      if (!targetClientId || !articleId) return;
      const safeQty = normalizeQtyInput(quantite);
      if (decimalToMillimes(safeQty) <= 0) return;
      setLines((prev) => prev.map((l) => (l.localId === localId ? { ...l, resolving: true } : l)));
      try {
        const res = await resolveSalesPricingApi({
          client_id: targetClientId,
          article_id: articleId,
          date_document: docDate,
          quantite: safeQty
        });
        setLines((prev) =>
          prev.map((l) =>
            l.localId === localId
              ? {
                  ...l,
                  designation_fr: res.designation_fr,
                  designation_ar: res.designation_ar,
                  unite_code: res.unite_code,
                  prix_unitaire_ht: res.prix_unitaire_ht ?? l.prix_unitaire_ht,
                  tarif_source: res.tarif_source,
                  taux_remise_pct: res.taux_remise_pct,
                  remise_max_pct: res.remise_max_pct,
                  soumis_fodec: res.soumis_fodec,
                  tva_id: res.tva_id,
                  tva_code: res.tva_code,
                  taux_tva: res.taux_tva,
                  resolving: false
                }
              : l
          )
        );
      } catch {
        setLines((prev) => prev.map((l) => (l.localId === localId ? { ...l, resolving: false } : l)));
      }
    },
    []
  );

  const handleSelectCustomer = (customer: Customer) => {
    setClientId(customer.id);
    if (customer.modalite_paiement_id) {
      setModalitePaiementId(customer.modalite_paiement_id);
    }
    for (const line of lines) {
      if (line.article_id) {
        void resolveLinePricing(line.localId, customer.id, line.article_id, line.qte_commandee, dateCommande);
      }
    }
  };

  const handleSelectArticle = (localId: string, article: ArticleService) => {
    setLines((prev) =>
      prev.map((l) =>
        l.localId === localId
          ? {
              ...l,
              article_id: article.id,
              code_article: article.code,
              designation_fr: article.designation_fr,
              designation_ar: article.designation_ar,
              soumis_fodec: article.soumis_fodec
            }
          : l
      )
    );
    if (clientId) {
      const targetLine = lines.find((l) => l.localId === localId);
      void resolveLinePricing(localId, clientId, article.id, targetLine?.qte_commandee ?? "1.000", dateCommande);
    }
  };

  const handleAddLine = React.useCallback((focusNew = true) => {
    const newLine = createEmptyOrderLine();
    setLines((prev) => [...prev, newLine]);
    if (focusNew) {
      window.setTimeout(() => {
        articleTriggerRefs.current[newLine.localId]?.focus();
      }, 40);
    }
  }, []);

  const handleSave = React.useCallback(async () => {
    if (!clientId) {
      toast.error(t("sales:quotes.toasts.validationErrorClient"));
      return;
    }
    if (isCustomerBlocked) {
      toast.error(t("errors:api.ERR-CMD-001"));
      return;
    }
    if (!modalitePaiementId) {
      toast.error(t("sales:quotes.toasts.validationErrorPayment"));
      return;
    }

    const payloadLines: SalesQuoteLinePayload[] = lines
      .filter((l) => Boolean(l.article_id))
      .map((l) => ({
        article_id: l.article_id,
        designation_complementaire: l.designation_complementaire.trim() || null,
        quantite: normalizeQtyInput(l.qte_commandee),
        prix_unitaire_ht: normalizeTndInput(l.prix_unitaire_ht),
        discount_type: "PERCENT" as const,
        taux_remise_pct: Number.parseFloat(l.taux_remise_pct.replace(",", ".")) || 0,
        ...(l.tva_id ? { tva_id: l.tva_id } : {})
      }));

    if (payloadLines.length === 0) {
      toast.error(t("sales:quotes.toasts.validationErrorLines"));
      return;
    }

    try {
      if (isNew) {
        const created = await createMutation.mutateAsync({
          client_id: clientId,
          depot_id: depotId || null,
          reference_bc_client: referenceBcClient.trim() || null,
          date_commande: dateCommande,
          date_livraison_prevue: dateLivraison,
          modalite_paiement_id: modalitePaiementId,
          formule_penalite_id: formulePenaliteId || null,
          notes: notes.trim() || null,
          lignes: payloadLines
        });
        toast.success(
          created.statut === "BLOQUEE_ENCOURS"
            ? t("sales:orders.toasts.createdBlocked", { numero: created.numero_commande })
            : t("sales:orders.toasts.created", { numero: created.numero_commande })
        );
        navigate(`/sales/orders/${created.id}`, { replace: true });
        return;
      }

      if (!order) return;
      const updated = await updateMutation.mutateAsync({
        id: order.id,
        payload: {
          depot_id: depotId || null,
          reference_bc_client: referenceBcClient.trim() || null,
          date_livraison_prevue: dateLivraison,
          modalite_paiement_id: modalitePaiementId,
          formule_penalite_id: formulePenaliteId || null,
          notes: notes.trim() || null,
          lignes: payloadLines,
          version_lock: order.version_lock
        }
      });
      setInitializedId(null);
      toast.success(t("sales:orders.toasts.updated", { numero: updated.numero_commande }));
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  }, [
    clientId,
    createMutation,
    dateCommande,
    dateLivraison,
    depotId,
    formulePenaliteId,
    isCustomerBlocked,
    isNew,
    lines,
    modalitePaiementId,
    navigate,
    notes,
    order,
    referenceBcClient,
    t,
    updateMutation
  ]);

  if (!isNew && orderQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!isNew && orderQuery.isError) {
    return <ErrorState onRetry={() => void orderQuery.refetch()} />;
  }

  const isSaving = createMutation.isPending || updateMutation.isPending;
  const canClose =
    !isNew && (currentStatus === "EN_COURS" || currentStatus === "LIVREE_PARTIELLEMENT");
  const canRequestCancel =
    !isNew &&
    (currentStatus === "EN_COURS" ||
      currentStatus === "BLOQUEE_ENCOURS" ||
      currentStatus === "LIVREE_PARTIELLEMENT");

  return (
    <div className="space-y-5 pb-12">
      {/* Sticky Topbar */}
      <div className="sticky top-14 z-20 -mx-6 border-b border-border bg-card/95 px-6 py-3 backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => navigate("/sales/orders")}
              className="gap-1.5"
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
              <span className="hidden sm:inline">{t("sales:orders.backToList")}</span>
            </Button>

            <Separator orientation="vertical" className="h-5" />

            <div className="flex items-center gap-2">
              <h1 className="text-base font-semibold text-foreground">
                {isNew ? (
                  t("sales:orders.createTitle")
                ) : (
                  <span dir="ltr" className="font-mono tabular-nums">
                    {order?.numero_commande}
                  </span>
                )}
              </h1>
              {!isNew && order && <OrderStatusBadge status={order.statut} />}
              {!isNew && order?.devis && (
                <button
                  type="button"
                  onClick={() => navigate(`/sales/quotes/${order.devis!.id}`)}
                  className="inline-flex items-center rounded-md border border-primary/30 bg-primary/5 px-2 py-0.5 text-xs font-medium text-primary hover:bg-primary/15"
                >
                  <span dir="ltr" className="font-mono tabular-nums">
                    {t("sales:orders.header.sourceQuote", { numero: order.devis.numero_devis })}
                  </span>
                </button>
              )}
            </div>

            <OrderStepper status={currentStatus} />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isNew && order && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPdfOpen(true)}
                className="gap-1.5"
              >
                <FileText className="h-4 w-4" />
                <span>{t("sales:orders.actions.previewPdf")}</span>
              </Button>
            )}

            {isEditable && (
              <Can anyOf={["order:create", "sales.orders.write"]}>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleSave()}
                  disabled={isSaving || isCustomerBlocked}
                  className="gap-1.5"
                >
                  {isSaving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  <span>
                    {isSaving ? t("sales:orders.actions.saving") : t("sales:orders.actions.save")}
                  </span>
                </Button>
              </Can>
            )}

            {currentStatus === "BLOQUEE_ENCOURS" && order && (
              <Can anyOf={["order:unblock_credit", "sales.orders.unblock"]}>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => setUnblockOpen(true)}
                  className="gap-1.5"
                >
                  <Unlock className="h-4 w-4" />
                  <span>{t("sales:orders.actions.unblockFull")}</span>
                </Button>
              </Can>
            )}

            {order &&
              (order.statut === "EN_COURS" || order.statut === "LIVREE_PARTIELLEMENT") &&
              order.lignes.some(
                (l) =>
                  Number(l.qte_commandee) - Number(l.qte_livree) - Number(l.qte_soldee) > 0
              ) && (
                <Can anyOf={["delivery_note:create", "sales.delivery_notes.write"]}>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => navigate(`/sales/delivery-notes/new?orderId=${order.id}`)}
                    className="gap-1.5"
                  >
                    <Truck className="h-4 w-4" />
                    <span>{t("sales:deliveryNotes.deliverFromOrder")}</span>
                  </Button>
                </Can>
              )}

            {order &&
              (order.statut === "EN_COURS" ||
                order.statut === "LIVREE_PARTIELLEMENT" ||
                order.statut === "LIVREE") &&
              order.lignes.some(
                (l) =>
                  Number(l.qte_commandee) - Number(l.qte_facturee) - Number(l.qte_soldee) > 0
              ) && (
              <Can anyOf={["invoice:create", "sales.invoices.write"]}>
                <Button
                  type="button"
                  size="sm"
                  disabled={createInvoiceFromOrderMutation.isPending}
                  onClick={() => {
                    if (order.billing_summary?.has_uninvoiced_delivered_lines) {
                      setInvoiceModalOpen(true);
                    } else {
                      void handleConfirmCreateInvoice(order.id, {
                        mode: "ORDER_REMAINING",
                        date_facture: todayIso()
                      });
                    }
                  }}
                  className="gap-1.5"
                >
                  {createInvoiceFromOrderMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="h-4 w-4" />
                  )}
                  <span>{t("sales:orders.actions.invoice")}</span>
                </Button>
              </Can>
            )}

            {canClose && order && (
              <Can anyOf={["order:close_cancel", "sales.orders.close"]}>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCloseOpen(true)}
                  className="gap-1.5"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{t("sales:orders.actions.close")}</span>
                </Button>
              </Can>
            )}

            {canRequestCancel && order && (
              <Can
                anyOf={[
                  "order:close_cancel",
                  "sales.orders.cancel.request",
                  "order:create",
                  "sales.orders.write"
                ]}
              >
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setRequestCancelOpen(true)}
                  className="gap-1.5 text-destructive hover:text-destructive"
                >
                  <Ban className="h-4 w-4" />
                  <span>{t("sales:orders.actions.requestCancel")}</span>
                </Button>
              </Can>
            )}

            {currentStatus === "EN_ANNULATION" && order && (
              <Can anyOf={["order:close_cancel", "sales.orders.cancel.validate"]}>
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  onClick={() => setDecideCancelOpen(true)}
                  className="gap-1.5"
                >
                  <ShieldAlert className="h-4 w-4" />
                  <span>{t("sales:orders.actions.decideCancel")}</span>
                </Button>
              </Can>
            )}
          </div>
        </div>
      </div>

      {order && order.documentsLies ? (
        <LinkedDocumentsBar documentsLies={order.documentsLies} />
      ) : null}

      {/* Contextual Alert Banners */}
      <div className="space-y-2">
        {isCustomerBlocked && selectedCustomer && (
          <div className="flex items-start gap-2.5 rounded-md border border-destructive/50 bg-destructive/10 px-4 py-3 text-xs text-destructive">
            <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">
                {t("sales:orders.alerts.customerBlockedTitle", { status: selectedCustomer.statut })}
              </p>
              <p className="mt-0.5">{t("sales:orders.alerts.customerBlockedDescription")}</p>
            </div>
          </div>
        )}

        {order?.statut === "BLOQUEE_ENCOURS" && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-rose-500/50 bg-rose-500/10 px-4 py-3 text-xs text-rose-800 dark:text-rose-300">
            <div className="flex items-start gap-2.5">
              <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">{t("sales:orders.alerts.creditBlockedTitle")}</p>
                <p className="mt-0.5">
                  {t("sales:orders.alerts.creditBlockedDescription", {
                    excess: order.depassement_encours_tnd ?? "0.000"
                  })}
                </p>
              </div>
            </div>
            <Can anyOf={["order:unblock_credit", "sales.orders.unblock"]}>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setUnblockOpen(true)}
                className="gap-1.5"
              >
                <Unlock className="h-3.5 w-3.5" />
                <span>{t("sales:orders.actions.unblock")}</span>
              </Button>
            </Can>
          </div>
        )}

        {order?.debloquee_at && order.motif_deblocage && (
          <div className="flex items-start gap-2.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-300">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">{t("sales:orders.alerts.unblockedInfoTitle")}</p>
              <p className="mt-0.5">
                {t("sales:orders.alerts.unblockedInfoDescription", {
                  date: order.debloquee_at.slice(0, 16).replace("T", " "),
                  user: order.debloquee_par_user_id ?? "-",
                  reason: order.motif_deblocage
                })}
              </p>
            </div>
          </div>
        )}

        {order && order.commandes_doublons.length > 0 && (
          <div className="flex items-start gap-2.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="space-y-1">
              <p className="font-semibold">{t("sales:orders.alerts.duplicatesTitle")}</p>
              <ul className="list-disc space-y-0.5 ps-4">
                {order.commandes_doublons.map((dup, idx) => (
                  <li key={`${dup.commande_id}-${dup.article_id}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => navigate(`/sales/orders/${dup.commande_id}`)}
                      className="font-medium underline hover:opacity-80"
                    >
                      {t("sales:orders.alerts.duplicateItem", {
                        code: dup.code_article,
                        numero: dup.numero_commande,
                        qty: dup.qte_restante
                      })}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {order?.statut === "EN_ANNULATION" && (
          <div className="flex items-start gap-2.5 rounded-md border border-amber-500/50 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">{t("sales:orders.alerts.pendingCancelTitle")}</p>
              <p className="mt-0.5">
                {t("sales:orders.alerts.pendingCancelDescription", {
                  reason: order.motif_solde_annul
                    ? isAr && order.motif_solde_annul.libelle_ar
                      ? order.motif_solde_annul.libelle_ar
                      : order.motif_solde_annul.libelle_fr
                    : "-"
                })}
              </p>
            </div>
          </div>
        )}

        {!isEditable && order && order.statut !== "BLOQUEE_ENCOURS" && (
          <div className="flex items-center gap-2 rounded-md border border-border bg-muted/60 px-4 py-2.5 text-xs text-muted-foreground">
            <Info className="h-4 w-4 shrink-0 text-primary" />
            <span>
              {t("sales:orders.alerts.readOnlyBanner", {
                status: t(`sales:orders.statuses.${order.statut}`)
              })}
            </span>
          </div>
        )}
      </div>

      {isEditable && <RequiredFieldsLegend />}

      {/* Compact 2-Column Header */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">
              {t("sales:quotes.header.clientSection")}
              {isEditable && <RequiredMark />}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <CustomerCombobox
              customers={customers}
              value={clientId}
              onSelect={handleSelectCustomer}
              disabled={!isNew}
            />

            {selectedCustomer && creditExposure && (
              <div className="space-y-2.5 rounded-md border border-border bg-muted/30 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">
                    {t("sales:quotes.header.creditGaugeLabel")}
                  </span>
                  <span
                    dir="ltr"
                    className={cn(
                      "font-semibold tabular-nums",
                      creditExposure.exceeded
                        ? "text-rose-600 dark:text-rose-400"
                        : creditExposure.ratioPct >= 80
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-emerald-600 dark:text-emerald-400"
                    )}
                  >
                    {creditExposure.projectedStr} / {creditExposure.autoriseStr} TND (
                    {creditExposure.ratioPct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn(
                      "h-full transition-all",
                      creditExposure.exceeded
                        ? "bg-rose-500"
                        : creditExposure.ratioPct >= 80
                          ? "bg-amber-500"
                          : "bg-emerald-500"
                    )}
                    style={{ width: `${Math.min(100, creditExposure.ratioPct)}%` }}
                  />
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">
              {t("sales:quotes.header.metadataSection")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="order-date" required={isEditable} className="text-xs">
                  {t("sales:orders.header.dateCommande")}
                </Label>
                <Input
                  id="order-date"
                  type="date"
                  value={dateCommande}
                  disabled={!isNew}
                  aria-required="true"
                  onChange={(e) => setDateCommande(e.target.value)}
                  dir="ltr"
                  className="h-9 tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="order-delivery-date" required={isEditable} className="text-xs">
                  {t("sales:orders.header.deliveryDate")}
                </Label>
                <Input
                  id="order-delivery-date"
                  type="date"
                  value={dateLivraison}
                  min={dateCommande}
                  disabled={!isEditable}
                  aria-required="true"
                  onChange={(e) => setDateLivraison(e.target.value)}
                  dir="ltr"
                  className="h-9 tabular-nums"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="order-payment-term" required={isEditable} className="text-xs">
                  {t("sales:quotes.header.paymentTerm")}
                </Label>
                <select
                  id="order-payment-term"
                  value={modalitePaiementId}
                  disabled={!isEditable}
                  aria-required="true"
                  onChange={(e) => setModalitePaiementId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground disabled:opacity-60"
                >
                  <option value="">{t("sales:quotes.header.selectPaymentTerm")}</option>
                  {paymentTerms.map((pt) => (
                    <option key={pt.id} value={pt.id}>
                      {pt.code} — {isAr && pt.libelle_ar ? pt.libelle_ar : pt.libelle_fr}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="order-penalty-formula" className="text-xs">
                  {t("sales:orders.header.penaltyFormula")}
                </Label>
                <select
                  id="order-penalty-formula"
                  value={formulePenaliteId}
                  disabled={!isEditable}
                  onChange={(e) => setFormulePenaliteId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground disabled:opacity-60"
                >
                  <option value="">{t("sales:orders.header.noPenaltyFormula")}</option>
                  {penaltyFormulas.map((pf) => (
                    <option key={pf.id} value={pf.id}>
                      {pf.code} — {pf.intitule}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="order-bc-client" className="text-xs">
                  {t("sales:orders.header.bcClientLabel")}
                </Label>
                <Input
                  id="order-bc-client"
                  type="text"
                  dir="ltr"
                  value={referenceBcClient}
                  disabled={!isEditable}
                  onChange={(e) => setReferenceBcClient(e.target.value)}
                  placeholder={t("sales:orders.header.bcClientPlaceholder")}
                  maxLength={100}
                  className="h-9 font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="order-warehouse" className="text-xs">
                  {t("sales:stock.warehouseLabel")}
                </Label>
                <WarehouseCombobox
                  id="order-warehouse"
                  warehouses={warehousesQuery.data ?? []}
                  value={depotId}
                  disabled={!isEditable}
                  onChange={(nextId) => setDepotId(nextId)}
                />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Keyboard-First Lines Grid with Qty Ordered / Delivered / Remaining */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <div>
            <CardTitle className="text-sm font-semibold">{t("sales:quotes.lines.title")}</CardTitle>
            {isEditable && (
              <p className="mt-0.5 text-xs text-muted-foreground">
                {t("sales:quotes.lines.keyboardHint")}
              </p>
            )}
          </div>
          {isEditable && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleAddLine(true)}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" />
              <span>{t("sales:quotes.actions.addLine")}</span>
            </Button>
          )}
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-y border-border bg-muted/40 text-xs text-muted-foreground">
                  <th className="w-10 px-3 py-2 text-start">#</th>
                  <th className="min-w-[240px] px-3 py-2 text-start">
                    {t("sales:quotes.lines.article")}
                    {isEditable && <RequiredMark />}
                  </th>
                  <th className="w-24 px-2 py-2 text-end">
                    {t("sales:orders.lines.qtyOrdered")}
                    {isEditable && <RequiredMark />}
                  </th>
                  {!isNew && (
                    <>
                      <th className="w-20 px-2 py-2 text-end">
                        {t("sales:orders.lines.qtyDelivered")}
                      </th>
                      <th className="w-20 px-2 py-2 text-end">
                        {t("sales:orders.lines.qtyRemaining")}
                      </th>
                    </>
                  )}
                  <th className="w-32 px-2 py-2 text-end">{t("sales:quotes.lines.unitPriceHt")}</th>
                  <th className="w-20 px-2 py-2 text-end">{t("sales:quotes.lines.discountPct")}</th>
                  <th className="w-24 px-2 py-2 text-end">{t("sales:quotes.lines.vat")}</th>
                  <th className="w-28 px-3 py-2 text-end">{t("sales:quotes.lines.netHt")}</th>
                  {isEditable && <th className="w-20 px-2 py-2 text-end" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {lines.map((line, index) => {
                  const calcLine = liveFiscal?.lines.find((fl) => fl.line_id === line.localId);
                  return (
                    <tr key={line.localId} className="align-top hover:bg-muted/20">
                      <td className="px-3 py-2.5 text-xs text-muted-foreground tabular-nums">
                        {index + 1}
                      </td>
                      <td className="space-y-1.5 px-3 py-2">
                        <ArticleCombobox
                          articles={articles}
                          value={line.article_id}
                          disabled={!isEditable}
                          onSelect={(art) => handleSelectArticle(line.localId, art)}
                          triggerRef={(el) => {
                            articleTriggerRefs.current[line.localId] = el;
                          }}
                        />
                        {line.article_id && (
                          <Input
                            value={line.designation_complementaire}
                            disabled={!isEditable}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.localId === line.localId
                                    ? { ...l, designation_complementaire: e.target.value }
                                    : l
                                )
                              )
                            }
                            placeholder={t("sales:quotes.lines.complementaryNote")}
                            className="h-7 text-xs"
                          />
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <Input
                          value={line.qte_commandee}
                          disabled={!isEditable}
                          aria-required="true"
                          dir="ltr"
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((l) =>
                                l.localId === line.localId
                                  ? { ...l, qte_commandee: e.target.value }
                                  : l
                              )
                            )
                          }
                          onBlur={() => {
                            if (clientId && line.article_id) {
                              void resolveLinePricing(
                                line.localId,
                                clientId,
                                line.article_id,
                                line.qte_commandee,
                                dateCommande
                              );
                            }
                          }}
                          className="h-9 text-end font-mono text-xs tabular-nums"
                        />
                      </td>
                      {!isNew && (
                        <>
                          <td className="px-2 py-3 text-end font-mono text-xs text-muted-foreground tabular-nums">
                            <span dir="ltr">{line.qte_livree}</span>
                          </td>
                          <td className="px-2 py-3 text-end font-mono text-xs font-medium text-foreground tabular-nums">
                            <span dir="ltr">{line.qte_reliquat}</span>
                          </td>
                        </>
                      )}
                      <td className="space-y-1 px-2 py-2">
                        <Input
                          value={line.prix_unitaire_ht}
                          disabled={!isEditable}
                          dir="ltr"
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((l) =>
                                l.localId === line.localId
                                  ? { ...l, prix_unitaire_ht: e.target.value, tarif_source: "MANUEL" }
                                  : l
                              )
                            )
                          }
                          className="h-9 text-end font-mono text-xs tabular-nums"
                        />
                        {line.resolving ? (
                          <Loader2 className="ms-auto h-3 w-3 animate-spin text-muted-foreground" />
                        ) : line.article_id ? (
                          <div className="flex justify-end">
                            <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                              {t(`sales:quotes.lines.tariffSources.${line.tarif_source}`)}
                            </Badge>
                          </div>
                        ) : null}
                      </td>
                      <td className="px-2 py-2">
                        <Input
                          value={line.taux_remise_pct}
                          disabled={!isEditable}
                          dir="ltr"
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((l) =>
                                l.localId === line.localId
                                  ? { ...l, taux_remise_pct: e.target.value }
                                  : l
                              )
                            )
                          }
                          className="h-9 text-end font-mono text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <select
                          value={line.tva_id}
                          disabled={!isEditable}
                          onChange={(e) => {
                            const vat = vatRates.find((v) => v.id === e.target.value);
                            if (!vat) return;
                            setLines((prev) =>
                              prev.map((l) =>
                                l.localId === line.localId
                                  ? { ...l, tva_id: vat.id, tva_code: vat.code, taux_tva: vat.taux }
                                  : l
                              )
                            );
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && isEditable && index === lines.length - 1) {
                              e.preventDefault();
                              handleAddLine(true);
                            }
                          }}
                          dir="ltr"
                          className="h-9 w-full rounded-md border border-input bg-background px-1.5 text-end font-mono text-xs tabular-nums text-foreground"
                        >
                          {vatRates.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.taux}%
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-3 text-end">
                        <span dir="ltr" className="font-mono text-xs font-semibold tabular-nums">
                          {calcLine ? millimesToTnd(calcLine.net_ht_millimes) : "0.000"}
                        </span>
                      </td>
                      {isEditable && (
                        <td className="px-2 py-2 text-end">
                          <div className="flex items-center justify-end gap-0.5">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                setLines((prev) => [
                                  ...prev,
                                  { ...line, localId: crypto.randomUUID(), resolving: false }
                                ])
                              }
                              className="h-8 w-8"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                setLines((prev) =>
                                  prev.length <= 1
                                    ? [createEmptyOrderLine()]
                                    : prev.filter((l) => l.localId !== line.localId)
                                )
                              }
                              className="h-8 w-8 text-destructive hover:text-destructive"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Footer: Notes + Live @repo/fiscal-tn Summary */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">
              {t("sales:quotes.summary.notesTitle")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Textarea
              value={notes}
              disabled={!isEditable}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t("sales:quotes.summary.notesPlaceholder")}
              rows={5}
            />
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">
              {t("sales:quotes.summary.financialTitle")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{t("sales:quotes.summary.grossHt")}</span>
                <span dir="ltr" className="font-mono tabular-nums">
                  {millimesToTnd(liveFiscal?.totals.total_gross_ht_millimes ?? 0)} TND
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{t("sales:quotes.summary.totalDiscount")}</span>
                <span dir="ltr" className="font-mono tabular-nums">
                  -{millimesToTnd(liveFiscal?.totals.total_discount_millimes ?? 0)} TND
                </span>
              </div>
              <div className="flex items-center justify-between font-medium text-foreground">
                <span>{t("sales:quotes.summary.netHt")}</span>
                <span dir="ltr" className="font-mono tabular-nums">
                  {millimesToTnd(liveFiscal?.totals.total_net_ht_millimes ?? 0)} TND
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{t("sales:quotes.summary.fodec")}</span>
                <span dir="ltr" className="font-mono tabular-nums">
                  {millimesToTnd(liveFiscal?.totals.total_fodec_millimes ?? 0)} TND
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>TVA</span>
                <span dir="ltr" className="font-mono tabular-nums">
                  {millimesToTnd(liveFiscal?.totals.total_vat_millimes ?? 0)} TND
                </span>
              </div>
            </div>

            <Separator />

            <div className="flex items-center justify-between rounded-md bg-primary/10 px-3 py-2.5">
              <span className="text-sm font-semibold text-foreground">
                {t("sales:quotes.summary.netToPayTtc")}
              </span>
              <span dir="ltr" className="font-mono text-xl font-bold text-primary tabular-nums">
                {millimesToTnd(liveFiscal?.totals.total_ttc_millimes ?? 0)} TND
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Dedicated Workflow Modals */}
      {order && (
        <>
          <OrderUnblockDialog
            open={unblockOpen}
            onOpenChange={setUnblockOpen}
            order={order}
            onSuccess={() => setInitializedId(null)}
          />
          <OrderCloseDialog
            open={closeOpen}
            onOpenChange={setCloseOpen}
            order={order}
            onSuccess={() => setInitializedId(null)}
          />
          <OrderCancelRequestDialog
            open={requestCancelOpen}
            onOpenChange={setRequestCancelOpen}
            order={order}
            onSuccess={() => setInitializedId(null)}
          />
          <OrderCancelDecideDialog
            open={decideCancelOpen}
            onOpenChange={setDecideCancelOpen}
            order={order}
            onSuccess={() => setInitializedId(null)}
          />
          <OrderPdfPreviewSheet
            open={pdfOpen}
            onOpenChange={setPdfOpen}
            orderId={order.id}
            numeroCommande={order.numero_commande}
          />
          <CreateInvoiceFromOrderDialog
            open={invoiceModalOpen}
            onOpenChange={setInvoiceModalOpen}
            order={order}
            isPending={createInvoiceFromOrderMutation.isPending}
            onConfirm={handleConfirmCreateInvoice}
          />
        </>
      )}
    </div>
  );
}
