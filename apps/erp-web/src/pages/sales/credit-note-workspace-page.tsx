import * as React from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileText,
  Info,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Send,
  Trash2
} from "lucide-react";
import { toast } from "sonner";
import {
  amountToWordsTnd,
  calculateDocumentTotals,
  type FiscalLineInput
} from "@repo/fiscal-tn";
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
  Skeleton,
  Switch,
  cn
} from "@repo/ui";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import { WarehouseCombobox } from "../../components/warehouse-combobox.js";
import { LinkedDocumentsBar } from "../../components/document-links/linked-documents-bar.js";
import { Can } from "../../features/auth/can.js";
import { useWarehousesQuery } from "../../features/inventory/hooks.js";
import { formatSalesApiError } from "../../features/sales/stock-error-helper.js";
import { useCustomersQuery } from "../../features/referentials/customers-hooks.js";
import { useGeneralParametersQuery } from "../../features/referentials/parameters-hooks.js";
import { useReasonsDunningQuery } from "../../features/referentials/reasons-dunning-hooks.js";
import type { Customer } from "../../features/referentials/types.js";
import { useVatRatesQuery } from "../../features/referentials/vat-hooks.js";
import {
  CreditNotePdfPreviewSheet,
  ReopenCreditNoteSourcesDialog,
  ValidateCreditNoteConfirmDialog
} from "../../features/sales/components/credit-note-modals.js";
import {
  CreditNoteStatusBadge,
  CreditNoteTypeBadge
} from "../../features/sales/components/credit-note-status-badge.js";
import { CustomerCombobox } from "../../features/sales/components/quote-comboboxes.js";
import {
  useCreateCreditNoteMutation,
  useCreditNoteDetailQuery,
  useReopenCreditNoteSourcesMutation,
  useSubmitCreditNoteMutation,
  useUpdateCreditNoteMutation,
  useValidateCreditNoteMutation
} from "../../features/sales/credit-notes-hooks.js";
import {
  useInvoiceDetailQuery,
  useInvoicesListQuery
} from "../../features/sales/invoices-hooks.js";
import type {
  CreditNoteLinkedDeliveryNoteDto,
  CreditNoteLinkedOrderDto,
  CreditNoteLinkedQuoteDto,
  CreditNoteNature,
  CreditNoteType,
  DeliveryNoteStatus,
  LineDiscountType,
  OrderStatus,
  QuoteStatus,
  SalesInvoiceDto
} from "../../features/sales/types.js";
import { ApiError } from "../../lib/api-client.js";

interface EditableCreditNoteLine {
  localId: string;
  facture_id: string | null;
  facture_ligne_id: string | null;
  article_id: string | null;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  designation_complementaire: string;
  unite_code_snapshot: string;
  quantite: string;
  max_quantite: string | null;
  prix_unitaire_ht: string;
  discount_type: LineDiscountType;
  taux_remise_pct: string;
  remise_fixe_tnd: string;
  soumis_fodec: boolean;
  tva_id: string;
}

interface EditableAllocation {
  facture_id: string;
  reference_facture: string;
  date_facture: string;
  net_a_payer_ttc: string;
  reliquat_avant: string;
  montant_impute_tnd: string;
  timbre_fiscal_applique: boolean;
  has_reopenable_source: boolean;
  delivery_notes: CreditNoteLinkedDeliveryNoteDto[];
  orders: CreditNoteLinkedOrderDto[];
  quotes: CreditNoteLinkedQuoteDto[];
}

function makeLocalId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function tndToMillimes(raw: string): bigint {
  const cleaned = raw.trim().replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return 0n;
  const neg = cleaned.startsWith("-");
  const abs = neg ? cleaned.slice(1) : cleaned;
  const [i = "0", f = ""] = abs.split(".");
  const res = BigInt(i) * 1000n + BigInt(f.padEnd(3, "0").slice(0, 3));
  return neg ? -res : res;
}

function millimesToTnd(m: bigint): string {
  const neg = m < 0n;
  const abs = neg ? -m : m;
  const i = abs / 1000n;
  const f = (abs % 1000n).toString().padStart(3, "0");
  return `${neg ? "-" : ""}${i.toString()}.${f}`;
}

function pctToBps(raw: string): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(10_000, Math.round(n * 100));
}

function clampNonNegativeTnd(a: string, b: string): string {
  const diff = tndToMillimes(a) - tndToMillimes(b);
  return millimesToTnd(diff > 0n ? diff : 0n);
}

export function CreditNoteWorkspacePage() {
  const { id } = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const isNew = !id;
  const prefillInvoiceId = isNew ? searchParams.get("invoiceId") ?? undefined : undefined;
  const prefillTypeParam = searchParams.get("type");
  const initialType: CreditNoteType =
    prefillTypeParam === "FULL" || prefillTypeParam === "PARTIAL"
      ? prefillTypeParam
      : "PARTIAL";

  const { t, i18n } = useTranslation(["sales", "common", "errors"]);
  const lang = i18n.language === "ar" ? "ar" : "fr";
  const navigate = useNavigate();

  // Queries
  const detailQuery = useCreditNoteDetailQuery(id, !isNew);
  const prefillInvoiceQuery = useInvoiceDetailQuery(prefillInvoiceId, Boolean(prefillInvoiceId));
  const customersQuery = useCustomersQuery({ limit: 100 });
  const vatRatesQuery = useVatRatesQuery({ statut: "ACTIF" });
  const reasonsQuery = useReasonsDunningQuery({ statut: "ACTIF" });
  const paramsQuery = useGeneralParametersQuery({});
  const warehousesQuery = useWarehousesQuery({ statut: "ACTIF" });

  // Mutations
  const createMutation = useCreateCreditNoteMutation();
  const updateMutation = useUpdateCreditNoteMutation();
  const submitMutation = useSubmitCreditNoteMutation();
  const validateMutation = useValidateCreditNoteMutation();
  const reopenSourcesMutation = useReopenCreditNoteSourcesMutation();

  // Form State
  const [clientId, setClientId] = React.useState("");
  const [dateAvoir, setDateAvoir] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [typeAvoir, setTypeAvoir] = React.useState<CreditNoteType>(initialType);
  const [natureAvoir, setNatureAvoir] = React.useState<CreditNoteNature>("QUANTITATIF");
  const [motifId, setMotifId] = React.useState("");
  const [commentaireMotif, setCommentaireMotif] = React.useState("");
  const [rembourserTimbre, setRembourserTimbre] = React.useState(initialType === "FULL");
  const [reintegrerStock, setReintegrerStock] = React.useState(false);
  const [depotId, setDepotId] = React.useState("");
  const [reouvrirSource, setReouvrirSource] = React.useState(false);
  const [notes, setNotes] = React.useState("");
  const [allocations, setAllocations] = React.useState<EditableAllocation[]>([]);
  const [lines, setLines] = React.useState<EditableCreditNoteLine[]>([]);
  const [selectedInvoiceToAdd, setSelectedInvoiceToAdd] = React.useState("");
  const [hydratedKey, setHydratedKey] = React.useState<string | null>(null);

  // Modals
  const [validateDialogOpen, setValidateDialogOpen] = React.useState(false);
  const [reopenDialogOpen, setReopenDialogOpen] = React.useState(false);
  const [pdfOpen, setPdfOpen] = React.useState(false);

  // Client's validated invoices for allocation selector
  const clientInvoicesQuery = useInvoicesListQuery(
    {
      ...(clientId ? { clientId } : {}),
      statutFacture: "VALIDEE",
      limit: 100
    },
    Boolean(clientId)
  );

  const creditNote = detailQuery.data;
  const isReadOnly = !isNew && creditNote !== undefined && creditNote.statut !== "EN_COURS";
  const isFullLockedLines = typeAvoir === "FULL";

  const customers: Customer[] = customersQuery.data?.data ?? [];
  const selectedCustomer = React.useMemo(
    () => customers.find((c) => c.id === clientId) ?? null,
    [customers, clientId]
  );

  const vatRates = vatRatesQuery.data ?? [];
  const defaultVatId = vatRates[0]?.id ?? "";
  const reasons = reasonsQuery.data ?? [];

  // Tenant fiscal params
  const tenantFiscalConfig = React.useMemo(() => {
    const list = paramsQuery.data ?? [];
    const fodecParam = list.find((p) => p.code === "FODEC_RATE_BPS");
    const stampParam = list.find((p) => p.code === "STAMP_DUTY_MILLIMES");
    return {
      currency: "TND" as const,
      fodec_rate_bps: fodecParam?.valeur_numerique ? Number(fodecParam.valeur_numerique) : 100,
      stamp_duty_millimes: stampParam?.valeur_numerique
        ? Number(stampParam.valeur_numerique)
        : 1000
    };
  }, [paramsQuery.data]);

  // Hydrate from existing credit note
  React.useEffect(() => {
    if (!creditNote || hydratedKey === `cn:${creditNote.id}:${creditNote.version_lock}`) return;
    setClientId(creditNote.client_id);
    setDateAvoir(creditNote.date_avoir);
    setTypeAvoir(creditNote.type_avoir);
    setNatureAvoir(creditNote.nature_avoir);
    setMotifId(creditNote.motif_id);
    setCommentaireMotif(creditNote.commentaire_motif ?? "");
    setRembourserTimbre(creditNote.rembourser_timbre);
    setReintegrerStock(
      Boolean(creditNote.reintegrer_stock ?? creditNote.reintegrerStock ?? false)
    );
    setDepotId(creditNote.depot_id ?? "");
    setReouvrirSource(
      Boolean(
        creditNote.reouvrir_source_pour_refacturation ??
          creditNote.reouvrirSourcePourRefacturation ??
          false
      )
    );
    setNotes(creditNote.notes ?? "");
    setAllocations(
      creditNote.factures.map((f) => ({
        facture_id: f.facture_id,
        reference_facture: f.reference_facture ?? f.facture_id,
        date_facture: f.date_facture ?? "",
        net_a_payer_ttc: f.net_a_payer_ttc ?? "0.000",
        reliquat_avant: f.reliquat_tnd ?? "0.000",
        montant_impute_tnd: f.montant_impute_tnd,
        timbre_fiscal_applique: creditNote.rembourser_timbre,
        has_reopenable_source: Boolean(f.has_reopenable_source),
        delivery_notes: f.delivery_notes ?? [],
        orders: f.orders ?? [],
        quotes: f.quotes ?? []
      }))
    );
    setLines(
      creditNote.lignes.map((l) => ({
        localId: l.id,
        facture_id: l.facture_id,
        facture_ligne_id: l.facture_ligne_id,
        article_id: l.article_id,
        code_article_snapshot: l.code_article_snapshot,
        designation_snapshot_fr: l.designation_snapshot_fr,
        designation_snapshot_ar: l.designation_snapshot_ar,
        designation_complementaire: l.designation_complementaire ?? "",
        unite_code_snapshot: l.unite_code_snapshot,
        quantite: l.quantite,
        max_quantite: null,
        prix_unitaire_ht: l.prix_unitaire_ht,
        discount_type: l.discount_type,
        taux_remise_pct: l.taux_remise_pct,
        remise_fixe_tnd: l.remise_fixe_tnd,
        soumis_fodec: l.soumis_fodec,
        tva_id: l.tva_id
      }))
    );
    setHydratedKey(`cn:${creditNote.id}:${creditNote.version_lock}`);
  }, [creditNote, hydratedKey]);

  // Hydrate from prefillInvoiceId (?invoiceId=...&type=FULL|PARTIAL)
  const applyInvoicePrefill = React.useCallback(
    (inv: SalesInvoiceDto, mode: CreditNoteType) => {
      const invHasSource = Boolean(
        inv.devis_id ||
          inv.commande_id ||
          (inv.delivery_notes && inv.delivery_notes.length > 0) ||
          inv.lignes.some((l) =>
            Boolean(l.devis_ligne_id || l.commande_ligne_id || l.bl_ligne_id)
          )
      );
      const invDeliveryNotes: CreditNoteLinkedDeliveryNoteDto[] = (inv.delivery_notes ?? []).map(
        (dn) => ({
          id: dn.bon_livraison_id,
          numero_bl: dn.numero_bl,
          date_livraison: dn.date_livraison,
          statut: "FACTURE" as DeliveryNoteStatus,
          type_document: dn.type_document
        })
      );
      const invOrders: CreditNoteLinkedOrderDto[] = inv.commande
        ? [
            {
              id: inv.commande.id,
              numero_commande: inv.commande.numero_commande,
              reference_bc_client: inv.commande.reference_bc_client ?? null,
              statut: inv.commande.statut as OrderStatus
            }
          ]
        : [];
      const invQuotes: CreditNoteLinkedQuoteDto[] = inv.devis
        ? [
            {
              id: inv.devis.id,
              numero_devis: inv.devis.numero_devis,
              version_num: inv.devis.version_num,
              statut: "CONVERTI" as QuoteStatus
            }
          ]
        : [];
      setClientId(inv.client_id);
      setTypeAvoir(mode);
      setNatureAvoir("QUANTITATIF");
      setRembourserTimbre(mode === "FULL" ? inv.timbre_fiscal_applique : false);
      setReouvrirSource(false);
      setAllocations([
        {
          facture_id: inv.id,
          reference_facture: inv.reference_facture,
          date_facture: inv.date_facture,
          net_a_payer_ttc: inv.net_a_payer_ttc,
          reliquat_avant: inv.reliquat_tnd,
          montant_impute_tnd: inv.net_a_payer_ttc,
          timbre_fiscal_applique: inv.timbre_fiscal_applique,
          has_reopenable_source: invHasSource,
          delivery_notes: invDeliveryNotes,
          orders: invOrders,
          quotes: invQuotes
        }
      ]);
      setLines(
        inv.lignes.map((l) => ({
          localId: makeLocalId(),
          facture_id: inv.id,
          facture_ligne_id: l.id,
          article_id: l.article_id,
          code_article_snapshot: l.code_article_snapshot,
          designation_snapshot_fr: l.designation_snapshot_fr,
          designation_snapshot_ar: l.designation_snapshot_ar,
          designation_complementaire: l.designation_complementaire ?? "",
          unite_code_snapshot: l.unite_code_snapshot,
          quantite: l.quantite,
          max_quantite: l.quantite,
          prix_unitaire_ht: l.prix_unitaire_ht,
          discount_type: l.discount_type,
          taux_remise_pct: l.taux_remise_pct,
          remise_fixe_tnd: l.remise_fixe_tnd,
          soumis_fodec: l.soumis_fodec,
          tva_id: l.tva_id
        }))
      );
    },
    []
  );

  React.useEffect(() => {
    if (!isNew || !prefillInvoiceQuery.data) return;
    const key = `prefill:${prefillInvoiceQuery.data.id}:${initialType}`;
    if (hydratedKey === key) return;
    applyInvoicePrefill(prefillInvoiceQuery.data, initialType);
    setHydratedKey(key);
  }, [isNew, prefillInvoiceQuery.data, initialType, hydratedKey, applyInvoicePrefill]);

  // Default motif selection if empty and reasons loaded
  React.useEffect(() => {
    if (!motifId && reasons.length > 0 && isNew) {
      const preferred =
        reasons.find((r) => r.categorie_usage === "MOTIF_RECLAMATION") ??
        reasons.find((r) => r.categorie_usage === "MOTIF_REJET") ??
        reasons[0];
      if (preferred) setMotifId(preferred.id);
    }
  }, [motifId, reasons, isNew]);

  // Live fiscal calculation via @repo/fiscal-tn
  const liveFiscal = React.useMemo(() => {
    if (lines.length === 0 || vatRates.length === 0) return null;
    try {
      const vatById = new Map(vatRates.map((v) => [v.id, v]));
      const fiscalLines: FiscalLineInput[] = [];

      for (const l of lines) {
        const vat = vatById.get(l.tva_id) ?? vatRates[0];
        if (!vat) continue;
        const qtyStr = l.quantite.trim();
        if (!/^\d+(\.\d{1,3})?$/.test(qtyStr) || Number(qtyStr) <= 0) continue;

        const puMillimes = Number(tndToMillimes(l.prix_unitaire_ht));
        const discountVal =
          l.discount_type === "PERCENT"
            ? pctToBps(l.taux_remise_pct)
            : l.discount_type === "FIXED"
              ? Number(tndToMillimes(l.remise_fixe_tnd))
              : 0;

        fiscalLines.push({
          line_id: l.localId,
          quantity: qtyStr,
          unit_price_ht_millimes: puMillimes,
          discount: {
            type: l.discount_type,
            value: discountVal
          },
          fodec_applicable: l.soumis_fodec,
          vat_code: vat.code,
          vat_rate_bps: pctToBps(vat.taux)
        });
      }

      if (fiscalLines.length === 0) return null;

      const customerProfile = selectedCustomer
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
                    purchase_order_ref: selectedCustomer.vat_suspension_po_ref ?? undefined,
                    valid_from: selectedCustomer.vat_suspension_valid_from,
                    valid_until: selectedCustomer.vat_suspension_valid_until
                  }
                : null
          }
        : {
            fodec_exempt: false,
            stamp_duty_exempt: false,
            vat_suspension: null
          };

      const originalStampCharged = allocations[0]?.timbre_fiscal_applique ?? true;

      return calculateDocumentTotals({
        document_type: "CREDIT_NOTE",
        document_date: dateAvoir,
        tenant_config: tenantFiscalConfig,
        customer: customerProfile,
        credit_note_options: {
          credit_note_type: typeAvoir,
          original_stamp_duty_charged: originalStampCharged,
          refund_stamp_duty: rembourserTimbre
        },
        lines: fiscalLines
      });
    } catch {
      return null;
    }
  }, [
    lines,
    vatRates,
    selectedCustomer,
    dateAvoir,
    tenantFiscalConfig,
    typeAvoir,
    rembourserTimbre,
    allocations
  ]);

  const totalAvoirMillimes = BigInt(liveFiscal?.totals.total_ttc_millimes ?? 0);
  const totalAvoirTtcStr = millimesToTnd(totalAvoirMillimes);

  // Auto-sync single allocation amount with live total TTC when editable
  React.useEffect(() => {
    if (isReadOnly || allocations.length !== 1 || totalAvoirMillimes <= 0n) return;
    setAllocations((prev) => {
      if (prev.length !== 1) return prev;
      if (prev[0]!.montant_impute_tnd === totalAvoirTtcStr) return prev;
      return [{ ...prev[0]!, montant_impute_tnd: totalAvoirTtcStr }];
    });
  }, [isReadOnly, allocations.length, totalAvoirMillimes, totalAvoirTtcStr]);

  // Validation checks on allocations
  const allocationsSumMillimes = React.useMemo(
    () => allocations.reduce((acc, a) => acc + tndToMillimes(a.montant_impute_tnd), 0n),
    [allocations]
  );

  const hasOverAllocation = React.useMemo(
    () =>
      allocations.some(
        (a) => tndToMillimes(a.montant_impute_tnd) > tndToMillimes(a.reliquat_avant)
      ),
    [allocations]
  );

  const hasAllocationSumMismatch =
    allocations.length > 0 &&
    totalAvoirMillimes > 0n &&
    allocationsSumMillimes !== totalAvoirMillimes;

  const amountInWords = React.useMemo(() => {
    if (!liveFiscal) return "";
    try {
      return amountToWordsTnd(liveFiscal.totals.total_ttc_millimes, lang);
    } catch {
      return "";
    }
  }, [liveFiscal, lang]);

  // Available validated invoices to add
  const availableInvoices = React.useMemo(() => {
    const list = clientInvoicesQuery.data?.data ?? [];
    const allocatedIds = new Set(allocations.map((a) => a.facture_id));
    return list.filter(
      (inv) =>
        inv.statut_facture === "VALIDEE" &&
        tndToMillimes(inv.reliquat_tnd) > 0n &&
        !allocatedIds.has(inv.id)
    );
  }, [clientInvoicesQuery.data, allocations]);

  const hasReopenableSource = React.useMemo(
    () => allocations.some((a) => a.has_reopenable_source),
    [allocations]
  );
  const isFinancialPartial = typeAvoir === "PARTIAL" && natureAvoir === "FINANCIER";
  const canReopenSource = hasReopenableSource && !isFinancialPartial;

  React.useEffect(() => {
    if (!isReadOnly && !canReopenSource && reouvrirSource) {
      setReouvrirSource(false);
    }
  }, [isReadOnly, canReopenSource, reouvrirSource]);

  const linkedDeliveryNotes = React.useMemo(() => {
    const map = new Map<string, CreditNoteLinkedDeliveryNoteDto>();
    for (const alloc of allocations) {
      for (const dn of alloc.delivery_notes) {
        if (!map.has(dn.id)) {
          map.set(dn.id, dn);
        }
      }
    }
    return Array.from(map.values());
  }, [allocations]);

  const linkedOrders = React.useMemo(() => {
    const map = new Map<string, CreditNoteLinkedOrderDto>();
    for (const alloc of allocations) {
      for (const ord of alloc.orders) {
        if (!map.has(ord.id)) {
          map.set(ord.id, ord);
        }
      }
    }
    return Array.from(map.values());
  }, [allocations]);

  const linkedQuotes = React.useMemo(() => {
    const map = new Map<string, CreditNoteLinkedQuoteDto>();
    for (const alloc of allocations) {
      for (const q of alloc.quotes) {
        if (!map.has(q.id)) {
          map.set(q.id, q);
        }
      }
    }
    return Array.from(map.values());
  }, [allocations]);

  const handleAddInvoiceAllocation = () => {
    if (!selectedInvoiceToAdd) return;
    const inv = availableInvoices.find((i) => i.id === selectedInvoiceToAdd);
    if (!inv) return;

    const invHasSource = Boolean(
      inv.devis_id ||
        inv.commande_id ||
        (inv.delivery_notes && inv.delivery_notes.length > 0) ||
        inv.lignes.some((l) => Boolean(l.devis_ligne_id || l.commande_ligne_id || l.bl_ligne_id))
    );
    const invDeliveryNotes: CreditNoteLinkedDeliveryNoteDto[] = (inv.delivery_notes ?? []).map(
      (dn) => ({
        id: dn.bon_livraison_id,
        numero_bl: dn.numero_bl,
        date_livraison: dn.date_livraison,
        statut: "FACTURE" as DeliveryNoteStatus,
        type_document: dn.type_document
      })
    );
    const invOrders: CreditNoteLinkedOrderDto[] = inv.commande
      ? [
          {
            id: inv.commande.id,
            numero_commande: inv.commande.numero_commande,
            reference_bc_client: inv.commande.reference_bc_client ?? null,
            statut: inv.commande.statut as OrderStatus
          }
        ]
      : [];
    const invQuotes: CreditNoteLinkedQuoteDto[] = inv.devis
      ? [
          {
            id: inv.devis.id,
            numero_devis: inv.devis.numero_devis,
            version_num: inv.devis.version_num,
            statut: "CONVERTI" as QuoteStatus
          }
        ]
      : [];

    const newAlloc: EditableAllocation = {
      facture_id: inv.id,
      reference_facture: inv.reference_facture,
      date_facture: inv.date_facture,
      net_a_payer_ttc: inv.net_a_payer_ttc,
      reliquat_avant: inv.reliquat_tnd,
      montant_impute_tnd:
        allocations.length === 0 ? inv.reliquat_tnd : "0.000",
      timbre_fiscal_applique: inv.timbre_fiscal_applique,
      has_reopenable_source: invHasSource,
      delivery_notes: invDeliveryNotes,
      orders: invOrders,
      quotes: invQuotes
    };

    if (typeAvoir === "FULL") {
      applyInvoicePrefill(inv, "FULL");
    } else {
      setAllocations((prev) => [...prev, newAlloc]);
      if (lines.length === 0 && natureAvoir === "QUANTITATIF") {
        setLines(
          inv.lignes.map((l) => ({
            localId: makeLocalId(),
            facture_id: inv.id,
            facture_ligne_id: l.id,
            article_id: l.article_id,
            code_article_snapshot: l.code_article_snapshot,
            designation_snapshot_fr: l.designation_snapshot_fr,
            designation_snapshot_ar: l.designation_snapshot_ar,
            designation_complementaire: l.designation_complementaire ?? "",
            unite_code_snapshot: l.unite_code_snapshot,
            quantite: l.quantite,
            max_quantite: l.quantite,
            prix_unitaire_ht: l.prix_unitaire_ht,
            discount_type: l.discount_type,
            taux_remise_pct: l.taux_remise_pct,
            remise_fixe_tnd: l.remise_fixe_tnd,
            soumis_fodec: l.soumis_fodec,
            tva_id: l.tva_id
          }))
        );
      }
    }
    setSelectedInvoiceToAdd("");
  };

  const handleRemoveAllocation = (factureId: string) => {
    setAllocations((prev) => prev.filter((a) => a.facture_id !== factureId));
  };

  const handleAddFinancialLine = () => {
    setLines((prev) => [
      ...prev,
      {
        localId: makeLocalId(),
        facture_id: allocations[0]?.facture_id ?? null,
        facture_ligne_id: null,
        article_id: null,
        code_article_snapshot: "AVO-FIN",
        designation_snapshot_fr: t("sales:creditNotes.lines.defaultFinancialLabel"),
        designation_snapshot_ar: null,
        designation_complementaire: "",
        unite_code_snapshot: "U",
        quantite: "1.000",
        max_quantite: null,
        prix_unitaire_ht: "0.000",
        discount_type: "NONE",
        taux_remise_pct: "0.00",
        remise_fixe_tnd: "0.000",
        soumis_fodec: false,
        tva_id: defaultVatId
      }
    ]);
  };

  const handleTypeChange = (nextType: CreditNoteType) => {
    setTypeAvoir(nextType);
    if (nextType === "FULL") {
      setRembourserTimbre(allocations[0]?.timbre_fiscal_applique ?? true);
      if (allocations.length > 1) {
        setAllocations((prev) => prev.slice(0, 1));
      }
    } else {
      setRembourserTimbre(false);
    }
  };

  const handleSave = async () => {
    if (!clientId) {
      toast.error(t("sales:creditNotes.validation.clientRequired"));
      return;
    }
    if (!motifId) {
      toast.error(t("sales:creditNotes.validation.reasonRequired"));
      return;
    }
    if (allocations.length === 0) {
      toast.error(t("sales:creditNotes.validation.invoiceRequired"));
      return;
    }
    if (lines.length === 0) {
      toast.error(t("sales:creditNotes.validation.lineRequired"));
      return;
    }
    if (hasOverAllocation) {
      toast.error(t("sales:creditNotes.validation.exceedsInvoice"));
      return;
    }
    if (hasAllocationSumMismatch) {
      toast.error(t("sales:creditNotes.validation.allocationSumMismatch"));
      return;
    }

    const linePayloads = lines.map((l) => ({
      facture_id: l.facture_id,
      facture_ligne_id: l.facture_ligne_id,
      article_id: l.article_id,
      code_article_snapshot: l.code_article_snapshot,
      designation_snapshot_fr: l.designation_snapshot_fr,
      designation_snapshot_ar: l.designation_snapshot_ar,
      designation_complementaire: l.designation_complementaire || null,
      unite_code_snapshot: l.unite_code_snapshot,
      quantite: l.quantite,
      prix_unitaire_ht: l.prix_unitaire_ht,
      discount_type: l.discount_type,
      taux_remise_pct: l.taux_remise_pct,
      remise_fixe_tnd: l.remise_fixe_tnd,
      soumis_fodec: l.soumis_fodec,
      tva_id: l.tva_id
    }));

    const allocPayloads = allocations.map((a) => ({
      facture_id: a.facture_id,
      montant_impute_tnd: a.montant_impute_tnd
    }));

    try {
    if (isNew) {
      const created = await createMutation.mutateAsync({
        client_id: clientId,
        date_avoir: dateAvoir,
        type_avoir: typeAvoir,
        nature_avoir: natureAvoir,
        motif_id: motifId,
        commentaire_motif: commentaireMotif || null,
        rembourser_timbre: rembourserTimbre,
        reintegrer_stock: natureAvoir === "FINANCIER" ? false : reintegrerStock,
        depot_id:
          natureAvoir !== "FINANCIER" && reintegrerStock ? depotId || null : null,
        reouvrir_source_pour_refacturation: canReopenSource ? reouvrirSource : false,
        notes: notes || null,
        allocations: allocPayloads,
        lignes: linePayloads
      });
      toast.success(t("sales:creditNotes.toasts.created"));
      navigate(`/sales/credit-notes/${created.id}`, { replace: true });
    } else if (id) {
      await updateMutation.mutateAsync({
        id,
        payload: {
          date_avoir: dateAvoir,
          type_avoir: typeAvoir,
          nature_avoir: natureAvoir,
          motif_id: motifId,
          commentaire_motif: commentaireMotif || null,
          rembourser_timbre: rembourserTimbre,
          reintegrer_stock: natureAvoir === "FINANCIER" ? false : reintegrerStock,
          depot_id:
            natureAvoir !== "FINANCIER" && reintegrerStock ? depotId || null : null,
          reouvrir_source_pour_refacturation: canReopenSource ? reouvrirSource : false,
          notes: notes || null,
          allocations: allocPayloads,
          lignes: linePayloads,
          ...(creditNote ? { version_lock: creditNote.version_lock } : {})
        }
      });
      toast.success(t("sales:creditNotes.toasts.updated"));
    }
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : t("errors:unexpected");
      toast.error(msg);
    }
  };

  const handleSubmit = async () => {
    if (!id) return;
    try {
      await submitMutation.mutateAsync(id);
      toast.success(t("sales:creditNotes.toasts.submitted"));
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : t("errors:unexpected");
      toast.error(msg);
    }
  };

  const handleValidate = async () => {
    if (!id) return;
    try {
      const validated = await validateMutation.mutateAsync(id);
      toast.success(
        t("sales:creditNotes.toasts.validated", { reference: validated.reference_avoir })
      );
      setValidateDialogOpen(false);
    } catch (err) {
      toast.error(formatSalesApiError(err, t));
    }
  };

  const handleReopenSources = async (motif: string) => {
    if (!id) return;
    try {
      await reopenSourcesMutation.mutateAsync({ id, motif });
      toast.success(t("sales:creditNotes.toasts.sourcesReopened"));
      setReopenDialogOpen(false);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : t("errors:unexpected");
      toast.error(msg);
    }
  };

  const currentStatus = creditNote?.statut ?? "EN_COURS";
  const stepIndex =
    currentStatus === "EN_COURS" ? 0 : currentStatus === "EN_VALIDATION" ? 1 : 2;

  const encoursAvant =
    creditNote?.client.encours_consomme_tnd ??
    selectedCustomer?.encours_consomme_tnd ??
    "0.000";
  const encoursApres = clampNonNegativeTnd(encoursAvant, totalAvoirTtcStr);

  if (!isNew && detailQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Sticky Top Header */}
      <div className="sticky top-0 z-20 -mx-4 border-b border-border bg-card/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => navigate("/sales/credit-notes")}
              aria-label={t("common:actions.back")}
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
            </Button>

            <div className="space-y-0.5 text-start">
              <div className="flex flex-wrap items-center gap-2">
                <h1 dir="ltr" className="font-mono text-lg font-bold text-foreground tabular-nums">
                  {isNew
                    ? t("sales:creditNotes.workspace.newTitle")
                    : creditNote?.reference_avoir}
                </h1>
                <CreditNoteTypeBadge type={typeAvoir} />
                <CreditNoteStatusBadge status={currentStatus} />
              </div>

              {/* Stepper */}
              <div className="flex items-center gap-2 text-xs">
                {(["EN_COURS", "EN_VALIDATION", "VALIDEE"] as const).map((step, idx) => (
                  <React.Fragment key={step}>
                    <span
                      className={cn(
                        "font-medium",
                        idx === stepIndex
                          ? "text-primary"
                          : idx < stepIndex
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-muted-foreground"
                      )}
                    >
                      {t(`sales:creditNotes.stepper.${step}`)}
                    </span>
                    {idx < 2 && <span className="text-muted-foreground">→</span>}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isReadOnly && (
              <Can anyOf={["credit_note:create", "sales.credit_notes.write"]}>
                <Button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={createMutation.isPending || updateMutation.isPending}
                  className="gap-1.5"
                >
                  {(createMutation.isPending || updateMutation.isPending) ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  <span>{t("sales:creditNotes.actions.save")}</span>
                </Button>
              </Can>
            )}

            {!isNew && currentStatus === "EN_COURS" && (
              <Can anyOf={["credit_note:create", "sales.credit_notes.write"]}>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleSubmit()}
                  disabled={submitMutation.isPending}
                  className="gap-1.5"
                >
                  <Send className="h-4 w-4" />
                  <span>{t("sales:creditNotes.actions.submit")}</span>
                </Button>
              </Can>
            )}

            {!isNew && (currentStatus === "EN_COURS" || currentStatus === "EN_VALIDATION") && (
              <Can anyOf={["credit_note:validate", "sales.credit_notes.validate"]}>
                <Button
                  type="button"
                  onClick={() => setValidateDialogOpen(true)}
                  disabled={hasOverAllocation || hasAllocationSumMismatch}
                  className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{t("sales:creditNotes.actions.validateCreditNote")}</span>
                </Button>
              </Can>
            )}

            {!isNew && creditNote?.canReopenSources && (
              <Can permission="credit_note:reopen_sources">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setReopenDialogOpen(true)}
                  className="gap-1.5"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>{t("sales:creditNotes.actions.reopenSources")}</span>
                </Button>
              </Can>
            )}

            {!isNew && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setPdfOpen(true)}
                className="gap-1.5"
              >
                <FileText className="h-4 w-4" />
                <span>{t("sales:creditNotes.actions.previewPdf")}</span>
              </Button>
            )}
          </div>
        </div>
      </div>

      {!isReadOnly && <RequiredFieldsLegend />}

      {!isNew && creditNote && creditNote.documentsLies ? (
        <LinkedDocumentsBar documentsLies={creditNote.documentsLies} />
      ) : null}

      {/* Compact 2-Column Header */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-2">
          {/* Column 1: Client, Date, Type, Nature */}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label required={!isReadOnly}>{t("sales:creditNotes.fields.client")}</Label>
              <CustomerCombobox
                customers={customers}
                value={clientId}
                disabled={!isNew || isReadOnly}
                onSelect={(customer) => {
                  setClientId(customer.id);
                  setAllocations([]);
                  setLines([]);
                }}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="cn-date" required={!isReadOnly}>
                  {t("sales:creditNotes.fields.date")}
                </Label>
                <Input
                  id="cn-date"
                  type="date"
                  value={dateAvoir}
                  disabled={isReadOnly}
                  aria-required="true"
                  onChange={(e) => setDateAvoir(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cn-type">{t("sales:creditNotes.fields.type")}</Label>
                <select
                  id="cn-type"
                  value={typeAvoir}
                  disabled={isReadOnly}
                  onChange={(e) => handleTypeChange(e.target.value as CreditNoteType)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  <option value="FULL">{t("sales:creditNotes.type.FULL")}</option>
                  <option value="PARTIAL">{t("sales:creditNotes.type.PARTIAL")}</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cn-nature">{t("sales:creditNotes.fields.nature")}</Label>
                <select
                  id="cn-nature"
                  value={natureAvoir}
                  disabled={isReadOnly}
                  onChange={(e) => setNatureAvoir(e.target.value as CreditNoteNature)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  <option value="QUANTITATIF">{t("sales:creditNotes.nature.QUANTITATIF")}</option>
                  <option value="FINANCIER">{t("sales:creditNotes.nature.FINANCIER")}</option>
                </select>
              </div>
            </div>
          </div>

          {/* Column 2: Reason, Comment, Refund Stamp Duty Switch */}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="cn-motif" required={!isReadOnly}>
                {t("sales:creditNotes.fields.reason")}
              </Label>
              <select
                id="cn-motif"
                value={motifId}
                disabled={isReadOnly}
                aria-required="true"
                onChange={(e) => setMotifId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              >
                <option value="">{t("sales:creditNotes.fields.reasonPlaceholder")}</option>
                {reasons.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} — {lang === "ar" && r.libelle_ar ? r.libelle_ar : r.libelle_fr}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cn-comment">{t("sales:creditNotes.fields.reasonComment")}</Label>
              <Input
                id="cn-comment"
                value={commentaireMotif}
                disabled={isReadOnly}
                onChange={(e) => setCommentaireMotif(e.target.value)}
                placeholder={t("sales:creditNotes.fields.reasonCommentPlaceholder")}
              />
            </div>

            <div className="flex items-center justify-between rounded-md border border-border bg-muted/30 px-3 py-2">
              <div className="flex items-center gap-2 text-start">
                <label
                  htmlFor="cn-refund-stamp"
                  className="cursor-pointer text-sm font-medium text-foreground"
                >
                  {t("sales:creditNotes.fields.refundStampDuty")}
                </label>
                <span
                  title={t("sales:creditNotes.fields.refundStampDutyTooltip")}
                  className="text-muted-foreground"
                >
                  <Info className="h-4 w-4" />
                </span>
              </div>
              <input
                id="cn-refund-stamp"
                type="checkbox"
                checked={rembourserTimbre}
                disabled={isReadOnly}
                onChange={(e) => setRembourserTimbre(e.target.checked)}
                className="h-4 w-4 rounded border-input accent-primary"
              />
            </div>

            {/* Stock return option (disabled/unchecked for pure financial credit notes) */}
            <div className="space-y-2.5 rounded-md border border-border bg-muted/30 px-3 py-2.5 text-start">
              <div className="flex items-center justify-between gap-3">
                <Label
                  htmlFor="cn-reintegrate-stock"
                  className={cn(
                    "text-sm font-medium text-foreground",
                    !(isReadOnly || natureAvoir === "FINANCIER") && "cursor-pointer"
                  )}
                >
                  {t("sales:stock.creditNoteReintegrateLabel")}
                </Label>
                <Switch
                  id="cn-reintegrate-stock"
                  checked={natureAvoir === "FINANCIER" ? false : reintegrerStock}
                  disabled={isReadOnly || natureAvoir === "FINANCIER"}
                  onCheckedChange={(checked) => {
                    setReintegrerStock(checked);
                    if (checked && !depotId) {
                      const def =
                        (warehousesQuery.data ?? []).find((w) => w.est_defaut) ??
                        warehousesQuery.data?.[0];
                      if (def) setDepotId(def.id);
                    }
                  }}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {t("sales:stock.creditNoteReintegrateHelp")}
              </p>

              {natureAvoir !== "FINANCIER" && reintegrerStock && (
                <div className="space-y-1.5 pt-1">
                  <Label htmlFor="cn-warehouse" required={!isReadOnly} className="text-xs">
                    {t("sales:stock.creditNoteWarehouseLabel")}
                  </Label>
                  <WarehouseCombobox
                    id="cn-warehouse"
                    warehouses={warehousesQuery.data ?? []}
                    value={depotId}
                    disabled={isReadOnly}
                    ariaRequired={!isReadOnly}
                    onChange={(nextId) => setDepotId(nextId)}
                  />
                </div>
              )}

              {isReadOnly && currentStatus === "VALIDEE" && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {creditNote?.stock_mouvement_genere || creditNote?.reintegrer_stock ? (
                    <Badge variant="success" className="text-xs">
                      {t("sales:stock.creditNoteReturnedBadge")}
                      {creditNote?.depot
                        ? ` — ${creditNote.depot.code} (${
                            lang === "ar" && creditNote.depot.libelle_ar
                              ? creditNote.depot.libelle_ar
                              : creditNote.depot.libelle_fr
                          })`
                        : ""}
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="text-xs">
                      {t("sales:stock.creditNoteNoReturnBadge")}
                    </Badge>
                  )}
                </div>
              )}
            </div>

            {(hasReopenableSource || (isReadOnly && reouvrirSource)) && (
              <div className="space-y-1.5 rounded-md border border-border bg-muted/30 px-3 py-2.5 text-start">
                <div className="flex items-center justify-between gap-3">
                  <Label
                    htmlFor="cn-reopen-source"
                    className={cn(
                      "text-sm font-medium text-foreground",
                      !(isReadOnly || !canReopenSource) && "cursor-pointer"
                    )}
                  >
                    {t("sales:creditNotes.fields.reopenSources")}
                  </Label>
                  <Switch
                    id="cn-reopen-source"
                    checked={reouvrirSource}
                    disabled={isReadOnly || !canReopenSource}
                    onCheckedChange={setReouvrirSource}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  {isFinancialPartial
                    ? t("sales:creditNotes.fields.reopenSourcesFinancialDisabled")
                    : t("sales:creditNotes.fields.reopenSourcesDescription")}
                </p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {currentStatus === "VALIDEE" &&
        creditNote?.sources_reouvertes &&
        (linkedDeliveryNotes.length > 0 || linkedOrders.length > 0 || linkedQuotes.length > 0) && (
          <div className="flex flex-wrap items-start gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-start">
            <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div className="space-y-1.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-foreground">
                  {t("sales:creditNotes.fields.reopenedSourcesTitle")}
                </p>
                {creditNote.sources_reouvertes_at && (
                  <span dir="ltr" className="font-mono text-[11px] text-muted-foreground tabular-nums">
                    ({creditNote.sources_reouvertes_at.slice(0, 10)})
                  </span>
                )}
              </div>
              {creditNote.motif_reouverture_sources && (
                <p className="text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {t("sales:creditNotes.fields.reopenSourcesReasonLabel")}:{" "}
                  </span>
                  {creditNote.motif_reouverture_sources}
                </p>
              )}
              <p className="text-muted-foreground">
                {t("sales:creditNotes.fields.reopenedSourcesHint")}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {linkedQuotes.map((q) => (
                  <Link
                    key={q.id}
                    to={`/sales/quotes/${q.id}`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:bg-muted"
                  >
                    <span dir="ltr" className="font-mono tabular-nums">
                      {q.numero_devis}
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      {t(`sales:quotes.statuses.${q.statut}`)}
                    </Badge>
                  </Link>
                ))}
                {linkedOrders.map((ord) => (
                  <Link
                    key={ord.id}
                    to={`/sales/orders/${ord.id}`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:bg-muted"
                  >
                    <span dir="ltr" className="font-mono tabular-nums">
                      {ord.numero_commande}
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      {t(`sales:orders.statuses.${ord.statut}`)}
                    </Badge>
                  </Link>
                ))}
                {linkedDeliveryNotes.map((dn) => (
                  <Link
                    key={dn.id}
                    to={`/sales/delivery-notes/${dn.id}`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:bg-muted"
                  >
                    <span dir="ltr" className="font-mono tabular-nums">
                      {dn.numero_bl}
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      {t(`sales:deliveryNotes.status.${dn.statut}`)}
                    </Badge>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        )}

      {/* Multi-Invoice Allocations Block */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="text-base font-semibold">
            {t("sales:creditNotes.allocations.title")}
            {!isReadOnly && <RequiredMark />}
          </CardTitle>

          {!isReadOnly && clientId && (
            <div className="flex items-center gap-2">
              <select
                value={selectedInvoiceToAdd}
                onChange={(e) => setSelectedInvoiceToAdd(e.target.value)}
                disabled={typeAvoir === "FULL" && allocations.length >= 1}
                className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
              >
                <option value="">{t("sales:creditNotes.allocations.selectInvoice")}</option>
                {availableInvoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.reference_facture} — {inv.reliquat_tnd} TND
                  </option>
                ))}
              </select>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!selectedInvoiceToAdd}
                onClick={handleAddInvoiceAllocation}
                className="h-8 gap-1 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t("sales:creditNotes.allocations.addInvoice")}</span>
              </Button>
            </div>
          )}
        </CardHeader>

        <CardContent className="space-y-3">
          {allocations.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              {t("sales:creditNotes.allocations.empty")}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full text-xs">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="px-3 py-2 text-start font-medium">
                      {t("sales:creditNotes.allocations.invoiceRef")}
                    </th>
                    <th className="px-3 py-2 text-end font-medium">
                      {t("sales:creditNotes.allocations.totalTtc")}
                    </th>
                    <th className="px-3 py-2 text-end font-medium">
                      {t("sales:creditNotes.allocations.balanceBefore")}
                    </th>
                    <th className="px-3 py-2 text-end font-medium">
                      {t("sales:creditNotes.allocations.imputedAmount")}
                      {!isReadOnly && <RequiredMark />}
                    </th>
                    <th className="px-3 py-2 text-end font-medium">
                      {t("sales:creditNotes.allocations.balanceAfter")}
                    </th>
                    {!isReadOnly && <th className="w-10 px-2 py-2" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {allocations.map((alloc) => {
                    const imputedMilli = tndToMillimes(alloc.montant_impute_tnd);
                    const reliquatAvantMilli = tndToMillimes(alloc.reliquat_avant);
                    const exceeds = imputedMilli > reliquatAvantMilli;
                    const afterMilli = reliquatAvantMilli - imputedMilli;

                    return (
                      <tr key={alloc.facture_id} className={cn(exceeds && "bg-rose-500/10")}>
                        <td className="px-3 py-2 font-mono" dir="ltr">
                          <Link
                            to={`/sales/invoices/${alloc.facture_id}`}
                            className="font-medium text-primary hover:underline"
                          >
                            {alloc.reference_facture}
                          </Link>
                        </td>
                        <td className="px-3 py-2 text-end tabular-nums" dir="ltr">
                          {alloc.net_a_payer_ttc} TND
                        </td>
                        <td className="px-3 py-2 text-end tabular-nums" dir="ltr">
                          {alloc.reliquat_avant} TND
                        </td>
                        <td className="px-3 py-2 text-end">
                          <Input
                            dir="ltr"
                            value={alloc.montant_impute_tnd}
                            disabled={isReadOnly || allocations.length === 1}
                            aria-required="true"
                            onChange={(e) => {
                              const val = e.target.value;
                              setAllocations((prev) =>
                                prev.map((item) =>
                                  item.facture_id === alloc.facture_id
                                    ? { ...item, montant_impute_tnd: val }
                                    : item
                                )
                              );
                            }}
                            className={cn(
                              "ms-auto h-7 w-32 text-end font-mono text-xs tabular-nums",
                              exceeds && "border-rose-500 text-rose-600 dark:text-rose-400"
                            )}
                          />
                        </td>
                        <td
                          dir="ltr"
                          className={cn(
                            "px-3 py-2 text-end font-semibold tabular-nums",
                            exceeds
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-emerald-600 dark:text-emerald-400"
                          )}
                        >
                          {millimesToTnd(afterMilli)} TND
                        </td>
                        {!isReadOnly && (
                          <td className="px-2 py-2 text-end">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => handleRemoveAllocation(alloc.facture_id)}
                              className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {(hasOverAllocation || hasAllocationSumMismatch) && (
            <div className="flex items-center gap-2 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {hasOverAllocation
                  ? t("sales:creditNotes.validation.exceedsInvoice")
                  : t("sales:creditNotes.validation.allocationSumMismatch")}
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Keyboard-First Lines Grid */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="text-base font-semibold">
            {t("sales:creditNotes.lines.title")}
          </CardTitle>

          {!isReadOnly && !isFullLockedLines && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleAddFinancialLine}
              className="h-8 gap-1 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t("sales:creditNotes.lines.addLine")}</span>
            </Button>
          )}
        </CardHeader>

        <CardContent>
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full text-xs">
              <thead className="bg-muted/50">
                <tr>
                  <th className="px-2.5 py-2 text-start font-medium">
                    {t("sales:creditNotes.lines.code")}
                  </th>
                  <th className="px-2.5 py-2 text-start font-medium">
                    {t("sales:creditNotes.lines.designation")}
                    {!isReadOnly && <RequiredMark />}
                  </th>
                  <th className="w-28 px-2.5 py-2 text-end font-medium">
                    {t("sales:creditNotes.lines.quantity")}
                    {!isReadOnly && <RequiredMark />}
                  </th>
                  <th className="w-32 px-2.5 py-2 text-end font-medium">
                    {t("sales:creditNotes.lines.unitPriceHt")}
                    {!isReadOnly && <RequiredMark />}
                  </th>
                  <th className="w-24 px-2.5 py-2 text-end font-medium">
                    {t("sales:creditNotes.lines.discountPct")}
                  </th>
                  <th className="w-24 px-2.5 py-2 text-start font-medium">
                    {t("sales:creditNotes.lines.vat")}
                    {!isReadOnly && <RequiredMark />}
                  </th>
                  <th className="w-28 px-2.5 py-2 text-end font-medium">
                    {t("sales:creditNotes.lines.totalTtc")}
                  </th>
                  {!isReadOnly && !isFullLockedLines && <th className="w-10 px-2 py-2" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {lines.map((line, idx) => {
                  const computedLine = liveFiscal?.lines.find((fl) => fl.line_id === line.localId);
                  const lineTtcStr = computedLine
                    ? millimesToTnd(BigInt(computedLine.line_ttc_millimes))
                    : "0.000";
                  const qtyExceedsMax =
                    line.max_quantite !== null &&
                    tndToMillimes(line.quantite) > tndToMillimes(line.max_quantite);

                  return (
                    <tr key={line.localId}>
                      <td className="px-2.5 py-2 font-mono text-muted-foreground" dir="ltr">
                        {line.code_article_snapshot}
                      </td>
                      <td className="px-2.5 py-2">
                        {isReadOnly || isFullLockedLines || line.facture_ligne_id ? (
                          <div className="font-medium text-foreground">
                            {line.designation_snapshot_fr}
                          </div>
                        ) : (
                          <Input
                            value={line.designation_snapshot_fr}
                            aria-required="true"
                            onChange={(e) => {
                              const v = e.target.value;
                              setLines((prev) =>
                                prev.map((item) =>
                                  item.localId === line.localId
                                    ? { ...item, designation_snapshot_fr: v }
                                    : item
                                )
                              );
                            }}
                            className="h-7 text-xs"
                          />
                        )}
                      </td>
                      <td className="px-2.5 py-2 text-end">
                        <Input
                          dir="ltr"
                          value={line.quantite}
                          disabled={isReadOnly || isFullLockedLines}
                          aria-required="true"
                          onChange={(e) => {
                            const v = e.target.value;
                            setLines((prev) =>
                              prev.map((item) =>
                                item.localId === line.localId ? { ...item, quantite: v } : item
                              )
                            );
                          }}
                          className={cn(
                            "ms-auto h-7 w-24 text-end font-mono text-xs tabular-nums",
                            qtyExceedsMax && "border-rose-500 text-rose-600"
                          )}
                        />
                        {line.max_quantite && (
                          <div dir="ltr" className="mt-0.5 text-[10px] text-muted-foreground tabular-nums">
                            max {line.max_quantite}
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 py-2 text-end">
                        <Input
                          dir="ltr"
                          value={line.prix_unitaire_ht}
                          disabled={isReadOnly || isFullLockedLines}
                          aria-required="true"
                          onChange={(e) => {
                            const v = e.target.value;
                            setLines((prev) =>
                              prev.map((item) =>
                                item.localId === line.localId
                                  ? { ...item, prix_unitaire_ht: v }
                                  : item
                              )
                            );
                          }}
                          className="ms-auto h-7 w-28 text-end font-mono text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-2.5 py-2 text-end">
                        <Input
                          dir="ltr"
                          value={line.taux_remise_pct}
                          disabled={isReadOnly || isFullLockedLines}
                          onChange={(e) => {
                            const v = e.target.value;
                            setLines((prev) =>
                              prev.map((item) =>
                                item.localId === line.localId
                                  ? { ...item, discount_type: "PERCENT", taux_remise_pct: v }
                                  : item
                              )
                            );
                          }}
                          className="ms-auto h-7 w-20 text-end font-mono text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-2.5 py-2">
                        <select
                          value={line.tva_id}
                          disabled={isReadOnly || isFullLockedLines}
                          aria-required="true"
                          onChange={(e) => {
                            const v = e.target.value;
                            setLines((prev) =>
                              prev.map((item) =>
                                item.localId === line.localId ? { ...item, tva_id: v } : item
                              )
                            );
                          }}
                          onKeyDown={(e) => {
                            if (
                              e.key === "Enter" &&
                              idx === lines.length - 1 &&
                              !isReadOnly &&
                              !isFullLockedLines
                            ) {
                              e.preventDefault();
                              handleAddFinancialLine();
                            }
                          }}
                          className="h-7 w-full rounded border border-input bg-background px-1.5 text-xs"
                        >
                          {vatRates.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.taux}%
                            </option>
                          ))}
                        </select>
                      </td>
                      <td
                        dir="ltr"
                        className="px-2.5 py-2 text-end font-mono font-semibold text-foreground tabular-nums"
                      >
                        {lineTtcStr}
                      </td>
                      {!isReadOnly && !isFullLockedLines && (
                        <td className="px-2 py-2 text-end">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() =>
                              setLines((prev) => prev.filter((item) => item.localId !== line.localId))
                            }
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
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

      {/* 2-Column Document Footer */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left: Customer Encours Impact + Amount in Words + Notes */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">
              {t("sales:creditNotes.footer.impactTitle")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5 rounded-md border border-border bg-muted/30 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">
                  {t("sales:creditNotes.modals.validate.encoursBefore")}
                </span>
                <span dir="ltr" className="font-mono tabular-nums text-foreground">
                  {encoursAvant} TND
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">
                  {t("sales:creditNotes.footer.creditAmount")}
                </span>
                <span dir="ltr" className="font-mono font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                  - {totalAvoirTtcStr} TND
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-border pt-1.5 font-semibold">
                <span>{t("sales:creditNotes.modals.validate.encoursAfter")}</span>
                <span dir="ltr" className="font-mono tabular-nums text-foreground">
                  {encoursApres} TND
                </span>
              </div>
            </div>

            {amountInWords && (
              <div className="rounded-md border border-border bg-card p-3 text-start">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("sales:creditNotes.footer.amountInWords")}
                </p>
                <p className="mt-1 text-sm italic text-foreground">{amountInWords}</p>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="cn-notes">{t("sales:creditNotes.fields.notes")}</Label>
              <Input
                id="cn-notes"
                value={notes}
                disabled={isReadOnly}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t("sales:creditNotes.fields.notesPlaceholder")}
              />
            </div>
          </CardContent>
        </Card>

        {/* Right: Live Financial Summary via @repo/fiscal-tn */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">
              {t("sales:creditNotes.summary.title")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            <div className="flex items-center justify-between text-muted-foreground">
              <span>{t("sales:creditNotes.summary.grossHt")}</span>
              <span dir="ltr" className="font-mono tabular-nums text-foreground">
                {millimesToTnd(BigInt(liveFiscal?.totals.total_gross_ht_millimes ?? 0))} TND
              </span>
            </div>
            <div className="flex items-center justify-between text-muted-foreground">
              <span>{t("sales:creditNotes.summary.discounts")}</span>
              <span dir="ltr" className="font-mono tabular-nums text-foreground">
                - {millimesToTnd(BigInt(liveFiscal?.totals.total_discount_millimes ?? 0))} TND
              </span>
            </div>
            <div className="flex items-center justify-between font-medium text-foreground">
              <span>{t("sales:creditNotes.summary.netHt")}</span>
              <span dir="ltr" className="font-mono tabular-nums">
                {millimesToTnd(BigInt(liveFiscal?.totals.total_net_ht_millimes ?? 0))} TND
              </span>
            </div>
            <div className="flex items-center justify-between text-muted-foreground">
              <span>{t("sales:creditNotes.summary.fodec")}</span>
              <span dir="ltr" className="font-mono tabular-nums text-foreground">
                {millimesToTnd(BigInt(liveFiscal?.totals.total_fodec_millimes ?? 0))} TND
              </span>
            </div>

            {/* VAT Breakdown */}
            {liveFiscal && liveFiscal.vat_breakdown.length > 0 && (
              <div className="space-y-1 rounded-md border border-border bg-muted/30 p-2.5 text-xs">
                <p className="font-semibold text-muted-foreground">
                  {t("sales:creditNotes.summary.vatBreakdown")}
                </p>
                {liveFiscal.vat_breakdown.map((v) => (
                  <div key={`${v.vat_code}-${v.effective_vat_rate_bps}`} className="flex items-center justify-between">
                    <span dir="ltr" className="font-mono text-muted-foreground">
                      {v.vat_code} ({(v.effective_vat_rate_bps / 100).toFixed(2)}%) — Base{" "}
                      {millimesToTnd(BigInt(v.vat_base_millimes))}
                    </span>
                    <span dir="ltr" className="font-mono font-medium tabular-nums text-foreground">
                      {millimesToTnd(BigInt(v.vat_millimes))} TND
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between text-muted-foreground">
              <span>{t("sales:creditNotes.summary.stampDuty")}</span>
              <span dir="ltr" className="font-mono tabular-nums text-foreground">
                {millimesToTnd(BigInt(liveFiscal?.totals.stamp_duty_millimes ?? 0))} TND
              </span>
            </div>

            <div className="flex items-center justify-between border-t border-border pt-3">
              <span className="text-base font-bold text-foreground">
                {t("sales:creditNotes.summary.totalCreditTtc")}
              </span>
              <span dir="ltr" className="font-mono text-xl font-bold text-primary tabular-nums">
                {totalAvoirTtcStr} TND
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Modals */}
      <ValidateCreditNoteConfirmDialog
        open={validateDialogOpen}
        onOpenChange={setValidateDialogOpen}
        referenceAvoir={creditNote?.reference_avoir ?? ""}
        montantTtc={totalAvoirTtcStr}
        clientName={creditNote?.client.raison_sociale ?? selectedCustomer?.raison_sociale ?? ""}
        encoursAvant={encoursAvant}
        encoursApres={encoursApres}
        impacts={allocations.map((a) => ({
          reference_facture: a.reference_facture,
          reliquat_avant: a.reliquat_avant,
          montant_impute: a.montant_impute_tnd,
          reliquat_apres: clampNonNegativeTnd(a.reliquat_avant, a.montant_impute_tnd)
        }))}
        isPending={validateMutation.isPending}
        onConfirm={handleValidate}
      />

      <ReopenCreditNoteSourcesDialog
        open={reopenDialogOpen}
        onOpenChange={setReopenDialogOpen}
        referenceAvoir={creditNote?.reference_avoir ?? ""}
        deliveryNotes={linkedDeliveryNotes}
        orders={linkedOrders}
        quotes={linkedQuotes}
        isPending={reopenSourcesMutation.isPending}
        onConfirm={handleReopenSources}
      />

      <CreditNotePdfPreviewSheet
        open={pdfOpen}
        onOpenChange={setPdfOpen}
        creditNoteId={creditNote?.id ?? null}
        referenceAvoir={creditNote?.reference_avoir ?? ""}
      />
    </div>
  );
}
