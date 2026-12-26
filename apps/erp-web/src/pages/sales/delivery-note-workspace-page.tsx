import * as React from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  calculateDocumentTotals,
  type CustomerFiscalProfileInput,
  type FiscalDocumentResult,
  type FiscalLineInput
} from "@repo/fiscal-tn";
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  FileText,
  Loader2,
  PackagePlus,
  Plus,
  Receipt,
  Save,
  Trash2,
  Truck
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
import { WarehouseCombobox } from "../../components/warehouse-combobox.js";
import { LinkedDocumentsBar } from "../../components/document-links/linked-documents-bar.js";
import {
  useStockLevelsQuery,
  useWarehousesQuery
} from "../../features/inventory/hooks.js";
import {
  formatSalesApiError,
  notifyStockWarnings
} from "../../features/sales/stock-error-helper.js";
import { usePermissions } from "../../features/auth/use-permissions.js";
import { useCatalogItemsListQuery } from "../../features/referentials/catalog-hooks.js";
import { useCustomersQuery } from "../../features/referentials/customers-hooks.js";
import { useGeneralParametersQuery } from "../../features/referentials/parameters-hooks.js";
import { resolveSalesPricingApi } from "../../features/sales/quotes-hooks.js";
import { useOrderDetailQuery } from "../../features/sales/orders-hooks.js";
import {
  useCancelDeliveryNoteMutation,
  useCreateDeliveryNoteFromOrderMutation,
  useCreateDeliveryNoteMutation,
  useDeliveryNoteDetailQuery,
  useUpdateDeliveryNoteMutation,
  useValidateDeliveryNoteMutation
} from "../../features/sales/delivery-notes-hooks.js";
import { useCreateInvoiceFromDeliveryNotesMutation } from "../../features/sales/invoices-hooks.js";
import {
  CancelDeliveryNoteDialog,
  DeliveryNotePdfPreviewSheet,
  ImportOrderLinesDialog,
  type ImportedDeliverableLineSelection
} from "../../features/sales/components/delivery-note-modals.js";
import { DeliveryNoteStatusBadge } from "../../features/sales/components/delivery-note-status-badge.js";
import {
  ArticleCombobox,
  CustomerCombobox
} from "../../features/sales/components/quote-comboboxes.js";
import type { DeliveryNoteType } from "../../features/sales/types.js";
import { ApiError } from "../../lib/api-client.js";

interface EditableBlLine {
  localId: string;
  commande_ligne_id: string | null;
  commande_id: string | null;
  numero_commande: string | null;
  reference_bc_client: string | null;
  article_id: string;
  code_article: string;
  designation_fr: string;
  designation_complementaire: string;
  unite_code: string;
  qte_livree: string;
  qte_facturee: string;
  qte_max_commande: string | null;
  prix_unitaire_ht: string;
  taux_remise_pct: string;
  soumis_fodec: boolean;
  tva_id: string;
  tva_code: string;
  taux_tva: string;
  numero_serie_lot: string;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function createEmptyLine(): EditableBlLine {
  return {
    localId: crypto.randomUUID(),
    commande_ligne_id: null,
    commande_id: null,
    numero_commande: null,
    reference_bc_client: null,
    article_id: "",
    code_article: "",
    designation_fr: "",
    designation_complementaire: "",
    unite_code: "",
    qte_livree: "1.000",
    qte_facturee: "0.000",
    qte_max_commande: null,
    prix_unitaire_ht: "0.000",
    taux_remise_pct: "0.00",
    soumis_fodec: false,
    tva_id: "",
    tva_code: "TVA-19",
    taux_tva: "19.00",
    numero_serie_lot: ""
  };
}

function formatMillimes(millimes: number): string {
  const neg = millimes < 0;
  const abs = Math.abs(millimes);
  const whole = Math.floor(abs / 1000);
  const frac = String(abs % 1000).padStart(3, "0");
  return `${neg ? "-" : ""}${whole}.${frac}`;
}

function tndToMillimes(raw: string): number {
  const clean = raw.trim();
  if (!/^\d+(\.\d{1,3})?$/.test(clean)) return 0;
  const [i = "0", f = ""] = clean.split(".");
  return Number(i) * 1000 + Number(f.padEnd(3, "0"));
}

function pctToBps(raw: string): number {
  const clean = raw.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return 0;
  const [i = "0", f = ""] = clean.split(".");
  return Number(i) * 100 + Number(f.padEnd(2, "0"));
}

export function DeliveryNoteWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const fromOrderId = searchParams.get("orderId") ?? undefined;
  const isNew = !id;

  const { t } = useTranslation(["sales", "common", "errors"]);
  const navigate = useNavigate();
  const { permissions } = usePermissions();

  const detailQuery = useDeliveryNoteDetailQuery(id, !isNew);
  const sourceOrderQuery = useOrderDetailQuery(fromOrderId, isNew && Boolean(fromOrderId));
  const customersQuery = useCustomersQuery({ limit: 100 });
  const catalogQuery = useCatalogItemsListQuery("ACTIF");
  const paramsQuery = useGeneralParametersQuery({});

  const createMutation = useCreateDeliveryNoteMutation();
  const createFromOrderMutation = useCreateDeliveryNoteFromOrderMutation();
  const updateMutation = useUpdateDeliveryNoteMutation();
  const validateMutation = useValidateDeliveryNoteMutation();
  const cancelMutation = useCancelDeliveryNoteMutation();
  const invoiceFromBlsMutation = useCreateInvoiceFromDeliveryNotesMutation();

  const canWrite =
    permissions.includes("delivery_note:create") ||
    permissions.includes("sales.delivery_notes.write");
  const canValidate =
    permissions.includes("delivery_note:validate") ||
    permissions.includes("sales.delivery_notes.validate");
  const canCancel =
    permissions.includes("delivery_note:cancel") ||
    permissions.includes("sales.delivery_notes.cancel");
  const canCreateInvoice =
    permissions.includes("invoice:create") || permissions.includes("sales.invoices.write");

  const defaultValuedFromParam = React.useMemo(() => {
    const param = paramsQuery.data?.find((p) => p.code === "BL_IMPRESSION_VALORISEE_DEFAUT");
    return param?.valeur_string?.toLowerCase() === "true" || param?.valeur_string === "1";
  }, [paramsQuery.data]);

  const fodecRateBps = React.useMemo(() => {
    const param = paramsQuery.data?.find((p) => p.code === "FODEC_RATE_BPS");
    return param?.valeur_numerique ? Math.round(Number(param.valeur_numerique)) : 100;
  }, [paramsQuery.data]);

  const stampDutyMillimes = React.useMemo(() => {
    const param = paramsQuery.data?.find((p) => p.code === "STAMP_DUTY_MILLIMES");
    return param?.valeur_numerique ? Math.round(Number(param.valeur_numerique)) : 1000;
  }, [paramsQuery.data]);

  const [typeDocument, setTypeDocument] = React.useState<DeliveryNoteType>("BON_LIVRAISON");
  const [clientId, setClientId] = React.useState("");
  const [depotId, setDepotId] = React.useState("");
  const [dateLivraison, setDateLivraison] = React.useState(todayIso());
  const [adresseLivraison, setAdresseLivraison] = React.useState("");
  const [transporteur, setTransporteur] = React.useState("");
  const [immatriculation, setImmatriculation] = React.useState("");
  const [nomChauffeur, setNomChauffeur] = React.useState("");
  const [observations, setObservations] = React.useState("");
  const [imprimerValorise, setImprimerValorise] = React.useState(false);
  const [lines, setLines] = React.useState<EditableBlLine[]>([createEmptyLine()]);
  const [showSummary, setShowSummary] = React.useState(true);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [pdfOpen, setPdfOpen] = React.useState(false);
  const [importOrdersOpen, setImportOrdersOpen] = React.useState(false);
  const [hydratedId, setHydratedId] = React.useState<string | null>(null);

  const customers = customersQuery.data?.data ?? [];
  const articles = catalogQuery.data ?? [];
  const doc = detailQuery.data;
  const warehousesQuery = useWarehousesQuery({ statut: "ACTIF" });
  const stockLevelsQuery = useStockLevelsQuery(
    depotId ? { depot_id: depotId, limit: 200 } : { limit: 1 }
  );

  const availableByArticleId = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const row of stockLevelsQuery.data?.data ?? []) {
      map.set(row.article_id, row.qte_disponible);
    }
    return map;
  }, [stockLevelsQuery.data]);

  const articleById = React.useMemo(
    () => new Map(articles.map((a) => [a.id, a])),
    [articles]
  );

  React.useEffect(() => {
    if (!isNew || depotId) return;
    const def = (warehousesQuery.data ?? []).find((w) => w.est_defaut) ?? warehousesQuery.data?.[0];
    if (def) setDepotId(def.id);
  }, [isNew, depotId, warehousesQuery.data]);

  // Initialize imprimer_valorise from tenant parameter for new documents
  React.useEffect(() => {
    if (isNew && paramsQuery.data) {
      setImprimerValorise(defaultValuedFromParam);
    }
  }, [isNew, paramsQuery.data, defaultValuedFromParam]);

  // Hydrate existing BL
  React.useEffect(() => {
    if (!doc || hydratedId === `${doc.id}:${doc.version_lock}`) return;
    setTypeDocument(doc.type_document);
    setClientId(doc.client_id);
    setDepotId(doc.depot_id ?? "");
    setDateLivraison(doc.date_livraison);
    setAdresseLivraison(doc.adresse_livraison ?? "");
    setTransporteur(doc.transporteur ?? "");
    setImmatriculation(doc.immatriculation_vehicule ?? "");
    setNomChauffeur(doc.nom_chauffeur ?? "");
    setObservations(doc.observations ?? "");
    setImprimerValorise(doc.imprimer_valorise);
    setLines(
      doc.lignes.map((l) => ({
        localId: l.id,
        commande_ligne_id: l.commande_ligne_id,
        commande_id: l.commande_id ?? doc.commande_id ?? null,
        numero_commande: l.numero_commande ?? doc.commande?.numero_commande ?? null,
        reference_bc_client: l.reference_bc_client ?? doc.commande?.reference_bc_client ?? null,
        article_id: l.article_id,
        code_article: l.code_article_snapshot,
        designation_fr: l.designation_snapshot_fr,
        designation_complementaire: l.designation_complementaire ?? "",
        unite_code: l.unite_code_snapshot,
        qte_livree: l.qte_livree,
        qte_facturee: l.qte_facturee,
        qte_max_commande: null,
        prix_unitaire_ht: l.prix_unitaire_ht,
        taux_remise_pct: l.taux_remise_pct,
        soumis_fodec: l.soumis_fodec,
        tva_id: l.tva_id,
        tva_code: l.tva_code_snapshot,
        taux_tva: l.taux_tva_theorique,
        numero_serie_lot: l.numero_serie_lot ?? ""
      }))
    );
    setHydratedId(`${doc.id}:${doc.version_lock}`);
  }, [doc, hydratedId]);

  // Pre-fill from ?orderId=...
  React.useEffect(() => {
    const ord = sourceOrderQuery.data;
    if (!isNew || !ord || hydratedId === `order:${ord.id}`) return;
    setClientId(ord.client_id);
    setAdresseLivraison(ord.client?.adresse ?? "");
    const prefilled: EditableBlLine[] = [];
    for (const l of ord.lignes) {
      const remMilli =
        tndToMillimes(l.qte_commandee) -
        tndToMillimes(l.qte_livree) -
        tndToMillimes(l.qte_soldee);
      if (remMilli > 0) {
        prefilled.push({
          localId: l.id,
          commande_ligne_id: l.id,
          commande_id: ord.id,
          numero_commande: ord.numero_commande,
          reference_bc_client: ord.reference_bc_client ?? null,
          article_id: l.article_id,
          code_article: l.code_article_snapshot,
          designation_fr: l.designation_snapshot_fr,
          designation_complementaire: l.designation_complementaire ?? "",
          unite_code: l.unite_code_snapshot,
          qte_livree: formatMillimes(remMilli),
          qte_facturee: "0.000",
          qte_max_commande: formatMillimes(remMilli),
          prix_unitaire_ht: l.prix_unitaire_ht,
          taux_remise_pct: l.taux_remise_pct,
          soumis_fodec: l.soumis_fodec,
          tva_id: l.tva_id,
          tva_code: l.tva_code_snapshot,
          taux_tva: l.taux_tva_theorique,
          numero_serie_lot: ""
        });
      }
    }
    if (prefilled.length > 0) {
      setLines(prefilled);
    }
    setHydratedId(`order:${ord.id}`);
  }, [isNew, sourceOrderQuery.data, hydratedId]);

  const selectedCustomer = React.useMemo(
    () => customers.find((c) => c.id === clientId) ?? null,
    [customers, clientId]
  );

  const isReadOnly = !isNew && doc ? doc.statut !== "BROUILLON" : false;
  const isPv = typeDocument === "PV_RECEPTION";

  const liveFiscal: FiscalDocumentResult | null = React.useMemo(() => {
    const validLines = lines.filter(
      (l) => l.article_id && /^\d+(\.\d{1,3})?$/.test(l.qte_livree) && tndToMillimes(l.qte_livree) > 0
    );
    if (validLines.length === 0) return null;

    const customerFiscal: CustomerFiscalProfileInput = selectedCustomer
      ? {
          fodec_exempt: selectedCustomer.fodec_exempt,
          stamp_duty_exempt: selectedCustomer.stamp_duty_exempt,
          vat_suspension:
            selectedCustomer.exonere_tva &&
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
        }
      : { fodec_exempt: false, stamp_duty_exempt: false, vat_suspension: null };

    const fiscalLines: FiscalLineInput[] = validLines.map((l) => ({
      line_id: l.localId,
      quantity: l.qte_livree,
      unit_price_ht_millimes: tndToMillimes(l.prix_unitaire_ht),
      discount: { type: "PERCENT", value: pctToBps(l.taux_remise_pct) },
      fodec_applicable: l.soumis_fodec,
      vat_code: l.tva_code || "TVA-19",
      vat_rate_bps: pctToBps(l.taux_tva)
    }));

    try {
      return calculateDocumentTotals({
        document_type: "DELIVERY_NOTE",
        document_date: dateLivraison,
        tenant_config: {
          currency: "TND",
          fodec_rate_bps: fodecRateBps,
          stamp_duty_millimes: stampDutyMillimes
        },
        customer: customerFiscal,
        lines: fiscalLines
      });
    } catch {
      return null;
    }
  }, [lines, selectedCustomer, dateLivraison, fodecRateBps, stampDutyMillimes]);

  const handleApiError = (error: unknown) => {
    if (error instanceof ApiError) {
      toast.error(t(`errors:api.${error.code}`, { defaultValue: error.message }));
    } else {
      toast.error(t("errors:api.UNKNOWN"));
    }
  };

  const handleSelectArticle = async (localId: string, articleId: string) => {
    const art = articles.find((a) => a.id === articleId);
    if (!art) return;

    setLines((prev) =>
      prev.map((l) =>
        l.localId === localId
          ? {
              ...l,
              article_id: art.id,
              code_article: art.code,
              designation_fr: art.designation_fr,
              unite_code: art.unite?.code ?? "",
              soumis_fodec: art.soumis_fodec
            }
          : l
      )
    );

    if (!clientId) return;
    const currentLine = lines.find((l) => l.localId === localId);
    const qty = currentLine?.qte_livree && tndToMillimes(currentLine.qte_livree) > 0
      ? currentLine.qte_livree
      : "1.000";

    try {
      const resolved = await resolveSalesPricingApi({
        client_id: clientId,
        article_id: art.id,
        date_document: dateLivraison,
        quantite: qty
      });
      setLines((prev) =>
        prev.map((l) =>
          l.localId === localId
            ? {
                ...l,
                prix_unitaire_ht: resolved.prix_unitaire_ht ?? l.prix_unitaire_ht,
                taux_remise_pct: resolved.taux_remise_pct,
                soumis_fodec: resolved.soumis_fodec,
                tva_id: resolved.tva_id,
                tva_code: resolved.tva_code,
                taux_tva: resolved.taux_tva,
                unite_code: resolved.unite_code
              }
            : l
        )
      );
    } catch {
      // Keep manual editing available
    }
  };

  const linkedOrdersSummary = React.useMemo(() => {
    const map = new Map<
      string,
      { id: string; numero_commande: string; reference_bc_client: string | null }
    >();
    if (doc?.commandes_liees) {
      for (const c of doc.commandes_liees) {
        map.set(c.id, {
          id: c.id,
          numero_commande: c.numero_commande,
          reference_bc_client: c.reference_bc_client ?? null
        });
      }
    }
    for (const l of lines) {
      if (l.commande_id && l.numero_commande && !map.has(l.commande_id)) {
        map.set(l.commande_id, {
          id: l.commande_id,
          numero_commande: l.numero_commande,
          reference_bc_client: l.reference_bc_client
        });
      }
    }
    return Array.from(map.values());
  }, [doc?.commandes_liees, lines]);

  const handleImportOrderLines = (selections: ImportedDeliverableLineSelection[]) => {
    const imported: EditableBlLine[] = selections.map(({ line, qte_livree }) => ({
      localId: crypto.randomUUID(),
      commande_ligne_id: line.commande_ligne_id,
      commande_id: line.commande_id,
      numero_commande: line.numero_commande,
      reference_bc_client: line.reference_bc_client,
      article_id: line.article_id,
      code_article: line.code_article_snapshot,
      designation_fr: line.designation_snapshot_fr,
      designation_complementaire: line.designation_complementaire ?? "",
      unite_code: line.unite_code_snapshot,
      qte_livree,
      qte_facturee: "0.000",
      qte_max_commande: line.qte_restante_a_livrer,
      prix_unitaire_ht: line.prix_unitaire_ht,
      taux_remise_pct: line.taux_remise_pct,
      soumis_fodec: line.soumis_fodec,
      tva_id: line.tva_id,
      tva_code: line.tva_code_snapshot,
      taux_tva: line.taux_tva_theorique,
      numero_serie_lot: ""
    }));
    setLines((prev) => {
      const nonEmpty = prev.filter((l) => Boolean(l.article_id));
      return [...nonEmpty, ...imported];
    });
  };

  const handleSave = async () => {
    const validLines = lines.filter((l) => l.article_id && tndToMillimes(l.qte_livree) > 0);
    if (!clientId || validLines.length === 0) {
      toast.error(t("errors:api.VALIDATION_ERROR"));
      return;
    }

    const allFromInitialOrder =
      Boolean(fromOrderId) && validLines.every((l) => l.commande_id === fromOrderId);

    try {
      if (isNew && fromOrderId && allFromInitialOrder) {
        const created = await createFromOrderMutation.mutateAsync({
          orderId: fromOrderId,
          payload: {
            type_document: typeDocument,
            date_livraison: dateLivraison,
            adresse_livraison: isPv ? null : adresseLivraison || null,
            transporteur: isPv ? null : transporteur || null,
            immatriculation_vehicule: isPv ? null : immatriculation || null,
            nom_chauffeur: isPv ? null : nomChauffeur || null,
            observations: observations || null,
            imprimer_valorise: imprimerValorise,
            lignes: validLines
              .filter((l) => Boolean(l.commande_ligne_id))
              .map((l) => ({
                commande_ligne_id: l.commande_ligne_id!,
                qte_livree: l.qte_livree,
                numero_serie_lot: isPv ? null : l.numero_serie_lot || null,
                designation_complementaire: l.designation_complementaire || null
              }))
          }
        });
        toast.success(t("sales:deliveryNotes.toasts.createdFromOrder"));
        navigate(`/sales/delivery-notes/${created.id}`, { replace: true });
      } else if (isNew) {
        const created = await createMutation.mutateAsync({
          type_document: typeDocument,
          client_id: clientId,
          depot_id: depotId || null,
          date_livraison: dateLivraison,
          adresse_livraison: isPv ? null : adresseLivraison || null,
          transporteur: isPv ? null : transporteur || null,
          immatriculation_vehicule: isPv ? null : immatriculation || null,
          nom_chauffeur: isPv ? null : nomChauffeur || null,
          observations: observations || null,
          imprimer_valorise: imprimerValorise,
          lignes: validLines.map((l) => ({
            article_id: l.article_id,
            commande_ligne_id: l.commande_ligne_id,
            designation_complementaire: l.designation_complementaire || null,
            qte_livree: l.qte_livree,
            prix_unitaire_ht: l.prix_unitaire_ht,
            discount_type: "PERCENT",
            taux_remise_pct: Number(l.taux_remise_pct || "0"),
            ...(l.tva_id ? { tva_id: l.tva_id } : {}),
            numero_serie_lot: isPv ? null : l.numero_serie_lot || null
          }))
        });
        toast.success(t("sales:deliveryNotes.toasts.created"));
        navigate(`/sales/delivery-notes/${created.id}`, { replace: true });
      } else if (id && doc) {
        await updateMutation.mutateAsync({
          id,
          payload: {
            type_document: typeDocument,
            depot_id: depotId || null,
            date_livraison: dateLivraison,
            adresse_livraison: isPv ? null : adresseLivraison || null,
            transporteur: isPv ? null : transporteur || null,
            immatriculation_vehicule: isPv ? null : immatriculation || null,
            nom_chauffeur: isPv ? null : nomChauffeur || null,
            observations: observations || null,
            imprimer_valorise: imprimerValorise,
            version_lock: doc.version_lock,
            lignes: validLines.map((l) => ({
              article_id: l.article_id,
              commande_ligne_id: l.commande_ligne_id,
              designation_complementaire: l.designation_complementaire || null,
              qte_livree: l.qte_livree,
              prix_unitaire_ht: l.prix_unitaire_ht,
              discount_type: "PERCENT",
              taux_remise_pct: Number(l.taux_remise_pct || "0"),
              ...(l.tva_id ? { tva_id: l.tva_id } : {}),
              numero_serie_lot: isPv ? null : l.numero_serie_lot || null
            }))
          }
        });
        toast.success(t("sales:deliveryNotes.toasts.updated"));
      }
    } catch (error) {
      handleApiError(error);
    }
  };

  const handleValidate = async () => {
    if (!id) return;
    try {
      const validated = await validateMutation.mutateAsync(id);
      toast.success(
        t("sales:deliveryNotes.toasts.validated", { numero: validated.numero_bl })
      );
      notifyStockWarnings(validated.warnings, t);
    } catch (error) {
      toast.error(formatSalesApiError(error, t));
    }
  };

  const handleInvoice = async () => {
    if (!id) return;
    try {
      const invoice = await invoiceFromBlsMutation.mutateAsync({ deliveryNoteIds: [id] });
      toast.success(t("sales:deliveryNotes.toasts.invoiced"));
      navigate(`/sales/invoices/${invoice.id}`);
    } catch (error) {
      handleApiError(error);
    }
  };

  const handleCancel = async (motif: string) => {
    if (!id) return;
    try {
      await cancelMutation.mutateAsync({ id, motif_annulation: motif });
      toast.success(t("sales:deliveryNotes.toasts.cancelled"));
      setCancelOpen(false);
    } catch (error) {
      handleApiError(error);
    }
  };

  if (!isNew && detailQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!isNew && detailQuery.isError) {
    return <ErrorState onRetry={() => void detailQuery.refetch()} />;
  }

  const currentStep =
    !doc || doc.statut === "BROUILLON"
      ? 1
      : doc.statut === "VALIDE" || doc.statut === "FACTURE_PARTIELLEMENT"
        ? 2
        : doc.statut === "FACTURE"
          ? 3
          : 0;

  const isSaving =
    createMutation.isPending || createFromOrderMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-5 pb-16">
      {/* Sticky Topbar */}
      <div className="sticky top-0 z-20 -mx-4 border-b border-border bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => navigate("/sales/delivery-notes")}
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
            </Button>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-foreground tabular-nums" dir="ltr">
                  {doc ? doc.numero_bl : t("sales:deliveryNotes.workspace.newTitle")}
                </h1>
                {doc && <DeliveryNoteStatusBadge status={doc.statut} />}
                {(doc?.commande ?? sourceOrderQuery.data) && (
                  <Link
                    to={`/sales/orders/${(doc?.commande ?? sourceOrderQuery.data)!.id}`}
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-muted px-2 py-0.5 text-xs font-medium text-primary hover:underline tabular-nums"
                    dir="ltr"
                  >
                    {(doc?.commande ?? sourceOrderQuery.data)!.numero_commande}
                  </Link>
                )}
              </div>

              {/* Stepper */}
              {currentStep > 0 && (
                <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                  <span className={cn(currentStep >= 1 && "font-semibold text-primary")}>
                    1. {t("sales:deliveryNotes.workspace.stepper.draft")}
                  </span>
                  <span>→</span>
                  <span className={cn(currentStep >= 2 && "font-semibold text-primary")}>
                    2. {t("sales:deliveryNotes.workspace.stepper.validated")}
                  </span>
                  <span>→</span>
                  <span className={cn(currentStep >= 3 && "font-semibold text-emerald-600")}>
                    3. {t("sales:deliveryNotes.workspace.stepper.invoiced")}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isReadOnly && canWrite && (
              <Button type="button" onClick={() => void handleSave()} disabled={isSaving}>
                {isSaving ? (
                  <Loader2 className="me-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="me-1.5 h-4 w-4" />
                )}
                {t("sales:deliveryNotes.actions.save")}
              </Button>
            )}

            {doc?.statut === "BROUILLON" && canValidate && (
              <Button
                type="button"
                variant="secondary"
                disabled={validateMutation.isPending}
                onClick={() => void handleValidate()}
              >
                {validateMutation.isPending ? (
                  <Loader2 className="me-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="me-1.5 h-4 w-4 text-emerald-600" />
                )}
                {t("sales:deliveryNotes.actions.validate")}
              </Button>
            )}

            {doc &&
              (doc.statut === "VALIDE" || doc.statut === "FACTURE_PARTIELLEMENT") &&
              canCreateInvoice && (
                <Button
                  type="button"
                  disabled={invoiceFromBlsMutation.isPending}
                  onClick={() => void handleInvoice()}
                >
                  {invoiceFromBlsMutation.isPending ? (
                    <Loader2 className="me-1.5 h-4 w-4 animate-spin" />
                  ) : (
                    <Receipt className="me-1.5 h-4 w-4" />
                  )}
                  {t("sales:deliveryNotes.actions.invoiceSingle")}
                </Button>
              )}

            {doc && doc.statut === "VALIDE" && doc.factures_liees.length === 0 && canCancel && (
              <Button
                type="button"
                variant="destructive"
                onClick={() => setCancelOpen(true)}
              >
                <Ban className="me-1.5 h-4 w-4" />
                {t("sales:deliveryNotes.actions.cancel")}
              </Button>
            )}

            {clientId && (
        <ImportOrderLinesDialog
          open={importOrdersOpen}
          onOpenChange={setImportOrdersOpen}
          clientId={clientId}
          existingOrderLineIds={lines
            .map((l) => l.commande_ligne_id)
            .filter((oid): oid is string => Boolean(oid))}
          onImport={handleImportOrderLines}
        />
      )}

      {doc && (
              <Button type="button" variant="outline" onClick={() => setPdfOpen(true)}>
                <FileText className="me-1.5 h-4 w-4" />
                {t("sales:deliveryNotes.actions.pdfPreview")}
              </Button>
            )}
          </div>
        </div>
      </div>

      {!isReadOnly && <RequiredFieldsLegend />}

      {doc && doc.documentsLies ? (
        <LinkedDocumentsBar documentsLies={doc.documentsLies} />
      ) : null}

      {/* Mode Switch + Header Card */}
      <Card>
        <CardContent className="space-y-5 p-5">
          {/* Switch Bon de Livraison vs PV de Réception */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
            <div className="space-y-1">
              <Label>{t("sales:deliveryNotes.workspace.modeLabel")}</Label>
              <div className="inline-flex rounded-lg border border-border bg-muted p-1">
                <Button
                  type="button"
                  size="sm"
                  disabled={isReadOnly}
                  variant={typeDocument === "BON_LIVRAISON" ? "default" : "ghost"}
                  onClick={() => setTypeDocument("BON_LIVRAISON")}
                >
                  <Truck className="me-1.5 h-4 w-4" />
                  {t("sales:deliveryNotes.types.BON_LIVRAISON")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={isReadOnly}
                  variant={typeDocument === "PV_RECEPTION" ? "default" : "ghost"}
                  onClick={() => setTypeDocument("PV_RECEPTION")}
                >
                  <ClipboardCheck className="me-1.5 h-4 w-4" />
                  {t("sales:deliveryNotes.types.PV_RECEPTION")}
                </Button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Switch
                id="bl-imprimer-valorise"
                checked={imprimerValorise}
                disabled={isReadOnly}
                onCheckedChange={setImprimerValorise}
              />
              <Label htmlFor="bl-imprimer-valorise" className="cursor-pointer text-sm">
                {t("sales:deliveryNotes.workspace.imprimerValorise")}
              </Label>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label required={!isReadOnly}>{t("sales:deliveryNotes.workspace.client")}</Label>
              <CustomerCombobox
                customers={customers}
                value={clientId}
                disabled={isReadOnly || !isNew || Boolean(fromOrderId)}
                onSelect={(c) => {
                  setClientId(c.id);
                  if (!adresseLivraison) {
                    setAdresseLivraison(c.adresse ?? "");
                  }
                }}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bl-date" required={!isReadOnly}>
                {t("sales:deliveryNotes.workspace.dateLivraison")}
              </Label>
              <Input
                id="bl-date"
                type="date"
                dir="ltr"
                disabled={isReadOnly}
                aria-required="true"
                value={dateLivraison}
                onChange={(e) => setDateLivraison(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bl-warehouse">{t("sales:stock.warehouseLabel")}</Label>
              <WarehouseCombobox
                id="bl-warehouse"
                warehouses={warehousesQuery.data ?? []}
                value={depotId}
                disabled={isReadOnly}
                onChange={(nextId) => setDepotId(nextId)}
              />
            </div>
          </div>

          {/* Logistics section — shown ONLY in BON_LIVRAISON mode */}
          {!isPv && (
            <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t("sales:deliveryNotes.workspace.logisticsSection")}
              </p>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5 lg:col-span-2">
                  <Label htmlFor="bl-adresse">
                    {t("sales:deliveryNotes.workspace.adresseLivraison")}
                  </Label>
                  <Input
                    id="bl-adresse"
                    disabled={isReadOnly}
                    value={adresseLivraison}
                    onChange={(e) => setAdresseLivraison(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bl-transporteur">
                    {t("sales:deliveryNotes.workspace.transporteur")}
                  </Label>
                  <Input
                    id="bl-transporteur"
                    disabled={isReadOnly}
                    value={transporteur}
                    onChange={(e) => setTransporteur(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bl-immat">
                    {t("sales:deliveryNotes.workspace.immatriculation")}
                  </Label>
                  <Input
                    id="bl-immat"
                    dir="ltr"
                    disabled={isReadOnly}
                    value={immatriculation}
                    onChange={(e) => setImmatriculation(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="bl-chauffeur">
                    {t("sales:deliveryNotes.workspace.chauffeur")}
                  </Label>
                  <Input
                    id="bl-chauffeur"
                    disabled={isReadOnly}
                    value={nomChauffeur}
                    onChange={(e) => setNomChauffeur(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Linked Orders (Single or Multi-Order BL) */}
          {linkedOrdersSummary.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-muted-foreground">
                {t("sales:deliveryNotes.workspace.linkedOrders")} :
              </span>
              {linkedOrdersSummary.map((ord) => (
                <Link
                  key={ord.id}
                  to={`/sales/orders/${ord.id}`}
                  className="inline-flex items-center gap-1.5 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-sky-700 hover:underline dark:text-sky-300 tabular-nums"
                  dir="ltr"
                >
                  <span>{ord.numero_commande}</span>
                  {ord.reference_bc_client && (
                    <span className="text-muted-foreground">({ord.reference_bc_client})</span>
                  )}
                </Link>
              ))}
            </div>
          )}

          {/* Linked Invoices if any */}
          {doc && doc.factures_liees.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-muted-foreground">
                {t("sales:deliveryNotes.workspace.linkedInvoices")} :
              </span>
              {doc.factures_liees.map((inv) => (
                <Link
                  key={inv.facture_id}
                  to={`/sales/invoices/${inv.facture_id}`}
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-700 hover:underline dark:text-emerald-400 tabular-nums"
                  dir="ltr"
                >
                  {inv.reference_facture} ({inv.date_facture})
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Lines Grid */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
          <CardTitle className="text-base">
            {t("sales:deliveryNotes.workspace.linesSection")}
          </CardTitle>
          {!isReadOnly && (
            <div className="flex flex-wrap items-center gap-2">
              {clientId && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setImportOrdersOpen(true)}
                >
                  <PackagePlus className="me-1.5 h-4 w-4" />
                  {t("sales:deliveryNotes.actions.importFromOrders")}
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setLines((prev) => [...prev, createEmptyLine()])}
              >
                <Plus className="me-1.5 h-4 w-4" />
                {t("sales:deliveryNotes.actions.addLine")}
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-y border-border bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-start">
                    {t("sales:deliveryNotes.workspace.article")}
                    {!isReadOnly && <RequiredMark />}
                  </th>
                  <th className="w-28 px-2 py-2 text-end">
                    {t("sales:deliveryNotes.workspace.qteLivree")}
                    {!isReadOnly && <RequiredMark />}
                  </th>
                  <th className="w-24 px-2 py-2 text-end">{t("sales:deliveryNotes.workspace.qteFacturee")}</th>
                  {!isPv && (
                    <th className="w-40 px-2 py-2 text-start">
                      {t("sales:deliveryNotes.workspace.serialLot")}
                    </th>
                  )}
                  <th className="w-28 px-2 py-2 text-end">{t("sales:deliveryNotes.workspace.puHt")}</th>
                  <th className="w-20 px-2 py-2 text-end">{t("sales:deliveryNotes.workspace.remisePct")}</th>
                  <th className="w-28 px-3 py-2 text-end">{t("sales:deliveryNotes.workspace.netHt")}</th>
                  {!isReadOnly && <th className="w-10 px-2 py-2" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {lines.map((line, index) => {
                  const calcLine = liveFiscal?.lines.find((fl) => fl.line_id === line.localId);
                  return (
                    <tr key={line.localId} className="align-top">
                      <td className="min-w-[240px] px-3 py-2">
                        {isReadOnly || line.commande_ligne_id ? (
                          <div>
                            <div className="font-medium text-foreground">
                              <span dir="ltr" className="me-1.5 font-mono text-xs text-muted-foreground">
                                {line.code_article}
                              </span>
                              {line.designation_fr}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              {line.numero_commande && (
                                <Badge
                                  variant="secondary"
                                  className="font-mono text-[10px] tabular-nums"
                                  dir="ltr"
                                >
                                  {line.numero_commande}
                                  {line.reference_bc_client ? ` · ${line.reference_bc_client}` : ""}
                                </Badge>
                              )}
                              {line.qte_max_commande && (
                                <Badge variant="outline" className="text-[10px] tabular-nums" dir="ltr">
                                  Max: {line.qte_max_commande}
                                </Badge>
                              )}
                            </div>
                          </div>
                        ) : (
                          <ArticleCombobox
                            articles={articles}
                            value={line.article_id}
                            onSelect={(a) => void handleSelectArticle(line.localId, a.id)}
                          />
                        )}
                      </td>

                      <td className="px-2 py-2">
                        <Input
                          type="text"
                          dir="ltr"
                          disabled={isReadOnly}
                          aria-required="true"
                          value={line.qte_livree}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((l) =>
                                l.localId === line.localId ? { ...l, qte_livree: e.target.value } : l
                              )
                            )
                          }
                          className="text-end tabular-nums"
                        />
                        {!isReadOnly &&
                          depotId &&
                          line.article_id &&
                          (articleById.get(line.article_id)?.mode_gestion_stock ?? "NON_STOCKE") !==
                            "NON_STOCKE" && (() => {
                            const availStr = availableByArticleId.get(line.article_id) ?? "0.000";
                            const isInsufficient =
                              tndToMillimes(line.qte_livree) > tndToMillimes(availStr);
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

                      <td className="px-2 py-3 text-end text-xs text-muted-foreground tabular-nums" dir="ltr">
                        {line.qte_facturee}
                      </td>

                      {!isPv && (
                        <td className="px-2 py-2">
                          <Input
                            type="text"
                            dir="ltr"
                            disabled={isReadOnly}
                            value={line.numero_serie_lot}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.localId === line.localId
                                    ? { ...l, numero_serie_lot: e.target.value }
                                    : l
                                )
                              )
                            }
                            placeholder="SN / Lot"
                          />
                        </td>
                      )}

                      <td className="px-2 py-2">
                        <Input
                          type="text"
                          dir="ltr"
                          disabled={isReadOnly || Boolean(line.commande_ligne_id)}
                          value={line.prix_unitaire_ht}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((l) =>
                                l.localId === line.localId
                                  ? { ...l, prix_unitaire_ht: e.target.value }
                                  : l
                              )
                            )
                          }
                          className="text-end tabular-nums"
                        />
                      </td>

                      <td className="px-2 py-2">
                        <Input
                          type="text"
                          dir="ltr"
                          disabled={isReadOnly || Boolean(line.commande_ligne_id)}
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
                          onKeyDown={(e) => {
                            if (
                              e.key === "Enter" &&
                              !isReadOnly &&
                              !line.commande_ligne_id &&
                              index === lines.length - 1
                            ) {
                              e.preventDefault();
                              setLines((prev) => [...prev, createEmptyLine()]);
                            }
                          }}
                          className="text-end tabular-nums"
                        />
                      </td>

                      <td className="px-3 py-3 text-end font-medium tabular-nums" dir="ltr">
                        {calcLine ? formatMillimes(calcLine.net_ht_millimes) : "0.000"}
                      </td>

                      {!isReadOnly && (
                        <td className="px-2 py-2">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            disabled={lines.length <= 1}
                            onClick={() =>
                              setLines((prev) => prev.filter((l) => l.localId !== line.localId))
                            }
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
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

      {/* Observations & Collapsible Valued Summary */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-2 p-4">
            <Label htmlFor="bl-observations">
              {t("sales:deliveryNotes.workspace.observations")}
            </Label>
            <Textarea
              id="bl-observations"
              rows={4}
              disabled={isReadOnly}
              value={observations}
              onChange={(e) => setObservations(e.target.value)}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between py-3">
            <CardTitle className="text-sm font-semibold">
              {t("sales:deliveryNotes.workspace.summaryTitle")}
            </CardTitle>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setShowSummary((s) => !s)}
            >
              {showSummary ? (
                <>
                  <ChevronUp className="me-1 h-4 w-4" />
                  {t("sales:deliveryNotes.workspace.hideSummary")}
                </>
              ) : (
                <>
                  <ChevronDown className="me-1 h-4 w-4" />
                  {t("sales:deliveryNotes.workspace.showSummary")}
                </>
              )}
            </Button>
          </CardHeader>
          {showSummary && (
            <CardContent className="space-y-2 pt-0 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Net HT</span>
                <span className="font-medium tabular-nums" dir="ltr">
                  {liveFiscal ? formatMillimes(liveFiscal.totals.total_net_ht_millimes) : doc?.montant_ht ?? "0.000"} TND
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">FODEC</span>
                <span className="font-medium tabular-nums" dir="ltr">
                  {liveFiscal ? formatMillimes(liveFiscal.totals.total_fodec_millimes) : doc?.montant_fodec ?? "0.000"} TND
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">TVA</span>
                <span className="font-medium tabular-nums" dir="ltr">
                  {liveFiscal ? formatMillimes(liveFiscal.totals.total_vat_millimes) : doc?.montant_tva ?? "0.000"} TND
                </span>
              </div>
              <Separator />
              <div className="flex justify-between text-base font-bold">
                <span>Total TTC</span>
                <span className="tabular-nums" dir="ltr">
                  {liveFiscal ? formatMillimes(liveFiscal.totals.total_ttc_millimes) : doc?.montant_ttc ?? "0.000"} TND
                </span>
              </div>
            </CardContent>
          )}
        </Card>
      </div>

      {clientId && (
        <ImportOrderLinesDialog
          open={importOrdersOpen}
          onOpenChange={setImportOrdersOpen}
          clientId={clientId}
          existingOrderLineIds={lines
            .map((l) => l.commande_ligne_id)
            .filter((oid): oid is string => Boolean(oid))}
          onImport={handleImportOrderLines}
        />
      )}

      {doc && (
        <>
          <CancelDeliveryNoteDialog
            open={cancelOpen}
            onOpenChange={setCancelOpen}
            numeroBl={doc.numero_bl}
            isPending={cancelMutation.isPending}
            onConfirm={(motif) => void handleCancel(motif)}
          />

          <DeliveryNotePdfPreviewSheet
            open={pdfOpen}
            onOpenChange={setPdfOpen}
            deliveryNoteId={doc.id}
            numeroBl={doc.numero_bl}
            initialValued={doc.imprimer_valorise}
          />
        </>
      )}
    </div>
  );
}
