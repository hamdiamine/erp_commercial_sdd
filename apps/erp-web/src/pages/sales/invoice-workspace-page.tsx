import * as React from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  FileMinus2,
  FileText,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Wallet
} from "lucide-react";
import { toast } from "sonner";
import { amountToWordsTnd, calculateDocumentTotals, type FiscalLineInput } from "@repo/fiscal-tn";
import {
  Badge,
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
  Label,
  RequiredMark,
  Skeleton,
  Switch,
  cn
} from "@repo/ui";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import { WarehouseCombobox } from "../../components/warehouse-combobox.js";
import { LinkedDocumentsBar } from "../../components/document-links/linked-documents-bar.js";
import { InvoiceLinkedPaymentsSection } from "../../components/document-links/invoice-linked-payments-section.js";
import { Can } from "../../features/auth/can.js";
import {
  useStockLevelsQuery,
  useWarehousesQuery
} from "../../features/inventory/hooks.js";
import {
  formatSalesApiError,
  notifyStockWarnings
} from "../../features/sales/stock-error-helper.js";
import { useCatalogItemsListQuery } from "../../features/referentials/catalog-hooks.js";
import { useCustomersQuery } from "../../features/referentials/customers-hooks.js";
import { useGeneralParametersQuery } from "../../features/referentials/parameters-hooks.js";
import { usePaymentTermsQuery } from "../../features/referentials/payment-terms-hooks.js";
import { usePenaltyFormulasQuery } from "../../features/referentials/penalty-formulas-hooks.js";
import type { ArticleService, Customer, PaymentTerm } from "../../features/referentials/types.js";
import { useVatRatesQuery } from "../../features/referentials/vat-hooks.js";
import {
  CancelInvoiceValidationDialog,
  InvoicePdfPreviewSheet,
  ValidateInvoiceConfirmDialog,
  type PreviewScheduleRow
} from "../../features/sales/components/invoice-modals.js";
import {
  InvoiceStatusBadge,
  ScheduleStatusBadge,
  SettlementStatusBadge
} from "../../features/sales/components/invoice-status-badge.js";
import {
  ArticleCombobox,
  CustomerCombobox
} from "../../features/sales/components/quote-comboboxes.js";
import {
  useCancelInvoiceValidationMutation,
  useCreateInvoiceMutation,
  useDuplicateInvoiceMutation,
  useInvoiceDetailQuery,
  useSubmitInvoiceMutation,
  useUpdateInvoiceMutation,
  useValidateInvoiceMutation
} from "../../features/sales/invoices-hooks.js";
import { resolveSalesPricingApi } from "../../features/sales/quotes-hooks.js";
import type {
  InvoiceStatus,
  LineDiscountType,
  LinkedArticleResolution,
  TariffSource
} from "../../features/sales/types.js";
import { getApiErrorTranslationKey } from "../../lib/api-client.js";

interface EditableInvoiceLine {
  localId: string;
  commande_ligne_id: string | null;
  article_id: string;
  code_article: string;
  designation_fr: string;
  designation_ar: string | null;
  designation_complementaire: string;
  unite_code: string;
  quantite: string;
  prix_unitaire_ht: string;
  prix_verrouille: boolean;
  tarif_source: TariffSource;
  discount_type: LineDiscountType;
  taux_remise_pct: string;
  remise_max_pct: string | null;
  soumis_fodec: boolean;
  tva_id: string;
  tva_code: string;
  taux_tva: string;
  elements_lies: LinkedArticleResolution[];
  resolving: boolean;
}

function createEmptyInvoiceLine(): EditableInvoiceLine {
  return {
    localId: crypto.randomUUID(),
    commande_ligne_id: null,
    article_id: "",
    code_article: "",
    designation_fr: "",
    designation_ar: null,
    designation_complementaire: "",
    unite_code: "",
    quantite: "1.000",
    prix_unitaire_ht: "0.000",
    prix_verrouille: false,
    tarif_source: "MANUEL",
    discount_type: "PERCENT",
    taux_remise_pct: "0.00",
    remise_max_pct: null,
    soumis_fodec: false,
    tva_id: "",
    tva_code: "",
    taux_tva: "19.00",
    elements_lies: [],
    resolving: false
  };
}

function decimalToMillimes(raw: string): number {
  const clean = raw.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(clean)) return 0;
  const [i = "0", f = ""] = clean.split(".");
  return Number(i) * 1000 + Number(f.padEnd(3, "0").slice(0, 3));
}

function millimesToTnd(m: number): string {
  const safe = Math.max(0, Math.round(m));
  return `${Math.floor(safe / 1000)}.${String(safe % 1000).padStart(3, "0")}`;
}

function percentToBps(raw: string): number {
  const clean = raw.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(clean)) return 0;
  const [i = "0", f = ""] = clean.split(".");
  return Math.min(10000, Math.max(0, Number(i) * 100 + Number(f.padEnd(2, "0").slice(0, 2))));
}

function normalizeQtyInput(raw: string): string {
  const clean = raw.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(clean)) return "1.000";
  const [i = "0", f = ""] = clean.split(".");
  const norm = `${Number(i)}.${f.padEnd(3, "0").slice(0, 3)}`;
  return decimalToMillimes(norm) > 0 ? norm : "1.000";
}

function computeDueDateIso(baseIso: string, jours: number, finDeMois: boolean): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(baseIso)) return baseIso;
  const [yStr, mStr, dStr] = baseIso.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const shifted = new Date(Date.UTC(y, m - 1, d + jours));
  const finalDate = finDeMois
    ? new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, 0))
    : shifted;
  return `${String(finalDate.getUTCFullYear()).padStart(4, "0")}-${String(finalDate.getUTCMonth() + 1).padStart(2, "0")}-${String(finalDate.getUTCDate()).padStart(2, "0")}`;
}

function buildLiveSchedulePreview(
  dateFacture: string,
  paymentTerm: PaymentTerm | undefined,
  netAPayerMillimes: number
): PreviewScheduleRow[] {
  if (!paymentTerm || !/^\d{4}-\d{2}-\d{2}$/.test(dateFacture)) return [];
  const rawTranches =
    paymentTerm.tranches_json.length > 0
      ? paymentTerm.tranches_json
      : [{ pct: 100, jours: paymentTerm.nb_jours }];

  const rows: PreviewScheduleRow[] = [];
  let allocated = 0;

  for (let i = 0; i < rawTranches.length; i++) {
    const tr = rawTranches[i]!;
    const isLast = i === rawTranches.length - 1;
    let amountM: number;
    if (isLast) {
      amountM = Math.max(0, netAPayerMillimes - allocated);
    } else {
      const bp = Math.round(tr.pct * 100);
      amountM = Math.floor((netAPayerMillimes * bp * 2 + 10000) / 20000);
      allocated += amountM;
    }
    rows.push({
      numero_tranche: i + 1,
      pourcentage: tr.pct.toFixed(2),
      date_echeance: computeDueDateIso(dateFacture, tr.jours, paymentTerm.fin_de_mois),
      montant_tnd: millimesToTnd(amountM)
    });
  }

  return rows;
}

const STEPPER_STEPS: readonly InvoiceStatus[] = ["EN_COURS", "EN_VALIDATION", "VALIDEE"];

export function InvoiceWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const isNew = !id;
  const navigate = useNavigate();
  const { t, i18n } = useTranslation(["sales", "common", "errors"]);
  const activeLang: "fr" | "ar" = i18n.language === "ar" ? "ar" : "fr";

  const invoiceQuery = useInvoiceDetailQuery(id, !isNew);
  const customersQuery = useCustomersQuery({ limit: 100, statut: "ACTIF" });
  const articlesQuery = useCatalogItemsListQuery("ACTIF");
  const paymentTermsQuery = usePaymentTermsQuery({ statut: "ACTIF" });
  const penaltyFormulasQuery = usePenaltyFormulasQuery({ statut: "ACTIF" });
  const vatRatesQuery = useVatRatesQuery({ statut: "ACTIF" });
  const parametersQuery = useGeneralParametersQuery({});

  const createMutation = useCreateInvoiceMutation();
  const updateMutation = useUpdateInvoiceMutation();
  const submitMutation = useSubmitInvoiceMutation();
  const validateMutation = useValidateInvoiceMutation();
  const cancelValidationMutation = useCancelInvoiceValidationMutation();
  const duplicateMutation = useDuplicateInvoiceMutation();

  const [searchParams] = useSearchParams();
  const prefillClientId = searchParams.get("clientId") ?? "";

  const [clientId, setClientId] = React.useState(isNew ? prefillClientId : "");
  const [depotId, setDepotId] = React.useState("");
  const [dateFacture, setDateFacture] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [modalitePaiementId, setModalitePaiementId] = React.useState("");
  const [formulePenaliteId, setFormulePenaliteId] = React.useState<string>("");
  const [nbJoursRetard, setNbJoursRetard] = React.useState(0);
  const [penaliteAppliqueeInput, setPenaliteAppliqueeInput] = React.useState<string>("");
  const [penaliteMotifSurcharge, setPenaliteMotifSurcharge] = React.useState<string>("");
  const [notes, setNotes] = React.useState("");
  const [valantBl, setValantBl] = React.useState(false);
  const valantBlTouchedRef = React.useRef(false);
  const [lines, setLines] = React.useState<EditableInvoiceLine[]>(() => [createEmptyInvoiceLine()]);

  const [validateDialogOpen, setValidateDialogOpen] = React.useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = React.useState(false);
  const [pdfOpen, setPdfOpen] = React.useState(false);

  const articleTriggerRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});

  const invoice = invoiceQuery.data;
  const currentStatus: InvoiceStatus = invoice?.statut_facture ?? "EN_COURS";
  const isEditable = isNew || currentStatus === "EN_COURS";
  const hasLinkedDeliveryNotes = Boolean(invoice?.delivery_notes && invoice.delivery_notes.length > 0);
  const warehousesQuery = useWarehousesQuery({ statut: "ACTIF" });
  const stockLevelsQuery = useStockLevelsQuery(
    depotId && !hasLinkedDeliveryNotes ? { depot_id: depotId, limit: 200 } : { limit: 1 }
  );

  const availableByArticleId = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const row of stockLevelsQuery.data?.data ?? []) {
      map.set(row.article_id, row.qte_disponible);
    }
    return map;
  }, [stockLevelsQuery.data]);

  React.useEffect(() => {
    if (!isNew || depotId || hasLinkedDeliveryNotes) return;
    const def = (warehousesQuery.data ?? []).find((w) => w.est_defaut) ?? warehousesQuery.data?.[0];
    if (def) setDepotId(def.id);
  }, [isNew, depotId, hasLinkedDeliveryNotes, warehousesQuery.data]);

  const customers = React.useMemo(() => customersQuery.data?.data ?? [], [customersQuery.data]);

  React.useEffect(() => {
    if (!isNew || !prefillClientId || modalitePaiementId) return;
    const found = customers.find((c) => c.id === prefillClientId);
    if (found?.modalite_paiement_id) {
      setModalitePaiementId(found.modalite_paiement_id);
    }
  }, [isNew, prefillClientId, customers, modalitePaiementId]);
  const articles = React.useMemo(() => articlesQuery.data ?? [], [articlesQuery.data]);
  const paymentTerms = React.useMemo(
    () => paymentTermsQuery.data ?? [],
    [paymentTermsQuery.data]
  );
  const penaltyFormulas = React.useMemo(
    () => penaltyFormulasQuery.data ?? [],
    [penaltyFormulasQuery.data]
  );
  const vatRates = React.useMemo(() => vatRatesQuery.data ?? [], [vatRatesQuery.data]);

  const fiscalConfig = React.useMemo(() => {
    const params = parametersQuery.data ?? [];
    let fodecRateBps = 100;
    let stampDutyMillimes = 1000;
    for (const p of params) {
      if (p.code === "FODEC_RATE_BPS" && p.valeur_numerique !== null) {
        fodecRateBps = Math.round(Number(p.valeur_numerique));
      } else if (p.code === "TAUX_FODEC" && p.valeur_numerique !== null) {
        fodecRateBps = Math.round(Number(p.valeur_numerique) * 100);
      } else if (p.code === "STAMP_DUTY_MILLIMES" && p.valeur_numerique !== null) {
        stampDutyMillimes = Math.round(Number(p.valeur_numerique));
      } else if (p.code === "TIMBRE_FISCAL_TND" && p.valeur_numerique !== null) {
        stampDutyMillimes = decimalToMillimes(String(p.valeur_numerique));
      }
    }
    return { fodecRateBps, stampDutyMillimes };
  }, [parametersQuery.data]);

  React.useEffect(() => {
    if (!invoice) return;
    setClientId(invoice.client_id);
    setDepotId(invoice.depot_id ?? "");
    setDateFacture(invoice.date_facture);
    setModalitePaiementId(invoice.modalite_paiement_id);
    setFormulePenaliteId(invoice.formule_penalite_id ?? "");
    setNbJoursRetard(invoice.nb_jours_retard_penalite);
    setPenaliteAppliqueeInput(invoice.penalite_surchargee ? invoice.penalite_appliquee_tnd : "");
    setPenaliteMotifSurcharge(invoice.penalite_motif_surcharge ?? "");
    setNotes(invoice.notes ?? "");
    setValantBl(Boolean(invoice.valant_bl));
    valantBlTouchedRef.current = true;
    setLines(
      invoice.lignes.map((l) => ({
        localId: l.id,
        commande_ligne_id: l.commande_ligne_id,
        article_id: l.article_id,
        code_article: l.code_article_snapshot,
        designation_fr: l.designation_snapshot_fr,
        designation_ar: l.designation_snapshot_ar,
        designation_complementaire: l.designation_complementaire ?? "",
        unite_code: l.unite_code_snapshot,
        quantite: l.quantite,
        prix_unitaire_ht: l.prix_unitaire_ht,
        prix_verrouille: l.prix_verrouille,
        tarif_source: l.tarif_source,
        discount_type: l.discount_type,
        taux_remise_pct: l.taux_remise_pct,
        remise_max_pct: null,
        soumis_fodec: l.soumis_fodec,
        tva_id: l.tva_id,
        tva_code: l.tva_code_snapshot,
        taux_tva: l.taux_tva_theorique,
        elements_lies: [],
        resolving: false
      }))
    );
  }, [invoice]);

  const selectedCustomer = React.useMemo(
    () => customers.find((c) => c.id === clientId) ?? null,
    [customers, clientId]
  );

  const selectedPaymentTerm = React.useMemo(
    () => paymentTerms.find((pt) => pt.id === modalitePaiementId),
    [paymentTerms, modalitePaiementId]
  );

  const selectedFormula = React.useMemo(
    () => penaltyFormulas.find((f) => f.id === formulePenaliteId) ?? null,
    [penaltyFormulas, formulePenaliteId]
  );

  const isPenaltyOverrideMotifRequired =
    Boolean(selectedFormula?.modifiable_facture) &&
    penaliteAppliqueeInput.trim() !== "" &&
    decimalToMillimes(penaliteAppliqueeInput) !==
      decimalToMillimes(invoice?.penalite_calculee_tnd ?? "0.000");

  // Auto-detect valant_bl on blank invoice when a material article is added (unless user toggled it)
  React.useEffect(() => {
    if (!isNew || valantBlTouchedRef.current || hasLinkedDeliveryNotes) return;
    const goodsCodes = new Set(["BIEN", "MARCHANDISE", "PRODUIT_FINI", "MATERIEL"]);
    const hasGoods = lines.some((l) => {
      if (!l.article_id) return false;
      const art = articles.find((a) => a.id === l.article_id);
      if (!art) return false;
      const typeCode = art.type_article?.code?.toUpperCase() ?? "";
      return goodsCodes.has(typeCode);
    });
    setValantBl(hasGoods);
  }, [isNew, hasLinkedDeliveryNotes, lines, articles]);

  // Live @repo/fiscal-tn calculation
  const liveFiscal = React.useMemo(() => {
    const validLines = lines.filter(
      (l) => l.article_id && decimalToMillimes(l.quantite) > 0
    );
    if (validLines.length === 0) return null;
    try {
      const fiscalLines: FiscalLineInput[] = validLines.map((l) => ({
        line_id: l.localId,
        quantity: normalizeQtyInput(l.quantite),
        unit_price_ht_millimes: decimalToMillimes(l.prix_unitaire_ht),
        discount:
          l.discount_type === "PERCENT"
            ? { type: "PERCENT", value: percentToBps(l.taux_remise_pct) }
            : { type: "NONE", value: 0 },
        fodec_applicable: l.soumis_fodec,
        vat_code: l.tva_code || "TVA",
        vat_rate_bps: percentToBps(l.taux_tva)
      }));

      const customerSource = selectedCustomer ?? invoice?.client;
      const vatSuspension =
        customerSource?.exonere_tva &&
        customerSource.vat_suspension_cert_number &&
        customerSource.vat_suspension_valid_from &&
        customerSource.vat_suspension_valid_until
          ? {
              certificate_number: customerSource.vat_suspension_cert_number,
              ...(customerSource.vat_suspension_po_ref
                ? { purchase_order_ref: customerSource.vat_suspension_po_ref }
                : {}),
              valid_from: customerSource.vat_suspension_valid_from.slice(0, 10),
              valid_until: customerSource.vat_suspension_valid_until.slice(0, 10)
            }
          : null;

      return calculateDocumentTotals({
        document_type: "INVOICE",
        document_date: dateFacture,
        tenant_config: {
          currency: "TND",
          fodec_rate_bps: fiscalConfig.fodecRateBps,
          stamp_duty_millimes: fiscalConfig.stampDutyMillimes
        },
        customer: {
          fodec_exempt: customerSource?.fodec_exempt ?? false,
          stamp_duty_exempt: customerSource?.stamp_duty_exempt ?? false,
          vat_suspension: vatSuspension
        },
        lines: fiscalLines
      });
    } catch {
      return null;
    }
  }, [lines, selectedCustomer, invoice?.client, dateFacture, fiscalConfig]);

  const effectivePenaltyMillimes = React.useMemo(() => {
    if (penaliteAppliqueeInput.trim().length > 0) {
      return decimalToMillimes(penaliteAppliqueeInput);
    }
    return invoice ? decimalToMillimes(invoice.penalite_appliquee_tnd) : 0;
  }, [penaliteAppliqueeInput, invoice]);

  const netAPayerMillimes =
    (liveFiscal?.totals.total_ttc_millimes ?? 0) + effectivePenaltyMillimes;
  const netAPayerTtcStr =
    !isEditable && invoice ? invoice.net_a_payer_ttc : millimesToTnd(netAPayerMillimes);

  const amountInWords = React.useMemo(() => {
    if (!isEditable && invoice) {
      return activeLang === "ar"
        ? (invoice.montant_lettres_ar ?? amountToWordsTnd(decimalToMillimes(invoice.net_a_payer_ttc), "ar"))
        : (invoice.montant_lettres_fr ?? amountToWordsTnd(decimalToMillimes(invoice.net_a_payer_ttc), "fr"));
    }
    return amountToWordsTnd(netAPayerMillimes, activeLang);
  }, [isEditable, invoice, activeLang, netAPayerMillimes]);

  const liveSchedulePreview = React.useMemo(() => {
    if (!isEditable && invoice && invoice.echeancier.length > 0) {
      return invoice.echeancier.map((e) => ({
        numero_tranche: e.numero_tranche,
        pourcentage: e.pourcentage,
        date_echeance: e.date_echeance,
        montant_tnd: e.montant_tnd
      }));
    }
    return buildLiveSchedulePreview(dateFacture, selectedPaymentTerm, netAPayerMillimes);
  }, [isEditable, invoice, dateFacture, selectedPaymentTerm, netAPayerMillimes]);

  const computedDueDate =
    liveSchedulePreview.length > 0
      ? liveSchedulePreview[liveSchedulePreview.length - 1]!.date_echeance
      : (invoice?.date_echeance ?? dateFacture);

  const resolveLinePricing = React.useCallback(
    async (
      localId: string,
      targetClientId: string,
      articleId: string,
      quantite: string,
      docDate: string
    ) => {
      if (!targetClientId || !articleId) return;
      const safeQty = normalizeQtyInput(quantite);
      if (decimalToMillimes(safeQty) <= 0) return;

      setLines((prev) =>
        prev.map((l) => (l.localId === localId ? { ...l, resolving: true } : l))
      );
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
                  prix_verrouille: res.prix_verrouille_facture,
                  tarif_source: res.tarif_source,
                  taux_remise_pct: res.taux_remise_pct,
                  remise_max_pct: res.remise_max_pct,
                  soumis_fodec: res.soumis_fodec,
                  tva_id: res.tva_id,
                  tva_code: res.tva_code,
                  taux_tva: res.taux_tva,
                  elements_lies: res.elements_lies ?? [],
                  resolving: false
                }
              : l
          )
        );
      } catch {
        setLines((prev) =>
          prev.map((l) => (l.localId === localId ? { ...l, resolving: false } : l))
        );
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
        void resolveLinePricing(line.localId, customer.id, line.article_id, line.quantite, dateFacture);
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
              prix_verrouille: article.prix_verrouille_facture,
              soumis_fodec: article.soumis_fodec
            }
          : l
      )
    );
    if (clientId) {
      const targetLine = lines.find((l) => l.localId === localId);
      void resolveLinePricing(
        localId,
        clientId,
        article.id,
        targetLine?.quantite ?? "1.000",
        dateFacture
      );
    }
  };

  const handleInjectLinkedElement = (linked: LinkedArticleResolution) => {
    if (lines.some((l) => l.article_id === linked.article_id)) return;
    const newLine: EditableInvoiceLine = {
      ...createEmptyInvoiceLine(),
      article_id: linked.article_id,
      code_article: linked.code,
      designation_fr: linked.designation_fr,
      designation_ar: linked.designation_ar,
      prix_unitaire_ht: linked.prix_unitaire_ht ?? "0.000"
    };
    setLines((prev) => [...prev, newLine]);
    if (clientId) {
      void resolveLinePricing(newLine.localId, clientId, linked.article_id, "1.000", dateFacture);
    }
  };

  const handleAddLine = React.useCallback((focusNew = true) => {
    const newLine = createEmptyInvoiceLine();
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
    if (!modalitePaiementId) {
      toast.error(t("sales:quotes.toasts.validationErrorPayment"));
      return;
    }
    const validLines = lines.filter((l) => l.article_id && decimalToMillimes(l.quantite) > 0);
    if (validLines.length === 0) {
      toast.error(t("sales:quotes.toasts.validationErrorLines"));
      return;
    }

    const linesPayload = validLines.map((l) => ({
      ...(l.commande_ligne_id ? { commande_ligne_id: l.commande_ligne_id } : {}),
      article_id: l.article_id,
      designation_complementaire: l.designation_complementaire.trim() || null,
      quantite: normalizeQtyInput(l.quantite),
      prix_unitaire_ht: millimesToTnd(decimalToMillimes(l.prix_unitaire_ht)),
      discount_type: l.discount_type,
      taux_remise_pct: Number(l.taux_remise_pct || 0),
      ...(l.tva_id ? { tva_id: l.tva_id } : {})
    }));

    const hasOverride =
      Boolean(selectedFormula?.modifiable_facture) && penaliteAppliqueeInput.trim().length > 0;

    try {
      if (isNew) {
        const created = await createMutation.mutateAsync({
          client_id: clientId,
          depot_id: depotId || null,
          date_facture: dateFacture,
          modalite_paiement_id: modalitePaiementId,
          formule_penalite_id: formulePenaliteId || null,
          nb_jours_retard_penalite: nbJoursRetard,
          ...(hasOverride
            ? {
                penalite_appliquee_tnd: millimesToTnd(decimalToMillimes(penaliteAppliqueeInput)),
                penalite_motif_surcharge: penaliteMotifSurcharge.trim() || null
              }
            : {}),
          valant_bl: valantBl,
          notes: notes.trim() || null,
          lignes: linesPayload
        });
        toast.success(
          t("sales:invoices.toasts.created", { reference: created.reference_facture })
        );
        navigate(`/sales/invoices/${created.id}`, { replace: true });
      } else if (invoice) {
        const updated = await updateMutation.mutateAsync({
          id: invoice.id,
          payload: {
            depot_id: hasLinkedDeliveryNotes ? null : depotId || null,
            date_facture: dateFacture,
            modalite_paiement_id: modalitePaiementId,
            formule_penalite_id: formulePenaliteId || null,
            nb_jours_retard_penalite: nbJoursRetard,
            ...(hasOverride
              ? {
                  penalite_appliquee_tnd: millimesToTnd(decimalToMillimes(penaliteAppliqueeInput)),
                  penalite_motif_surcharge: penaliteMotifSurcharge.trim() || null
                }
              : {}),
            valant_bl: hasLinkedDeliveryNotes ? false : valantBl,
            notes: notes.trim() || null,
            lignes: linesPayload,
            version_lock: invoice.version_lock
          }
        });
        toast.success(
          t("sales:invoices.toasts.updated", { reference: updated.reference_facture })
        );
      }
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  }, [
    clientId,
    modalitePaiementId,
    lines,
    selectedFormula,
    penaliteAppliqueeInput,
    penaliteMotifSurcharge,
    isNew,
    dateFacture,
    depotId,
    formulePenaliteId,
    hasLinkedDeliveryNotes,
    nbJoursRetard,
    notes,
    invoice,
    createMutation,
    updateMutation,
    navigate,
    t
  ]);

  const handleSubmitForValidation = async () => {
    if (!invoice) return;
    try {
      await submitMutation.mutateAsync(invoice.id);
      toast.success(t("sales:invoices.toasts.submitted"));
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  const handleValidate = async () => {
    if (!invoice) return;
    try {
      const validated = await validateMutation.mutateAsync(invoice.id);
      toast.success(
        t("sales:invoices.toasts.validated", { reference: validated.reference_facture })
      );
      notifyStockWarnings(validated.warnings, t);
      setValidateDialogOpen(false);
    } catch (error) {
      toast.error(formatSalesApiError(error, t));
    }
  };

  const handleCancelValidation = async (motif: string) => {
    if (!invoice) return;
    try {
      await cancelValidationMutation.mutateAsync({
        id: invoice.id,
        motif_annulation_validation: motif
      });
      toast.success(t("sales:invoices.toasts.validationCancelled"));
      setCancelDialogOpen(false);
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  if (!isNew && invoiceQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!isNew && invoiceQuery.isError) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
        <p className="text-sm text-destructive">{t(getApiErrorTranslationKey(invoiceQuery.error))}</p>
        <Button type="button" variant="outline" onClick={() => navigate("/sales/invoices")}>
          {t("common:actions.back")}
        </Button>
      </div>
    );
  }

  const isSaving = createMutation.isPending || updateMutation.isPending;
  const activeStepIdx = STEPPER_STEPS.indexOf(currentStatus);

  return (
    <div className="space-y-6 pb-10">
      {/* Sticky Topbar */}
      <div className="sticky top-0 z-20 -mx-4 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => navigate("/sales/invoices")}
            className="gap-1.5"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
            <span>{t("common:actions.back")}</span>
          </Button>

          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 dir="ltr" className="font-mono text-lg font-bold text-foreground tabular-nums">
                {isNew ? t("sales:invoices.newInvoice") : invoice?.reference_facture}
              </h1>
              <InvoiceStatusBadge status={currentStatus} />
              {invoice?.statut_facture === "VALIDEE" && (
                <SettlementStatusBadge
                  status={invoice.statut_reglement}
                  overdue={invoice.est_echue}
                />
              )}
            </div>
            {invoice?.commande && (
              <div className="text-xs text-muted-foreground">
                {t("sales:invoices.table.fromOrder")}{" "}
                <Link
                  to={`/sales/orders/${invoice.commande.id}`}
                  dir="ltr"
                  className="font-mono font-medium text-primary hover:underline tabular-nums"
                >
                  {invoice.commande.numero_commande}
                </Link>
              </div>
            )}
            {invoice?.delivery_notes && invoice.delivery_notes.length > 0 && (
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <span>{t("sales:deliveryNotes.sourceDeliveryNotes")} :</span>
                {invoice.delivery_notes.map((bl) => (
                  <Link
                    key={bl.bon_livraison_id}
                    to={`/sales/delivery-notes/${bl.bon_livraison_id}`}
                    dir="ltr"
                    className="inline-flex items-center rounded-md border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] font-medium text-primary hover:underline tabular-nums"
                  >
                    {bl.numero_bl} ({bl.date_livraison})
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Horizontal Stepper */}
        <div className="hidden items-center gap-2 xl:flex">
          {STEPPER_STEPS.map((step, index) => {
            const done = activeStepIdx > index;
            const active = activeStepIdx === index;
            return (
              <React.Fragment key={step}>
                <div
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium",
                    active
                      ? "bg-primary text-primary-foreground"
                      : done
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-muted text-muted-foreground"
                  )}
                >
                  <span dir="ltr" className="tabular-nums">
                    {index + 1}.
                  </span>
                  <span>{t(`sales:invoices.statuses.${step}`)}</span>
                </div>
                {index < STEPPER_STEPS.length - 1 && (
                  <span className="text-muted-foreground/50">→</span>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Contextual Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {isEditable && (
            <Can anyOf={["invoice:create", "sales.invoices.write"]}>
              <Button
                type="button"
                size="sm"
                onClick={() => void handleSave()}
                disabled={isSaving}
                className="gap-1.5"
              >
                {isSaving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>{t("sales:invoices.actions.save")}</span>
              </Button>
            </Can>
          )}

          {!isNew && invoice?.statut_facture === "EN_COURS" && (
            <Can anyOf={["invoice:create", "sales.invoices.write"]}>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleSubmitForValidation()}
                disabled={submitMutation.isPending}
                className="gap-1.5"
              >
                <Send className="h-4 w-4" />
                <span>{t("sales:invoices.actions.submit")}</span>
              </Button>
            </Can>
          )}

          {!isNew &&
            (invoice?.statut_facture === "EN_COURS" ||
              invoice?.statut_facture === "EN_VALIDATION") && (
              <Can anyOf={["invoice:validate", "sales.invoices.validate"]}>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setValidateDialogOpen(true)}
                  className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{t("sales:invoices.actions.validateInvoice")}</span>
                </Button>
              </Can>
            )}

          {!isNew &&
            invoice?.statut_facture === "VALIDEE" &&
            invoice.statut_reglement === "NON_REGLEE" &&
            Number(invoice.montant_avoirs_tnd) === 0 &&
            Number(invoice.montant_regle_tnd) === 0 && (
              <Can
                anyOf={[
                  "invoice:cancel_validation",
                  "invoice:validate",
                  "sales.invoices.validate"
                ]}
              >
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCancelDialogOpen(true)}
                  className="gap-1.5 border-rose-500/40 text-rose-700 hover:bg-rose-500/10 dark:text-rose-400"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>{t("sales:invoices.actions.cancelValidation")}</span>
                </Button>
              </Can>
            )}

          {!isNew && invoice && invoice.statut_facture === "VALIDEE" && Number(invoice.reliquat_tnd) > 0 && (
            <Can permission="payment:create">
              <Button
                type="button"
                size="sm"
                onClick={() => navigate(`/treasury/payments/new?invoiceId=${invoice.id}`)}
                className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
              >
                <Wallet className="h-4 w-4" />
                <span>{t("payments:actions.collect")}</span>
              </Button>
            </Can>
          )}

          {!isNew && invoice && invoice.statut_facture === "VALIDEE" && Number(invoice.reliquat_tnd) > 0 && (
            <Can anyOf={["credit_note:create", "sales.credit_notes.write"]}>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                  >
                    <FileMinus2 className="h-4 w-4" />
                    <span>{t("sales:invoices.actions.createCreditNote")}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onSelect={() =>
                      navigate(`/sales/credit-notes/new?invoiceId=${invoice.id}&type=FULL`)
                    }
                  >
                    {t("sales:creditNotes.actions.createFullCreditNote")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() =>
                      navigate(`/sales/credit-notes/new?invoiceId=${invoice.id}&type=PARTIAL`)
                    }
                  >
                    {t("sales:creditNotes.actions.createPartialCreditNote")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </Can>
          )}

          {!isNew && invoice && (
            <Can anyOf={["invoice:create", "sales.invoices.write"]}>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={duplicateMutation.isPending}
                onClick={() => {
                  void duplicateMutation
                    .mutateAsync(invoice.id)
                    .then((created) => {
                      toast.success(t("sales:invoices.toasts.duplicated"));
                      navigate(`/sales/invoices/${created.id}`);
                    })
                    .catch((err: unknown) => {
                      toast.error(
                        err instanceof Error ? err.message : t("common:states.error")
                      );
                    });
                }}
                className="gap-1.5"
              >
                {duplicateMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                <span>{t("sales:invoices.actions.duplicate")}</span>
              </Button>
            </Can>
          )}

          {!isNew && invoice && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPdfOpen(true)}
              className="gap-1.5"
            >
              <FileText className="h-4 w-4" />
              <span>{t("sales:invoices.actions.previewPdf")}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Cancelled by Credit Note Banner */}
      {!isNew && invoice && invoice.documentsLies ? (
        <LinkedDocumentsBar documentsLies={invoice.documentsLies} />
      ) : null}
      {invoice?.statut_facture === "ANNULEE_PAR_AVOIR" && (
        <div className="flex flex-col gap-2 rounded-md border border-violet-500/40 bg-violet-500/10 px-4 py-3 text-xs text-violet-900 dark:text-violet-200 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <FileMinus2 className="mt-0.5 h-4 w-4 shrink-0 text-violet-600 dark:text-violet-300" />
            <div className="space-y-0.5">
              <p className="font-semibold">
                {t("sales:invoices.alerts.cancelledByCreditNoteTitle")}
              </p>
              <p className="text-violet-800/90 dark:text-violet-200/90">
                {t("sales:invoices.alerts.cancelledByCreditNoteDescription")}
              </p>
            </div>
          </div>
          {invoice.avoirs && invoice.avoirs.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 ps-6 sm:ps-0">
              <span className="font-medium text-violet-800 dark:text-violet-300">
                {t("sales:invoices.alerts.linkedCreditNotesLabel")}
              </span>
              {invoice.avoirs.map((link) => (
                <Link
                  key={link.id}
                  to={`/sales/credit-notes/${link.avoir_id}`}
                  dir="ltr"
                  className="inline-flex items-center gap-1 rounded-md border border-violet-500/40 bg-background/80 px-2 py-1 font-mono text-xs font-semibold text-violet-700 hover:bg-violet-500/15 dark:text-violet-300 tabular-nums"
                >
                  <span>{link.reference_avoir}</span>
                  <span className="text-[11px] font-normal text-muted-foreground">
                    (-{link.montant_impute_tnd} TND)
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VAT Suspension Expired Warning */}
      {liveFiscal?.vat_suspension.reason === "EXPIRED" && (
        <div className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{t("sales:invoices.alerts.vatSuspensionExpired")}</span>
        </div>
      )}

      {isEditable && <RequiredFieldsLegend />}

      {/* Compact 2-Column Header */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">
              {t("sales:invoices.header.clientSection")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label required={isEditable}>{t("sales:quotes.header.client")}</Label>
              <CustomerCombobox
                customers={customers}
                value={clientId}
                onSelect={handleSelectCustomer}
                disabled={!isEditable || Boolean(invoice?.commande_id)}
              />
            </div>

            {(selectedCustomer || invoice?.client) && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                {liveFiscal?.vat_suspension.applied ? (
                  <Badge
                    variant="outline"
                    className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  >
                    {t("sales:invoices.header.vatSuspended", {
                      cert: liveFiscal.vat_suspension.certificate_number ?? ""
                    })}
                  </Badge>
                ) : (
                  <Badge variant="outline">{t("sales:invoices.header.vatStandard")}</Badge>
                )}

                {(selectedCustomer?.fodec_exempt ?? invoice?.client?.fodec_exempt) && (
                  <Badge variant="secondary">{t("sales:invoices.header.fodecExempt")}</Badge>
                )}
                {(selectedCustomer?.stamp_duty_exempt ?? invoice?.client?.stamp_duty_exempt) && (
                  <Badge variant="secondary">{t("sales:invoices.header.stampExempt")}</Badge>
                )}
              </div>
            )}

            {/* Compact Badges: Devis d'origine, N° BC Client & N° BL */}
            {invoice &&
              (Boolean(invoice.devis) ||
                (invoice.references_bc_client && invoice.references_bc_client.length > 0) ||
                (invoice.delivery_notes && invoice.delivery_notes.length > 0)) && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2.5 text-xs">
                  {invoice.devis && (
                    <Link
                      to={`/sales/quotes/${invoice.devis.id}`}
                      dir="ltr"
                      className="inline-flex items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-indigo-700 hover:underline dark:text-indigo-300 tabular-nums"
                    >
                      <FileText className="h-3 w-3" />
                      <span>
                        {t("sales:invoices.header.originQuoteLabel")}: {invoice.devis.numero_devis}
                      </span>
                    </Link>
                  )}
                  {(invoice.references_bc_client ?? []).map((poRef) => (
                    <Badge
                      key={`po-${poRef}`}
                      variant="secondary"
                      dir="ltr"
                      className="font-mono text-[11px] tabular-nums"
                    >
                      {t("sales:orders.fields.referenceBcClient")}: {poRef}
                    </Badge>
                  ))}
                  {(invoice.delivery_notes ?? []).map((bl) => (
                    <Link
                      key={bl.bon_livraison_id}
                      to={`/sales/delivery-notes/${bl.bon_livraison_id}`}
                      dir="ltr"
                      className="inline-flex items-center rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-sky-700 hover:underline dark:text-sky-300 tabular-nums"
                    >
                      {bl.numero_bl}
                    </Link>
                  ))}
                </div>
              )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">
              {t("sales:invoices.header.termsAndPenalty")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="inv-date" required={isEditable} className="text-xs">
                  {t("sales:invoices.header.dateFacture")}
                </Label>
                <Input
                  id="inv-date"
                  type="date"
                  dir="ltr"
                  disabled={!isEditable}
                  aria-required="true"
                  value={dateFacture}
                  onChange={(e) => setDateFacture(e.target.value)}
                  className="h-9 text-xs tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="inv-payment-term" required={isEditable} className="text-xs">
                  {t("sales:quotes.header.paymentTerm")}
                </Label>
                <select
                  id="inv-payment-term"
                  disabled={!isEditable}
                  aria-required="true"
                  value={modalitePaiementId}
                  onChange={(e) => setModalitePaiementId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
                >
                  <option value="">{t("sales:quotes.header.selectPaymentTerm")}</option>
                  {paymentTerms.map((pt) => (
                    <option key={pt.id} value={pt.id}>
                      {pt.code} — {activeLang === "ar" && pt.libelle_ar ? pt.libelle_ar : pt.libelle_fr}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">{t("sales:invoices.header.dateEcheance")}</Label>
                <Input
                  type="text"
                  dir="ltr"
                  readOnly
                  value={computedDueDate}
                  className="h-9 bg-muted/50 text-xs tabular-nums"
                />
              </div>
            </div>

            {/* Warehouse selector for direct invoices (hidden / informative when invoice comes from BLs) */}
            {hasLinkedDeliveryNotes ? (
              <div className="rounded-md border border-border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
                {t("sales:stock.warehouseFromBlInfo")}
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="inv-warehouse" className="text-xs">
                  {t("sales:stock.warehouseLabel")}
                </Label>
                <WarehouseCombobox
                  id="inv-warehouse"
                  warehouses={warehousesQuery.data ?? []}
                  value={depotId}
                  disabled={!isEditable}
                  onChange={(nextId) => setDepotId(nextId)}
                />
              </div>
            )}

            {/* Facture valant Bon de Livraison (valant_bl) switch */}
            <div
              title={
                hasLinkedDeliveryNotes
                  ? t("sales:invoices.header.valantBlDisabledTooltip")
                  : undefined
              }
              className="flex items-start justify-between gap-3 rounded-md border border-border bg-muted/20 px-3 py-2.5"
            >
              <div className="space-y-0.5">
                <Label
                  htmlFor="inv-valant-bl"
                  className={cn(
                    "text-xs font-medium",
                    hasLinkedDeliveryNotes && "text-muted-foreground"
                  )}
                >
                  {t("sales:invoices.header.valantBlLabel")}
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  {hasLinkedDeliveryNotes
                    ? t("sales:invoices.header.valantBlDisabledTooltip")
                    : t("sales:invoices.header.valantBlHint")}
                </p>
              </div>
              <Switch
                id="inv-valant-bl"
                checked={hasLinkedDeliveryNotes ? false : valantBl}
                disabled={!isEditable || hasLinkedDeliveryNotes}
                onCheckedChange={(checked) => {
                  valantBlTouchedRef.current = true;
                  setValantBl(checked);
                }}
              />
            </div>

            {/* Penalty Block */}
            <div className="rounded-md border border-border bg-muted/20 p-3 space-y-2.5">
              <div className="grid gap-2.5 sm:grid-cols-3">
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="inv-penalty-formula" className="text-xs">
                    {t("sales:invoices.penalty.formula")}
                  </Label>
                  <select
                    id="inv-penalty-formula"
                    disabled={!isEditable}
                    value={formulePenaliteId}
                    onChange={(e) => setFormulePenaliteId(e.target.value)}
                    className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground"
                  >
                    <option value="">{t("sales:invoices.penalty.none")}</option>
                    {penaltyFormulas.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.code} — {f.intitule}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="inv-delay-days" className="text-xs">
                    {t("sales:invoices.penalty.delayDays")}
                  </Label>
                  <Input
                    id="inv-delay-days"
                    type="number"
                    min={0}
                    dir="ltr"
                    disabled={!isEditable || !formulePenaliteId}
                    value={nbJoursRetard}
                    onChange={(e) => setNbJoursRetard(Math.max(0, Number(e.target.value || 0)))}
                    className="h-8 text-xs tabular-nums"
                  />
                </div>
              </div>

              {formulePenaliteId && (
                <div className="grid gap-2.5 sm:grid-cols-3 items-end">
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">
                      {t("sales:invoices.penalty.calculated")}
                    </Label>
                    <div
                      dir="ltr"
                      className="flex h-8 items-center rounded-md border border-border bg-muted/50 px-2.5 text-xs font-medium tabular-nums"
                    >
                      {invoice?.penalite_calculee_tnd ?? "0.000"} TND
                    </div>
                  </div>

                  {selectedFormula?.modifiable_facture ? (
                    <>
                      <div className="space-y-1">
                        <Label htmlFor="inv-penalty-override" className="text-[11px]">
                          {t("sales:invoices.penalty.appliedOverride")}
                        </Label>
                        <Input
                          id="inv-penalty-override"
                          type="text"
                          dir="ltr"
                          disabled={!isEditable}
                          value={penaliteAppliqueeInput}
                          placeholder={invoice?.penalite_calculee_tnd ?? "0.000"}
                          onChange={(e) => setPenaliteAppliqueeInput(e.target.value)}
                          className="h-8 text-xs tabular-nums"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label
                          htmlFor="inv-penalty-motif"
                          required={isPenaltyOverrideMotifRequired}
                          className="text-[11px]"
                        >
                          {t("sales:invoices.penalty.overrideReason")}
                        </Label>
                        <Input
                          id="inv-penalty-motif"
                          type="text"
                          disabled={!isEditable}
                          aria-required={isPenaltyOverrideMotifRequired}
                          value={penaliteMotifSurcharge}
                          onChange={(e) => setPenaliteMotifSurcharge(e.target.value)}
                          placeholder={t("sales:invoices.penalty.overrideReasonPlaceholder")}
                          className="h-8 text-xs"
                        />
                      </div>
                    </>
                  ) : (
                    <div className="sm:col-span-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <Lock className="h-3.5 w-3.5 shrink-0" />
                      <span>{t("sales:invoices.penalty.lockedByFormula")}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Keyboard-First Lines Grid */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between py-3">
          <CardTitle className="text-sm font-semibold">
            {t("sales:quotes.lines.title")}
          </CardTitle>
          {isEditable && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleAddLine(true)}
              className="h-8 gap-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t("sales:quotes.lines.addLine")}</span>
            </Button>
          )}
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-y border-border bg-muted/40">
                <tr>
                  <th className="px-3 py-2 text-start font-medium min-w-[230px]">
                    {t("sales:quotes.lines.article")}
                    {isEditable && <RequiredMark />}
                  </th>
                  <th className="px-2 py-2 text-end font-medium w-24">
                    {t("sales:quotes.lines.quantity")}
                    {isEditable && <RequiredMark />}
                  </th>
                  <th className="px-2 py-2 text-end font-medium w-32">
                    {t("sales:quotes.lines.unitPriceHt")}
                  </th>
                  <th className="px-2 py-2 text-end font-medium w-20">
                    {t("sales:quotes.lines.discountPct")}
                  </th>
                  <th className="px-2 py-2 text-start font-medium w-28">
                    {t("sales:quotes.lines.vat")}
                  </th>
                  <th className="px-3 py-2 text-end font-medium w-32">
                    {t("sales:quotes.lines.netHt")}
                  </th>
                  {isEditable && <th className="px-2 py-2 w-20" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {lines.map((line, idx) => {
                  const fiscalLine = liveFiscal?.lines.find((fl) => fl.line_id === line.localId);
                  const isPriceLocked = line.prix_verrouille;
                  return (
                    <React.Fragment key={line.localId}>
                      <tr className="align-top hover:bg-muted/20">
                        <td className="px-3 py-2 space-y-1.5">
                          <ArticleCombobox
                            articles={articles}
                            value={line.article_id}
                            onSelect={(art) => handleSelectArticle(line.localId, art)}
                            disabled={!isEditable}
                            triggerRef={(el) => {
                              articleTriggerRefs.current[line.localId] = el;
                            }}
                          />
                          {line.article_id && (
                            <Input
                              type="text"
                              disabled={!isEditable}
                              value={line.designation_complementaire}
                              onChange={(e) =>
                                setLines((prev) =>
                                  prev.map((l) =>
                                    l.localId === line.localId
                                      ? { ...l, designation_complementaire: e.target.value }
                                      : l
                                  )
                                )
                              }
                              placeholder={t("sales:quotes.lines.complementPlaceholder")}
                              className="h-7 text-[11px]"
                            />
                          )}
                          {line.elements_lies.length > 0 && isEditable && (
                            <div className="flex flex-wrap items-center gap-1 pt-0.5">
                              {line.elements_lies.map((linked) => (
                                <button
                                  key={linked.article_id}
                                  type="button"
                                  onClick={() => handleInjectLinkedElement(linked)}
                                  className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/5 px-2 py-0.5 text-[10px] font-medium text-primary hover:bg-primary/15"
                                >
                                  <Sparkles className="h-3 w-3" />
                                  <span>+ {linked.designation_fr}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </td>

                        <td className="px-2 py-2">
                          <Input
                            type="text"
                            dir="ltr"
                            disabled={!isEditable}
                            aria-required="true"
                            value={line.quantite}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.localId === line.localId ? { ...l, quantite: e.target.value } : l
                                )
                              )
                            }
                            onBlur={() => {
                              if (clientId && line.article_id && !line.commande_ligne_id) {
                                void resolveLinePricing(
                                  line.localId,
                                  clientId,
                                  line.article_id,
                                  line.quantite,
                                  dateFacture
                                );
                              }
                            }}
                            className="h-9 text-end text-xs tabular-nums"
                          />
                          {isEditable &&
                            !hasLinkedDeliveryNotes &&
                            depotId &&
                            line.article_id &&
                            (articles.find((a) => a.id === line.article_id)?.mode_gestion_stock ??
                              "NON_STOCKE") !== "NON_STOCKE" && (() => {
                              const availStr = availableByArticleId.get(line.article_id) ?? "0.000";
                              const isInsufficient =
                                decimalToMillimes(line.quantite) > decimalToMillimes(availStr);
                              return (
                                <div className="mt-1 flex justify-end">
                                  {isInsufficient ? (
                                    <Badge
                                      variant="warning"
                                      className="px-1.5 py-0 text-[10px] tabular-nums"
                                    >
                                      {t("sales:stock.insufficientBadge", { qty: availStr })}
                                    </Badge>
                                  ) : (
                                    <span
                                      dir="ltr"
                                      className="text-[11px] text-muted-foreground tabular-nums"
                                    >
                                      {t("sales:stock.availableShort", { qty: availStr })}
                                    </span>
                                  )}
                                </div>
                              );
                            })()}
                        </td>

                        <td className="px-2 py-2">
                          <div className="relative">
                            {isPriceLocked && (
                              <Lock
                                aria-label={t("sales:invoices.lines.priceLocked")}
                                className="pointer-events-none absolute start-2 top-2.5 h-3.5 w-3.5 text-amber-600 dark:text-amber-400"
                              />
                            )}
                            <Input
                              type="text"
                              dir="ltr"
                              readOnly={!isEditable || isPriceLocked}
                              disabled={!isEditable}
                              value={line.prix_unitaire_ht}
                              title={
                                isPriceLocked
                                  ? t("sales:invoices.lines.priceLockedTooltip")
                                  : line.tarif_source
                              }
                              onChange={(e) => {
                                if (isPriceLocked) return;
                                setLines((prev) =>
                                  prev.map((l) =>
                                    l.localId === line.localId
                                      ? { ...l, prix_unitaire_ht: e.target.value }
                                      : l
                                  )
                                );
                              }}
                              className={cn(
                                "h-9 text-end text-xs tabular-nums",
                                isPriceLocked && "bg-muted/60 ps-7 text-muted-foreground cursor-not-allowed"
                              )}
                            />
                          </div>
                        </td>

                        <td className="px-2 py-2">
                          <Input
                            type="text"
                            dir="ltr"
                            disabled={!isEditable}
                            value={line.taux_remise_pct}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.localId === line.localId
                                    ? { ...l, taux_remise_pct: e.target.value }
                                    : l
                                )
                              )
                            }
                            className="h-9 text-end text-xs tabular-nums"
                          />
                        </td>

                        <td className="px-2 py-2">
                          <select
                            disabled={!isEditable}
                            value={line.tva_id}
                            onChange={(e) => {
                              const rate = vatRates.find((v) => v.id === e.target.value);
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.localId === line.localId
                                    ? {
                                        ...l,
                                        tva_id: e.target.value,
                                        tva_code: rate?.code ?? l.tva_code,
                                        taux_tva: rate?.taux ?? l.taux_tva
                                      }
                                    : l
                                )
                              );
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && idx === lines.length - 1 && isEditable) {
                                e.preventDefault();
                                handleAddLine(true);
                              }
                            }}
                            className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground"
                          >
                            {vatRates.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.taux}%
                              </option>
                            ))}
                          </select>
                        </td>

                        <td dir="ltr" className="px-3 py-3 text-end font-semibold tabular-nums">
                          {fiscalLine ? millimesToTnd(fiscalLine.net_ht_millimes) : "0.000"}
                        </td>

                        {isEditable && (
                          <td className="px-2 py-2">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                title={t("sales:quotes.lines.duplicate")}
                                onClick={() =>
                                  setLines((prev) => [
                                    ...prev,
                                    { ...line, localId: crypto.randomUUID(), commande_ligne_id: null }
                                  ])
                                }
                                className="h-8 w-8 p-0"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                title={t("sales:quotes.lines.remove")}
                                disabled={lines.length <= 1}
                                onClick={() =>
                                  setLines((prev) => prev.filter((l) => l.localId !== line.localId))
                                }
                                className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </td>
                        )}
                      </tr>
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* 2-Column Document Footer: Left = Schedule + Amount in Words + Notes, Right = Live Fiscal Summary */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          {/* Payment Schedule Card */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">
                {t("sales:invoices.schedule.title")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {liveSchedulePreview.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  {t("sales:invoices.schedule.empty")}
                </p>
              ) : (
                <div className="overflow-hidden rounded-md border border-border">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/40">
                      <tr>
                        <th className="px-3 py-1.5 text-start font-medium">
                          {t("sales:invoices.schedule.tranche")}
                        </th>
                        <th className="px-3 py-1.5 text-start font-medium">
                          {t("sales:invoices.schedule.dueDate")}
                        </th>
                        <th className="px-3 py-1.5 text-end font-medium">
                          {t("sales:invoices.schedule.amount")}
                        </th>
                        {(invoice?.statut_facture === "VALIDEE" ||
                          invoice?.statut_facture === "ANNULEE_PAR_AVOIR") && (
                          <th className="px-3 py-1.5 text-end font-medium">
                            {t("sales:invoices.table.status")}
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {liveSchedulePreview.map((row) => {
                        const persisted = invoice?.echeancier.find(
                          (e) => e.numero_tranche === row.numero_tranche
                        );
                        const isCancelledTranche = persisted?.statut === "ANNULEE";
                        return (
                          <tr
                            key={row.numero_tranche}
                            className={cn(
                              isCancelledTranche && "bg-muted/30 text-muted-foreground line-through"
                            )}
                          >
                            <td className="px-3 py-1.5">
                              #{row.numero_tranche} ({row.pourcentage}%)
                            </td>
                            <td dir="ltr" className="px-3 py-1.5 tabular-nums">
                              {row.date_echeance}
                            </td>
                            <td dir="ltr" className="px-3 py-1.5 text-end font-medium tabular-nums">
                              {row.montant_tnd} TND
                            </td>
                            {(invoice?.statut_facture === "VALIDEE" ||
                              invoice?.statut_facture === "ANNULEE_PAR_AVOIR") &&
                              persisted && (
                                <td className="px-3 py-1.5 text-end">
                                  <ScheduleStatusBadge status={persisted.statut} />
                                </td>
                              )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="rounded-md border border-border bg-muted/30 p-3 text-xs">
                <span className="font-semibold text-muted-foreground">
                  {t("sales:invoices.summary.amountInWordsLabel")}{" "}
                </span>
                <span className="font-medium text-foreground">{amountInWords}</span>
              </div>
            </CardContent>
          </Card>

          {!isNew && invoice ? (
            <InvoiceLinkedPaymentsSection
              invoiceId={invoice.id}
              invoiceStatus={invoice.statut_facture}
              reliquatTnd={invoice.reliquat_tnd}
              reglementsLies={invoice.reglementsLies}
            />
          ) : null}

          <Card>
            <CardContent className="pt-4 space-y-1.5">
              <Label htmlFor="inv-notes" className="text-xs">
                {t("sales:quotes.footer.notes")}
              </Label>
              <textarea
                id="inv-notes"
                rows={3}
                disabled={!isEditable}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground"
              />
            </CardContent>
          </Card>
        </div>

        {/* Right: Sticky Live Fiscal Summary */}
        <Card className="lg:col-span-5 h-fit sticky top-20">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">
              {t("sales:invoices.summary.title")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("sales:quotes.summary.grossHt")}</span>
                <span dir="ltr" className="tabular-nums">
                  {millimesToTnd(liveFiscal?.totals.total_gross_ht_millimes ?? 0)} TND
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("sales:quotes.summary.discounts")}</span>
                <span dir="ltr" className="tabular-nums">
                  - {millimesToTnd(liveFiscal?.totals.total_discount_millimes ?? 0)} TND
                </span>
              </div>
              <div className="flex justify-between font-semibold">
                <span>{t("sales:quotes.summary.netHt")}</span>
                <span dir="ltr" className="tabular-nums">
                  {millimesToTnd(liveFiscal?.totals.total_net_ht_millimes ?? 0)} TND
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("sales:quotes.summary.fodec")}</span>
                <span dir="ltr" className="tabular-nums">
                  {millimesToTnd(liveFiscal?.totals.total_fodec_millimes ?? 0)} TND
                </span>
              </div>
            </div>

            {liveFiscal && liveFiscal.vat_breakdown.length > 0 && (
              <div className="border-y border-border py-2 space-y-1">
                <p className="text-[11px] font-semibold uppercase text-muted-foreground">
                  {t("sales:quotes.summary.vatBreakdown")}
                </p>
                {liveFiscal.vat_breakdown.map((vb) => (
                  <div
                    key={`${vb.vat_code}-${vb.effective_vat_rate_bps}`}
                    className="flex justify-between text-[11px]"
                  >
                    <span className="text-muted-foreground">
                      {vb.vat_code} ({(vb.effective_vat_rate_bps / 100).toFixed(2)}%) —{" "}
                      <span dir="ltr" className="tabular-nums">
                        {millimesToTnd(vb.vat_base_millimes)}
                      </span>
                    </span>
                    <span dir="ltr" className="tabular-nums">
                      {millimesToTnd(vb.vat_millimes)} TND
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("sales:quotes.summary.totalVat")}</span>
                <span dir="ltr" className="tabular-nums">
                  {millimesToTnd(liveFiscal?.totals.total_vat_millimes ?? 0)} TND
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("sales:invoices.summary.stampDuty")}</span>
                <span dir="ltr" className="tabular-nums">
                  {millimesToTnd(liveFiscal?.totals.stamp_duty_millimes ?? 0)} TND
                </span>
              </div>
              {effectivePenaltyMillimes > 0 && (
                <div className="flex justify-between text-amber-700 dark:text-amber-400">
                  <span>{t("sales:invoices.summary.penalty")}</span>
                  <span dir="ltr" className="tabular-nums">
                    {millimesToTnd(effectivePenaltyMillimes)} TND
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between rounded-md bg-primary/10 px-3 py-2.5">
              <span className="text-sm font-bold text-foreground">
                {t("sales:invoices.summary.netToPayTtc")}
              </span>
              <span dir="ltr" className="text-xl font-bold text-primary tabular-nums">
                {netAPayerTtcStr} TND
              </span>
            </div>

            {invoice &&
              (invoice.statut_facture === "VALIDEE" ||
                invoice.statut_facture === "ANNULEE_PAR_AVOIR") &&
              (Number(invoice.montant_avoirs_tnd) > 0 || Number(invoice.montant_regle_tnd) > 0) && (
                <div className="space-y-1.5 rounded-md border border-border bg-muted/30 p-3">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      {t("sales:invoices.summary.totalTtc")}
                    </span>
                    <span dir="ltr" className="font-medium tabular-nums">
                      {invoice.net_a_payer_ttc} TND
                    </span>
                  </div>
                  <div className="flex justify-between text-violet-700 dark:text-violet-300">
                    <span>{t("sales:invoices.summary.creditNotesImputed")}</span>
                    <span dir="ltr" className="font-medium tabular-nums">
                      - {invoice.montant_avoirs_tnd} TND
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                    <span>{t("sales:invoices.summary.amountPaid")}</span>
                    <span dir="ltr" className="font-medium tabular-nums">
                      - {invoice.montant_regle_tnd} TND
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-border pt-1.5 font-bold text-foreground">
                    <span>{t("sales:invoices.summary.remainingBalance")}</span>
                    <span dir="ltr" className="tabular-nums">
                      {invoice.reliquat_tnd} TND
                    </span>
                  </div>
                  {invoice.avoirs && invoice.avoirs.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2">
                      {invoice.avoirs.map((link) => (
                        <Link
                          key={link.id}
                          to={`/sales/credit-notes/${link.avoir_id}`}
                          dir="ltr"
                          className="inline-flex items-center gap-1 rounded border border-violet-500/30 bg-violet-500/10 px-1.5 py-0.5 font-mono text-[11px] font-medium text-violet-700 hover:bg-violet-500/20 dark:text-violet-300 tabular-nums"
                        >
                          {link.reference_avoir} (-{link.montant_impute_tnd})
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}

            {invoice?.motif_annulation_validation && (
              <div className="flex items-start gap-2 rounded-md border border-rose-500/30 bg-rose-500/5 p-2.5 text-[11px] text-rose-700 dark:text-rose-300">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">
                    {t("sales:invoices.alerts.lastCancelReason")}
                  </div>
                  <div>{invoice.motif_annulation_validation}</div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modals */}
      <ValidateInvoiceConfirmDialog
        open={validateDialogOpen}
        onOpenChange={setValidateDialogOpen}
        referenceFacture={invoice?.reference_facture ?? ""}
        netAPayerTtc={netAPayerTtcStr}
        schedulePreview={liveSchedulePreview}
        isPending={validateMutation.isPending}
        onConfirm={handleValidate}
      />

      <CancelInvoiceValidationDialog
        open={cancelDialogOpen}
        onOpenChange={setCancelDialogOpen}
        referenceFacture={invoice?.reference_facture ?? ""}
        isPending={cancelValidationMutation.isPending}
        onConfirm={handleCancelValidation}
      />

      <InvoicePdfPreviewSheet
        open={pdfOpen}
        onOpenChange={setPdfOpen}
        invoiceId={invoice?.id ?? null}
        referenceFacture={invoice?.reference_facture ?? ""}
      />
    </div>
  );
}
