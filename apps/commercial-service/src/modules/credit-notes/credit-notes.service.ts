import crypto from "node:crypto";
import {
  amountToWordsTnd,
  calculateDocumentTotals,
  type CustomerFiscalProfileInput,
  type FiscalDocumentResult,
  type FiscalLineInput,
  type VatBreakdownItem
} from "@repo/domain";
import type {
  CreditNoteNature,
  CreditNoteStatus,
  CreditNoteType,
  DeliveryNoteStatus,
  DeliveryNoteType,
  InvoiceStatus,
  LineDiscountType,
  OrderStatus,
  PaymentSettlementStatus,
  QuoteStatus
} from "../../generated/prisma/index.js";
import { generateCreditNotePdfBuffer } from "../../lib/credit-note-pdf.js";
import {
  createEmptyLinkedDocuments,
  type LinkedDocumentsGroup
} from "../../lib/document-links.js";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import type { InventoryService } from "../inventory/inventory.service.js";
import type {
  InvoiceClientSnapshot
} from "../invoices/invoices.service.js";
import type {
  InvoiceCustomerSummaryRecord,
  InvoiceTenantSnapshot
} from "../invoices/invoices.repository.js";
import { percentToBasisPoints } from "../payment-terms/payment-terms.service.js";
import {
  millimesBigIntToTndString,
  tndStringToMillimesBigInt,
  type ComputeInvoiceAfterCreditNoteInput,
  type ComputeInvoiceAfterCreditNoteResult,
  type CreditNoteAllocationWriteData,
  type CreditNoteKpisRecord,
  type CreditNoteLineRecord,
  type CreditNoteLineWriteData,
  type CreditNoteRecord,
  type CreditNotesRepository,
  type InvoiceForCreditNoteRecord
} from "./credit-notes.repository.js";
import type {
  CreateCreditNoteBody,
  CreateCreditNoteFromInvoiceBody,
  CreditNoteAllocationInput,
  CreditNoteLineInput,
  ListCreditNotesQuery,
  ReopenCreditNoteSourcesBody,
  UpdateCreditNoteBody
} from "./credit-notes.schema.js";

export interface CreditNoteActorContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

export interface CreditNoteLineDto {
  id: string;
  ordre: number;
  facture_id: string | null;
  facture_ligne_id: string | null;
  factureLigneId: string | null;
  article_id: string | null;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  designation_complementaire: string | null;
  unite_code_snapshot: string;
  quantite: string;
  prix_unitaire_ht: string;
  discount_type: LineDiscountType;
  taux_remise_pct: string;
  remise_fixe_tnd: string;
  soumis_fodec: boolean;
  tva_id: string;
  tva_code_snapshot: string;
  taux_tva_theorique: string;
  taux_tva_effectif: string;
  brut_ht: string;
  montant_remise: string;
  net_ht: string;
  montant_fodec: string;
  base_tva: string;
  montant_tva: string;
  montant_ttc: string;
}

export interface CreditNoteLinkedDeliveryNoteDto {
  id: string;
  numero_bl: string;
  date_livraison: string;
  statut: DeliveryNoteStatus;
  type_document: DeliveryNoteType;
}

export interface CreditNoteLinkedOrderDto {
  id: string;
  numero_commande: string;
  reference_bc_client: string | null;
  statut: OrderStatus;
}

export interface CreditNoteLinkedQuoteDto {
  id: string;
  numero_devis: string;
  version_num: number;
  statut: QuoteStatus;
}

export interface CreditNoteInvoiceLinkDto {
  id: string;
  facture_id: string;
  montant_impute_tnd: string;
  reference_facture: string | null;
  date_facture: string | null;
  montant_ttc: string | null;
  net_a_payer_ttc: string | null;
  reliquat_tnd: string | null;
  statut_facture: InvoiceStatus | null;
  statut_reglement: PaymentSettlementStatus | null;
  has_reopenable_source: boolean;
  delivery_notes: CreditNoteLinkedDeliveryNoteDto[];
  orders: CreditNoteLinkedOrderDto[];
  quotes: CreditNoteLinkedQuoteDto[];
}

export interface CreditNoteDto {
  id: string;
  tenant_id: string;
  reference_avoir: string;
  has_legal_number: boolean;
  exercice_comptable: number;
  client_id: string;
  client: {
    id: string;
    code_client: string;
    raison_sociale: string;
    matricule_fiscal: string;
    encours_autorise_tnd: string;
    encours_consomme_tnd: string;
  };
  type_avoir: CreditNoteType;
  nature_avoir: CreditNoteNature;
  date_avoir: string;
  motif_id: string;
  motif: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  };
  commentaire_motif: string | null;
  rembourser_timbre: boolean;
  reintegrer_stock: boolean;
  reintegrerStock: boolean;
  depot_id: string | null;
  depot?: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  } | null;
  stock_mouvement_genere: boolean;
  reouvrir_source_pour_refacturation: boolean;
  reouvrirSourcePourRefacturation: boolean;
  sources_reouvertes: boolean;
  sources_reouvertes_at: string | null;
  sources_reouvertes_par: string | null;
  motif_reouverture_sources: string | null;
  canReopenSources: boolean;
  accounting_sign: number;
  montant_brut_ht: string;
  total_remise: string;
  montant_ht: string;
  montant_fodec: string;
  total_base_tva: string;
  montant_tva: string;
  total_tva_suspendue: string;
  timbre_fiscal: string;
  montant_ttc: string;
  vat_suspension_applied: boolean;
  vat_suspension_cert_snapshot: string | null;
  vat_suspension_po_snapshot: string | null;
  montant_lettres_fr: string | null;
  montant_lettres_ar: string | null;
  ventilation_tva: VatBreakdownItem[];
  client_snapshot: InvoiceClientSnapshot;
  tenant_snapshot: InvoiceTenantSnapshot | null;
  notes: string | null;
  statut: CreditNoteStatus;
  validated_by: string | null;
  validated_at: string | null;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  version_lock: number;
  lignes: CreditNoteLineDto[];
  factures: CreditNoteInvoiceLinkDto[];
  documentsLies: LinkedDocumentsGroup;
}

export interface ListCreditNotesResult {
  data: CreditNoteDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  kpis: CreditNoteKpisRecord;
}

function formatIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function parseIsoDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function getMonthRange(isoDate: string): { monthStart: Date; monthEnd: Date } {
  const year = Number(isoDate.slice(0, 4));
  const month = Number(isoDate.slice(5, 7));
  const monthStart = new Date(Date.UTC(year, month - 1, 1));
  const monthEnd = new Date(Date.UTC(year, month, 0));
  return { monthStart, monthEnd };
}

function buildClientSnapshot(customer: InvoiceCustomerSummaryRecord): InvoiceClientSnapshot {
  return {
    code_client: customer.code_client,
    raison_sociale: customer.raison_sociale,
    type_client: customer.type_client,
    matricule_fiscal: customer.matricule_fiscal,
    registre_rne: customer.registre_rne,
    adresse: customer.adresse,
    email_facturation: customer.email_facturation,
    telephone: customer.telephone,
    exonere_tva: customer.exonere_tva,
    fodec_exempt: customer.fodec_exempt,
    stamp_duty_exempt: customer.stamp_duty_exempt,
    vat_suspension_cert_number: customer.vat_suspension_cert_number,
    vat_suspension_po_ref: customer.vat_suspension_po_ref,
    vat_suspension_valid_from: customer.vat_suspension_valid_from
      ? formatIsoDate(customer.vat_suspension_valid_from)
      : null,
    vat_suspension_valid_until: customer.vat_suspension_valid_until
      ? formatIsoDate(customer.vat_suspension_valid_until)
      : null
  };
}

function buildCustomerFiscalProfile(
  customer: InvoiceCustomerSummaryRecord
): CustomerFiscalProfileInput {
  let vatSuspension: CustomerFiscalProfileInput["vat_suspension"] = null;
  if (
    customer.exonere_tva &&
    customer.vat_suspension_cert_number &&
    customer.vat_suspension_valid_from &&
    customer.vat_suspension_valid_until
  ) {
    vatSuspension = {
      certificate_number: customer.vat_suspension_cert_number,
      purchase_order_ref: customer.vat_suspension_po_ref ?? undefined,
      valid_from: formatIsoDate(customer.vat_suspension_valid_from),
      valid_until: formatIsoDate(customer.vat_suspension_valid_until)
    };
  }
  return {
    fodec_exempt: customer.fodec_exempt,
    stamp_duty_exempt: customer.stamp_duty_exempt,
    vat_suspension: vatSuspension
  };
}

function formatBpsToPercentString(bps: number): string {
  return (bps / 100).toFixed(2);
}

/**
 * Pure domain rule (03-sales-flow §5.4): strict separation between Credit Notes and Payments.
 * A credit note NEVER increments `montant_regle_tnd` and NEVER marks an unpaid invoice as `REGLEE_*`.
 */
export function computeInvoiceStateAfterCreditNote(
  input: ComputeInvoiceAfterCreditNoteInput
): ComputeInvoiceAfterCreditNoteResult {
  const nextMontantAvoirs = input.currentMontantAvoirsMillimes + input.montantImputeMillimes;
  const rawReliquat =
    input.netAPayerTtcMillimes - nextMontantAvoirs - input.currentMontantRegleMillimes;
  const nextReliquat = rawReliquat > 0n ? rawReliquat : 0n;

  if (
    nextMontantAvoirs >= input.netAPayerTtcMillimes ||
    (nextReliquat === 0n && input.currentMontantRegleMillimes === 0n)
  ) {
    return {
      montantAvoirsMillimes: nextMontantAvoirs,
      reliquatMillimes: 0n,
      statutFacture: "ANNULEE_PAR_AVOIR",
      statutReglement: "ANNULEE_PAR_AVOIR",
      cancelUnpaidSchedules: true
    };
  }

  let nextSettlementStatus: PaymentSettlementStatus;
  if (input.currentMontantRegleMillimes === 0n) {
    nextSettlementStatus = "NON_REGLEE";
  } else if (nextReliquat > 0n) {
    nextSettlementStatus = "REGLEE_PARTIELLEMENT";
  } else {
    nextSettlementStatus = "REGLEE_TOTALEMENT";
  }

  return {
    montantAvoirsMillimes: nextMontantAvoirs,
    reliquatMillimes: nextReliquat,
    statutFacture: "VALIDEE",
    statutReglement: nextSettlementStatus,
    cancelUnpaidSchedules: false
  };
}

function toLineDto(line: CreditNoteLineRecord): CreditNoteLineDto {
  return {
    id: line.id,
    ordre: line.ordre,
    facture_id: line.facture_id,
    facture_ligne_id: line.facture_ligne_id,
    factureLigneId: line.facture_ligne_id,
    article_id: line.article_id,
    code_article_snapshot: line.code_article_snapshot,
    designation_snapshot_fr: line.designation_snapshot_fr,
    designation_snapshot_ar: line.designation_snapshot_ar,
    designation_complementaire: line.designation_complementaire,
    unite_code_snapshot: line.unite_code_snapshot,
    quantite: line.quantite,
    prix_unitaire_ht: line.prix_unitaire_ht,
    discount_type: line.discount_type,
    taux_remise_pct: line.taux_remise_pct,
    remise_fixe_tnd: line.remise_fixe_tnd,
    soumis_fodec: line.soumis_fodec,
    tva_id: line.tva_id,
    tva_code_snapshot: line.tva_code_snapshot,
    taux_tva_theorique: line.taux_tva_theorique,
    taux_tva_effectif: line.taux_tva_effectif,
    brut_ht: line.brut_ht,
    montant_remise: line.montant_remise,
    net_ht: line.net_ht,
    montant_fodec: line.montant_fodec,
    base_tva: line.base_tva,
    montant_tva: line.montant_tva,
    montant_ttc: line.montant_ttc
  };
}

function toDto(rec: CreditNoteRecord): CreditNoteDto {
  const ventilation = Array.isArray(rec.ventilation_tva_json)
    ? (rec.ventilation_tva_json as VatBreakdownItem[])
    : [];

  const hasAnyReopenableSource = rec.factures.some((f) => Boolean(f.facture?.has_reopenable_source));
  const isFinancialPartial = rec.type_avoir === "PARTIAL" && rec.nature_avoir === "FINANCIER";
  const canReopenSources =
    rec.statut === "VALIDEE" &&
    !rec.sources_reouvertes &&
    !isFinancialPartial &&
    hasAnyReopenableSource;

  return {
    id: rec.id,
    tenant_id: rec.tenant_id,
    reference_avoir: rec.reference_avoir,
    has_legal_number: rec.has_legal_number,
    exercice_comptable: rec.exercice_comptable,
    client_id: rec.client_id,
    client: rec.client,
    type_avoir: rec.type_avoir,
    nature_avoir: rec.nature_avoir,
    date_avoir: formatIsoDate(rec.date_avoir),
    motif_id: rec.motif_id,
    motif: rec.motif,
    commentaire_motif: rec.commentaire_motif,
    rembourser_timbre: rec.rembourser_timbre,
    reintegrer_stock: Boolean(rec.reintegrer_stock),
    reintegrerStock: Boolean(rec.reintegrer_stock),
    depot_id: rec.depot_id ?? null,
    ...(rec.depot !== undefined ? { depot: rec.depot } : {}),
    stock_mouvement_genere: Boolean(rec.stock_mouvement_genere),
    reouvrir_source_pour_refacturation: rec.reouvrir_source_pour_refacturation,
    reouvrirSourcePourRefacturation: rec.reouvrir_source_pour_refacturation,
    sources_reouvertes: rec.sources_reouvertes,
    sources_reouvertes_at: rec.sources_reouvertes_at
      ? rec.sources_reouvertes_at.toISOString()
      : null,
    sources_reouvertes_par: rec.sources_reouvertes_par,
    motif_reouverture_sources: rec.motif_reouverture_sources,
    canReopenSources,
    accounting_sign: rec.accounting_sign,
    montant_brut_ht: rec.montant_brut_ht,
    total_remise: rec.total_remise,
    montant_ht: rec.montant_ht,
    montant_fodec: rec.montant_fodec,
    total_base_tva: rec.total_base_tva,
    montant_tva: rec.montant_tva,
    total_tva_suspendue: rec.total_tva_suspendue,
    timbre_fiscal: rec.timbre_fiscal,
    montant_ttc: rec.montant_ttc,
    vat_suspension_applied: rec.vat_suspension_applied,
    vat_suspension_cert_snapshot: rec.vat_suspension_cert_snapshot,
    vat_suspension_po_snapshot: rec.vat_suspension_po_snapshot,
    montant_lettres_fr: rec.montant_lettres_fr,
    montant_lettres_ar: rec.montant_lettres_ar,
    ventilation_tva: ventilation,
    client_snapshot: rec.client_snapshot_json as InvoiceClientSnapshot,
    tenant_snapshot: (rec.tenant_snapshot_json as InvoiceTenantSnapshot | null) ?? null,
    notes: rec.notes,
    statut: rec.statut,
    validated_by: rec.validated_by,
    validated_at: rec.validated_at ? rec.validated_at.toISOString() : null,
    created_at: rec.created_at.toISOString(),
    created_by: rec.created_by,
    updated_at: rec.updated_at.toISOString(),
    updated_by: rec.updated_by,
    version_lock: rec.version_lock,
    lignes: rec.lignes.map(toLineDto),
    factures: rec.factures.map((f) => ({
      id: f.id,
      facture_id: f.facture_id,
      montant_impute_tnd: f.montant_impute_tnd,
      reference_facture: f.facture?.reference_facture ?? null,
      date_facture: f.facture ? formatIsoDate(f.facture.date_facture) : null,
      montant_ttc: f.facture?.montant_ttc ?? null,
      net_a_payer_ttc: f.facture?.net_a_payer_ttc ?? null,
      reliquat_tnd: f.facture?.reliquat_tnd ?? null,
      statut_facture: f.facture?.statut_facture ?? null,
      statut_reglement: f.facture?.statut_reglement ?? null,
      has_reopenable_source: Boolean(f.facture?.has_reopenable_source),
      delivery_notes: (f.facture?.delivery_notes ?? []).map((dn) => ({
        id: dn.id,
        numero_bl: dn.numero_bl,
        date_livraison: formatIsoDate(dn.date_livraison),
        statut: dn.statut,
        type_document: dn.type_document
      })),
      orders: (f.facture?.orders ?? []).map((ord) => ({
        id: ord.id,
        numero_commande: ord.numero_commande,
        reference_bc_client: ord.reference_bc_client,
        statut: ord.statut
      })),
      quotes: (f.facture?.quotes ?? []).map((q) => ({
        id: q.id,
        numero_devis: q.numero_devis,
        version_num: q.version_num,
        statut: q.statut
      }))
    })),
    documentsLies: rec.documentsLies ?? createEmptyLinkedDocuments()
  };
}

export class CreditNotesService {
  constructor(
    private readonly repository: CreditNotesRepository,
    private readonly eventPublisher: CommercialEventPublisher,
    private readonly inventoryService?: InventoryService
  ) {}

  async list(ctx: CreditNoteActorContext, query: ListCreditNotesQuery): Promise<ListCreditNotesResult> {
    const search = query.q ?? query.search;
    const { monthStart, monthEnd } = getMonthRange(getTodayIso());

    const [{ items, total }, kpis] = await Promise.all([
      this.repository.list({
        tenantId: ctx.tenantId,
        page: query.page,
        limit: query.limit,
        q: search,
        statut: query.statut,
        typeAvoir: query.typeAvoir,
        clientId: query.clientId ?? query.client_id,
        dateFrom: query.dateFrom ? parseIsoDate(query.dateFrom) : undefined,
        dateTo: query.dateTo ? parseIsoDate(query.dateTo) : undefined
      }),
      this.repository.getKpis(ctx.tenantId, monthStart, monthEnd)
    ]);

    return {
      data: items.map(toDto),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit))
      },
      kpis
    };
  }

  async getById(ctx: CreditNoteActorContext, id: string): Promise<CreditNoteDto> {
    const found = await this.repository.findById(ctx.tenantId, id);
    if (!found) {
      throw new AppError(404, "NOT_FOUND", "Avoir client introuvable");
    }
    return toDto(found);
  }

  private async computeCreditNoteLinesAndTotals(params: {
    tenantId: string;
    customer: InvoiceCustomerSummaryRecord;
    dateAvoirIso: string;
    typeAvoir: CreditNoteType;
    rembourserTimbre?: boolean | undefined;
    originalStampDutyCharged: boolean;
    lines: CreditNoteLineInput[];
    invoicesById: Map<string, InvoiceForCreditNoteRecord>;
  }): Promise<{
    fiscalResult: FiscalDocumentResult;
    rembourserTimbreEffective: boolean;
    linesWrite: CreditNoteLineWriteData[];
  }> {
    const fiscalParams = await this.repository.findFiscalParams(params.tenantId);

    const vatIds = params.lines.map((l) => l.tva_id);
    const vatMap = await this.repository.findVatRatesByIds(params.tenantId, vatIds);

    const articleIds = params.lines
      .map((l) => l.article_id)
      .filter((id): id is string => typeof id === "string" && id.length > 0);
    const articleMap = await this.repository.findArticlesByIds(params.tenantId, articleIds);

    // Index invoice lines by id for reference lookup
    const invoiceLinesById = new Map<
      string,
      { facture_id: string; line: InvoiceForCreditNoteRecord["lignes"][number] }
    >();
    for (const inv of params.invoicesById.values()) {
      for (const l of inv.lignes) {
        invoiceLinesById.set(l.id, { facture_id: inv.id, line: l });
      }
    }

    const fiscalLines: FiscalLineInput[] = [];
    const resolvedMeta: Array<{
      ordre: number;
      facture_id: string | null;
      facture_ligne_id: string | null;
      article_id: string | null;
      code_article_snapshot: string;
      designation_snapshot_fr: string;
      designation_snapshot_ar: string | null;
      designation_complementaire: string | null;
      unite_code_snapshot: string;
      discount_type: LineDiscountType;
      taux_remise_pct: string;
      remise_fixe_tnd: string;
      soumis_fodec: boolean;
      tva_id: string;
    }> = [];

    for (let i = 0; i < params.lines.length; i++) {
      const input = params.lines[i]!;
      const vat = vatMap.get(input.tva_id);
      if (!vat) {
        throw new AppError(400, "ERR-AVO-INVALID-VAT", `Taux TVA introuvable pour la ligne ${i + 1}`);
      }

      const normalizedFactureLigneId = input.facture_ligne_id ?? input.factureLigneId ?? null;
      const invoiceLineRef = normalizedFactureLigneId
        ? invoiceLinesById.get(normalizedFactureLigneId)
        : undefined;
      const article = input.article_id ? articleMap.get(input.article_id) : undefined;

      // In PARTIAL quantitative mode, if linked to an invoice line, ensure quantity <= invoiced quantity
      if (invoiceLineRef) {
        const requestedQty = tndStringToMillimesBigInt(input.quantite);
        const invoicedQty = tndStringToMillimesBigInt(invoiceLineRef.line.quantite);
        if (requestedQty > invoicedQty) {
          throw new AppError(
            400,
            "ERR-AVO-EXCEEDS-INVOICE",
            `La quantité créditée (${input.quantite}) dépasse la quantité facturée (${invoiceLineRef.line.quantite})`
          );
        }
      }

      const codeArticle =
        input.code_article_snapshot?.trim() ||
        invoiceLineRef?.line.code_article_snapshot ||
        article?.code ||
        "FIN-AVO";

      const designationFr =
        input.designation_snapshot_fr?.trim() ||
        invoiceLineRef?.line.designation_snapshot_fr ||
        article?.designation_fr ||
        "Avoir financier / remise commerciale";

      const designationAr =
        input.designation_snapshot_ar !== undefined
          ? input.designation_snapshot_ar
          : (invoiceLineRef?.line.designation_snapshot_ar ?? article?.designation_ar ?? null);

      const uniteCode =
        input.unite_code_snapshot?.trim() ||
        invoiceLineRef?.line.unite_code_snapshot ||
        article?.unite_code ||
        "U";

      const unitPriceMillimes = Number(tndStringToMillimesBigInt(input.prix_unitaire_ht));
      const discountType: LineDiscountType = input.discount_type ?? "PERCENT";
      const discountValue =
        discountType === "PERCENT"
          ? Number(percentToBasisPoints(Number(input.taux_remise_pct ?? "0.00")))
          : discountType === "FIXED"
            ? Number(tndStringToMillimesBigInt(input.remise_fixe_tnd ?? "0.000"))
            : 0;

      const vatRateBps = Number(percentToBasisPoints(Number(vat.taux)));

      fiscalLines.push({
        line_id: `line-${i + 1}`,
        quantity: input.quantite,
        unit_price_ht_millimes: unitPriceMillimes,
        discount: {
          type: discountType,
          value: discountValue
        },
        fodec_applicable: input.soumis_fodec ?? false,
        vat_code: vat.code,
        vat_rate_bps: vatRateBps
      });

      resolvedMeta.push({
        ordre: i + 1,
        facture_id: input.facture_id ?? invoiceLineRef?.facture_id ?? null,
        facture_ligne_id: normalizedFactureLigneId,
        article_id: input.article_id ?? invoiceLineRef?.line.article_id ?? null,
        code_article_snapshot: codeArticle,
        designation_snapshot_fr: designationFr,
        designation_snapshot_ar: designationAr,
        designation_complementaire: input.designation_complementaire ?? null,
        unite_code_snapshot: uniteCode,
        discount_type: discountType,
        taux_remise_pct: Number(input.taux_remise_pct ?? "0.00").toFixed(2),
        remise_fixe_tnd: millimesBigIntToTndString(
          tndStringToMillimesBigInt(input.remise_fixe_tnd ?? "0.000")
        ),
        soumis_fodec: input.soumis_fodec ?? false,
        tva_id: vat.id
      });
    }

    const rembourserTimbreEffective =
      params.rembourserTimbre !== undefined
        ? params.rembourserTimbre
        : params.typeAvoir === "FULL"
          ? params.originalStampDutyCharged
          : false;

    const fiscalResult = calculateDocumentTotals({
      document_type: "CREDIT_NOTE",
      document_date: params.dateAvoirIso,
      tenant_config: {
        currency: "TND",
        fodec_rate_bps: fiscalParams.fodecRateBps,
        stamp_duty_millimes: fiscalParams.stampDutyMillimes
      },
      customer: buildCustomerFiscalProfile(params.customer),
      credit_note_options: {
        credit_note_type: params.typeAvoir,
        original_stamp_duty_charged: params.originalStampDutyCharged,
        refund_stamp_duty: rembourserTimbreEffective
      },
      lines: fiscalLines
    });

    const linesWrite: CreditNoteLineWriteData[] = fiscalResult.lines.map((fl, idx) => {
      const meta = resolvedMeta[idx]!;
      return {
        ordre: meta.ordre,
        facture_id: meta.facture_id,
        facture_ligne_id: meta.facture_ligne_id,
        article_id: meta.article_id,
        code_article_snapshot: meta.code_article_snapshot,
        designation_snapshot_fr: meta.designation_snapshot_fr,
        designation_snapshot_ar: meta.designation_snapshot_ar,
        designation_complementaire: meta.designation_complementaire,
        unite_code_snapshot: meta.unite_code_snapshot,
        quantite: Number(fl.quantity).toFixed(3),
        prix_unitaire_ht: millimesBigIntToTndString(BigInt(fl.unit_price_ht_millimes)),
        discount_type: meta.discount_type,
        taux_remise_pct: meta.taux_remise_pct,
        remise_fixe_tnd: meta.remise_fixe_tnd,
        soumis_fodec: meta.soumis_fodec,
        tva_id: meta.tva_id,
        tva_code_snapshot: fl.vat_code,
        taux_tva_theorique: formatBpsToPercentString(fl.theoretical_vat_rate_bps),
        taux_tva_effectif: formatBpsToPercentString(fl.effective_vat_rate_bps),
        brut_ht: millimesBigIntToTndString(BigInt(fl.gross_ht_millimes)),
        montant_remise: millimesBigIntToTndString(BigInt(fl.discount_millimes)),
        net_ht: millimesBigIntToTndString(BigInt(fl.net_ht_millimes)),
        montant_fodec: millimesBigIntToTndString(BigInt(fl.fodec_millimes)),
        base_tva: millimesBigIntToTndString(BigInt(fl.vat_base_millimes)),
        montant_tva: millimesBigIntToTndString(BigInt(fl.line_vat_millimes)),
        montant_ttc: millimesBigIntToTndString(BigInt(fl.line_ttc_millimes))
      };
    });

    return {
      fiscalResult,
      rembourserTimbreEffective: fiscalResult.stamp_duty_applied,
      linesWrite
    };
  }

  private async validateAllocationsAndCeilings(params: {
    tenantId: string;
    clientId: string;
    typeAvoir: CreditNoteType;
    allocations: CreditNoteAllocationInput[];
    expectedTotalTtcMillimes: bigint;
    excludeCreditNoteId?: string;
  }): Promise<{
    invoicesById: Map<string, InvoiceForCreditNoteRecord>;
    allocationsWrite: CreditNoteAllocationWriteData[];
  }> {
    // Check no duplicate invoice ids
    const seen = new Set<string>();
    for (const alloc of params.allocations) {
      if (seen.has(alloc.facture_id)) {
        throw new AppError(
          400,
          "ERR-AVO-DUPLICATE-INVOICE",
          "Une même facture ne peut pas être imputée deux fois dans le même avoir"
        );
      }
      seen.add(alloc.facture_id);
    }

    if (params.typeAvoir === "FULL" && params.allocations.length !== 1) {
      throw new AppError(
        400,
        "ERR-AVO-FULL-SINGLE-INVOICE",
        "Un avoir TOTAL doit porter exactement sur une seule facture d'origine"
      );
    }

    const invoiceIds = params.allocations.map((a) => a.facture_id);
    const invoicesById = await this.repository.findInvoicesByIds(params.tenantId, invoiceIds);

    for (const alloc of params.allocations) {
      const inv = invoicesById.get(alloc.facture_id);
      if (!inv) {
        throw new AppError(
          404,
          "NOT_FOUND",
          "Facture d'origine introuvable pour ce tenant"
        );
      }
      if (inv.client_id !== params.clientId || inv.statut_facture !== "VALIDEE") {
        throw new AppError(
          400,
          "ERR-AVO-INVOICE-NOT-VALIDATED",
          "Chaque facture rattachée doit appartenir au même client et être au statut VALIDEE"
        );
      }
    }

    const existingSums = await this.repository.sumAllocatedByInvoiceIds(
      params.tenantId,
      invoiceIds,
      params.excludeCreditNoteId
    );

    let sumImputedMillimes = 0n;
    const allocationsWrite: CreditNoteAllocationWriteData[] = [];

    for (const alloc of params.allocations) {
      const inv = invoicesById.get(alloc.facture_id)!;
      const imputeMillimes = tndStringToMillimesBigInt(alloc.montant_impute_tnd);
      const already = existingSums.get(inv.id) ?? { sumMillimes: 0n, count: 0 };

      if (params.typeAvoir === "FULL" && already.count > 0) {
        throw new AppError(
          400,
          "ERR-AVO-EXCEEDS-INVOICE",
          "Impossible de créer un avoir TOTAL sur une facture disposant déjà d'un avoir actif"
        );
      }

      const invoiceNetTtc = tndStringToMillimesBigInt(inv.net_a_payer_ttc);
      const invoiceReliquat = tndStringToMillimesBigInt(inv.reliquat_tnd);

      if (already.sumMillimes + imputeMillimes > invoiceNetTtc || imputeMillimes > invoiceReliquat) {
        throw new AppError(
          400,
          "ERR-AVO-EXCEEDS-INVOICE",
          `Le montant imputé sur la facture ${inv.reference_facture} dépasse le plafond autorisé ou son reliquat (${inv.reliquat_tnd} TND)`
        );
      }

      sumImputedMillimes += imputeMillimes;
      allocationsWrite.push({
        facture_id: inv.id,
        montant_impute_tnd: millimesBigIntToTndString(imputeMillimes)
      });
    }

    if (sumImputedMillimes !== params.expectedTotalTtcMillimes) {
      throw new AppError(
        400,
        "ERR-AVO-EXCEEDS-INVOICE",
        `La somme des montants imputés (${millimesBigIntToTndString(sumImputedMillimes)} TND) doit être égale au Total Avoir TTC (${millimesBigIntToTndString(params.expectedTotalTtcMillimes)} TND)`
      );
    }

    return { invoicesById, allocationsWrite };
  }

  private assertReopenEligibility(params: {
    reouvrirSource: boolean;
    typeAvoir: CreditNoteType;
    natureAvoir: CreditNoteNature;
    invoicesById: Map<string, InvoiceForCreditNoteRecord>;
    lines: Array<{ facture_ligne_id?: string | null | undefined }>;
  }): void {
    if (!params.reouvrirSource) return;

    if (params.typeAvoir === "PARTIAL" && params.natureAvoir === "FINANCIER") {
      throw new AppError(
        400,
        "ERR-AVO-REOPEN-NO-SOURCE",
        "La réouverture des sources (Devis / Commandes / BL) n'est pas autorisée pour un avoir financier pur sans lien quantité"
      );
    }

    if (params.typeAvoir === "FULL") {
      let hasSource = false;
      for (const inv of params.invoicesById.values()) {
        if (
          inv.lignes.some(
            (l) =>
              l.bl_ligne_id !== null ||
              l.commande_ligne_id !== null ||
              l.devis_ligne_id !== null
          )
        ) {
          hasSource = true;
          break;
        }
      }
      if (!hasSource) {
        throw new AppError(
          400,
          "ERR-AVO-REOPEN-NO-SOURCE",
          "Aucune ligne de facture imputée n'est rattachée à un Devis, une Commande ou un Bon de Livraison"
        );
      }
      return;
    }

    // PARTIAL quantitative: at least one credited line must reference an invoice line linked to a BL, Order, or Quote
    const invoiceLinesById = new Map<string, InvoiceForCreditNoteRecord["lignes"][number]>();
    for (const inv of params.invoicesById.values()) {
      for (const l of inv.lignes) {
        invoiceLinesById.set(l.id, l);
      }
    }

    const hasLinkedSourceLine = params.lines.some((line) => {
      if (!line.facture_ligne_id) return false;
      const orig = invoiceLinesById.get(line.facture_ligne_id);
      return Boolean(
        orig &&
          (orig.bl_ligne_id !== null ||
            orig.commande_ligne_id !== null ||
            orig.devis_ligne_id !== null)
      );
    });

    if (!hasLinkedSourceLine) {
      throw new AppError(
        400,
        "ERR-AVO-REOPEN-NO-SOURCE",
        "Aucune ligne de l'avoir ne référence une ligne de facture liée à un Devis, une Commande ou un Bon de Livraison"
      );
    }
  }

  async create(ctx: CreditNoteActorContext, body: CreateCreditNoteBody): Promise<CreditNoteDto> {
    const customer = await this.repository.findCustomerById(ctx.tenantId, body.client_id);
    if (!customer) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }

    const reason = await this.repository.findReasonById(ctx.tenantId, body.motif_id);
    if (!reason) {
      throw new AppError(400, "ERR-AVO-INVALID-REASON", "Motif d'avoir introuvable dans le référentiel");
    }

    // Pre-fetch invoices to determine original stamp duty & validate client/status before calculation
    const invoiceIds = body.allocations.map((a) => a.facture_id);
    const invoicesById = await this.repository.findInvoicesByIds(ctx.tenantId, invoiceIds);
    for (const alloc of body.allocations) {
      const inv = invoicesById.get(alloc.facture_id);
      if (!inv) {
        throw new AppError(404, "NOT_FOUND", "Facture d'origine introuvable");
      }
      if (inv.client_id !== body.client_id || inv.statut_facture !== "VALIDEE") {
        throw new AppError(
          400,
          "ERR-AVO-INVOICE-NOT-VALIDATED",
          "Chaque facture rattachée doit appartenir au même client et être au statut VALIDEE"
        );
      }
    }

    const primaryInvoice = invoicesById.get(body.allocations[0]!.facture_id)!;
    const reouvrirSource =
      body.reouvrir_source_pour_refacturation ?? body.reouvrirSourcePourRefacturation ?? false;
    const requestedReintegrer =
      body.reintegrer_stock ?? body.reintegrerStock ?? false;
    const reintegrerStock = body.nature_avoir === "FINANCIER" ? false : requestedReintegrer;
    const requestedDepotId = body.depot_id !== undefined ? body.depot_id : body.depotId;
    const resolvedDepotId = reintegrerStock
      ? this.inventoryService
        ? await this.inventoryService.resolveActiveWarehouseId(
            ctx.tenantId,
            requestedDepotId ?? null
          )
        : (requestedDepotId ?? null)
      : null;

    // Auto-attach facture_ligne_id for FULL credit notes if not explicitly provided
    const normalizedLines: CreditNoteLineInput[] = body.lignes.map((line, idx) => {
      const explicitLineId = line.facture_ligne_id ?? line.factureLigneId ?? null;
      if (explicitLineId || body.type_avoir !== "FULL") {
        return { ...line, facture_ligne_id: explicitLineId };
      }
      const matched =
        (line.article_id
          ? primaryInvoice.lignes.find((il) => il.article_id === line.article_id)
          : undefined) ?? primaryInvoice.lignes[idx];
      return {
        ...line,
        facture_id: line.facture_id ?? primaryInvoice.id,
        facture_ligne_id: matched?.id ?? null
      };
    });

    this.assertReopenEligibility({
      reouvrirSource,
      typeAvoir: body.type_avoir,
      natureAvoir: body.nature_avoir,
      invoicesById,
      lines: normalizedLines
    });

    const { fiscalResult, rembourserTimbreEffective, linesWrite } =
      await this.computeCreditNoteLinesAndTotals({
        tenantId: ctx.tenantId,
        customer,
        dateAvoirIso: body.date_avoir,
        typeAvoir: body.type_avoir,
        rembourserTimbre: body.rembourser_timbre,
        originalStampDutyCharged: primaryInvoice.timbre_fiscal_applique,
        lines: normalizedLines,
        invoicesById
      });

    const totalTtcMillimes = BigInt(fiscalResult.totals.total_ttc_millimes);

    // If single allocation, allow exact matching check
    const { allocationsWrite } = await this.validateAllocationsAndCeilings({
      tenantId: ctx.tenantId,
      clientId: body.client_id,
      typeAvoir: body.type_avoir,
      allocations: body.allocations,
      expectedTotalTtcMillimes: totalTtcMillimes
    });

    const tenantSnapshot = await this.repository.findTenantSnapshot(ctx.tenantId);
    const shortId = crypto.randomUUID().slice(0, 8).toUpperCase();
    const draftRef = `BROUIL-AVO-${shortId}`;
    const exercice = Number(body.date_avoir.slice(0, 4));

    const created = await this.repository.create({
      tenant_id: ctx.tenantId,
      reference_avoir: draftRef,
      has_legal_number: false,
      exercice_comptable: exercice,
      client_id: customer.id,
      type_avoir: body.type_avoir,
      nature_avoir: body.nature_avoir,
      date_avoir: parseIsoDate(body.date_avoir),
      motif_id: reason.id,
      commentaire_motif: body.commentaire_motif ?? null,
      rembourser_timbre: rembourserTimbreEffective,
      reintegrer_stock: reintegrerStock,
      depot_id: resolvedDepotId,
      reouvrir_source_pour_refacturation: reouvrirSource,
      accounting_sign: fiscalResult.accounting_sign,
      montant_brut_ht: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_gross_ht_millimes)),
      total_remise: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_discount_millimes)),
      montant_ht: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_net_ht_millimes)),
      montant_fodec: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_fodec_millimes)),
      total_base_tva: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_vat_base_millimes)),
      montant_tva: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_vat_millimes)),
      total_tva_suspendue: millimesBigIntToTndString(
        BigInt(fiscalResult.totals.total_suspended_vat_millimes)
      ),
      timbre_fiscal: millimesBigIntToTndString(BigInt(fiscalResult.totals.stamp_duty_millimes)),
      montant_ttc: millimesBigIntToTndString(totalTtcMillimes),
      vat_suspension_applied: fiscalResult.vat_suspension.applied,
      vat_suspension_cert_snapshot: fiscalResult.vat_suspension.certificate_number,
      vat_suspension_po_snapshot: fiscalResult.vat_suspension.purchase_order_ref,
      montant_lettres_fr: amountToWordsTnd(fiscalResult.totals.total_ttc_millimes, "fr"),
      montant_lettres_ar: amountToWordsTnd(fiscalResult.totals.total_ttc_millimes, "ar"),
      ventilation_tva_json: fiscalResult.vat_breakdown,
      client_snapshot_json: buildClientSnapshot(customer),
      tenant_snapshot_json: tenantSnapshot,
      notes: body.notes ?? null,
      created_by: ctx.userId,
      lignes: linesWrite,
      allocations: allocationsWrite
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.credit_note.created",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        credit_note_id: created.id,
        credit_note_number: created.reference_avoir,
        original_invoice_id: allocationsWrite[0]!.facture_id,
        total_ttc: created.montant_ttc,
        reason: reason.libelle_fr
      }
    });

    return toDto(created);
  }

  async createFromInvoice(
    ctx: CreditNoteActorContext,
    invoiceId: string,
    body: CreateCreditNoteFromInvoiceBody
  ): Promise<CreditNoteDto> {
    const invoicesMap = await this.repository.findInvoicesByIds(ctx.tenantId, [invoiceId]);
    const invoice = invoicesMap.get(invoiceId);
    if (!invoice) {
      throw new AppError(404, "NOT_FOUND", "Facture d'origine introuvable");
    }
    if (invoice.statut_facture !== "VALIDEE") {
      throw new AppError(
        400,
        "ERR-AVO-INVOICE-NOT-VALIDATED",
        "Impossible de créer un avoir depuis une facture non validée"
      );
    }

    const customer = await this.repository.findCustomerById(ctx.tenantId, invoice.client_id);
    if (!customer) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }

    const reason = await this.repository.findReasonById(ctx.tenantId, body.motif_id);
    if (!reason) {
      throw new AppError(400, "ERR-AVO-INVALID-REASON", "Motif d'avoir introuvable dans le référentiel");
    }

    const dateAvoirIso = body.date_avoir ?? getTodayIso();

    let selectedLines: CreditNoteLineInput[];
    if (body.type_avoir === "FULL" || !body.lignes || body.lignes.length === 0) {
      selectedLines = invoice.lignes.map((l) => ({
        facture_id: invoice.id,
        facture_ligne_id: l.id,
        article_id: l.article_id,
        code_article_snapshot: l.code_article_snapshot,
        designation_snapshot_fr: l.designation_snapshot_fr,
        designation_snapshot_ar: l.designation_snapshot_ar,
        designation_complementaire: l.designation_complementaire,
        unite_code_snapshot: l.unite_code_snapshot,
        quantite: l.quantite,
        prix_unitaire_ht: l.prix_unitaire_ht,
        discount_type: l.discount_type,
        taux_remise_pct: l.taux_remise_pct,
        remise_fixe_tnd: l.remise_fixe_tnd,
        soumis_fodec: l.soumis_fodec,
        tva_id: l.tva_id
      }));
    } else {
      const invLineMap = new Map(invoice.lignes.map((l) => [l.id, l]));
      selectedLines = body.lignes.map((reqLine) => {
        const reqFactureLigneId = reqLine.facture_ligne_id ?? reqLine.factureLigneId;
        const orig = reqFactureLigneId ? invLineMap.get(reqFactureLigneId) : undefined;
        if (!orig) {
          throw new AppError(
            400,
            "ERR-AVO-INVOICE-NOT-VALIDATED",
            "Ligne de facture introuvable sur la facture d'origine"
          );
        }
        return {
          facture_id: invoice.id,
          facture_ligne_id: orig.id,
          article_id: orig.article_id,
          code_article_snapshot: orig.code_article_snapshot,
          designation_snapshot_fr: orig.designation_snapshot_fr,
          designation_snapshot_ar: orig.designation_snapshot_ar,
          designation_complementaire: orig.designation_complementaire,
          unite_code_snapshot: orig.unite_code_snapshot,
          quantite: reqLine.quantite,
          prix_unitaire_ht: orig.prix_unitaire_ht,
          discount_type: orig.discount_type,
          taux_remise_pct: orig.taux_remise_pct,
          remise_fixe_tnd: orig.remise_fixe_tnd,
          soumis_fodec: orig.soumis_fodec,
          tva_id: orig.tva_id
        };
      });
    }

    const reouvrirSource =
      body.reouvrir_source_pour_refacturation ?? body.reouvrirSourcePourRefacturation ?? false;
    const requestedReintegrer =
      body.reintegrer_stock ?? body.reintegrerStock ?? false;
    const reintegrerStock = body.nature_avoir === "FINANCIER" ? false : requestedReintegrer;
    const requestedDepotId = body.depot_id !== undefined ? body.depot_id : body.depotId;
    const resolvedDepotId = reintegrerStock
      ? this.inventoryService
        ? await this.inventoryService.resolveActiveWarehouseId(
            ctx.tenantId,
            requestedDepotId ?? null
          )
        : (requestedDepotId ?? null)
      : null;

    this.assertReopenEligibility({
      reouvrirSource,
      typeAvoir: body.type_avoir,
      natureAvoir: body.nature_avoir,
      invoicesById: invoicesMap,
      lines: selectedLines
    });

    const { fiscalResult, rembourserTimbreEffective, linesWrite } =
      await this.computeCreditNoteLinesAndTotals({
        tenantId: ctx.tenantId,
        customer,
        dateAvoirIso,
        typeAvoir: body.type_avoir,
        rembourserTimbre: body.rembourser_timbre,
        originalStampDutyCharged: invoice.timbre_fiscal_applique,
        lines: selectedLines,
        invoicesById: invoicesMap
      });

    const totalTtcMillimes = BigInt(fiscalResult.totals.total_ttc_millimes);
    const totalTtcStr = millimesBigIntToTndString(totalTtcMillimes);

    const { allocationsWrite } = await this.validateAllocationsAndCeilings({
      tenantId: ctx.tenantId,
      clientId: customer.id,
      typeAvoir: body.type_avoir,
      allocations: [{ facture_id: invoice.id, montant_impute_tnd: totalTtcStr }],
      expectedTotalTtcMillimes: totalTtcMillimes
    });

    const tenantSnapshot = await this.repository.findTenantSnapshot(ctx.tenantId);
    const shortId = crypto.randomUUID().slice(0, 8).toUpperCase();
    const draftRef = `BROUIL-AVO-${shortId}`;
    const exercice = Number(dateAvoirIso.slice(0, 4));

    const created = await this.repository.create({
      tenant_id: ctx.tenantId,
      reference_avoir: draftRef,
      has_legal_number: false,
      exercice_comptable: exercice,
      client_id: customer.id,
      type_avoir: body.type_avoir,
      nature_avoir: body.nature_avoir,
      date_avoir: parseIsoDate(dateAvoirIso),
      motif_id: reason.id,
      commentaire_motif: body.commentaire_motif ?? null,
      rembourser_timbre: rembourserTimbreEffective,
      reintegrer_stock: reintegrerStock,
      depot_id: resolvedDepotId,
      reouvrir_source_pour_refacturation: reouvrirSource,
      accounting_sign: fiscalResult.accounting_sign,
      montant_brut_ht: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_gross_ht_millimes)),
      total_remise: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_discount_millimes)),
      montant_ht: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_net_ht_millimes)),
      montant_fodec: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_fodec_millimes)),
      total_base_tva: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_vat_base_millimes)),
      montant_tva: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_vat_millimes)),
      total_tva_suspendue: millimesBigIntToTndString(
        BigInt(fiscalResult.totals.total_suspended_vat_millimes)
      ),
      timbre_fiscal: millimesBigIntToTndString(BigInt(fiscalResult.totals.stamp_duty_millimes)),
      montant_ttc: totalTtcStr,
      vat_suspension_applied: fiscalResult.vat_suspension.applied,
      vat_suspension_cert_snapshot: fiscalResult.vat_suspension.certificate_number,
      vat_suspension_po_snapshot: fiscalResult.vat_suspension.purchase_order_ref,
      montant_lettres_fr: amountToWordsTnd(fiscalResult.totals.total_ttc_millimes, "fr"),
      montant_lettres_ar: amountToWordsTnd(fiscalResult.totals.total_ttc_millimes, "ar"),
      ventilation_tva_json: fiscalResult.vat_breakdown,
      client_snapshot_json: buildClientSnapshot(customer),
      tenant_snapshot_json: tenantSnapshot,
      notes: body.notes ?? null,
      created_by: ctx.userId,
      lignes: linesWrite,
      allocations: allocationsWrite
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.credit_note.created",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        credit_note_id: created.id,
        credit_note_number: created.reference_avoir,
        original_invoice_id: invoice.id,
        total_ttc: created.montant_ttc,
        reason: reason.libelle_fr
      }
    });

    return toDto(created);
  }

  async update(
    ctx: CreditNoteActorContext,
    id: string,
    body: UpdateCreditNoteBody
  ): Promise<CreditNoteDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Avoir client introuvable");
    }
    if (existing.statut !== "EN_COURS") {
      throw new AppError(
        409,
        "ERR-AVO-IMMUTABLE",
        "Modification interdite : seuls les avoirs au statut EN_COURS peuvent être modifiés"
      );
    }

    const customer = await this.repository.findCustomerById(ctx.tenantId, existing.client_id);
    if (!customer) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }

    const nextMotifId = body.motif_id ?? existing.motif_id;
    const reason = await this.repository.findReasonById(ctx.tenantId, nextMotifId);
    if (!reason) {
      throw new AppError(400, "ERR-AVO-INVALID-REASON", "Motif d'avoir introuvable");
    }

    const nextDateIso = body.date_avoir ?? formatIsoDate(existing.date_avoir);
    const nextType: CreditNoteType = body.type_avoir ?? existing.type_avoir;
    const nextNature: CreditNoteNature = body.nature_avoir ?? existing.nature_avoir;
    const nextRembourserTimbre =
      body.rembourser_timbre !== undefined ? body.rembourser_timbre : existing.rembourser_timbre;
    const explicitReouvrirSource =
      body.reouvrir_source_pour_refacturation ?? body.reouvrirSourcePourRefacturation;
    const nextReouvrirSource =
      explicitReouvrirSource !== undefined
        ? explicitReouvrirSource
        : existing.reouvrir_source_pour_refacturation;
    const explicitReintegrer =
      body.reintegrer_stock !== undefined ? body.reintegrer_stock : body.reintegrerStock;
    const rawNextReintegrer =
      explicitReintegrer !== undefined ? explicitReintegrer : Boolean(existing.reintegrer_stock);
    const nextReintegrerStock = nextNature === "FINANCIER" ? false : rawNextReintegrer;
    const requestedDepotId = body.depot_id !== undefined ? body.depot_id : body.depotId;
    const nextDepotId = nextReintegrerStock
      ? requestedDepotId !== undefined
        ? this.inventoryService
          ? await this.inventoryService.resolveActiveWarehouseId(ctx.tenantId, requestedDepotId)
          : requestedDepotId
        : (existing.depot_id ??
          (this.inventoryService
            ? await this.inventoryService.resolveActiveWarehouseId(ctx.tenantId, null)
            : null))
      : null;

    const nextAllocationsInput: CreditNoteAllocationInput[] =
      body.allocations ??
      existing.factures.map((f) => ({
        facture_id: f.facture_id,
        montant_impute_tnd: f.montant_impute_tnd
      }));

    const nextLinesInput: CreditNoteLineInput[] =
      body.lignes ??
      existing.lignes.map((l) => ({
        facture_id: l.facture_id,
        facture_ligne_id: l.facture_ligne_id,
        article_id: l.article_id,
        code_article_snapshot: l.code_article_snapshot,
        designation_snapshot_fr: l.designation_snapshot_fr,
        designation_snapshot_ar: l.designation_snapshot_ar,
        designation_complementaire: l.designation_complementaire,
        unite_code_snapshot: l.unite_code_snapshot,
        quantite: l.quantite,
        prix_unitaire_ht: l.prix_unitaire_ht,
        discount_type: l.discount_type,
        taux_remise_pct: l.taux_remise_pct,
        remise_fixe_tnd: l.remise_fixe_tnd,
        soumis_fodec: l.soumis_fodec,
        tva_id: l.tva_id
      }));

    const invoiceIds = nextAllocationsInput.map((a) => a.facture_id);
    const invoicesById = await this.repository.findInvoicesByIds(ctx.tenantId, invoiceIds);
    const primaryInvoice = invoicesById.get(nextAllocationsInput[0]!.facture_id);
    if (!primaryInvoice || primaryInvoice.statut_facture !== "VALIDEE") {
      throw new AppError(
        400,
        "ERR-AVO-INVOICE-NOT-VALIDATED",
        "Chaque facture rattachée doit être au statut VALIDEE"
      );
    }

    const normalizedNextLines: CreditNoteLineInput[] = nextLinesInput.map((l) => ({
      ...l,
      facture_ligne_id: l.facture_ligne_id ?? l.factureLigneId ?? null
    }));

    this.assertReopenEligibility({
      reouvrirSource: nextReouvrirSource,
      typeAvoir: nextType,
      natureAvoir: nextNature,
      invoicesById,
      lines: normalizedNextLines
    });

    const { fiscalResult, rembourserTimbreEffective, linesWrite } =
      await this.computeCreditNoteLinesAndTotals({
        tenantId: ctx.tenantId,
        customer,
        dateAvoirIso: nextDateIso,
        typeAvoir: nextType,
        rembourserTimbre: nextRembourserTimbre,
        originalStampDutyCharged: primaryInvoice.timbre_fiscal_applique,
        lines: normalizedNextLines,
        invoicesById
      });

    const totalTtcMillimes = BigInt(fiscalResult.totals.total_ttc_millimes);
    const { allocationsWrite } = await this.validateAllocationsAndCeilings({
      tenantId: ctx.tenantId,
      clientId: customer.id,
      typeAvoir: nextType,
      allocations: nextAllocationsInput,
      expectedTotalTtcMillimes: totalTtcMillimes,
      excludeCreditNoteId: existing.id
    });

    const updated = await this.repository.update({
      tenantId: ctx.tenantId,
      id: existing.id,
      updated_by: ctx.userId,
      expectedVersionLock: body.version_lock,
      exercice_comptable: Number(nextDateIso.slice(0, 4)),
      type_avoir: nextType,
      nature_avoir: nextNature,
      date_avoir: parseIsoDate(nextDateIso),
      motif_id: reason.id,
      commentaire_motif:
        body.commentaire_motif !== undefined ? body.commentaire_motif : existing.commentaire_motif,
      rembourser_timbre: rembourserTimbreEffective,
      reintegrer_stock: nextReintegrerStock,
      depot_id: nextDepotId,
      reouvrir_source_pour_refacturation: nextReouvrirSource,
      montant_brut_ht: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_gross_ht_millimes)),
      total_remise: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_discount_millimes)),
      montant_ht: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_net_ht_millimes)),
      montant_fodec: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_fodec_millimes)),
      total_base_tva: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_vat_base_millimes)),
      montant_tva: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_vat_millimes)),
      total_tva_suspendue: millimesBigIntToTndString(
        BigInt(fiscalResult.totals.total_suspended_vat_millimes)
      ),
      timbre_fiscal: millimesBigIntToTndString(BigInt(fiscalResult.totals.stamp_duty_millimes)),
      montant_ttc: millimesBigIntToTndString(totalTtcMillimes),
      vat_suspension_applied: fiscalResult.vat_suspension.applied,
      vat_suspension_cert_snapshot: fiscalResult.vat_suspension.certificate_number,
      vat_suspension_po_snapshot: fiscalResult.vat_suspension.purchase_order_ref,
      montant_lettres_fr: amountToWordsTnd(fiscalResult.totals.total_ttc_millimes, "fr"),
      montant_lettres_ar: amountToWordsTnd(fiscalResult.totals.total_ttc_millimes, "ar"),
      ventilation_tva_json: fiscalResult.vat_breakdown,
      client_snapshot_json: buildClientSnapshot(customer),
      notes: body.notes !== undefined ? body.notes : existing.notes,
      lignes: linesWrite,
      allocations: allocationsWrite
    });

    if (updated === "CONFLICT") {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Cet avoir a été modifié par un autre utilisateur. Veuillez recharger la page."
      );
    }
    if (!updated) {
      throw new AppError(404, "NOT_FOUND", "Avoir client introuvable");
    }

    return toDto(updated);
  }

  async submit(ctx: CreditNoteActorContext, id: string): Promise<CreditNoteDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Avoir client introuvable");
    }
    if (existing.statut !== "EN_COURS") {
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        "Seul un avoir au statut EN_COURS peut être soumis à validation"
      );
    }
    const updated = await this.repository.submit(ctx.tenantId, existing.id, ctx.userId);
    return toDto(updated);
  }

  async validate(ctx: CreditNoteActorContext, id: string): Promise<CreditNoteDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Avoir client introuvable");
    }
    if (existing.statut !== "EN_COURS" && existing.statut !== "EN_VALIDATION") {
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        "Cet avoir ne peut plus être validé dans son statut actuel"
      );
    }

    const customer = await this.repository.findCustomerById(ctx.tenantId, existing.client_id);
    if (!customer) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }

    const invoiceIds = existing.factures.map((f) => f.facture_id);
    const invoicesById = await this.repository.findInvoicesByIds(ctx.tenantId, invoiceIds);
    if (invoiceIds.length === 0) {
      throw new AppError(
        400,
        "ERR-AVO-INVOICE-NOT-VALIDATED",
        "L'avoir doit être imputé à au moins une facture validée"
      );
    }

    const primaryInvoice = invoicesById.get(invoiceIds[0]!);
    if (!primaryInvoice || primaryInvoice.statut_facture !== "VALIDEE") {
      throw new AppError(
        400,
        "ERR-AVO-INVOICE-NOT-VALIDATED",
        "Chaque facture imputée doit être au statut VALIDEE"
      );
    }

    const linesInput: CreditNoteLineInput[] = existing.lignes.map((l) => ({
      facture_id: l.facture_id,
      facture_ligne_id: l.facture_ligne_id,
      article_id: l.article_id,
      code_article_snapshot: l.code_article_snapshot,
      designation_snapshot_fr: l.designation_snapshot_fr,
      designation_snapshot_ar: l.designation_snapshot_ar,
      designation_complementaire: l.designation_complementaire,
      unite_code_snapshot: l.unite_code_snapshot,
      quantite: l.quantite,
      prix_unitaire_ht: l.prix_unitaire_ht,
      discount_type: l.discount_type,
      taux_remise_pct: l.taux_remise_pct,
      remise_fixe_tnd: l.remise_fixe_tnd,
      soumis_fodec: l.soumis_fodec,
      tva_id: l.tva_id
    }));

    this.assertReopenEligibility({
      reouvrirSource: existing.reouvrir_source_pour_refacturation,
      typeAvoir: existing.type_avoir,
      natureAvoir: existing.nature_avoir,
      invoicesById,
      lines: linesInput
    });

    const dateAvoirIso = formatIsoDate(existing.date_avoir);
    const { fiscalResult, linesWrite } = await this.computeCreditNoteLinesAndTotals({
      tenantId: ctx.tenantId,
      customer,
      dateAvoirIso,
      typeAvoir: existing.type_avoir,
      rembourserTimbre: existing.rembourser_timbre,
      originalStampDutyCharged: primaryInvoice.timbre_fiscal_applique,
      lines: linesInput,
      invoicesById
    });

    const totalTtcMillimes = BigInt(fiscalResult.totals.total_ttc_millimes);

    await this.validateAllocationsAndCeilings({
      tenantId: ctx.tenantId,
      clientId: customer.id,
      typeAvoir: existing.type_avoir,
      allocations: existing.factures.map((f) => ({
        facture_id: f.facture_id,
        montant_impute_tnd: f.montant_impute_tnd
      })),
      expectedTotalTtcMillimes: totalTtcMillimes,
      excludeCreditNoteId: existing.id
    });

    const fiscalParams = await this.repository.findFiscalParams(ctx.tenantId);
    const tenantSnapshot = await this.repository.findTenantSnapshot(ctx.tenantId);

    const {
      creditNote: validated,
      sourcesReouvertes,
      reopenedDeliveryNoteIds,
      reopenedOrderIds,
      reopenedQuoteIds
    } = await this.repository.validateAtomic({
      tenantId: ctx.tenantId,
      creditNoteId: existing.id,
      userId: ctx.userId,
      exerciceComptable: existing.exercice_comptable,
      numberFormat: fiscalParams.creditNoteNumberFormat,
      montant_brut_ht: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_gross_ht_millimes)),
      total_remise: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_discount_millimes)),
      montant_ht: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_net_ht_millimes)),
      montant_fodec: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_fodec_millimes)),
      total_base_tva: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_vat_base_millimes)),
      montant_tva: millimesBigIntToTndString(BigInt(fiscalResult.totals.total_vat_millimes)),
      total_tva_suspendue: millimesBigIntToTndString(
        BigInt(fiscalResult.totals.total_suspended_vat_millimes)
      ),
      timbre_fiscal: millimesBigIntToTndString(BigInt(fiscalResult.totals.stamp_duty_millimes)),
      montant_ttc: millimesBigIntToTndString(totalTtcMillimes),
      vat_suspension_applied: fiscalResult.vat_suspension.applied,
      vat_suspension_cert_snapshot: fiscalResult.vat_suspension.certificate_number,
      vat_suspension_po_snapshot: fiscalResult.vat_suspension.purchase_order_ref,
      montant_lettres_fr: amountToWordsTnd(fiscalResult.totals.total_ttc_millimes, "fr"),
      montant_lettres_ar: amountToWordsTnd(fiscalResult.totals.total_ttc_millimes, "ar"),
      ventilation_tva_json: fiscalResult.vat_breakdown,
      client_snapshot_json: buildClientSnapshot(customer),
      tenant_snapshot_json: tenantSnapshot,
      lignes: linesWrite,
      computeNextInvoiceState: computeInvoiceStateAfterCreditNote,
      onInTx: async (tx, txCtx) => {
        if (
          !this.inventoryService ||
          !txCtx.reintegrerStock ||
          existing.nature_avoir === "FINANCIER" ||
          txCtx.stockMouvementGenereBefore
        ) {
          return { stockMouvementGenere: txCtx.stockMouvementGenereBefore };
        }

        const articleIds = linesWrite
          .map((l) => l.article_id)
          .filter((aid): aid is string => typeof aid === "string" && aid.length > 0);
        const stockedIds = await this.inventoryService.findStockedArticleIds(
          ctx.tenantId,
          articleIds,
          tx
        );
        if (stockedIds.size === 0) {
          return { stockMouvementGenere: false };
        }

        const resolvedDepotId = await this.inventoryService.resolveActiveWarehouseId(
          ctx.tenantId,
          txCtx.depotId,
          null,
          tx
        );
        if (!resolvedDepotId) {
          throw new AppError(
            400,
            "ERR-STK-WAREHOUSE-REQUIRED",
            "Un dépôt actif est obligatoire pour réintégrer les articles en stock"
          );
        }

        // Cache original exit movements by source doc so we recover exact original exit CUMP
        const exitCostCache = new Map<string, Map<string, string>>();
        const getOriginalExitCost = async (
          sourceType: "DELIVERY_NOTE" | "INVOICE",
          sourceId: string,
          articleId: string
        ): Promise<string | null> => {
          const cacheKey = `${sourceType}:${sourceId}`;
          let byArticle = exitCostCache.get(cacheKey);
          if (!byArticle) {
            const movs = await this.inventoryService!.findSourceExitMovements(
              ctx.tenantId,
              sourceType,
              sourceId,
              tx
            );
            byArticle = new Map<string, string>();
            for (const m of movs) {
              if (!byArticle.has(m.article_id)) {
                byArticle.set(m.article_id, m.cout_unitaire_tnd);
              }
            }
            exitCostCache.set(cacheKey, byArticle);
          }
          return byArticle.get(articleId) ?? null;
        };

        let generatedAny = false;
        for (const line of linesWrite) {
          if (!line.article_id || !stockedIds.has(line.article_id)) continue;

          let unitCostTnd: string | null = null;
          if (line.facture_ligne_id) {
            const src = txCtx.invoiceLineSourceMap.get(line.facture_ligne_id);
            if (src?.bl_id) {
              unitCostTnd = await getOriginalExitCost("DELIVERY_NOTE", src.bl_id, line.article_id);
            }
            if (unitCostTnd === null && src?.facture_id) {
              unitCostTnd = await getOriginalExitCost("INVOICE", src.facture_id, line.article_id);
            }
          }
          if (unitCostTnd === null && (line.facture_id ?? txCtx.fallbackInvoiceId)) {
            unitCostTnd = await getOriginalExitCost(
              "INVOICE",
              (line.facture_id ?? txCtx.fallbackInvoiceId)!,
              line.article_id
            );
          }
          if (unitCostTnd === null) {
            unitCostTnd = await this.inventoryService.findArticleCurrentCump(
              ctx.tenantId,
              resolvedDepotId,
              line.article_id,
              tx
            );
          }

          const entryRes = await this.inventoryService.recordEntry(tx, {
            tenantId: ctx.tenantId,
            userId: ctx.userId,
            depotId: resolvedDepotId,
            articleId: line.article_id,
            typeMouvement: "RETOUR_CLIENT",
            quantite: line.quantite,
            coutUnitaireTnd: unitCostTnd,
            sourceDocType: "CREDIT_NOTE",
            sourceDocId: existing.id,
            sourceDocNumero: txCtx.finalReference,
            dateMouvement: existing.date_avoir
          });
          if (!entryRes.skipped) {
            generatedAny = true;
          }
        }

        return { stockMouvementGenere: generatedAny };
      }
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.credit_note.validated",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        credit_note_id: validated.id,
        credit_note_number: validated.reference_avoir,
        customer_id: validated.client_id,
        type_avoir: validated.type_avoir,
        total_ttc: validated.montant_ttc,
        refund_stamp_duty: validated.rembourser_timbre,
        reouvrirSourcePourRefacturation: validated.reouvrir_source_pour_refacturation,
        sourcesReouvertes,
        reopenedDeliveryNoteIds,
        reopenedOrderIds,
        reopenedQuoteIds,
        allocations: validated.factures.map((f) => ({
          facture_id: f.facture_id,
          montant_affecte_tnd: f.montant_impute_tnd
        })),
        validated_at: (validated.validated_at ?? new Date()).toISOString()
      }
    });

    return toDto(validated);
  }

  async reopenSources(
    ctx: CreditNoteActorContext,
    id: string,
    body: ReopenCreditNoteSourcesBody
  ): Promise<CreditNoteDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Avoir client introuvable");
    }
    if (existing.statut !== "VALIDEE") {
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        "La réouverture a posteriori des sources n'est autorisée que sur un avoir déjà validé"
      );
    }
    if (existing.sources_reouvertes) {
      throw new AppError(
        409,
        "ERR-AVO-SOURCES-ALREADY-REOPENED",
        "Les documents sources de cet avoir ont déjà été réouverts"
      );
    }

    const invoiceIds = existing.factures.map((f) => f.facture_id);
    const invoicesById = await this.repository.findInvoicesByIds(ctx.tenantId, invoiceIds);

    this.assertReopenEligibility({
      reouvrirSource: true,
      typeAvoir: existing.type_avoir,
      natureAvoir: existing.nature_avoir,
      invoicesById,
      lines: existing.lignes
    });

    const reopened = await this.repository.reopenSourcesAtomic({
      tenantId: ctx.tenantId,
      creditNoteId: existing.id,
      userId: ctx.userId,
      motif: body.motif
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.credit_note.sources_reopened",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        credit_note_id: reopened.creditNote.id,
        credit_note_number: reopened.creditNote.reference_avoir,
        customer_id: reopened.creditNote.client_id,
        motif_reouverture_sources: body.motif,
        reopened_delivery_note_ids: reopened.reopenedDeliveryNoteIds,
        reopened_order_ids: reopened.reopenedOrderIds,
        reopened_quote_ids: reopened.reopenedQuoteIds,
        reopened_at: (reopened.creditNote.sources_reouvertes_at ?? new Date()).toISOString()
      }
    });

    return toDto(reopened.creditNote);
  }

  async generatePdf(
    ctx: CreditNoteActorContext,
    id: string,
    lang: "fr" | "ar" = "fr"
  ): Promise<{ buffer: Buffer; filename: string }> {
    const dto = await this.getById(ctx, id);
    const buffer = await generateCreditNotePdfBuffer(dto, lang);
    const safeRef = dto.reference_avoir.replace(/[^A-Za-z0-9-_]/g, "_");
    return {
      buffer,
      filename: `${safeRef}.pdf`
    };
  }
}
