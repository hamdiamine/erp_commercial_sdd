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
  AlertTriangle,
  ArrowLeft,
  ArrowRightCircle,
  Check,
  CheckCircle2,
  Copy,
  CopyPlus,
  FileText,
  Info,
  Loader2,
  Plus,
  Save,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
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
  Label,
  RequiredMark,
  Separator,
  Skeleton,
  Switch,
  Textarea,
  cn
} from "@repo/ui";
import { ErrorState } from "../../components/page-states.js";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import { LinkedDocumentsBar } from "../../components/document-links/linked-documents-bar.js";
import { Can } from "../../features/auth/can.js";
import { useCatalogItemsListQuery } from "../../features/referentials/catalog-hooks.js";
import { useCustomersQuery } from "../../features/referentials/customers-hooks.js";
import { useGeneralParametersQuery } from "../../features/referentials/parameters-hooks.js";
import { usePaymentTermsQuery } from "../../features/referentials/payment-terms-hooks.js";
import type { ArticleService, Customer } from "../../features/referentials/types.js";
import { useVatRatesQuery } from "../../features/referentials/vat-hooks.js";
import {
  ArticleCombobox,
  CustomerCombobox
} from "../../features/sales/components/quote-comboboxes.js";
import { QuoteConvertOrderDialog } from "../../features/sales/components/quote-convert-order-dialog.js";
import { QuotePdfPreviewSheet } from "../../features/sales/components/quote-pdf-preview-sheet.js";
import { QuoteRejectDialog } from "../../features/sales/components/quote-reject-dialog.js";
import { QuoteStatusBadge } from "../../features/sales/components/quote-status-badge.js";
import { QuoteUnlockExpiredDialog } from "../../features/sales/components/quote-unlock-expired-dialog.js";
import {
  resolveSalesPricingApi,
  useCreateQuoteMutation,
  useQuoteDetailQuery,
  useReviseQuoteMutation,
  useSubmitQuoteMutation,
  useUpdateQuoteMutation,
  useValidateQuoteMutation
} from "../../features/sales/quotes-hooks.js";
import type {
  LinkedArticleResolution,
  QuoteStatus,
  SalesQuoteLinePayload,
  TariffSource,
  VatSuspensionStatus
} from "../../features/sales/types.js";
import { getApiErrorTranslationKey } from "../../lib/api-client.js";

interface EditableQuoteLine {
  localId: string;
  article_id: string;
  code_article: string;
  designation_fr: string;
  designation_ar: string | null;
  designation_complementaire: string;
  unite_code: string;
  quantite: string;
  prix_unitaire_ht: string;
  tarif_source: TariffSource;
  taux_remise_pct: string;
  remise_max_pct: string | null;
  soumis_fodec: boolean;
  tva_id: string;
  tva_code: string;
  taux_tva: string;
  resolving: boolean;
  elements_lies: LinkedArticleResolution[];
}

function createEmptyLine(): EditableQuoteLine {
  return {
    localId: crypto.randomUUID(),
    article_id: "",
    code_article: "",
    designation_fr: "",
    designation_ar: null,
    designation_complementaire: "",
    unite_code: "",
    quantite: "1.000",
    prix_unitaire_ht: "0.000",
    tarif_source: "MANUEL",
    taux_remise_pct: "0.00",
    remise_max_pct: null,
    soumis_fodec: false,
    tva_id: "",
    tva_code: "TVA-19",
    taux_tva: "19.00",
    resolving: false,
    elements_lies: []
  };
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(iso: string, days: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(`${iso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + Math.max(1, days));
  return d.toISOString().slice(0, 10);
}

function millimesToTnd(millimes: number): string {
  const neg = millimes < 0;
  const abs = Math.abs(millimes);
  const intPart = Math.floor(abs / 1000);
  const frac = String(abs % 1000).padStart(3, "0");
  return `${neg ? "-" : ""}${String(intPart)}.${frac}`;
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

function evalClientVatSuspension(
  customer: Customer | null,
  dateDevis: string
): VatSuspensionStatus {
  if (!customer || !customer.exonere_tva) return "NONE";
  if (!customer.vat_suspension_valid_from || !customer.vat_suspension_valid_until) return "EXPIRED";
  if (dateDevis < customer.vat_suspension_valid_from) return "NOT_YET_VALID";
  if (dateDevis > customer.vat_suspension_valid_until) return "EXPIRED";
  return "VALID";
}

function QuoteStepper({ status }: { status: QuoteStatus }) {
  const { t } = useTranslation("sales");
  const steps = [
    { key: "draft", active: status === "EN_COURS", done: status !== "EN_COURS" },
    {
      key: "validation",
      active: status === "EN_VALIDATION",
      done:
        status === "VALIDE" ||
        status === "CONVERTI_PARTIELLEMENT" ||
        status === "CONVERTI" ||
        status === "EXPIRE"
    },
    {
      key: "validated",
      active:
        status === "VALIDE" || status === "CONVERTI_PARTIELLEMENT" || status === "CONVERTI",
      done: status === "CONVERTI"
    }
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
              {t(`quotes.stepper.${step.key}`)}
            </span>
          </div>
          {idx < steps.length - 1 && <div className="h-px w-5 bg-border" />}
        </React.Fragment>
      ))}
    </div>
  );
}

export function QuoteWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const isNew = !id;
  const navigate = useNavigate();
  const { t, i18n } = useTranslation(["sales", "common", "errors"]);
  const isAr = i18n.language === "ar";

  // Reference data queries
  const quoteQuery = useQuoteDetailQuery(id, !isNew);
  const customersQuery = useCustomersQuery({ statut: "ACTIF", limit: 100 });
  const articlesQuery = useCatalogItemsListQuery("ACTIF");
  const paymentTermsQuery = usePaymentTermsQuery({ statut: "ACTIF" });
  const vatRatesQuery = useVatRatesQuery({ statut: "ACTIF" });
  const generalParamsQuery = useGeneralParametersQuery({});

  // Mutations
  const createMutation = useCreateQuoteMutation();
  const updateMutation = useUpdateQuoteMutation();
  const submitMutation = useSubmitQuoteMutation();
  const validateMutation = useValidateQuoteMutation();
  const reviseMutation = useReviseQuoteMutation();

  const [searchParams] = useSearchParams();
  const prefillClientId = searchParams.get("clientId") ?? "";

  // Form state
  const [clientId, setClientId] = React.useState(isNew ? prefillClientId : "");
  const [dateDevis, setDateDevis] = React.useState(todayIso());
  const [dureeValidite, setDureeValidite] = React.useState(30);
  const [dateLivraison, setDateLivraison] = React.useState(todayIso());
  const [modalitePaiementId, setModalitePaiementId] = React.useState("");
  const [convertirFicheTarif, setConvertirFicheTarif] = React.useState(false);
  const [notes, setNotes] = React.useState("");
  const [lines, setLines] = React.useState<EditableQuoteLine[]>([createEmptyLine()]);
  const [initializedId, setInitializedId] = React.useState<string | null>(null);
  const [convertOpen, setConvertOpen] = React.useState(false);
  const [unlockExpiredOpen, setUnlockExpiredOpen] = React.useState(false);

  const [rejectOpen, setRejectOpen] = React.useState(false);
  const [pdfOpen, setPdfOpen] = React.useState(false);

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
  const vatRates = vatRatesQuery.data ?? [];

  const quote = quoteQuery.data;
  const currentStatus: QuoteStatus = quote?.statut ?? "EN_COURS";
  const isEditable = isNew || currentStatus === "EN_COURS";

  // Tenant FODEC & Stamp Duty config from general parameters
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
    return { currency: "TND" as const, fodec_rate_bps: fodecRateBps, stamp_duty_millimes: stampDutyMillimes };
  }, [generalParamsQuery.data]);

  // Hydrate form when loading an existing quote
  React.useEffect(() => {
    if (!quote || initializedId === quote.id) return;
    setClientId(quote.client_id);
    setDateDevis(quote.date_devis);
    setDureeValidite(quote.duree_validite_jours);
    setDateLivraison(quote.date_livraison_prevue);
    setModalitePaiementId(quote.modalite_paiement_id);
    setConvertirFicheTarif(quote.convertir_fiche_tarif);
    setNotes(quote.notes ?? "");
    setLines(
      quote.lignes.length > 0
        ? quote.lignes.map((l) => ({
            localId: l.id,
            article_id: l.article_id,
            code_article: l.code_article_snapshot,
            designation_fr: l.designation_snapshot_fr,
            designation_ar: l.designation_snapshot_ar,
            designation_complementaire: l.designation_complementaire ?? "",
            unite_code: l.unite_code_snapshot,
            quantite: l.quantite,
            prix_unitaire_ht: l.prix_unitaire_ht,
            tarif_source: l.tarif_source,
            taux_remise_pct: l.taux_remise_pct,
            remise_max_pct: null,
            soumis_fodec: l.soumis_fodec,
            tva_id: l.tva_id,
            tva_code: l.tva_code_snapshot,
            taux_tva: l.taux_tva_theorique,
            resolving: false,
            elements_lies: []
          }))
        : [createEmptyLine()]
    );
    setInitializedId(quote.id);
  }, [quote, initializedId]);

  const selectedCustomer = React.useMemo(
    () => customers.find((c) => c.id === clientId) ?? null,
    [customers, clientId]
  );

  const dateExpiration = React.useMemo(
    () => addDaysIso(dateDevis, dureeValidite),
    [dateDevis, dureeValidite]
  );

  const vatSuspensionStatus = React.useMemo(
    () => evalClientVatSuspension(selectedCustomer, dateDevis),
    [selectedCustomer, dateDevis]
  );

  // Live fiscal calculation via @repo/fiscal-tn (zero drift with backend!)
  const liveFiscal = React.useMemo<FiscalDocumentResult | null>(() => {
    const validLines: FiscalLineInput[] = [];
    for (const line of lines) {
      if (!line.article_id) continue;
      const qtyStr = line.quantite.trim().replace(",", ".");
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
        document_date: dateDevis,
        tenant_config: tenantFiscalConfig,
        customer: customerProfile,
        lines: validLines
      });
    } catch {
      return null;
    }
  }, [dateDevis, lines, selectedCustomer, tenantFiscalConfig]);

  // Credit exposure gauge math (exact millimes)
  const creditExposure = React.useMemo(() => {
    if (!selectedCustomer) return null;
    const autorise = decimalToMillimes(selectedCustomer.encours_autorise_tnd);
    const consomme = decimalToMillimes(selectedCustomer.encours_consomme_tnd);
    const quoteTtc = liveFiscal?.totals.total_ttc_millimes ?? 0;
    const projected = consomme + quoteTtc;
    const excess = Math.max(0, projected - autorise);
    const ratioPct = autorise > 0 ? Math.round((projected / autorise) * 100) : projected > 0 ? 100 : 0;
    return {
      autoriseStr: millimesToTnd(autorise),
      consommeStr: millimesToTnd(consomme),
      projectedStr: millimesToTnd(projected),
      excessStr: millimesToTnd(excess),
      exceeded: projected > autorise,
      ratioPct
    };
  }, [selectedCustomer, liveFiscal]);

  // Pricing resolution helper for a single line
  const resolveLinePricing = React.useCallback(
    async (localId: string, targetClientId: string, articleId: string, quantite: string, docDate: string) => {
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
          prev.map((l) => {
            if (l.localId !== localId) return l;
            return {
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
              elements_lies: res.elements_lies,
              resolving: false
            };
          })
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
    // Re-resolve pricing for existing lines with articles
    for (const line of lines) {
      if (line.article_id) {
        void resolveLinePricing(line.localId, customer.id, line.article_id, line.quantite, dateDevis);
      }
    }
  };

  const handleDateDevisChange = (nextDate: string) => {
    setDateDevis(nextDate);
    if (dateLivraison < nextDate) {
      setDateLivraison(nextDate);
    }
    if (clientId) {
      for (const line of lines) {
        if (line.article_id) {
          void resolveLinePricing(line.localId, clientId, line.article_id, line.quantite, nextDate);
        }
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
      void resolveLinePricing(
        localId,
        clientId,
        article.id,
        targetLine?.quantite ?? "1.000",
        dateDevis
      );
    }
  };

  const handleAddLine = React.useCallback((focusNew = true) => {
    const newLine = createEmptyLine();
    setLines((prev) => [...prev, newLine]);
    if (focusNew) {
      window.setTimeout(() => {
        articleTriggerRefs.current[newLine.localId]?.focus();
      }, 40);
    }
  }, []);

  const handleAddLinkedArticle = (linked: LinkedArticleResolution) => {
    const article = articles.find((a) => a.id === linked.article_id);
    const newLine = createEmptyLine();
    newLine.article_id = linked.article_id;
    newLine.code_article = linked.code;
    newLine.designation_fr = linked.designation_fr;
    newLine.designation_ar = linked.designation_ar;
    if (linked.prix_unitaire_ht) {
      newLine.prix_unitaire_ht = linked.prix_unitaire_ht;
    }
    if (article) {
      newLine.soumis_fodec = article.soumis_fodec;
    }
    setLines((prev) => [...prev, newLine]);
    if (clientId) {
      void resolveLinePricing(newLine.localId, clientId, linked.article_id, "1.000", dateDevis);
    }
  };

  const handleDuplicateLine = (source: EditableQuoteLine) => {
    const copy: EditableQuoteLine = {
      ...source,
      localId: crypto.randomUUID(),
      resolving: false
    };
    setLines((prev) => [...prev, copy]);
  };

  const handleDeleteLine = (localId: string) => {
    setLines((prev) => (prev.length <= 1 ? [createEmptyLine()] : prev.filter((l) => l.localId !== localId)));
  };

  // Save (Create or Update)
  const handleSave = React.useCallback(async () => {
    if (!clientId) {
      toast.error(t("sales:quotes.toasts.validationErrorClient"));
      return null;
    }
    if (!modalitePaiementId) {
      toast.error(t("sales:quotes.toasts.validationErrorPayment"));
      return null;
    }

    const payloadLines: SalesQuoteLinePayload[] = lines
      .filter((l) => Boolean(l.article_id))
      .map((l) => ({
        article_id: l.article_id,
        designation_complementaire: l.designation_complementaire.trim() || null,
        quantite: normalizeQtyInput(l.quantite),
        prix_unitaire_ht: normalizeTndInput(l.prix_unitaire_ht),
        discount_type: "PERCENT" as const,
        taux_remise_pct: Number.parseFloat(l.taux_remise_pct.replace(",", ".")) || 0,
        ...(l.tva_id ? { tva_id: l.tva_id } : {})
      }));

    if (payloadLines.length === 0) {
      toast.error(t("sales:quotes.toasts.validationErrorLines"));
      return null;
    }

    try {
      if (isNew) {
        const created = await createMutation.mutateAsync({
          client_id: clientId,
          date_devis: dateDevis,
          duree_validite_jours: dureeValidite,
          date_livraison_prevue: dateLivraison,
          modalite_paiement_id: modalitePaiementId,
          convertir_fiche_tarif: convertirFicheTarif,
          notes: notes.trim() || null,
          lignes: payloadLines
        });
        toast.success(t("sales:quotes.toasts.created", { numero: created.numero_devis }));
        navigate(`/sales/quotes/${created.id}`, { replace: true });
        return created;
      }

      if (!quote) return null;
      const updated = await updateMutation.mutateAsync({
        id: quote.id,
        payload: {
          date_devis: dateDevis,
          duree_validite_jours: dureeValidite,
          date_livraison_prevue: dateLivraison,
          modalite_paiement_id: modalitePaiementId,
          convertir_fiche_tarif: convertirFicheTarif,
          notes: notes.trim() || null,
          lignes: payloadLines,
          version_lock: quote.version_lock
        }
      });
      setInitializedId(null);
      toast.success(t("sales:quotes.toasts.updated", { numero: updated.numero_devis }));
      return updated;
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
      return null;
    }
  }, [
    clientId,
    convertirFicheTarif,
    createMutation,
    dateDevis,
    dateLivraison,
    dureeValidite,
    isNew,
    lines,
    modalitePaiementId,
    navigate,
    notes,
    quote,
    t,
    updateMutation
  ]);

  // Ctrl+S keyboard shortcut
  React.useEffect(() => {
    if (!isEditable) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void handleSave();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSave, isEditable]);

  const handleSubmitForValidation = async () => {
    const saved = await handleSave();
    if (!saved) return;
    try {
      const submitted = await submitMutation.mutateAsync(saved.id);
      setInitializedId(null);
      toast.success(t("sales:quotes.toasts.submitted", { numero: submitted.numero_devis }));
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  const handleValidate = async () => {
    if (!quote) return;
    try {
      const validated = await validateMutation.mutateAsync(quote.id);
      setInitializedId(null);
      toast.success(
        validated.fiche_tarif_generee_id
          ? t("sales:quotes.toasts.validatedWithPriceList", { numero: validated.numero_devis })
          : t("sales:quotes.toasts.validated", { numero: validated.numero_devis })
      );
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  const handleRevise = async () => {
    if (!quote) return;
    try {
      const revised = await reviseMutation.mutateAsync(quote.id);
      setInitializedId(null);
      toast.success(t("sales:quotes.toasts.revised", { version: revised.version_num }));
      navigate(`/sales/quotes/${revised.id}`);
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  if (!isNew && quoteQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!isNew && quoteQuery.isError) {
    return <ErrorState onRetry={() => void quoteQuery.refetch()} />;
  }

  const isSaving = createMutation.isPending || updateMutation.isPending;
  const canRevise =
    !isNew &&
    (currentStatus === "VALIDE" || currentStatus === "REJETE" || currentStatus === "EXPIRE");
  const isQuoteExpired =
    !isNew &&
    quote !== undefined &&
    (quote.is_expired ?? (quote.statut === "EXPIRE" || quote.date_expiration < todayIso()));
  const hasRemainingLines =
    quote !== undefined &&
    quote.lignes.some((l) => Number.parseFloat(l.qte_reliquat ?? l.quantite) > 0);
  const canUnlockExpired =
    !isNew &&
    quote !== undefined &&
    isQuoteExpired &&
    !quote.expiration_debloquee &&
    hasRemainingLines &&
    (currentStatus === "VALIDE" ||
      currentStatus === "CONVERTI_PARTIELLEMENT" ||
      currentStatus === "EXPIRE");
  const canConvertToOrder =
    !isNew &&
    quote !== undefined &&
    hasRemainingLines &&
    (((currentStatus === "VALIDE" || currentStatus === "CONVERTI_PARTIELLEMENT") &&
      (!isQuoteExpired || quote.expiration_debloquee)) ||
      (currentStatus === "EXPIRE" && quote.expiration_debloquee));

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
              onClick={() => navigate("/sales/quotes")}
              className="gap-1.5"
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
              <span className="hidden sm:inline">{t("sales:quotes.backToList")}</span>
            </Button>

            <Separator orientation="vertical" className="h-5" />

            <div className="flex items-center gap-2">
              <h1 className="text-base font-semibold text-foreground">
                {isNew ? (
                  t("sales:quotes.createTitle")
                ) : (
                  <span dir="ltr" className="font-mono tabular-nums">
                    {quote?.numero_devis}
                  </span>
                )}
              </h1>
              {!isNew && quote && (
                <>
                  <Badge variant="outline" dir="ltr" className="tabular-nums">
                    v{quote.version_num}
                  </Badge>
                  <QuoteStatusBadge status={quote.statut} />
                </>
              )}
            </div>

            {!isNew && quote?.versions && quote.versions.length > 1 && (
              <select
                aria-label={t("sales:quotes.header.versionsHistory")}
                value={quote.id}
                onChange={(e) => {
                  setInitializedId(null);
                  navigate(`/sales/quotes/${e.target.value}`);
                }}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground"
              >
                {quote.versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {t("sales:quotes.header.versionOption", {
                      num: v.version_num,
                      status: t(`sales:quotes.statuses.${v.statut}`),
                      total: v.total_ttc
                    })}
                  </option>
                ))}
              </select>
            )}

            <QuoteStepper status={currentStatus} />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isNew && quote && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPdfOpen(true)}
                className="gap-1.5"
              >
                <FileText className="h-4 w-4" />
                <span>{t("sales:quotes.actions.previewPdf")}</span>
              </Button>
            )}

            {isEditable && (
              <Can permission="quote:create">
                <Button
                  type="button"
                  variant="outline"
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
                  <span>
                    {isSaving ? t("sales:quotes.actions.saving") : t("sales:quotes.actions.save")}
                  </span>
                </Button>

                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleSubmitForValidation()}
                  disabled={isSaving || submitMutation.isPending}
                  className="gap-1.5"
                >
                  <Send className="h-4 w-4" />
                  <span>{t("sales:quotes.actions.submit")}</span>
                </Button>
              </Can>
            )}

            {currentStatus === "EN_VALIDATION" && (
              <Can permission="quote:validate">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleValidate()}
                  disabled={validateMutation.isPending}
                  className="gap-1.5"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{t("sales:quotes.actions.validate")}</span>
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => setRejectOpen(true)}
                  className="gap-1.5"
                >
                  <XCircle className="h-4 w-4" />
                  <span>{t("sales:quotes.actions.reject")}</span>
                </Button>
              </Can>
            )}

            {canConvertToOrder && quote && (
              <Can anyOf={["order:create", "sales.orders.write"]}>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setConvertOpen(true)}
                  className="gap-1.5"
                >
                  <ArrowRightCircle className="h-4 w-4" />
                  <span>{t("sales:quotes.actions.convertToOrder")}</span>
                </Button>
              </Can>
            )}

            {canRevise && quote && (
              <Can permission="quote:create">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleRevise()}
                  disabled={reviseMutation.isPending}
                  className="gap-1.5"
                >
                  <CopyPlus className="h-4 w-4" />
                  <span>
                    {t("sales:quotes.actions.createNextVersion", { next: quote.version_num + 1 })}
                  </span>
                </Button>
              </Can>
            )}
          </div>
        </div>
      </div>

      {/* Contextual Alerts Banner */}
      <div className="space-y-2">
        {canUnlockExpired && quote && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-rose-500/50 bg-rose-500/10 px-4 py-3 text-xs text-rose-800 dark:text-rose-300">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">{t("sales:quotes.alerts.expiredBlockedTitle")}</p>
                <p className="mt-0.5">
                  {t("sales:quotes.alerts.expiredBlockedDescription", {
                    date: quote.date_expiration
                  })}
                </p>
              </div>
            </div>
            <Can permission="sales.quotes.unlock_expired">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setUnlockExpiredOpen(true)}
                className="gap-1.5"
              >
                <Unlock className="h-3.5 w-3.5" />
                <span>{t("sales:quotes.actions.unlockExpired")}</span>
              </Button>
            </Can>
          </div>
        )}

        {quote?.expiration_debloquee && quote.motif_deblocage_expiration && (
          <div className="flex items-start gap-2.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-300">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">{t("sales:quotes.alerts.expirationUnlockedTitle")}</p>
              <p className="mt-0.5">
                {t("sales:quotes.alerts.expirationUnlockedDescription", {
                  reason: quote.motif_deblocage_expiration
                })}
              </p>
            </div>
          </div>
        )}

        {quote && quote.documentsLies ? (
          <LinkedDocumentsBar documentsLies={quote.documentsLies} />
        ) : null}

        {quote && quote.commandes && quote.commandes.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/30 bg-primary/5 px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-foreground">
                {t("sales:quotes.alerts.convertedOrdersTitle", {
                  count: quote.commandes.length
                })}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {quote.commandes.map((cmd) => (
                  <button
                    key={cmd.id}
                    type="button"
                    onClick={() => navigate(`/sales/orders/${cmd.id}`)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-primary/30 bg-background px-2 py-0.5 font-mono text-[11px] font-medium text-primary hover:bg-primary/10"
                    dir="ltr"
                  >
                    <span>{cmd.numero_commande}</span>
                    {cmd.reference_bc_client && (
                      <span className="text-muted-foreground">({cmd.reference_bc_client})</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {!isEditable && quote && (
          <div className="flex items-center gap-2 rounded-md border border-border bg-muted/60 px-4 py-2.5 text-xs text-muted-foreground">
            <Info className="h-4 w-4 shrink-0 text-primary" />
            <span>
              {t("sales:quotes.alerts.readOnlyBanner", {
                status: t(`sales:quotes.statuses.${quote.statut}`),
                next: quote.version_num + 1
              })}
            </span>
          </div>
        )}

        {creditExposure?.exceeded && (
          <div className="flex items-start gap-2.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">{t("sales:quotes.alerts.creditLimitTitle")}</p>
              <p className="mt-0.5">
                {t("sales:quotes.alerts.creditLimitDescription", {
                  projected: creditExposure.projectedStr,
                  limit: creditExposure.autoriseStr,
                  excess: creditExposure.excessStr
                })}
              </p>
            </div>
          </div>
        )}

        {(vatSuspensionStatus === "EXPIRED" || vatSuspensionStatus === "NOT_YET_VALID") && (
          <div className="flex items-start gap-2.5 rounded-md border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-800 dark:text-rose-300">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">
                {vatSuspensionStatus === "EXPIRED"
                  ? t("sales:quotes.alerts.vatSuspensionExpiredTitle")
                  : t("sales:quotes.alerts.vatSuspensionNotYetTitle")}
              </p>
              <p className="mt-0.5">
                {vatSuspensionStatus === "EXPIRED"
                  ? t("sales:quotes.alerts.vatSuspensionExpiredDescription")
                  : t("sales:quotes.alerts.vatSuspensionNotYetDescription")}
              </p>
            </div>
          </div>
        )}

        {quote?.statut === "REJETE" && quote.motif_rejet && (
          <div className="flex items-start gap-2.5 rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">{t("sales:quotes.alerts.rejectedBannerTitle")}</p>
              <p className="mt-0.5">
                {t("sales:quotes.alerts.rejectedBannerReason", {
                  reason:
                    isAr && quote.motif_rejet.libelle_ar
                      ? quote.motif_rejet.libelle_ar
                      : quote.motif_rejet.libelle_fr
                })}
                {quote.commentaire_rejet ? ` — ${quote.commentaire_rejet}` : ""}
              </p>
            </div>
          </div>
        )}

        {quote?.fiche_tarif_generee && (
          <div className="flex items-center gap-2 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-300">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>
              {t("sales:quotes.alerts.priceListGenerated", {
                code: quote.fiche_tarif_generee.code
              })}
            </span>
          </div>
        )}
      </div>

      {isEditable && <RequiredFieldsLegend />}

      {/* Compact 2-Column Header Card */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Column 1: Client + Credit Gauge + Fiscal Badges */}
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
              <div className="space-y-3 rounded-md border border-border bg-muted/30 p-3">
                {/* Credit Exposure Gauge */}
                <div className="space-y-1.5">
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
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span dir="ltr" className="tabular-nums">
                      {t("sales:quotes.header.creditConsumed", {
                        amount: creditExposure.consommeStr
                      })}
                    </span>
                    <span dir="ltr" className="tabular-nums">
                      {t("sales:quotes.header.creditAuthorized", {
                        amount: creditExposure.autoriseStr
                      })}
                    </span>
                  </div>
                </div>

                {/* Risk & Fiscal Badges */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge
                    variant={
                      selectedCustomer.niveau_risque === "A_RISQUE"
                        ? "danger"
                        : selectedCustomer.niveau_risque === "SOLVABLE"
                          ? "success"
                          : "secondary"
                    }
                  >
                    {t(`sales:quotes.header.riskLevel.${selectedCustomer.niveau_risque}`)}
                  </Badge>

                  {vatSuspensionStatus === "VALID" ? (
                    <Badge variant="success">
                      {t("sales:quotes.header.fiscal.vatSuspendedValid", {
                        date: selectedCustomer.vat_suspension_valid_until ?? ""
                      })}
                    </Badge>
                  ) : vatSuspensionStatus === "EXPIRED" ? (
                    <Badge variant="danger">
                      {t("sales:quotes.header.fiscal.vatSuspendedExpired", {
                        date: selectedCustomer.vat_suspension_valid_until ?? ""
                      })}
                    </Badge>
                  ) : (
                    <Badge variant="outline">{t("sales:quotes.header.fiscal.vatStandard")}</Badge>
                  )}

                  {selectedCustomer.fodec_exempt && (
                    <Badge variant="secondary">{t("sales:quotes.header.fiscal.fodecExempt")}</Badge>
                  )}
                  {selectedCustomer.stamp_duty_exempt && (
                    <Badge variant="secondary">{t("sales:quotes.header.fiscal.stampExempt")}</Badge>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Column 2: Metadata, Dates, Payment Term & Convert Switch */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">
              {t("sales:quotes.header.metadataSection")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="quote-date-devis" required={isEditable} className="text-xs">
                  {t("sales:quotes.header.dateDevis")}
                </Label>
                <Input
                  id="quote-date-devis"
                  type="date"
                  value={dateDevis}
                  disabled={!isEditable}
                  aria-required="true"
                  onChange={(e) => handleDateDevisChange(e.target.value)}
                  dir="ltr"
                  className="h-9 tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="quote-validity-days" className="text-xs">
                  {t("sales:quotes.header.validityDays")}
                </Label>
                <Input
                  id="quote-validity-days"
                  type="number"
                  min={1}
                  max={3650}
                  value={dureeValidite}
                  disabled={!isEditable}
                  onChange={(e) => setDureeValidite(Math.max(1, Number(e.target.value) || 1))}
                  dir="ltr"
                  className="h-9 tabular-nums"
                />
                <p dir="ltr" className="text-[11px] text-muted-foreground tabular-nums">
                  {t("sales:quotes.header.expirationDate", { date: dateExpiration })}
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="quote-delivery-date" required={isEditable} className="text-xs">
                  {t("sales:quotes.header.deliveryDate")}
                </Label>
                <Input
                  id="quote-delivery-date"
                  type="date"
                  value={dateLivraison}
                  min={dateDevis}
                  disabled={!isEditable}
                  aria-required="true"
                  onChange={(e) => setDateLivraison(e.target.value)}
                  dir="ltr"
                  className="h-9 tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="quote-payment-term" required={isEditable} className="text-xs">
                {t("sales:quotes.header.paymentTerm")}
              </Label>
              <select
                id="quote-payment-term"
                value={modalitePaiementId}
                disabled={!isEditable}
                aria-required="true"
                onChange={(e) => setModalitePaiementId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
              >
                <option value="">{t("sales:quotes.header.selectPaymentTerm")}</option>
                {paymentTerms.map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    {pt.code} — {isAr && pt.libelle_ar ? pt.libelle_ar : pt.libelle_fr}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/30 px-3 py-2.5">
              <div className="space-y-0.5 text-start">
                <Label htmlFor="quote-convert-pl" className="text-xs font-medium">
                  {t("sales:quotes.header.convertPriceList")}
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  {t("sales:quotes.header.convertPriceListHelp")}
                </p>
              </div>
              <Switch
                id="quote-convert-pl"
                checked={convertirFicheTarif}
                disabled={!isEditable}
                onCheckedChange={setConvertirFicheTarif}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Keyboard-First Lines Grid */}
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
                  <th className="min-w-[260px] px-3 py-2 text-start">
                    {t("sales:quotes.lines.article")}
                    {isEditable && <RequiredMark />}
                  </th>
                  <th className="w-28 px-2 py-2 text-end">
                    {t("sales:quotes.lines.quantity")}
                    {isEditable && <RequiredMark />}
                  </th>
                  <th className="w-20 px-2 py-2 text-start">{t("sales:quotes.lines.unit")}</th>
                  <th className="w-36 px-2 py-2 text-end">{t("sales:quotes.lines.unitPriceHt")}</th>
                  <th className="w-24 px-2 py-2 text-end">{t("sales:quotes.lines.discountPct")}</th>
                  <th className="w-28 px-2 py-2 text-end">{t("sales:quotes.lines.vat")}</th>
                  <th className="w-32 px-3 py-2 text-end">{t("sales:quotes.lines.netHt")}</th>
                  {isEditable && <th className="w-20 px-2 py-2 text-end" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {lines.map((line, index) => {
                  const calcLine = liveFiscal?.lines.find((fl) => fl.line_id === line.localId);
                  const discountExceedsCap =
                    line.remise_max_pct !== null &&
                    pctToBps(line.taux_remise_pct) > pctToBps(line.remise_max_pct);

                  return (
                    <tr key={line.localId} className="align-top hover:bg-muted/20">
                      <td className="px-3 py-2.5 text-xs text-muted-foreground tabular-nums">
                        {index + 1}
                      </td>

                      {/* Article Combobox + Official Read-Only Designation + Complementary Note + Linked Items */}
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

                        {isEditable && line.elements_lies.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1 pt-0.5">
                            <span className="text-[11px] text-muted-foreground">
                              {t("sales:quotes.lines.linkedArticlesLabel")}
                            </span>
                            {line.elements_lies.map((linked) => (
                              <button
                                key={linked.article_id}
                                type="button"
                                onClick={() => handleAddLinkedArticle(linked)}
                                className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/5 px-2 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/15"
                              >
                                <Plus className="h-3 w-3" />
                                <span>
                                  {t("sales:quotes.actions.addLinked", { code: linked.code })}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </td>

                      {/* Quantity */}
                      <td className="px-2 py-2">
                        <Input
                          value={line.quantite}
                          disabled={!isEditable}
                          aria-required="true"
                          dir="ltr"
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((l) =>
                                l.localId === line.localId ? { ...l, quantite: e.target.value } : l
                              )
                            )
                          }
                          onBlur={() => {
                            if (clientId && line.article_id) {
                              void resolveLinePricing(
                                line.localId,
                                clientId,
                                line.article_id,
                                line.quantite,
                                dateDevis
                              );
                            }
                          }}
                          className="h-9 text-end font-mono text-xs tabular-nums"
                        />
                      </td>

                      {/* Unit */}
                      <td className="px-2 py-3 text-xs text-muted-foreground">
                        <span dir="ltr">{line.unite_code || "-"}</span>
                      </td>

                      {/* PU HT + Tariff Source Badge/Tooltip */}
                      <td className="space-y-1 px-2 py-2">
                        <Input
                          value={line.prix_unitaire_ht}
                          disabled={!isEditable}
                          dir="ltr"
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((l) =>
                                l.localId === line.localId
                                  ? {
                                      ...l,
                                      prix_unitaire_ht: e.target.value,
                                      tarif_source: "MANUEL"
                                    }
                                  : l
                              )
                            )
                          }
                          className="h-9 text-end font-mono text-xs tabular-nums"
                        />
                        {line.resolving ? (
                          <span className="flex items-center justify-end gap-1 text-[10px] text-muted-foreground">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            <span>{t("sales:quotes.lines.resolvingPrice")}</span>
                          </span>
                        ) : line.article_id ? (
                          <div className="flex justify-end">
                            <Badge
                              variant={line.tarif_source === "MANUEL" ? "outline" : "secondary"}
                              title={t(`sales:quotes.lines.tariffSources.${line.tarif_source}`)}
                              className="px-1.5 py-0 text-[10px]"
                            >
                              {t(`sales:quotes.lines.tariffSources.${line.tarif_source}`)}
                            </Badge>
                          </div>
                        ) : null}
                      </td>

                      {/* Discount % + Cap Warning */}
                      <td className="space-y-1 px-2 py-2">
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
                          className={cn(
                            "h-9 text-end font-mono text-xs tabular-nums",
                            discountExceedsCap && "border-amber-500 focus-visible:ring-amber-500"
                          )}
                        />
                        {discountExceedsCap && line.remise_max_pct && (
                          <p
                            title={t("sales:quotes.lines.discountCapWarning", {
                              max: line.remise_max_pct
                            })}
                            className="flex items-center justify-end gap-0.5 text-[10px] text-amber-600 dark:text-amber-400"
                          >
                            <AlertTriangle className="h-3 w-3 shrink-0" />
                            <span dir="ltr" className="tabular-nums">
                              &gt;{line.remise_max_pct}%
                            </span>
                          </p>
                        )}
                      </td>

                      {/* VAT Select (Enter on last cell adds next line!) */}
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
                                  ? {
                                      ...l,
                                      tva_id: vat.id,
                                      tva_code: vat.code,
                                      taux_tva: vat.taux
                                    }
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

                      {/* Net HT */}
                      <td className="px-3 py-3 text-end">
                        <span
                          dir="ltr"
                          className="font-mono text-xs font-semibold text-foreground tabular-nums"
                        >
                          {calcLine ? millimesToTnd(calcLine.net_ht_millimes) : "0.000"}
                        </span>
                      </td>

                      {/* Line Quick Actions */}
                      {isEditable && (
                        <td className="px-2 py-2 text-end">
                          <div className="flex items-center justify-end gap-0.5">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => handleDuplicateLine(line)}
                              title={t("sales:quotes.actions.duplicateLine")}
                              className="h-8 w-8"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => handleDeleteLine(line.localId)}
                              title={t("sales:quotes.actions.deleteLine")}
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

      {/* Footer: Notes + Live Financial Summary (@repo/fiscal-tn) */}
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
                <span>
                  {t("sales:quotes.summary.fodec")} ({(tenantFiscalConfig.fodec_rate_bps / 100).toFixed(0)}%)
                </span>
                <span dir="ltr" className="font-mono tabular-nums">
                  {millimesToTnd(liveFiscal?.totals.total_fodec_millimes ?? 0)} TND
                </span>
              </div>
            </div>

            {/* VAT Breakdown Table */}
            {liveFiscal && liveFiscal.vat_breakdown.length > 0 && (
              <div className="rounded-md border border-border bg-muted/30 p-2.5">
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("sales:quotes.summary.vatBreakdown")}
                </p>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-[11px] text-muted-foreground">
                      <th className="text-start font-medium">{t("sales:quotes.summary.vatCode")}</th>
                      <th className="text-end font-medium">{t("sales:quotes.summary.vatBase")}</th>
                      <th className="text-end font-medium">{t("sales:quotes.summary.vatRate")}</th>
                      <th className="text-end font-medium">{t("sales:quotes.summary.vatAmount")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {liveFiscal.vat_breakdown.map((v) => (
                      <tr key={`${v.vat_code}-${v.effective_vat_rate_bps}`}>
                        <td dir="ltr" className="py-1 font-mono text-[11px]">
                          {v.vat_code}
                        </td>
                        <td dir="ltr" className="py-1 text-end font-mono tabular-nums">
                          {millimesToTnd(v.vat_base_millimes)}
                        </td>
                        <td dir="ltr" className="py-1 text-end font-mono tabular-nums">
                          {(v.effective_vat_rate_bps / 100).toFixed(2)}%
                        </td>
                        <td dir="ltr" className="py-1 text-end font-mono tabular-nums">
                          {millimesToTnd(v.vat_millimes)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {liveFiscal.totals.total_suspended_vat_millimes > 0 && (
                  <div className="mt-1.5 flex items-center justify-between border-t border-border pt-1.5 text-[11px] text-sky-700 dark:text-sky-400">
                    <span>{t("sales:quotes.summary.suspendedVat")}</span>
                    <span dir="ltr" className="font-mono tabular-nums">
                      {millimesToTnd(liveFiscal.totals.total_suspended_vat_millimes)} TND
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{t("sales:quotes.summary.stampDuty")}</span>
              <span dir="ltr" className="font-mono tabular-nums">
                {millimesToTnd(liveFiscal?.totals.stamp_duty_millimes ?? 0)} TND
              </span>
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

      {/* Modals */}
      {quote && (
        <>
          <QuoteConvertOrderDialog
            open={convertOpen}
            onOpenChange={setConvertOpen}
            quote={quote}
            onConverted={(order) => navigate(`/sales/orders/${order.id}`)}
          />
          <QuoteUnlockExpiredDialog
            open={unlockExpiredOpen}
            onOpenChange={setUnlockExpiredOpen}
            quoteId={quote.id}
            numeroDevis={quote.numero_devis}
            dateExpiration={quote.date_expiration}
            onUnlocked={() => setInitializedId(null)}
          />
          <QuoteRejectDialog
            open={rejectOpen}
            onOpenChange={setRejectOpen}
            quoteId={quote.id}
            numeroDevis={quote.numero_devis}
            onRejected={() => setInitializedId(null)}
          />
          <QuotePdfPreviewSheet
            open={pdfOpen}
            onOpenChange={setPdfOpen}
            quoteId={quote.id}
            numeroDevis={quote.numero_devis}
            versionNum={quote.version_num}
          />
        </>
      )}
    </div>
  );
}
