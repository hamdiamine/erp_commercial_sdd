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
  CreditNoteStatus,
  CreditNoteType,
  InvoiceStatus,
  LineDiscountType,
  PaymentScheduleStatus,
  PaymentSettlementStatus,
  TariffSource
} from "../../generated/prisma/index.js";
import {
  createEmptyLinkedDocuments,
  type InvoiceLinkedPaymentItem,
  type LinkedDocumentsGroup
} from "../../lib/document-links.js";
import { AppError } from "../../lib/errors.js";
import { generateInvoicePdfBuffer } from "../../lib/invoice-pdf.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import { evaluatePenaltyExpression } from "../../lib/penalty-ast.js";
import type {
  InventoryService,
  StockWarningDto
} from "../inventory/inventory.service.js";
import {
  calculatePaymentScheduleDueDates,
  percentToBasisPoints
} from "../payment-terms/payment-terms.service.js";
import type { SalesPricingRepository } from "../sales-pricing/sales-pricing.repository.js";
import type { SalesPricingService } from "../sales-pricing/sales-pricing.service.js";
import {
  millimesBigIntToTndString,
  tndStringToMillimesBigInt,
  type DeliveryNoteForInvoicingLine,
  type InvoiceCustomerSummaryRecord,
  type InvoiceKpisRecord,
  type InvoiceLinkedOrderSummary,
  type InvoiceLineRecord,
  type InvoiceLineWriteData,
  type InvoicePaymentTermRecord,
  type InvoicePenaltyFormulaRecord,
  type InvoiceRecord,
  type InvoicesRepository,
  type InvoiceTenantSnapshot,
  type OrderForInvoicingRecord,
  type PaymentScheduleRecord,
  type PaymentScheduleWriteData,
  type QuoteForInvoicingLine
} from "./invoices.repository.js";
import type {
  CancelValidationBody,
  CreateInvoiceBody,
  CreateInvoiceFromDeliveryNotesBody,
  CreateInvoiceFromOrderBody,
  CreateInvoiceFromQuoteBody,
  InvoiceLineInput,
  ListInvoicesQuery,
  UpdateInvoiceBody
} from "./invoices.schema.js";

export interface InvoiceActorContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

export interface InvoiceLineDto {
  id: string;
  devis_ligne_id: string | null;
  commande_ligne_id: string | null;
  bl_ligne_id: string | null;
  ordre: number;
  article_id: string;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  designation_complementaire: string | null;
  unite_code_snapshot: string;
  quantite: string;
  prix_unitaire_ht: string;
  prix_verrouille: boolean;
  tarif_source: TariffSource;
  tarif_source_id: string | null;
  discount_type: LineDiscountType;
  taux_remise_pct: string;
  remise_fixe_tnd: string;
  remise_depasse_plafond: boolean;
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

export interface PaymentScheduleDto {
  id: string;
  numero_tranche: number;
  pourcentage: string;
  date_echeance: string;
  montant_tnd: string;
  montant_regle_tnd: string;
  statut: PaymentScheduleStatus;
}

export interface InvoiceDeliveryNoteLinkDto {
  bon_livraison_id: string;
  numero_bl: string;
  type_document: string;
  date_livraison: string;
}

export interface InvoiceCreditNoteLinkDto {
  id: string;
  avoir_id: string;
  reference_avoir: string;
  date_avoir: string;
  type_avoir: CreditNoteType;
  statut: CreditNoteStatus;
  montant_impute_tnd: string;
}

export interface InvoiceClientSnapshot {
  code_client: string;
  raison_sociale: string;
  type_client: string;
  matricule_fiscal: string;
  registre_rne: string | null;
  adresse: string;
  email_facturation: string;
  telephone: string;
  exonere_tva: boolean;
  fodec_exempt: boolean;
  stamp_duty_exempt: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_po_ref: string | null;
  vat_suspension_valid_from: string | null;
  vat_suspension_valid_until: string | null;
}

export interface InvoiceDto {
  id: string;
  tenant_id: string;
  reference_facture: string;
  has_legal_number: boolean;
  exercice_comptable: number;
  devis_id: string | null;
  commande_id: string | null;
  valant_bl: boolean;
  client_id: string;
  depot_id?: string | null;
  depot?: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  } | null;
  stock_mouvement_genere?: boolean;
  warnings?: StockWarningDto[];
  secteur_zone_id: string;
  modalite_paiement_id: string;
  formule_penalite_id: string | null;
  date_facture: string;
  date_echeance: string;
  est_echue: boolean;
  nb_jours_retard_penalite: number;
  penalite_calculee_tnd: string;
  penalite_appliquee_tnd: string;
  penalite_surchargee: boolean;
  penalite_motif_surcharge: string | null;
  montant_brut_ht: string;
  total_remise: string;
  montant_ht: string;
  montant_fodec: string;
  total_base_tva: string;
  montant_tva: string;
  total_tva_suspendue: string;
  timbre_fiscal_applique: boolean;
  timbre_fiscal: string;
  montant_ttc: string;
  net_a_payer_ttc: string;
  montant_avoirs_tnd: string;
  montant_regle_tnd: string;
  reliquat_tnd: string;
  vat_suspension_applied: boolean;
  vat_suspension_cert_snapshot: string | null;
  vat_suspension_po_snapshot: string | null;
  montant_lettres_fr: string | null;
  montant_lettres_ar: string | null;
  ventilation_tva: VatBreakdownItem[];
  client_snapshot: InvoiceClientSnapshot;
  tenant_snapshot: InvoiceTenantSnapshot | null;
  notes: string | null;
  statut_facture: InvoiceStatus;
  statut_reglement: PaymentSettlementStatus;
  validated_by: string | null;
  validated_at: string | null;
  motif_annulation_validation: string | null;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  version_lock: number;
  devis?: {
    id: string;
    numero_devis: string;
    version_num: number;
  } | null;
  commande?: {
    id: string;
    numero_commande: string;
    reference_bc_client?: string | null;
    statut: string;
  } | null;
  commandes_liees?: InvoiceLinkedOrderSummary[];
  references_bc_client?: string[];
  client?: {
    id: string;
    code_client: string;
    raison_sociale: string;
    matricule_fiscal: string;
    adresse: string;
    telephone: string;
    email_facturation: string;
    statut: string;
    encours_autorise_tnd: string;
    encours_consomme_tnd: string;
    exonere_tva: boolean;
    fodec_exempt: boolean;
    stamp_duty_exempt: boolean;
    vat_suspension_cert_number: string | null;
    vat_suspension_po_ref: string | null;
    vat_suspension_valid_from: string | null;
    vat_suspension_valid_until: string | null;
  };
  modalite_paiement?: InvoicePaymentTermRecord;
  formule_penalite?: InvoicePenaltyFormulaRecord | null;
  lignes: InvoiceLineDto[];
  echeancier: PaymentScheduleDto[];
  avoirs: InvoiceCreditNoteLinkDto[];
  delivery_notes: InvoiceDeliveryNoteLinkDto[];
  reglementsLies?: InvoiceLinkedPaymentItem[];
  documentsLies?: LinkedDocumentsGroup;
}

export interface PaginatedInvoicesDto {
  data: InvoiceDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
  kpis: InvoiceKpisRecord;
}

// ============================================================================
// Pure helpers
// ============================================================================

function formatIsoDate(d: Date): string {
  const y = String(d.getUTCFullYear()).padStart(4, "0");
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseIsoDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function getTodayIso(): string {
  return formatIsoDate(new Date());
}

function normalizeDecimal(raw: string, decimals: number): string {
  const trimmed = raw.trim();
  const [intPart = "0", fracPart = ""] = trimmed.split(".");
  return `${BigInt(intPart).toString()}.${fracPart.padEnd(decimals, "0").slice(0, decimals)}`;
}

function percentStringToBps(raw: string): number {
  const [intPart = "0", fracPart = ""] = raw.trim().split(".");
  const padded = fracPart.padEnd(2, "0").slice(0, 2);
  return Number(BigInt(intPart) * 100n + BigInt(padded));
}

function bpsToPercentString(bps: number): string {
  const intPart = Math.floor(bps / 100);
  const fracPart = String(bps % 100).padStart(2, "0");
  return `${String(intPart)}.${fracPart}`;
}

function halfUpDivBigInt(numerator: bigint, denominator: bigint): bigint {
  return (numerator * 2n + denominator) / (2n * denominator);
}

function buildCustomerFiscalProfile(customer: InvoiceCustomerSummaryRecord): CustomerFiscalProfileInput {
  let vatSuspension: CustomerFiscalProfileInput["vat_suspension"] = null;
  if (
    customer.exonere_tva &&
    customer.vat_suspension_cert_number &&
    customer.vat_suspension_valid_from &&
    customer.vat_suspension_valid_until
  ) {
    vatSuspension = {
      certificate_number: customer.vat_suspension_cert_number,
      ...(customer.vat_suspension_po_ref
        ? { purchase_order_ref: customer.vat_suspension_po_ref }
        : {}),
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

/**
 * Generates deterministic payment schedule tranches from a PaymentTerm and exact net_a_payer_millimes.
 * Guarantees SUM(tranches.montant_tnd) === net_a_payer_ttc to the exact millime (remainder adjusted on last tranche).
 */
export function buildPaymentSchedule(
  dateFactureIso: string,
  paymentTerm: InvoicePaymentTermRecord,
  netAPayerMillimes: bigint
): { tranches: PaymentScheduleWriteData[]; lastDueDate: Date } {
  const rawTranches =
    paymentTerm.tranches_json.length > 0
      ? paymentTerm.tranches_json
      : [{ pct: 100, jours: paymentTerm.nb_jours }];

  const dueDates = calculatePaymentScheduleDueDates(
    dateFactureIso,
    rawTranches,
    paymentTerm.fin_de_mois
  );

  const tranches: PaymentScheduleWriteData[] = [];
  let allocatedMillimes = 0n;

  for (let i = 0; i < dueDates.length; i++) {
    const item = dueDates[i]!;
    const isLast = i === dueDates.length - 1;
    let trancheMillimes: bigint;
    if (isLast) {
      trancheMillimes = netAPayerMillimes - allocatedMillimes;
      if (trancheMillimes < 0n) trancheMillimes = 0n;
    } else {
      const bp = percentToBasisPoints(item.pct);
      trancheMillimes = halfUpDivBigInt(netAPayerMillimes * bp, 10_000n);
      allocatedMillimes += trancheMillimes;
    }

    tranches.push({
      numero_tranche: i + 1,
      pourcentage: item.pct.toFixed(2),
      date_echeance: parseIsoDate(item.due_date),
      montant_tnd: millimesBigIntToTndString(trancheMillimes)
    });
  }

  const lastDueDate =
    tranches.length > 0
      ? tranches[tranches.length - 1]!.date_echeance
      : parseIsoDate(dateFactureIso);

  return { tranches, lastDueDate };
}

function mapLineDto(line: InvoiceLineRecord): InvoiceLineDto {
  return {
    id: line.id,
    devis_ligne_id: line.devis_ligne_id ?? null,
    commande_ligne_id: line.commande_ligne_id,
    bl_ligne_id: line.bl_ligne_id ?? null,
    ordre: line.ordre,
    article_id: line.article_id,
    code_article_snapshot: line.code_article_snapshot,
    designation_snapshot_fr: line.designation_snapshot_fr,
    designation_snapshot_ar: line.designation_snapshot_ar,
    designation_complementaire: line.designation_complementaire,
    unite_code_snapshot: line.unite_code_snapshot,
    quantite: line.quantite,
    prix_unitaire_ht: line.prix_unitaire_ht,
    prix_verrouille: line.prix_verrouille,
    tarif_source: line.tarif_source,
    tarif_source_id: line.tarif_source_id,
    discount_type: line.discount_type,
    taux_remise_pct: line.taux_remise_pct,
    remise_fixe_tnd: line.remise_fixe_tnd,
    remise_depasse_plafond: line.remise_depasse_plafond,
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

function mapScheduleDto(item: PaymentScheduleRecord): PaymentScheduleDto {
  return {
    id: item.id,
    numero_tranche: item.numero_tranche,
    pourcentage: item.pourcentage,
    date_echeance: formatIsoDate(item.date_echeance),
    montant_tnd: item.montant_tnd,
    montant_regle_tnd: item.montant_regle_tnd,
    statut: item.statut
  };
}

function toDto(record: InvoiceRecord, todayIso: string): InvoiceDto {
  const dateEcheanceIso = formatIsoDate(record.date_echeance);
  const estEchue =
    record.statut_facture === "VALIDEE" &&
    record.statut_reglement !== "REGLEE_TOTALEMENT" &&
    record.statut_reglement !== "ANNULEE_PAR_AVOIR" &&
    tndStringToMillimesBigInt(record.reliquat_tnd) > 0n &&
    dateEcheanceIso < todayIso;

  return {
    id: record.id,
    tenant_id: record.tenant_id,
    reference_facture: record.reference_facture,
    has_legal_number: record.has_legal_number,
    exercice_comptable: record.exercice_comptable,
    devis_id: record.devis_id ?? null,
    commande_id: record.commande_id,
    valant_bl: Boolean(record.valant_bl),
    client_id: record.client_id,
    depot_id: record.depot_id ?? null,
    ...(record.depot !== undefined ? { depot: record.depot } : {}),
    stock_mouvement_genere: Boolean(record.stock_mouvement_genere),
    secteur_zone_id: record.secteur_zone_id,
    modalite_paiement_id: record.modalite_paiement_id,
    formule_penalite_id: record.formule_penalite_id,
    date_facture: formatIsoDate(record.date_facture),
    date_echeance: dateEcheanceIso,
    est_echue: estEchue,
    nb_jours_retard_penalite: record.nb_jours_retard_penalite,
    penalite_calculee_tnd: record.penalite_calculee_tnd,
    penalite_appliquee_tnd: record.penalite_appliquee_tnd,
    penalite_surchargee: record.penalite_surchargee,
    penalite_motif_surcharge: record.penalite_motif_surcharge,
    montant_brut_ht: record.montant_brut_ht,
    total_remise: record.total_remise,
    montant_ht: record.montant_ht,
    montant_fodec: record.montant_fodec,
    total_base_tva: record.total_base_tva,
    montant_tva: record.montant_tva,
    total_tva_suspendue: record.total_tva_suspendue,
    timbre_fiscal_applique: record.timbre_fiscal_applique,
    timbre_fiscal: record.timbre_fiscal,
    montant_ttc: record.montant_ttc,
    net_a_payer_ttc: record.net_a_payer_ttc,
    montant_avoirs_tnd: record.montant_avoirs_tnd,
    montant_regle_tnd: record.montant_regle_tnd,
    reliquat_tnd: record.reliquat_tnd,
    vat_suspension_applied: record.vat_suspension_applied,
    vat_suspension_cert_snapshot: record.vat_suspension_cert_snapshot,
    vat_suspension_po_snapshot: record.vat_suspension_po_snapshot,
    montant_lettres_fr: record.montant_lettres_fr,
    montant_lettres_ar: record.montant_lettres_ar,
    ventilation_tva: Array.isArray(record.ventilation_tva_json)
      ? (record.ventilation_tva_json as VatBreakdownItem[])
      : [],
    client_snapshot: record.client_snapshot_json as InvoiceClientSnapshot,
    tenant_snapshot: (record.tenant_snapshot_json as InvoiceTenantSnapshot | null) ?? null,
    notes: record.notes,
    statut_facture: record.statut_facture,
    statut_reglement: record.statut_reglement,
    validated_by: record.validated_by,
    validated_at: record.validated_at ? record.validated_at.toISOString() : null,
    motif_annulation_validation: record.motif_annulation_validation,
    created_at: record.created_at.toISOString(),
    created_by: record.created_by,
    updated_at: record.updated_at.toISOString(),
    updated_by: record.updated_by,
    version_lock: record.version_lock,
    ...(record.devis !== undefined ? { devis: record.devis } : {}),
    ...(record.commande !== undefined ? { commande: record.commande } : {}),
    commandes_liees:
      record.commandes_liees ?? (record.commande ? [record.commande] : []),
    references_bc_client: Array.from(
      new Set(
        (record.commandes_liees ?? (record.commande ? [record.commande] : []))
          .map((c) => c.reference_bc_client?.trim())
          .filter((ref): ref is string => Boolean(ref))
      )
    ),
    ...(record.client
      ? {
          client: {
            id: record.client.id,
            code_client: record.client.code_client,
            raison_sociale: record.client.raison_sociale,
            matricule_fiscal: record.client.matricule_fiscal,
            adresse: record.client.adresse,
            telephone: record.client.telephone,
            email_facturation: record.client.email_facturation,
            statut: record.client.statut,
            encours_autorise_tnd: record.client.encours_autorise_tnd,
            encours_consomme_tnd: record.client.encours_consomme_tnd,
            exonere_tva: record.client.exonere_tva,
            fodec_exempt: record.client.fodec_exempt,
            stamp_duty_exempt: record.client.stamp_duty_exempt,
            vat_suspension_cert_number: record.client.vat_suspension_cert_number,
            vat_suspension_po_ref: record.client.vat_suspension_po_ref,
            vat_suspension_valid_from: record.client.vat_suspension_valid_from
              ? formatIsoDate(record.client.vat_suspension_valid_from)
              : null,
            vat_suspension_valid_until: record.client.vat_suspension_valid_until
              ? formatIsoDate(record.client.vat_suspension_valid_until)
              : null
          }
        }
      : {}),
    ...(record.modalite_paiement ? { modalite_paiement: record.modalite_paiement } : {}),
    ...(record.formule_penalite !== undefined
      ? { formule_penalite: record.formule_penalite }
      : {}),
    lignes: record.lignes.map(mapLineDto),
    echeancier: record.echeancier.map(mapScheduleDto),
    avoirs: (record.avoirs ?? []).map((link) => ({
      id: link.id,
      avoir_id: link.avoir_id,
      reference_avoir: link.reference_avoir,
      date_avoir: formatIsoDate(link.date_avoir),
      type_avoir: link.type_avoir,
      statut: link.statut,
      montant_impute_tnd: link.montant_impute_tnd
    })),
    delivery_notes: (record.delivery_notes ?? []).map((link) => ({
      bon_livraison_id: link.bon_livraison_id,
      numero_bl: link.numero_bl,
      type_document: link.type_document,
      date_livraison: formatIsoDate(link.date_livraison)
    })),
    reglementsLies: record.reglementsLies ?? [],
    documentsLies: record.documentsLies ?? createEmptyLinkedDocuments()
  };
}

// ============================================================================
// Service
// ============================================================================

export class InvoicesService {
  constructor(
    private readonly repository: InvoicesRepository,
    private readonly salesPricingService: SalesPricingService,
    private readonly salesPricingRepository: SalesPricingRepository,
    private readonly eventPublisher: CommercialEventPublisher,
    private readonly inventoryService?: InventoryService
  ) {}

  async list(ctx: InvoiceActorContext, query: ListInvoicesQuery): Promise<PaginatedInvoicesDto> {
    const todayIso = getTodayIso();
    const now = new Date();
    const monthStartDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const monthEndDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0));

    const search = query.q ?? query.search;
    const statutFacture = query.statutFacture ?? query.statut_facture;
    const statutReglement = query.statutReglement ?? query.statut_reglement;
    const clientId = query.clientId ?? query.client_id;
    const secteurZoneId = query.secteurZoneId ?? query.secteur_zone_id;
    const dateFromRaw = query.dateFrom ?? query.date_from;
    const dateToRaw = query.dateTo ?? query.date_to;
    const echuesUniquement = query.echuesUniquement ?? query.echues_uniquement;
    const openOnly = query.openOnly ?? query.ouvertesUniquement ?? query.ouvertes_uniquement;

    const { items, total, kpis } = await this.repository.list({
      tenantId: ctx.tenantId,
      page: query.page,
      limit: query.limit,
      search,
      statutFacture,
      statutReglement,
      clientId,
      secteurZoneId,
      dateFrom: dateFromRaw ? parseIsoDate(dateFromRaw) : undefined,
      dateTo: dateToRaw ? parseIsoDate(dateToRaw) : undefined,
      echuesUniquement,
      openOnly,
      todayIso,
      monthStartDate,
      monthEndDate
    });

    return {
      data: items.map((item) => toDto(item, todayIso)),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.limit))
      },
      kpis
    };
  }

  async getById(ctx: InvoiceActorContext, id: string): Promise<InvoiceDto> {
    const record = await this.repository.findById(ctx.tenantId, id);
    if (!record) {
      throw new AppError(404, "NOT_FOUND", "Facture introuvable");
    }
    return toDto(record, getTodayIso());
  }

  private async resolveDefaultValantBl(
    tenantId: string,
    articleIds: string[],
    explicit?: boolean
  ): Promise<boolean> {
    if (explicit !== undefined) return explicit;
    if (!this.repository.findGoodsArticleIds || articleIds.length === 0) return false;
    const goodsIds = await this.repository.findGoodsArticleIds(tenantId, articleIds);
    return goodsIds.size > 0;
  }

  private async computeLinesAndTotals(params: {
    ctx: InvoiceActorContext;
    customer: InvoiceCustomerSummaryRecord;
    dateFactureIso: string;
    lignesInput: InvoiceLineInput[];
    order?: OrderForInvoicingRecord | null;
    quoteLineById?: Map<string, QuoteForInvoicingLine>;
    blLineById?: Map<string, DeliveryNoteForInvoicingLine>;
    fodecRateBps: number;
    stampDutyMillimes: number;
  }): Promise<{
    linesWrite: InvoiceLineWriteData[];
    fiscal: FiscalDocumentResult;
  }> {
    const tenantId = params.ctx.tenantId;
    const orderLineById = new Map(
      (params.order?.lignes ?? []).map((line) => [line.id, line])
    );

    // Expand linked elements if requested
    const expandedInputs: InvoiceLineInput[] = [...params.lignesInput];
    const initialArticleIds = Array.from(new Set(expandedInputs.map((l) => l.article_id)));
    const initialMetaMap = await this.repository.findArticlesMeta(
      tenantId,
      initialArticleIds
    );
    const presentArticleIds = new Set(initialArticleIds);

    for (const line of params.lignesInput) {
      if (line.include_linked_elements) {
        const meta = initialMetaMap.get(line.article_id);
        for (const linkedId of meta?.elements_lies_ids ?? []) {
          if (!presentArticleIds.has(linkedId)) {
            presentArticleIds.add(linkedId);
            expandedInputs.push({
              article_id: linkedId,
              quantite: "1.000",
              discount_type: "PERCENT",
              taux_remise_pct: 0,
              remise_fixe_tnd: "0.000"
            });
          }
        }
      }
    }

    const allArticleIds = Array.from(new Set(expandedInputs.map((l) => l.article_id)));
    const articleMetaMap = await this.repository.findArticlesMeta(
      tenantId,
      allArticleIds
    );

    const fiscalLines: FiscalLineInput[] = [];
    const preparedMeta: Array<{
      ordre: number;
      devis_ligne_id: string | null;
      commande_ligne_id: string | null;
      bl_ligne_id: string | null;
      article_id: string;
      code_article_snapshot: string;
      designation_snapshot_fr: string;
      designation_snapshot_ar: string | null;
      designation_complementaire: string | null;
      unite_code_snapshot: string;
      quantite: string;
      prix_unitaire_ht: string;
      prix_verrouille: boolean;
      tarif_source: TariffSource;
      tarif_source_id: string | null;
      discount_type: LineDiscountType;
      taux_remise_pct: string;
      remise_fixe_tnd: string;
      remise_depasse_plafond: boolean;
      soumis_fodec: boolean;
      tva_id: string;
      tva_code_snapshot: string;
    }> = [];

    for (let idx = 0; idx < expandedInputs.length; idx++) {
      const lineInput = expandedInputs[idx]!;
      const qtyMilli = tndStringToMillimesBigInt(lineInput.quantite);
      if (qtyMilli <= 0n) {
        throw new AppError(400, "VALIDATION_ERROR", "La quantité de la ligne doit être > 0");
      }

      const article = await this.salesPricingRepository.findArticleForPricing(
        tenantId,
        lineInput.article_id
      );
      if (!article) {
        throw new AppError(404, "NOT_FOUND", `Article introuvable (${lineInput.article_id})`);
      }

      const articleMeta = articleMetaMap.get(lineInput.article_id);
      const prixVerrouille = articleMeta?.prix_verrouille_facture ?? true;

      const linkedOrderLine = lineInput.commande_ligne_id
        ? orderLineById.get(lineInput.commande_ligne_id) ?? null
        : null;
      const linkedBlLine = lineInput.bl_ligne_id
        ? params.blLineById?.get(lineInput.bl_ligne_id) ?? null
        : null;
      const linkedQuoteLine = lineInput.devis_ligne_id
        ? params.quoteLineById?.get(lineInput.devis_ligne_id) ?? null
        : null;

      let resolvedPriceStr: string;
      let tarifSource: TariffSource;
      let tarifSourceId: string | null;
      let resolvedTvaId: string;
      let resolvedRemisePct = "0.00";
      let remiseMaxPct: string | null = null;

      if (linkedOrderLine) {
        resolvedPriceStr = linkedOrderLine.prix_unitaire_ht;
        tarifSource = linkedOrderLine.tarif_source;
        tarifSourceId = linkedOrderLine.tarif_source_id;
        resolvedTvaId = linkedOrderLine.tva_id;
        resolvedRemisePct = linkedOrderLine.taux_remise_pct;

        if (prixVerrouille && lineInput.prix_unitaire_ht !== undefined) {
          const submittedMillimes = tndStringToMillimesBigInt(lineInput.prix_unitaire_ht);
          const expectedMillimes = tndStringToMillimesBigInt(resolvedPriceStr);
          if (submittedMillimes !== expectedMillimes) {
            throw new AppError(
              400,
              "ERR-FAC-PRICE-LOCKED",
              `Le prix unitaire HT de l'article ${article.code} est verrouillé en facturation (${resolvedPriceStr} TND)`
            );
          }
        }
      } else if (linkedBlLine) {
        resolvedPriceStr = linkedBlLine.prix_unitaire_ht;
        tarifSource = linkedBlLine.tarif_source;
        tarifSourceId = linkedBlLine.tarif_source_id;
        resolvedTvaId = linkedBlLine.tva_id;
        resolvedRemisePct = linkedBlLine.taux_remise_pct;

        if (prixVerrouille && lineInput.prix_unitaire_ht !== undefined) {
          const submittedMillimes = tndStringToMillimesBigInt(lineInput.prix_unitaire_ht);
          const expectedMillimes = tndStringToMillimesBigInt(resolvedPriceStr);
          if (submittedMillimes !== expectedMillimes) {
            throw new AppError(
              400,
              "ERR-FAC-PRICE-LOCKED",
              `Le prix unitaire HT de l'article ${article.code} est verrouillé en facturation (${resolvedPriceStr} TND)`
            );
          }
        }
      } else if (linkedQuoteLine) {
        resolvedPriceStr = linkedQuoteLine.prix_unitaire_ht;
        tarifSource = linkedQuoteLine.tarif_source;
        tarifSourceId = linkedQuoteLine.tarif_source_id;
        resolvedTvaId = linkedQuoteLine.tva_id;
        resolvedRemisePct = linkedQuoteLine.taux_remise_pct;

        if (prixVerrouille && lineInput.prix_unitaire_ht !== undefined) {
          const submittedMillimes = tndStringToMillimesBigInt(lineInput.prix_unitaire_ht);
          const expectedMillimes = tndStringToMillimesBigInt(resolvedPriceStr);
          if (submittedMillimes !== expectedMillimes) {
            throw new AppError(
              400,
              "ERR-FAC-PRICE-LOCKED",
              `Le prix unitaire HT de l'article ${article.code} est verrouillé en facturation (${resolvedPriceStr} TND)`
            );
          }
        }
      } else {
        const resolved = await this.salesPricingService.resolve(params.ctx, {
          client_id: params.customer.id,
          article_id: lineInput.article_id,
          date_document: params.dateFactureIso,
          quantite: normalizeDecimal(lineInput.quantite, 3)
        });

        remiseMaxPct = resolved.remise_max_pct;
        resolvedTvaId = resolved.tva_id;
        resolvedRemisePct = resolved.taux_remise_pct;

        if (prixVerrouille) {
          if (!resolved.prix_resolu || resolved.prix_unitaire_ht === null) {
            throw new AppError(
              400,
              "ERR-SALES-NO-ACTIVE-PRICE",
              `Aucun tarif actif trouvé pour l'article verrouillé ${article.code}`
            );
          }
          if (lineInput.prix_unitaire_ht !== undefined) {
            const submittedMillimes = tndStringToMillimesBigInt(lineInput.prix_unitaire_ht);
            const expectedMillimes = tndStringToMillimesBigInt(resolved.prix_unitaire_ht);
            if (submittedMillimes !== expectedMillimes) {
              throw new AppError(
                400,
                "ERR-FAC-PRICE-LOCKED",
                `Le prix unitaire HT de l'article ${article.code} est verrouillé en facturation (${resolved.prix_unitaire_ht} TND)`
              );
            }
          }
          resolvedPriceStr = resolved.prix_unitaire_ht;
          tarifSource = resolved.tarif_source;
          tarifSourceId = resolved.tarif_source_id;
        } else {
          if (lineInput.prix_unitaire_ht !== undefined) {
            resolvedPriceStr = normalizeDecimal(lineInput.prix_unitaire_ht, 3);
            tarifSource =
              resolved.prix_resolu &&
              resolved.prix_unitaire_ht !== null &&
              tndStringToMillimesBigInt(resolvedPriceStr) ===
                tndStringToMillimesBigInt(resolved.prix_unitaire_ht)
                ? resolved.tarif_source
                : "MANUEL";
            tarifSourceId = tarifSource === "MANUEL" ? null : resolved.tarif_source_id;
          } else if (resolved.prix_resolu && resolved.prix_unitaire_ht !== null) {
            resolvedPriceStr = resolved.prix_unitaire_ht;
            tarifSource = resolved.tarif_source;
            tarifSourceId = resolved.tarif_source_id;
          } else {
            throw new AppError(
              400,
              "ERR-SALES-NO-ACTIVE-PRICE",
              `Aucun tarif actif trouvé pour l'article ${article.code}`
            );
          }
        }
      }

      const finalTvaId = lineInput.tva_id ?? resolvedTvaId;
      const vatRate = await this.repository.findVatRateById(tenantId, finalTvaId);
      if (!vatRate) {
        throw new AppError(404, "NOT_FOUND", `Taux TVA introuvable (${finalTvaId})`);
      }

      const discountType: LineDiscountType = lineInput.discount_type ?? "PERCENT";
      const rawRemisePct =
        lineInput.taux_remise_pct !== undefined
          ? String(lineInput.taux_remise_pct)
          : resolvedRemisePct;
      const tauxRemisePct =
        discountType === "PERCENT" ? normalizeDecimal(rawRemisePct, 2) : "0.00";
      const remiseFixeTnd =
        discountType === "FIXED"
          ? normalizeDecimal(lineInput.remise_fixe_tnd ?? "0.000", 3)
          : "0.000";

      const remiseDepassePlafond =
        discountType === "PERCENT" &&
        remiseMaxPct !== null &&
        percentStringToBps(tauxRemisePct) > percentStringToBps(remiseMaxPct);

      const qtyNorm = normalizeDecimal(lineInput.quantite, 3);
      const priceMillimes = Number(tndStringToMillimesBigInt(resolvedPriceStr));
      const vatRateBps = percentStringToBps(vatRate.taux);

      const lineId = `line-${String(idx + 1)}`;
      fiscalLines.push({
        line_id: lineId,
        quantity: qtyNorm,
        unit_price_ht_millimes: priceMillimes,
        discount:
          discountType === "PERCENT"
            ? { type: "PERCENT", value: percentStringToBps(tauxRemisePct) }
            : discountType === "FIXED"
              ? { type: "FIXED", value: Number(tndStringToMillimesBigInt(remiseFixeTnd)) }
              : { type: "NONE", value: 0 },
        fodec_applicable: article.soumis_fodec,
        vat_code: vatRate.code,
        vat_rate_bps: vatRateBps
      });

      preparedMeta.push({
        ordre: idx + 1,
        devis_ligne_id: lineInput.devis_ligne_id ?? null,
        commande_ligne_id: lineInput.commande_ligne_id ?? null,
        bl_ligne_id: lineInput.bl_ligne_id ?? null,
        article_id: article.id,
        code_article_snapshot: article.code,
        designation_snapshot_fr: article.designation_fr,
        designation_snapshot_ar: article.designation_ar,
        designation_complementaire: lineInput.designation_complementaire ?? null,
        unite_code_snapshot: article.unite.code,
        quantite: qtyNorm,
        prix_unitaire_ht: resolvedPriceStr,
        prix_verrouille: prixVerrouille,
        tarif_source: tarifSource,
        tarif_source_id: tarifSourceId,
        discount_type: discountType,
        taux_remise_pct: tauxRemisePct,
        remise_fixe_tnd: remiseFixeTnd,
        remise_depasse_plafond: remiseDepassePlafond,
        soumis_fodec: article.soumis_fodec,
        tva_id: vatRate.id,
        tva_code_snapshot: vatRate.code
      });
    }

    const fiscal = calculateDocumentTotals({
      document_type: "INVOICE",
      document_date: params.dateFactureIso,
      tenant_config: {
        currency: "TND",
        fodec_rate_bps: params.fodecRateBps,
        stamp_duty_millimes: params.stampDutyMillimes
      },
      customer: buildCustomerFiscalProfile(params.customer),
      lines: fiscalLines
    });

    const linesWrite: InvoiceLineWriteData[] = preparedMeta.map((meta, idx) => {
      const fLine = fiscal.lines[idx]!;
      return {
        ...meta,
        taux_tva_theorique: bpsToPercentString(fLine.theoretical_vat_rate_bps),
        taux_tva_effectif: bpsToPercentString(fLine.effective_vat_rate_bps),
        brut_ht: millimesBigIntToTndString(BigInt(fLine.gross_ht_millimes)),
        montant_remise: millimesBigIntToTndString(BigInt(fLine.discount_millimes)),
        net_ht: millimesBigIntToTndString(BigInt(fLine.net_ht_millimes)),
        montant_fodec: millimesBigIntToTndString(BigInt(fLine.fodec_millimes)),
        base_tva: millimesBigIntToTndString(BigInt(fLine.vat_base_millimes)),
        montant_tva: millimesBigIntToTndString(BigInt(fLine.line_vat_millimes)),
        montant_ttc: millimesBigIntToTndString(BigInt(fLine.line_ttc_millimes))
      };
    });

    return { linesWrite, fiscal };
  }

  private async evaluatePenalty(params: {
    tenantId: string;
    formulePenaliteId: string | null;
    nbJoursRetard: number;
    montantHtTnd: string;
    montantTtcTnd: string;
    penaliteAppliqueeOverride?: string | null | undefined;
    penaliteMotifSurcharge?: string | null | undefined;
  }): Promise<{
    penalite_calculee_tnd: string;
    penalite_appliquee_tnd: string;
    penalite_surchargee: boolean;
    penalite_motif_surcharge: string | null;
    penalite_appliquee_millimes: bigint;
  }> {
    if (!params.formulePenaliteId) {
      return {
        penalite_calculee_tnd: "0.000",
        penalite_appliquee_tnd: "0.000",
        penalite_surchargee: false,
        penalite_motif_surcharge: null,
        penalite_appliquee_millimes: 0n
      };
    }

    const formula = await this.repository.findPenaltyFormulaById(
      params.tenantId,
      params.formulePenaliteId
    );
    if (!formula) {
      throw new AppError(404, "NOT_FOUND", "Formule de pénalité introuvable");
    }

    const computed =
      params.nbJoursRetard > 0
        ? evaluatePenaltyExpression({
            expression: formula.expression,
            montantHtTnd: params.montantHtTnd,
            montantTtcTnd: params.montantTtcTnd,
            nbJoursRetard: params.nbJoursRetard,
            tauxFixePct: formula.taux_fixe_pct,
            plafondPct: formula.plafond_pct,
            joursFranchise: formula.jours_franchise
          }).penalite_tnd
        : "0.000";

    const computedMillimes = tndStringToMillimesBigInt(computed);

    if (
      params.penaliteAppliqueeOverride !== undefined &&
      params.penaliteAppliqueeOverride !== null
    ) {
      const overrideNorm = normalizeDecimal(params.penaliteAppliqueeOverride, 3);
      const overrideMillimes = tndStringToMillimesBigInt(overrideNorm);
      if (overrideMillimes !== computedMillimes) {
        if (!formula.modifiable_facture) {
          throw new AppError(
            403,
            "ERR-FAC-PENALTY-LOCKED",
            "La surcharge manuelle de la pénalité n'est pas autorisée par cette formule"
          );
        }
        const motif = params.penaliteMotifSurcharge?.trim() ?? "";
        if (motif.length === 0) {
          throw new AppError(
            400,
            "VALIDATION_ERROR",
            "Le motif de surcharge de pénalité est obligatoire"
          );
        }
        return {
          penalite_calculee_tnd: computed,
          penalite_appliquee_tnd: overrideNorm,
          penalite_surchargee: true,
          penalite_motif_surcharge: motif,
          penalite_appliquee_millimes: overrideMillimes
        };
      }
    }

    return {
      penalite_calculee_tnd: computed,
      penalite_appliquee_tnd: computed,
      penalite_surchargee: false,
      penalite_motif_surcharge: null,
      penalite_appliquee_millimes: computedMillimes
    };
  }

  async create(ctx: InvoiceActorContext, body: CreateInvoiceBody): Promise<InvoiceDto> {
    if (this.repository.isBlRequiredForGoods && this.repository.findGoodsArticleIds) {
      const blRequired = await this.repository.isBlRequiredForGoods(ctx.tenantId);
      if (blRequired) {
        const goodsIds = await this.repository.findGoodsArticleIds(
          ctx.tenantId,
          body.lignes.map((l) => l.article_id)
        );
        if (goodsIds.size > 0) {
          throw new AppError(
            400,
            "ERR-FAC-BL-REQUIRED-FOR-GOODS",
            "Le paramètre BL_OBLIGATOIRE_POUR_BIENS est activé : les biens matériels doivent faire l'objet d'un Bon de Livraison avant facturation"
          );
        }
      }
    }

    const customer = await this.repository.findCustomerById(ctx.tenantId, body.client_id);
    if (!customer) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }

    const paymentTerm = await this.repository.findPaymentTermById(
      ctx.tenantId,
      body.modalite_paiement_id
    );
    if (!paymentTerm) {
      throw new AppError(404, "NOT_FOUND", "Modalité de paiement introuvable");
    }

    const fiscalParams = await this.repository.getTenantFiscalParams(ctx.tenantId);
    const tenantSnapshot = await this.repository.getTenantCompanySnapshot(ctx.tenantId);

    const { linesWrite, fiscal } = await this.computeLinesAndTotals({
      ctx,
      customer,
      dateFactureIso: body.date_facture,
      lignesInput: body.lignes,
      fodecRateBps: fiscalParams.fodecRateBps,
      stampDutyMillimes: fiscalParams.stampDutyMillimes
    });

    const montantHt = millimesBigIntToTndString(BigInt(fiscal.totals.total_net_ht_millimes));
    const montantTtc = millimesBigIntToTndString(BigInt(fiscal.totals.total_ttc_millimes));

    const penalty = await this.evaluatePenalty({
      tenantId: ctx.tenantId,
      formulePenaliteId: body.formule_penalite_id ?? null,
      nbJoursRetard: body.nb_jours_retard_penalite ?? 0,
      montantHtTnd: montantHt,
      montantTtcTnd: montantTtc,
      penaliteAppliqueeOverride: body.penalite_appliquee_tnd,
      penaliteMotifSurcharge: body.penalite_motif_surcharge
    });

    const netAPayerMillimes =
      BigInt(fiscal.totals.total_ttc_millimes) + penalty.penalite_appliquee_millimes;
    const netAPayerTtc = millimesBigIntToTndString(netAPayerMillimes);

    const { lastDueDate } = buildPaymentSchedule(
      body.date_facture,
      paymentTerm,
      netAPayerMillimes
    );

    const exercice = Number(body.date_facture.slice(0, 4));
    const tempRef = `BROUIL-FAC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const valantBl = await this.resolveDefaultValantBl(
      ctx.tenantId,
      linesWrite.map((l) => l.article_id),
      body.valant_bl
    );

    const requestedDepotId = body.depot_id !== undefined ? body.depot_id : body.depotId;
    const resolvedDepotId = this.inventoryService
      ? await this.inventoryService.resolveActiveWarehouseId(ctx.tenantId, requestedDepotId ?? null)
      : (requestedDepotId ?? null);

    const created = await this.repository.create({
      tenant_id: ctx.tenantId,
      reference_facture: tempRef,
      exercice_comptable: exercice,
      devis_id: null,
      commande_id: null,
      valant_bl: valantBl,
      client_id: customer.id,
      depot_id: resolvedDepotId,
      secteur_zone_id: customer.secteur_zone_id,
      modalite_paiement_id: paymentTerm.id,
      formule_penalite_id: body.formule_penalite_id ?? null,
      date_facture: parseIsoDate(body.date_facture),
      date_echeance: lastDueDate,
      nb_jours_retard_penalite: body.nb_jours_retard_penalite ?? 0,
      penalite_calculee_tnd: penalty.penalite_calculee_tnd,
      penalite_appliquee_tnd: penalty.penalite_appliquee_tnd,
      penalite_surchargee: penalty.penalite_surchargee,
      penalite_motif_surcharge: penalty.penalite_motif_surcharge,
      montant_brut_ht: millimesBigIntToTndString(BigInt(fiscal.totals.total_gross_ht_millimes)),
      total_remise: millimesBigIntToTndString(BigInt(fiscal.totals.total_discount_millimes)),
      montant_ht: montantHt,
      montant_fodec: millimesBigIntToTndString(BigInt(fiscal.totals.total_fodec_millimes)),
      total_base_tva: millimesBigIntToTndString(BigInt(fiscal.totals.total_vat_base_millimes)),
      montant_tva: millimesBigIntToTndString(BigInt(fiscal.totals.total_vat_millimes)),
      total_tva_suspendue: millimesBigIntToTndString(
        BigInt(fiscal.totals.total_suspended_vat_millimes)
      ),
      timbre_fiscal_applique: fiscal.stamp_duty_applied,
      timbre_fiscal: millimesBigIntToTndString(BigInt(fiscal.totals.stamp_duty_millimes)),
      montant_ttc: montantTtc,
      net_a_payer_ttc: netAPayerTtc,
      vat_suspension_applied: fiscal.vat_suspension.applied,
      vat_suspension_cert_snapshot: fiscal.vat_suspension.certificate_number,
      vat_suspension_po_snapshot: fiscal.vat_suspension.purchase_order_ref,
      montant_lettres_fr: amountToWordsTnd(netAPayerMillimes, "fr"),
      montant_lettres_ar: amountToWordsTnd(netAPayerMillimes, "ar"),
      ventilation_tva_json: fiscal.vat_breakdown,
      client_snapshot_json: buildClientSnapshot(customer),
      tenant_snapshot_json: tenantSnapshot,
      notes: body.notes ?? null,
      user_id: ctx.userId,
      lignes: linesWrite
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.invoice.created",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        invoice_id: created.id,
        customer_id: created.client_id,
        total_ttc: created.net_a_payer_ttc
      }
    });

    return toDto(created, getTodayIso());
  }

  async duplicate(ctx: InvoiceActorContext, id: string): Promise<InvoiceDto> {
    const source = await this.repository.findById(ctx.tenantId, id);
    if (!source) {
      throw new AppError(404, "NOT_FOUND", "Facture client introuvable");
    }

    const customer = await this.repository.findCustomerById(ctx.tenantId, source.client_id);
    if (!customer) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }

    const paymentTerm = await this.repository.findPaymentTermById(
      ctx.tenantId,
      source.modalite_paiement_id
    );
    if (!paymentTerm) {
      throw new AppError(404, "NOT_FOUND", "Modalité de paiement introuvable");
    }

    const fiscalParams = await this.repository.getTenantFiscalParams(ctx.tenantId);
    const tenantSnapshot = await this.repository.getTenantCompanySnapshot(ctx.tenantId);
    const todayIso = getTodayIso();

    const fiscalLines: FiscalLineInput[] = source.lignes.map((line, idx) => {
      const unitPriceMillimes = Number(tndStringToMillimesBigInt(line.prix_unitaire_ht));
      const discountValue =
        line.discount_type === "PERCENT"
          ? percentStringToBps(line.taux_remise_pct)
          : line.discount_type === "FIXED"
            ? Number(tndStringToMillimesBigInt(line.remise_fixe_tnd))
            : 0;
      const vatRateBps = percentStringToBps(line.taux_tva_theorique);

      return {
        line_id: `dup-line-${idx + 1}`,
        quantity: line.quantite,
        unit_price_ht_millimes: unitPriceMillimes,
        discount: {
          type: line.discount_type,
          value: discountValue
        },
        fodec_applicable: line.soumis_fodec,
        vat_code: line.tva_code_snapshot,
        vat_rate_bps: vatRateBps
      };
    });

    const fiscal = calculateDocumentTotals({
      document_type: "INVOICE",
      document_date: todayIso,
      tenant_config: {
        currency: "TND",
        fodec_rate_bps: fiscalParams.fodecRateBps,
        stamp_duty_millimes: fiscalParams.stampDutyMillimes
      },
      customer: buildCustomerFiscalProfile(customer),
      lines: fiscalLines
    });

    const linesWrite: InvoiceLineWriteData[] = source.lignes.map((line, idx) => {
      const fLine = fiscal.lines[idx]!;
      return {
        ordre: idx + 1,
        devis_ligne_id: null,
        commande_ligne_id: null,
        bl_ligne_id: null,
        article_id: line.article_id,
        code_article_snapshot: line.code_article_snapshot,
        designation_snapshot_fr: line.designation_snapshot_fr,
        designation_snapshot_ar: line.designation_snapshot_ar,
        designation_complementaire: line.designation_complementaire,
        unite_code_snapshot: line.unite_code_snapshot,
        quantite: line.quantite,
        prix_unitaire_ht: line.prix_unitaire_ht,
        prix_verrouille: line.prix_verrouille,
        tarif_source: line.tarif_source,
        tarif_source_id: line.tarif_source_id,
        discount_type: line.discount_type,
        taux_remise_pct: line.taux_remise_pct,
        remise_fixe_tnd: line.remise_fixe_tnd,
        remise_depasse_plafond: line.remise_depasse_plafond,
        soumis_fodec: line.soumis_fodec,
        tva_id: line.tva_id,
        tva_code_snapshot: fLine.vat_code,
        taux_tva_theorique: bpsToPercentString(fLine.theoretical_vat_rate_bps),
        taux_tva_effectif: bpsToPercentString(fLine.effective_vat_rate_bps),
        brut_ht: millimesBigIntToTndString(BigInt(fLine.gross_ht_millimes)),
        montant_remise: millimesBigIntToTndString(BigInt(fLine.discount_millimes)),
        net_ht: millimesBigIntToTndString(BigInt(fLine.net_ht_millimes)),
        montant_fodec: millimesBigIntToTndString(BigInt(fLine.fodec_millimes)),
        base_tva: millimesBigIntToTndString(BigInt(fLine.vat_base_millimes)),
        montant_tva: millimesBigIntToTndString(BigInt(fLine.line_vat_millimes)),
        montant_ttc: millimesBigIntToTndString(BigInt(fLine.line_ttc_millimes))
      };
    });

    const montantHt = millimesBigIntToTndString(BigInt(fiscal.totals.total_net_ht_millimes));
    const montantTtc = millimesBigIntToTndString(BigInt(fiscal.totals.total_ttc_millimes));
    const netAPayerMillimes = BigInt(fiscal.totals.total_ttc_millimes);
    const netAPayerTtc = montantTtc;

    const { lastDueDate } = buildPaymentSchedule(todayIso, paymentTerm, netAPayerMillimes);
    const exercice = Number(todayIso.slice(0, 4));
    const tempRef = `BROUIL-FAC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    const hadDeliveryNotes = (source.delivery_notes?.length ?? 0) > 0;
    const valantBl = hadDeliveryNotes
      ? await this.resolveDefaultValantBl(
          ctx.tenantId,
          linesWrite.map((l) => l.article_id),
          undefined
        )
      : Boolean(source.valant_bl);

    const resolvedDepotId = this.inventoryService
      ? await this.inventoryService.resolveActiveWarehouseId(ctx.tenantId, source.depot_id ?? null)
      : (source.depot_id ?? null);

    const created = await this.repository.create({
      tenant_id: ctx.tenantId,
      reference_facture: tempRef,
      exercice_comptable: exercice,
      devis_id: null,
      commande_id: null,
      valant_bl: valantBl,
      client_id: customer.id,
      depot_id: resolvedDepotId,
      secteur_zone_id: customer.secteur_zone_id,
      modalite_paiement_id: paymentTerm.id,
      formule_penalite_id: source.formule_penalite_id ?? null,
      date_facture: parseIsoDate(todayIso),
      date_echeance: lastDueDate,
      nb_jours_retard_penalite: 0,
      penalite_calculee_tnd: "0.000",
      penalite_appliquee_tnd: "0.000",
      penalite_surchargee: false,
      penalite_motif_surcharge: null,
      montant_brut_ht: millimesBigIntToTndString(BigInt(fiscal.totals.total_gross_ht_millimes)),
      total_remise: millimesBigIntToTndString(BigInt(fiscal.totals.total_discount_millimes)),
      montant_ht: montantHt,
      montant_fodec: millimesBigIntToTndString(BigInt(fiscal.totals.total_fodec_millimes)),
      total_base_tva: millimesBigIntToTndString(BigInt(fiscal.totals.total_vat_base_millimes)),
      montant_tva: millimesBigIntToTndString(BigInt(fiscal.totals.total_vat_millimes)),
      total_tva_suspendue: millimesBigIntToTndString(
        BigInt(fiscal.totals.total_suspended_vat_millimes)
      ),
      timbre_fiscal_applique: fiscal.stamp_duty_applied,
      timbre_fiscal: millimesBigIntToTndString(BigInt(fiscal.totals.stamp_duty_millimes)),
      montant_ttc: montantTtc,
      net_a_payer_ttc: netAPayerTtc,
      vat_suspension_applied: fiscal.vat_suspension.applied,
      vat_suspension_cert_snapshot: fiscal.vat_suspension.certificate_number,
      vat_suspension_po_snapshot: fiscal.vat_suspension.purchase_order_ref,
      montant_lettres_fr: amountToWordsTnd(netAPayerMillimes, "fr"),
      montant_lettres_ar: amountToWordsTnd(netAPayerMillimes, "ar"),
      ventilation_tva_json: fiscal.vat_breakdown,
      client_snapshot_json: buildClientSnapshot(customer),
      tenant_snapshot_json: tenantSnapshot,
      notes: source.notes ?? null,
      user_id: ctx.userId,
      lignes: linesWrite
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.invoice.created",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        invoice_id: created.id,
        customer_id: created.client_id,
        billing_mode: "DIRECT",
        duplicated_from_invoice_id: source.id,
        valant_bl: created.valant_bl,
        total_ttc: created.net_a_payer_ttc
      }
    });

    return toDto(created, todayIso);
  }

  async createFromOrder(
    ctx: InvoiceActorContext,
    orderId: string,
    body?: CreateInvoiceFromOrderBody
  ): Promise<InvoiceDto> {
    const order = await this.repository.findOrderForInvoicing(ctx.tenantId, orderId);
    if (!order) {
      throw new AppError(404, "NOT_FOUND", "Commande introuvable");
    }

    if (order.statut === "BLOQUEE_ENCOURS") {
      throw new AppError(
        409,
        "ERR-CMD-CREDIT-BLOCKED",
        "Impossible de facturer une commande bloquée pour dépassement d'encours"
      );
    }

    if (
      order.statut !== "EN_COURS" &&
      order.statut !== "LIVREE_PARTIELLEMENT" &&
      order.statut !== "LIVREE"
    ) {
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        `La commande au statut ${order.statut} ne peut pas être facturée`
      );
    }

    const customer = await this.repository.findCustomerById(ctx.tenantId, order.client_id);
    if (!customer) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }

    const paymentTermId = body?.modalite_paiement_id ?? order.modalite_paiement_id;
    const paymentTerm = await this.repository.findPaymentTermById(ctx.tenantId, paymentTermId);
    if (!paymentTerm) {
      throw new AppError(404, "NOT_FOUND", "Modalité de paiement introuvable");
    }

    const orderLinesById = new Map(order.lignes.map((l) => [l.id, l]));
    const uninvoicedBlLines = this.repository.findUninvoicedDeliveryNoteLinesForOrder
      ? await this.repository.findUninvoicedDeliveryNoteLinesForOrder(ctx.tenantId, order.id)
      : [];

    const effectiveMode: "DELIVERED_ONLY" | "ORDER_REMAINING" =
      body?.mode ??
      (uninvoicedBlLines.length > 0 && !(body?.lignes && body.lignes.length > 0)
        ? "DELIVERED_ONLY"
        : "ORDER_REMAINING");

    const selectedInputs: InvoiceLineInput[] = [];
    let linkedDeliveryNoteIds: string[] = [];
    const blLineById = new Map<string, DeliveryNoteForInvoicingLine>();

    if (effectiveMode === "DELIVERED_ONLY") {
      if (uninvoicedBlLines.length === 0) {
        throw new AppError(
          400,
          "ERR-CMD-OVER-INVOICING",
          "Aucune quantité livrée sur Bon de Livraison en attente de facturation pour cette commande"
        );
      }

      const blIdsSet = new Set<string>();
      for (const blLine of uninvoicedBlLines) {
        const remaining =
          tndStringToMillimesBigInt(blLine.qte_livree) -
          tndStringToMillimesBigInt(blLine.qte_facturee);
        if (remaining <= 0n) continue;

        blLineById.set(blLine.id, blLine);
        blIdsSet.add(blLine.bon_livraison_id);
        selectedInputs.push({
          commande_ligne_id: blLine.commande_ligne_id,
          bl_ligne_id: blLine.id,
          article_id: blLine.article_id,
          designation_complementaire: blLine.designation_complementaire,
          quantite: millimesBigIntToTndString(remaining),
          prix_unitaire_ht: blLine.prix_unitaire_ht,
          discount_type: blLine.discount_type,
          taux_remise_pct: Number(blLine.taux_remise_pct),
          remise_fixe_tnd: blLine.remise_fixe_tnd,
          tva_id: blLine.tva_id
        });
      }
      linkedDeliveryNoteIds = Array.from(blIdsSet);
    } else {
      const uninvoicedBlQtyByLine = this.repository.getUninvoicedDeliveredQtyByOrderLine
        ? await this.repository.getUninvoicedDeliveredQtyByOrderLine(ctx.tenantId, order.id)
        : new Map<string, bigint>();

      if (body?.lignes && body.lignes.length > 0) {
        for (const sel of body.lignes) {
          const orderLine = orderLinesById.get(sel.commande_ligne_id);
          if (!orderLine) {
            throw new AppError(
              404,
              "NOT_FOUND",
              `Ligne de commande introuvable (${sel.commande_ligne_id})`
            );
          }
          const totalRemainingMilli =
            tndStringToMillimesBigInt(orderLine.qte_commandee) -
            tndStringToMillimesBigInt(orderLine.qte_facturee) -
            tndStringToMillimesBigInt(orderLine.qte_soldee);
          const uninvoicedBlMilli = uninvoicedBlQtyByLine.get(orderLine.id) ?? 0n;
          const directAvailableMilli = totalRemainingMilli - uninvoicedBlMilli;
          const requestedMilli = tndStringToMillimesBigInt(sel.quantite);
          if (requestedMilli <= 0n) {
            throw new AppError(
              400,
              "ERR-CMD-OVER-INVOICING",
              "La quantité facturée doit être strictement positive"
            );
          }
          if (requestedMilli > totalRemainingMilli) {
            throw new AppError(
              400,
              "ERR-CMD-OVER-INVOICING",
              `La quantité facturée (${sel.quantite}) dépasse le reliquat facturable (${millimesBigIntToTndString(totalRemainingMilli > 0n ? totalRemainingMilli : 0n)}) pour l'article ${orderLine.code_article_snapshot}`
            );
          }
          if (requestedMilli > directAvailableMilli) {
            throw new AppError(
              409,
              "ERR-CMD-OVER-INVOICING-WITH-BL",
              `Impossible de facturer directement ${sel.quantite} unités de ${orderLine.code_article_snapshot} : ${millimesBigIntToTndString(uninvoicedBlMilli)} unités sont déjà livrées sur des BL en attente de facturation (disponible hors BL : ${millimesBigIntToTndString(directAvailableMilli > 0n ? directAvailableMilli : 0n)})`
            );
          }
          selectedInputs.push({
            commande_ligne_id: orderLine.id,
            article_id: orderLine.article_id,
            designation_complementaire:
              sel.designation_complementaire ?? orderLine.designation_complementaire,
            quantite: normalizeDecimal(sel.quantite, 3),
            prix_unitaire_ht: orderLine.prix_unitaire_ht,
            discount_type: orderLine.discount_type,
            taux_remise_pct: Number(orderLine.taux_remise_pct),
            remise_fixe_tnd: orderLine.remise_fixe_tnd,
            tva_id: orderLine.tva_id
          });
        }
      } else {
        let blockedByExistingBl = false;
        for (const orderLine of order.lignes) {
          const totalRemainingMilli =
            tndStringToMillimesBigInt(orderLine.qte_commandee) -
            tndStringToMillimesBigInt(orderLine.qte_facturee) -
            tndStringToMillimesBigInt(orderLine.qte_soldee);
          const uninvoicedBlMilli = uninvoicedBlQtyByLine.get(orderLine.id) ?? 0n;
          const directAvailableMilli = totalRemainingMilli - uninvoicedBlMilli;
          if (totalRemainingMilli > 0n && directAvailableMilli <= 0n && uninvoicedBlMilli > 0n) {
            blockedByExistingBl = true;
          }
          if (directAvailableMilli > 0n) {
            selectedInputs.push({
              commande_ligne_id: orderLine.id,
              article_id: orderLine.article_id,
              designation_complementaire: orderLine.designation_complementaire,
              quantite: millimesBigIntToTndString(directAvailableMilli),
              prix_unitaire_ht: orderLine.prix_unitaire_ht,
              discount_type: orderLine.discount_type,
              taux_remise_pct: Number(orderLine.taux_remise_pct),
              remise_fixe_tnd: orderLine.remise_fixe_tnd,
              tva_id: orderLine.tva_id
            });
          }
        }
        if (selectedInputs.length === 0 && blockedByExistingBl) {
          throw new AppError(
            409,
            "ERR-CMD-OVER-INVOICING-WITH-BL",
            "Le reliquat de cette commande est déjà livré sur des Bons de Livraison validés : veuillez facturer depuis les BL"
          );
        }
      }
    }

    if (selectedInputs.length === 0) {
      throw new AppError(
        400,
        "ERR-CMD-OVER-INVOICING",
        "Aucun reliquat facturable restant sur cette commande"
      );
    }

    if (
      effectiveMode === "ORDER_REMAINING" &&
      this.repository.isBlRequiredForGoods &&
      this.repository.findGoodsArticleIds
    ) {
      const blRequired = await this.repository.isBlRequiredForGoods(ctx.tenantId);
      if (blRequired) {
        const goodsIds = await this.repository.findGoodsArticleIds(
          ctx.tenantId,
          selectedInputs.map((l) => l.article_id)
        );
        if (goodsIds.size > 0) {
          throw new AppError(
            400,
            "ERR-FAC-BL-REQUIRED-FOR-GOODS",
            "Le paramètre BL_OBLIGATOIRE_POUR_BIENS est activé : veuillez d'abord créer un Bon de Livraison pour les biens matériels"
          );
        }
      }
    }

    const dateFactureIso = body?.date_facture ?? getTodayIso();
    const fiscalParams = await this.repository.getTenantFiscalParams(ctx.tenantId);
    const tenantSnapshot = await this.repository.getTenantCompanySnapshot(ctx.tenantId);

    const { linesWrite, fiscal } = await this.computeLinesAndTotals({
      ctx,
      customer,
      dateFactureIso,
      lignesInput: selectedInputs,
      order,
      ...(blLineById.size > 0 ? { blLineById } : {}),
      fodecRateBps: fiscalParams.fodecRateBps,
      stampDutyMillimes: fiscalParams.stampDutyMillimes
    });

    const montantHt = millimesBigIntToTndString(BigInt(fiscal.totals.total_net_ht_millimes));
    const montantTtc = millimesBigIntToTndString(BigInt(fiscal.totals.total_ttc_millimes));

    const formulePenaliteId =
      body?.formule_penalite_id !== undefined
        ? body.formule_penalite_id
        : order.formule_penalite_id;

    const penalty = await this.evaluatePenalty({
      tenantId: ctx.tenantId,
      formulePenaliteId,
      nbJoursRetard: body?.nb_jours_retard_penalite ?? 0,
      montantHtTnd: montantHt,
      montantTtcTnd: montantTtc,
      penaliteAppliqueeOverride: body?.penalite_appliquee_tnd,
      penaliteMotifSurcharge: body?.penalite_motif_surcharge
    });

    const netAPayerMillimes =
      BigInt(fiscal.totals.total_ttc_millimes) + penalty.penalite_appliquee_millimes;
    const netAPayerTtc = millimesBigIntToTndString(netAPayerMillimes);

    const { lastDueDate } = buildPaymentSchedule(
      dateFactureIso,
      paymentTerm,
      netAPayerMillimes
    );

    const exercice = Number(dateFactureIso.slice(0, 4));
    const tempRef = `BROUIL-FAC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    if (linkedDeliveryNoteIds.length > 0 && body?.valant_bl === true) {
      throw new AppError(
        400,
        "ERR-FAC-VALANT-BL-CONFLICT",
        "Une facture rattachée à des Bons de Livraison ne peut pas être marquée comme « Facture valant BL »"
      );
    }
    const valantBl =
      linkedDeliveryNoteIds.length > 0
        ? false
        : await this.resolveDefaultValantBl(
            ctx.tenantId,
            linesWrite.map((l) => l.article_id),
            body?.valant_bl
          );

    const requestedDepotId = body?.depot_id !== undefined ? body.depot_id : body?.depotId;
    const resolvedDepotId =
      linkedDeliveryNoteIds.length > 0
        ? null
        : this.inventoryService
          ? await this.inventoryService.resolveActiveWarehouseId(
              ctx.tenantId,
              requestedDepotId ?? null,
              order.depot_id ?? null
            )
          : (requestedDepotId ?? order.depot_id ?? null);

    const created = await this.repository.create({
      tenant_id: ctx.tenantId,
      reference_facture: tempRef,
      exercice_comptable: exercice,
      devis_id: null,
      commande_id: order.id,
      valant_bl: valantBl,
      client_id: customer.id,
      depot_id: resolvedDepotId,
      secteur_zone_id: order.secteur_zone_id,
      modalite_paiement_id: paymentTerm.id,
      formule_penalite_id: formulePenaliteId,
      date_facture: parseIsoDate(dateFactureIso),
      date_echeance: lastDueDate,
      nb_jours_retard_penalite: body?.nb_jours_retard_penalite ?? 0,
      penalite_calculee_tnd: penalty.penalite_calculee_tnd,
      penalite_appliquee_tnd: penalty.penalite_appliquee_tnd,
      penalite_surchargee: penalty.penalite_surchargee,
      penalite_motif_surcharge: penalty.penalite_motif_surcharge,
      montant_brut_ht: millimesBigIntToTndString(BigInt(fiscal.totals.total_gross_ht_millimes)),
      total_remise: millimesBigIntToTndString(BigInt(fiscal.totals.total_discount_millimes)),
      montant_ht: montantHt,
      montant_fodec: millimesBigIntToTndString(BigInt(fiscal.totals.total_fodec_millimes)),
      total_base_tva: millimesBigIntToTndString(BigInt(fiscal.totals.total_vat_base_millimes)),
      montant_tva: millimesBigIntToTndString(BigInt(fiscal.totals.total_vat_millimes)),
      total_tva_suspendue: millimesBigIntToTndString(
        BigInt(fiscal.totals.total_suspended_vat_millimes)
      ),
      timbre_fiscal_applique: fiscal.stamp_duty_applied,
      timbre_fiscal: millimesBigIntToTndString(BigInt(fiscal.totals.stamp_duty_millimes)),
      montant_ttc: montantTtc,
      net_a_payer_ttc: netAPayerTtc,
      vat_suspension_applied: fiscal.vat_suspension.applied,
      vat_suspension_cert_snapshot: fiscal.vat_suspension.certificate_number,
      vat_suspension_po_snapshot: fiscal.vat_suspension.purchase_order_ref,
      montant_lettres_fr: amountToWordsTnd(netAPayerMillimes, "fr"),
      montant_lettres_ar: amountToWordsTnd(netAPayerMillimes, "ar"),
      ventilation_tva_json: fiscal.vat_breakdown,
      client_snapshot_json: buildClientSnapshot(customer),
      tenant_snapshot_json: tenantSnapshot,
      notes: body?.notes ?? null,
      user_id: ctx.userId,
      ...(linkedDeliveryNoteIds.length > 0 ? { deliveryNoteIds: linkedDeliveryNoteIds } : {}),
      lignes: linesWrite
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.invoice.created",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        invoice_id: created.id,
        customer_id: created.client_id,
        ...(linkedDeliveryNoteIds.length > 0
          ? { source_delivery_note_ids: linkedDeliveryNoteIds }
          : {}),
        total_ttc: created.net_a_payer_ttc
      }
    });

    return toDto(created, getTodayIso());
  }

  async createFromDeliveryNotes(
    ctx: InvoiceActorContext,
    body: CreateInvoiceFromDeliveryNotesBody
  ): Promise<InvoiceDto> {
    if (!this.repository.findDeliveryNotesForInvoicing) {
      throw new AppError(
        501,
        "ERR-NOT-IMPLEMENTED",
        "La facturation depuis BL n'est pas configurée sur ce repository"
      );
    }

    const uniqueIds = Array.from(new Set(body.deliveryNoteIds));
    const bls = await this.repository.findDeliveryNotesForInvoicing(ctx.tenantId, uniqueIds);
    if (bls.length !== uniqueIds.length) {
      throw new AppError(
        404,
        "ERR-BL-NOT-FOUND",
        "Un ou plusieurs bons de livraison sont introuvables dans ce tenant"
      );
    }

    const clientIds = new Set(bls.map((b) => b.client_id));
    if (clientIds.size > 1) {
      throw new AppError(
        400,
        "ERR-FAC-BL-MIXED-CLIENTS",
        "Tous les bons de livraison sélectionnés doivent appartenir au même client"
      );
    }

    for (const bl of bls) {
      if (bl.statut !== "VALIDE" && bl.statut !== "FACTURE_PARTIELLEMENT") {
        throw new AppError(
          400,
          "ERR-FAC-BL-NOT-VALIDATED",
          `Le bon de livraison ${bl.numero_bl} n'est pas facturable (statut actuel : ${bl.statut})`
        );
      }
    }

    const primaryBl = bls[0]!;
    const customer = await this.repository.findCustomerById(ctx.tenantId, primaryBl.client_id);
    if (!customer) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }

    const allBlLines = bls.flatMap((b) => b.lignes);
    // Resolve unique order at LINE level (supports multi-order BLs where bl.commande_id is null)
    const distinctLineOrderIds = new Set<string>();
    let allBlLinesLinkedToOrder = allBlLines.length > 0;
    for (const bl of bls) {
      for (const line of bl.lignes) {
        const ordId = line.commande_id ?? bl.commande_id;
        if (ordId) {
          distinctLineOrderIds.add(ordId);
        } else {
          allBlLinesLinkedToOrder = false;
        }
      }
    }
    const isSingleOrder = allBlLinesLinkedToOrder && distinctLineOrderIds.size === 1;
    const singleOrderId = isSingleOrder ? Array.from(distinctLineOrderIds)[0]! : null;
    const singleOrder = singleOrderId
      ? await this.repository.findOrderForInvoicing(ctx.tenantId, singleOrderId)
      : null;

    // Default payment term: explicit > singleOrder/client default > tenant's first active payment term
    let paymentTermId =
      body.modalitePaiementId ??
      body.modalite_paiement_id ??
      (isSingleOrder
        ? (singleOrder?.modalite_paiement_id ?? customer.modalite_paiement_id)
        : customer.modalite_paiement_id);

    let paymentTerm: InvoicePaymentTermRecord | null = null;
    if (paymentTermId) {
      paymentTerm = await this.repository.findPaymentTermById(ctx.tenantId, paymentTermId);
      if (!paymentTerm) {
        throw new AppError(404, "NOT_FOUND", "Modalité de paiement introuvable");
      }
    } else if (this.repository.findDefaultPaymentTerm) {
      paymentTerm = await this.repository.findDefaultPaymentTerm(ctx.tenantId);
      paymentTermId = paymentTerm?.id ?? null;
    }

    if (!paymentTerm || !paymentTermId) {
      throw new AppError(
        400,
        "ERR-FAC-PAYMENT-TERM-REQUIRED",
        "Veuillez spécifier une modalité de paiement pour cette facture"
      );
    }

    const blLinesById = new Map(allBlLines.map((l) => [l.id, l]));
    const selectedInputs: InvoiceLineInput[] = [];

    if (body.lignes && body.lignes.length > 0) {
      for (const sel of body.lignes) {
        const blLine = blLinesById.get(sel.bl_ligne_id);
        if (!blLine) {
          throw new AppError(
            400,
            "ERR-BL-LINE-NOT-FOUND",
            `Ligne de BL introuvable (${sel.bl_ligne_id})`
          );
        }
        const remaining =
          tndStringToMillimesBigInt(blLine.qte_livree) -
          tndStringToMillimesBigInt(blLine.qte_facturee);
        const requested = tndStringToMillimesBigInt(sel.quantite);
        if (requested <= 0n || requested > remaining) {
          throw new AppError(
            400,
            "ERR-CMD-OVER-INVOICING",
            `La quantité facturée (${sel.quantite}) dépasse le reliquat facturable (${millimesBigIntToTndString(remaining > 0n ? remaining : 0n)}) sur le BL`
          );
        }
        selectedInputs.push({
          commande_ligne_id: blLine.commande_ligne_id,
          bl_ligne_id: blLine.id,
          article_id: blLine.article_id,
          designation_complementaire:
            sel.designation_complementaire ?? blLine.designation_complementaire,
          quantite: normalizeDecimal(sel.quantite, 3),
          prix_unitaire_ht: blLine.prix_unitaire_ht,
          discount_type: blLine.discount_type,
          taux_remise_pct: Number(blLine.taux_remise_pct),
          remise_fixe_tnd: blLine.remise_fixe_tnd,
          tva_id: blLine.tva_id
        });
      }
    } else {
      for (const blLine of allBlLines) {
        const remaining =
          tndStringToMillimesBigInt(blLine.qte_livree) -
          tndStringToMillimesBigInt(blLine.qte_facturee);
        if (remaining > 0n) {
          selectedInputs.push({
            commande_ligne_id: blLine.commande_ligne_id,
            bl_ligne_id: blLine.id,
            article_id: blLine.article_id,
            designation_complementaire: blLine.designation_complementaire,
            quantite: millimesBigIntToTndString(remaining),
            prix_unitaire_ht: blLine.prix_unitaire_ht,
            discount_type: blLine.discount_type,
            taux_remise_pct: Number(blLine.taux_remise_pct),
            remise_fixe_tnd: blLine.remise_fixe_tnd,
            tva_id: blLine.tva_id
          });
        }
      }
    }

    if (selectedInputs.length === 0) {
      throw new AppError(
        400,
        "ERR-CMD-OVER-INVOICING",
        "Aucun reliquat facturable restant sur les bons de livraison sélectionnés"
      );
    }

    const dateFactureIso = body.dateFacture ?? body.date_facture ?? getTodayIso();
    const fiscalParams = await this.repository.getTenantFiscalParams(ctx.tenantId);
    const tenantSnapshot = await this.repository.getTenantCompanySnapshot(ctx.tenantId);

    const { linesWrite, fiscal } = await this.computeLinesAndTotals({
      ctx,
      customer,
      dateFactureIso,
      lignesInput: selectedInputs,
      order: singleOrder,
      blLineById: blLinesById,
      fodecRateBps: fiscalParams.fodecRateBps,
      stampDutyMillimes: fiscalParams.stampDutyMillimes
    });

    const montantHt = millimesBigIntToTndString(BigInt(fiscal.totals.total_net_ht_millimes));
    const montantTtc = millimesBigIntToTndString(BigInt(fiscal.totals.total_ttc_millimes));
    const netAPayerMillimes = BigInt(fiscal.totals.total_ttc_millimes);
    const netAPayerTtc = millimesBigIntToTndString(netAPayerMillimes);

    const { lastDueDate } = buildPaymentSchedule(dateFactureIso, paymentTerm, netAPayerMillimes);
    const dateFacture = parseIsoDate(dateFactureIso);

    if (body.valant_bl === true) {
      throw new AppError(
        400,
        "ERR-FAC-VALANT-BL-CONFLICT",
        "Une facture rattachée à des Bons de Livraison ne peut pas être marquée comme « Facture valant BL »"
      );
    }

    const created = await this.repository.create({
      tenant_id: ctx.tenantId,
      reference_facture: `BROUIL-FAC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      exercice_comptable: dateFacture.getUTCFullYear(),
      devis_id: null,
      commande_id: singleOrderId,
      valant_bl: false,
      client_id: customer.id,
      secteur_zone_id: primaryBl.secteur_zone_id,
      modalite_paiement_id: paymentTerm.id,
      formule_penalite_id:
        body.formule_penalite_id !== undefined
          ? body.formule_penalite_id
          : (singleOrder?.formule_penalite_id ?? null),
      date_facture: dateFacture,
      date_echeance: lastDueDate,
      nb_jours_retard_penalite: 0,
      penalite_calculee_tnd: "0.000",
      penalite_appliquee_tnd: "0.000",
      penalite_surchargee: false,
      penalite_motif_surcharge: null,
      montant_brut_ht: millimesBigIntToTndString(BigInt(fiscal.totals.total_gross_ht_millimes)),
      total_remise: millimesBigIntToTndString(BigInt(fiscal.totals.total_discount_millimes)),
      montant_ht: montantHt,
      montant_fodec: millimesBigIntToTndString(BigInt(fiscal.totals.total_fodec_millimes)),
      total_base_tva: millimesBigIntToTndString(BigInt(fiscal.totals.total_vat_base_millimes)),
      montant_tva: millimesBigIntToTndString(BigInt(fiscal.totals.total_vat_millimes)),
      total_tva_suspendue: millimesBigIntToTndString(
        BigInt(fiscal.totals.total_suspended_vat_millimes)
      ),
      timbre_fiscal_applique: fiscal.stamp_duty_applied,
      timbre_fiscal: millimesBigIntToTndString(BigInt(fiscal.totals.stamp_duty_millimes)),
      montant_ttc: montantTtc,
      net_a_payer_ttc: netAPayerTtc,
      vat_suspension_applied: fiscal.vat_suspension.applied,
      vat_suspension_cert_snapshot: fiscal.vat_suspension.certificate_number,
      vat_suspension_po_snapshot: fiscal.vat_suspension.purchase_order_ref,
      montant_lettres_fr: amountToWordsTnd(netAPayerMillimes, "fr"),
      montant_lettres_ar: amountToWordsTnd(netAPayerMillimes, "ar"),
      ventilation_tva_json: fiscal.vat_breakdown,
      client_snapshot_json: buildClientSnapshot(customer),
      tenant_snapshot_json: tenantSnapshot,
      notes: body.notes ?? null,
      user_id: ctx.userId,
      deliveryNoteIds: uniqueIds,
      lignes: linesWrite
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.invoice.created",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        invoice_id: created.id,
        customer_id: created.client_id,
        source_delivery_note_ids: uniqueIds,
        total_ttc: created.net_a_payer_ttc
      }
    });

    return toDto(created, getTodayIso());
  }

  async createFromQuote(
    ctx: InvoiceActorContext,
    quoteId: string,
    body?: CreateInvoiceFromQuoteBody
  ): Promise<InvoiceDto> {
    if (!this.repository.findQuoteForInvoicing || !this.repository.createFromQuoteAtomic) {
      throw new AppError(
        501,
        "NOT_IMPLEMENTED",
        "Conversion directe Devis → Facture non supportée par ce repository"
      );
    }

    const quote = await this.repository.findQuoteForInvoicing(ctx.tenantId, quoteId);
    if (!quote) {
      throw new AppError(404, "NOT_FOUND", "Devis introuvable");
    }

    if (quote.statut === "CONVERTI") {
      throw new AppError(
        409,
        "ERR-DEV-ALREADY-CONVERTED",
        "Ce devis a déjà été intégralement converti"
      );
    }

    const dateFactureIso = body?.date_facture ?? body?.dateFacture ?? getTodayIso();
    const dateExpirationIso = formatIsoDate(quote.date_expiration);
    const isExpired = quote.statut === "EXPIRE" || dateExpirationIso < dateFactureIso;

    if (isExpired && !quote.expiration_debloquee) {
      throw new AppError(
        409,
        "ERR-CMD-002",
        "Impossible de facturer un devis expiré sans déblocage préalable"
      );
    }

    const statusAllowed =
      quote.statut === "VALIDE" ||
      quote.statut === "CONVERTI_PARTIELLEMENT" ||
      (quote.statut === "EXPIRE" && quote.expiration_debloquee);

    if (!statusAllowed) {
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        "Seul un devis VALIDE ou CONVERTI_PARTIELLEMENT peut être facturé directement"
      );
    }

    const customer = await this.repository.findCustomerById(ctx.tenantId, quote.client_id);
    if (!customer) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }
    if (
      customer.statut === "BLOQUE_RECOUVREMENT" ||
      customer.statut === "CONTENTIEUX" ||
      customer.statut === "INACTIF"
    ) {
      throw new AppError(
        403,
        "ERR-CMD-001",
        "Création interdite : le client est bloqué en recouvrement, contentieux ou inactif"
      );
    }

    const paymentTermId =
      body?.modalite_paiement_id ?? body?.modalitePaiementId ?? quote.modalite_paiement_id;
    const paymentTerm = await this.repository.findPaymentTermById(ctx.tenantId, paymentTermId);
    if (!paymentTerm) {
      throw new AppError(404, "NOT_FOUND", "Modalité de paiement introuvable");
    }

    const quoteLineMap = new Map(quote.lignes.map((l) => [l.id, l]));
    const requestedLines = body?.lignes ?? body?.lines;
    const selectedInputs: InvoiceLineInput[] = [];

    if (!requestedLines) {
      for (const ql of quote.lignes) {
        const totalMilli = tndStringToMillimesBigInt(ql.quantite);
        const orderedMilli = tndStringToMillimesBigInt(ql.qte_commandee);
        const directInvoicedMilli = tndStringToMillimesBigInt(ql.qte_facturee_directe);
        const consumedMilli = orderedMilli + directInvoicedMilli;
        const remainingMilli = totalMilli > consumedMilli ? totalMilli - consumedMilli : 0n;
        if (remainingMilli > 0n) {
          selectedInputs.push({
            devis_ligne_id: ql.id,
            article_id: ql.article_id,
            designation_complementaire: ql.designation_complementaire,
            quantite: millimesBigIntToTndString(remainingMilli),
            prix_unitaire_ht: ql.prix_unitaire_ht,
            discount_type: ql.discount_type,
            taux_remise_pct: Number(ql.taux_remise_pct),
            remise_fixe_tnd: ql.remise_fixe_tnd,
            tva_id: ql.tva_id
          });
        }
      }
      if (selectedInputs.length === 0) {
        throw new AppError(
          409,
          "ERR-DEV-ALREADY-CONVERTED",
          "Aucun reliquat restant à facturer sur ce devis"
        );
      }
    } else {
      const seenLineIds = new Set<string>();
      for (const reqLine of requestedLines) {
        const devisLigneId = reqLine.devis_ligne_id ?? reqLine.devisLigneId!;
        if (seenLineIds.has(devisLigneId)) {
          throw new AppError(
            400,
            "VALIDATION_ERROR",
            "Une même ligne de devis ne peut pas être sélectionnée plusieurs fois"
          );
        }
        seenLineIds.add(devisLigneId);

        const ql = quoteLineMap.get(devisLigneId);
        if (!ql) {
          throw new AppError(
            400,
            "VALIDATION_ERROR",
            `La ligne de devis ${devisLigneId} n'appartient pas à ce devis`
          );
        }

        const qtyStr =
          typeof reqLine.quantite === "number"
            ? millimesBigIntToTndString(BigInt(Math.round(reqLine.quantite * 1000)))
            : normalizeDecimal(reqLine.quantite, 3);
        const qtyMilli = tndStringToMillimesBigInt(qtyStr);
        if (qtyMilli <= 0n) {
          throw new AppError(400, "VALIDATION_ERROR", "La quantité facturée doit être positive");
        }

        const totalMilli = tndStringToMillimesBigInt(ql.quantite);
        const orderedMilli = tndStringToMillimesBigInt(ql.qte_commandee);
        const directInvoicedMilli = tndStringToMillimesBigInt(ql.qte_facturee_directe);
        const consumedMilli = orderedMilli + directInvoicedMilli;
        const remainingMilli = totalMilli > consumedMilli ? totalMilli - consumedMilli : 0n;

        if (qtyMilli > remainingMilli) {
          throw new AppError(
            400,
            "ERR-FAC-EXCEEDS-QUOTE",
            `La quantité demandée (${qtyStr}) dépasse le reliquat disponible (${millimesBigIntToTndString(remainingMilli)}) pour l'article ${ql.code_article_snapshot}`
          );
        }

        selectedInputs.push({
          devis_ligne_id: ql.id,
          article_id: ql.article_id,
          designation_complementaire:
            reqLine.designation_complementaire !== undefined
              ? reqLine.designation_complementaire
              : ql.designation_complementaire,
          quantite: qtyStr,
          prix_unitaire_ht: ql.prix_unitaire_ht,
          discount_type: ql.discount_type,
          taux_remise_pct: Number(ql.taux_remise_pct),
          remise_fixe_tnd: ql.remise_fixe_tnd,
          tva_id: ql.tva_id
        });
      }
    }

    if (this.repository.isBlRequiredForGoods && this.repository.findGoodsArticleIds) {
      const blRequired = await this.repository.isBlRequiredForGoods(ctx.tenantId);
      if (blRequired) {
        const goodsIds = await this.repository.findGoodsArticleIds(
          ctx.tenantId,
          selectedInputs.map((l) => l.article_id)
        );
        if (goodsIds.size > 0) {
          throw new AppError(
            400,
            "ERR-FAC-BL-REQUIRED-FOR-GOODS",
            "Le paramètre BL_OBLIGATOIRE_POUR_BIENS est activé : les biens matériels doivent faire l'objet d'un Bon de Livraison avant facturation"
          );
        }
      }
    }

    const fiscalParams = await this.repository.getTenantFiscalParams(ctx.tenantId);
    const tenantSnapshot = await this.repository.getTenantCompanySnapshot(ctx.tenantId);

    const { linesWrite, fiscal } = await this.computeLinesAndTotals({
      ctx,
      customer,
      dateFactureIso,
      lignesInput: selectedInputs,
      quoteLineById: quoteLineMap,
      fodecRateBps: fiscalParams.fodecRateBps,
      stampDutyMillimes: fiscalParams.stampDutyMillimes
    });

    const montantHt = millimesBigIntToTndString(BigInt(fiscal.totals.total_net_ht_millimes));
    const montantTtc = millimesBigIntToTndString(BigInt(fiscal.totals.total_ttc_millimes));
    const netAPayerMillimes = BigInt(fiscal.totals.total_ttc_millimes);
    const netAPayerTtc = millimesBigIntToTndString(netAPayerMillimes);

    const { lastDueDate } = buildPaymentSchedule(dateFactureIso, paymentTerm, netAPayerMillimes);
    const dateFacture = parseIsoDate(dateFactureIso);
    const explicitValantBl = body?.valant_bl ?? body?.valantBl;
    const valantBl = await this.resolveDefaultValantBl(
      ctx.tenantId,
      linesWrite.map((l) => l.article_id),
      explicitValantBl
    );

    const requestedDepotId = body?.depot_id !== undefined ? body.depot_id : body?.depotId;
    const resolvedDepotId = this.inventoryService
      ? await this.inventoryService.resolveActiveWarehouseId(ctx.tenantId, requestedDepotId ?? null)
      : (requestedDepotId ?? null);

    const created = await this.repository.createFromQuoteAtomic(
      {
        tenant_id: ctx.tenantId,
        reference_facture: `BROUIL-FAC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        exercice_comptable: dateFacture.getUTCFullYear(),
        devis_id: quote.id,
        commande_id: null,
        valant_bl: valantBl,
        client_id: customer.id,
        depot_id: resolvedDepotId,
        secteur_zone_id: customer.secteur_zone_id,
        modalite_paiement_id: paymentTerm.id,
        formule_penalite_id: null,
        date_facture: dateFacture,
        date_echeance: lastDueDate,
        nb_jours_retard_penalite: 0,
        penalite_calculee_tnd: "0.000",
        penalite_appliquee_tnd: "0.000",
        penalite_surchargee: false,
        penalite_motif_surcharge: null,
        montant_brut_ht: millimesBigIntToTndString(BigInt(fiscal.totals.total_gross_ht_millimes)),
        total_remise: millimesBigIntToTndString(BigInt(fiscal.totals.total_discount_millimes)),
        montant_ht: montantHt,
        montant_fodec: millimesBigIntToTndString(BigInt(fiscal.totals.total_fodec_millimes)),
        total_base_tva: millimesBigIntToTndString(BigInt(fiscal.totals.total_vat_base_millimes)),
        montant_tva: millimesBigIntToTndString(BigInt(fiscal.totals.total_vat_millimes)),
        total_tva_suspendue: millimesBigIntToTndString(
          BigInt(fiscal.totals.total_suspended_vat_millimes)
        ),
        timbre_fiscal_applique: fiscal.stamp_duty_applied,
        timbre_fiscal: millimesBigIntToTndString(BigInt(fiscal.totals.stamp_duty_millimes)),
        montant_ttc: montantTtc,
        net_a_payer_ttc: netAPayerTtc,
        vat_suspension_applied: fiscal.vat_suspension.applied,
        vat_suspension_cert_snapshot: fiscal.vat_suspension.certificate_number,
        vat_suspension_po_snapshot: fiscal.vat_suspension.purchase_order_ref,
        montant_lettres_fr: amountToWordsTnd(netAPayerMillimes, "fr"),
        montant_lettres_ar: amountToWordsTnd(netAPayerMillimes, "ar"),
        ventilation_tva_json: fiscal.vat_breakdown,
        client_snapshot_json: buildClientSnapshot(customer),
        tenant_snapshot_json: tenantSnapshot,
        notes: body?.notes !== undefined ? body.notes : quote.notes,
        user_id: ctx.userId,
        lignes: linesWrite
      },
      quote.id
    );

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.invoice.created",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        invoice_id: created.id,
        customer_id: created.client_id,
        total_ttc: created.net_a_payer_ttc
      }
    });

    return toDto(created, getTodayIso());
  }

  async update(
    ctx: InvoiceActorContext,
    id: string,
    body: UpdateInvoiceBody
  ): Promise<InvoiceDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Facture introuvable");
    }

    if (existing.statut_facture !== "EN_COURS") {
      throw new AppError(
        409,
        "ERR-FAC-IMMUTABLE",
        "Une facture qui n'est plus au statut EN_COURS ne peut pas être modifiée"
      );
    }

    if (body.version_lock !== undefined && body.version_lock !== existing.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "La facture a été modifiée par un autre utilisateur"
      );
    }

    const customer = await this.repository.findCustomerById(ctx.tenantId, existing.client_id);
    if (!customer) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }

    const paymentTermId = body.modalite_paiement_id ?? existing.modalite_paiement_id;
    const paymentTerm = await this.repository.findPaymentTermById(ctx.tenantId, paymentTermId);
    if (!paymentTerm) {
      throw new AppError(404, "NOT_FOUND", "Modalité de paiement introuvable");
    }

    const order = existing.commande_id
      ? await this.repository.findOrderForInvoicing(ctx.tenantId, existing.commande_id)
      : null;

    const dateFactureIso = body.date_facture ?? formatIsoDate(existing.date_facture);
    const fiscalParams = await this.repository.getTenantFiscalParams(ctx.tenantId);

    const lignesInput: InvoiceLineInput[] =
      body.lignes ??
      existing.lignes.map((line) => ({
        devis_ligne_id: line.devis_ligne_id ?? null,
        commande_ligne_id: line.commande_ligne_id,
        bl_ligne_id: line.bl_ligne_id ?? null,
        article_id: line.article_id,
        designation_complementaire: line.designation_complementaire,
        quantite: line.quantite,
        prix_unitaire_ht: line.prix_unitaire_ht,
        discount_type: line.discount_type,
        taux_remise_pct: Number(line.taux_remise_pct),
        remise_fixe_tnd: line.remise_fixe_tnd,
        tva_id: line.tva_id
      }));

    const updateLinkedBlIds = (existing.delivery_notes ?? []).map((d) => d.bon_livraison_id);
    const nextValantBl =
      body.valant_bl !== undefined ? body.valant_bl : Boolean(existing.valant_bl);
    if (nextValantBl === true && updateLinkedBlIds.length > 0) {
      throw new AppError(
        400,
        "ERR-FAC-VALANT-BL-CONFLICT",
        "Une facture rattachée à des Bons de Livraison ne peut pas être marquée comme « Facture valant BL »"
      );
    }
    const updateLinkedBls =
      updateLinkedBlIds.length > 0 && this.repository.findDeliveryNotesForInvoicing
        ? await this.repository.findDeliveryNotesForInvoicing(ctx.tenantId, updateLinkedBlIds)
        : [];
    const updateBlLineById = new Map(
      updateLinkedBls.flatMap((b) => b.lignes.map((l) => [l.id, l] as const))
    );

    if (order) {
      const orderLinesById = new Map(order.lignes.map((l) => [l.id, l]));
      for (const l of lignesInput) {
        if (l.commande_ligne_id) {
          const orderLine = orderLinesById.get(l.commande_ligne_id);
          if (orderLine) {
            const remainingMilli =
              tndStringToMillimesBigInt(orderLine.qte_commandee) -
              tndStringToMillimesBigInt(orderLine.qte_facturee) -
              tndStringToMillimesBigInt(orderLine.qte_soldee);
            const requestedMilli = tndStringToMillimesBigInt(l.quantite);
            if (requestedMilli > remainingMilli) {
              throw new AppError(
                400,
                "ERR-CMD-OVER-INVOICING",
                `La quantité facturée (${l.quantite}) dépasse le reliquat facturable`
              );
            }
          }
        }
      }
    }

    const { linesWrite, fiscal } = await this.computeLinesAndTotals({
      ctx,
      customer,
      dateFactureIso,
      lignesInput,
      order,
      ...(updateBlLineById.size > 0 ? { blLineById: updateBlLineById } : {}),
      fodecRateBps: fiscalParams.fodecRateBps,
      stampDutyMillimes: fiscalParams.stampDutyMillimes
    });

    const montantHt = millimesBigIntToTndString(BigInt(fiscal.totals.total_net_ht_millimes));
    const montantTtc = millimesBigIntToTndString(BigInt(fiscal.totals.total_ttc_millimes));

    const formulePenaliteId =
      body.formule_penalite_id !== undefined
        ? body.formule_penalite_id
        : existing.formule_penalite_id;
    const nbJoursRetard =
      body.nb_jours_retard_penalite !== undefined
        ? body.nb_jours_retard_penalite
        : existing.nb_jours_retard_penalite;

    const penalty = await this.evaluatePenalty({
      tenantId: ctx.tenantId,
      formulePenaliteId,
      nbJoursRetard,
      montantHtTnd: montantHt,
      montantTtcTnd: montantTtc,
      penaliteAppliqueeOverride:
        body.penalite_appliquee_tnd !== undefined
          ? body.penalite_appliquee_tnd
          : existing.penalite_surchargee
            ? existing.penalite_appliquee_tnd
            : undefined,
      penaliteMotifSurcharge:
        body.penalite_motif_surcharge !== undefined
          ? body.penalite_motif_surcharge
          : existing.penalite_motif_surcharge
    });

    const netAPayerMillimes =
      BigInt(fiscal.totals.total_ttc_millimes) + penalty.penalite_appliquee_millimes;
    const netAPayerTtc = millimesBigIntToTndString(netAPayerMillimes);

    const { lastDueDate } = buildPaymentSchedule(
      dateFactureIso,
      paymentTerm,
      netAPayerMillimes
    );

    const requestedDepotId = body.depot_id !== undefined ? body.depot_id : body.depotId;
    const nextDepotId =
      requestedDepotId !== undefined
        ? this.inventoryService
          ? await this.inventoryService.resolveActiveWarehouseId(
              ctx.tenantId,
              requestedDepotId
            )
          : requestedDepotId
        : undefined;

    const updated = await this.repository.update(ctx.tenantId, id, {
      exercice_comptable: Number(dateFactureIso.slice(0, 4)),
      ...(nextDepotId !== undefined ? { depot_id: nextDepotId } : {}),
      modalite_paiement_id: paymentTerm.id,
      formule_penalite_id: formulePenaliteId,
      date_facture: parseIsoDate(dateFactureIso),
      date_echeance: lastDueDate,
      nb_jours_retard_penalite: nbJoursRetard,
      penalite_calculee_tnd: penalty.penalite_calculee_tnd,
      penalite_appliquee_tnd: penalty.penalite_appliquee_tnd,
      penalite_surchargee: penalty.penalite_surchargee,
      penalite_motif_surcharge: penalty.penalite_motif_surcharge,
      montant_brut_ht: millimesBigIntToTndString(BigInt(fiscal.totals.total_gross_ht_millimes)),
      total_remise: millimesBigIntToTndString(BigInt(fiscal.totals.total_discount_millimes)),
      montant_ht: montantHt,
      montant_fodec: millimesBigIntToTndString(BigInt(fiscal.totals.total_fodec_millimes)),
      total_base_tva: millimesBigIntToTndString(BigInt(fiscal.totals.total_vat_base_millimes)),
      montant_tva: millimesBigIntToTndString(BigInt(fiscal.totals.total_vat_millimes)),
      total_tva_suspendue: millimesBigIntToTndString(
        BigInt(fiscal.totals.total_suspended_vat_millimes)
      ),
      timbre_fiscal_applique: fiscal.stamp_duty_applied,
      timbre_fiscal: millimesBigIntToTndString(BigInt(fiscal.totals.stamp_duty_millimes)),
      montant_ttc: montantTtc,
      net_a_payer_ttc: netAPayerTtc,
      vat_suspension_applied: fiscal.vat_suspension.applied,
      vat_suspension_cert_snapshot: fiscal.vat_suspension.certificate_number,
      vat_suspension_po_snapshot: fiscal.vat_suspension.purchase_order_ref,
      montant_lettres_fr: amountToWordsTnd(netAPayerMillimes, "fr"),
      montant_lettres_ar: amountToWordsTnd(netAPayerMillimes, "ar"),
      ventilation_tva_json: fiscal.vat_breakdown,
      client_snapshot_json: buildClientSnapshot(customer),
      valant_bl: nextValantBl,
      notes: body.notes !== undefined ? body.notes : existing.notes,
      user_id: ctx.userId,
      lignes: linesWrite
    });

    return toDto(updated, getTodayIso());
  }

  async submit(ctx: InvoiceActorContext, id: string): Promise<InvoiceDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Facture introuvable");
    }
    if (existing.statut_facture !== "EN_COURS") {
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        "Seule une facture EN_COURS peut être soumise à validation"
      );
    }

    const updated = await this.repository.updateStatus(
      ctx.tenantId,
      id,
      "EN_VALIDATION",
      ctx.userId
    );
    return toDto(updated, getTodayIso());
  }

  async validate(ctx: InvoiceActorContext, id: string): Promise<InvoiceDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Facture introuvable");
    }
    if (
      existing.statut_facture !== "EN_COURS" &&
      existing.statut_facture !== "EN_VALIDATION"
    ) {
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        `Une facture au statut ${existing.statut_facture} ne peut pas être validée`
      );
    }

    const customer = await this.repository.findCustomerById(ctx.tenantId, existing.client_id);
    if (!customer) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }

    const paymentTerm = await this.repository.findPaymentTermById(
      ctx.tenantId,
      existing.modalite_paiement_id
    );
    if (!paymentTerm) {
      throw new AppError(404, "NOT_FOUND", "Modalité de paiement introuvable");
    }

    const order = existing.commande_id
      ? await this.repository.findOrderForInvoicing(ctx.tenantId, existing.commande_id)
      : null;

    const orderLineQuantities: Array<{ commande_ligne_id: string; quantite_milli: bigint }> = [];
    let invoicedOrderTtcMillimes = 0n;
    const deliveryNoteLineQuantities: Array<{ bl_ligne_id: string; quantite_milli: bigint }> = [];
    let invoicedDirectBlTtcMillimes = 0n;
    const linkedBlIds = (existing.delivery_notes ?? []).map((d) => d.bon_livraison_id);
    const linkedBls =
      linkedBlIds.length > 0 && this.repository.findDeliveryNotesForInvoicing
        ? await this.repository.findDeliveryNotesForInvoicing(ctx.tenantId, linkedBlIds)
        : [];
    const blLineById = new Map(
      linkedBls.flatMap((b) =>
        b.lignes.map((l) => [l.id, { bl: b, line: l }] as const)
      )
    );

    if (linkedBls.length > 0) {
      for (const line of existing.lignes) {
        if (!line.bl_ligne_id) continue;
        const entry = blLineById.get(line.bl_ligne_id);
        if (!entry) continue;
        const qLiv = tndStringToMillimesBigInt(entry.line.qte_livree);
        const qFac = tndStringToMillimesBigInt(entry.line.qte_facturee);
        const remainingBl = qLiv - qFac;
        const qtyMilli = tndStringToMillimesBigInt(line.quantite);
        if (qtyMilli > remainingBl) {
          throw new AppError(
            400,
            "ERR-CMD-OVER-INVOICING",
            `La quantité facturée dépasse le reliquat restant sur le BL ${entry.bl.numero_bl}`
          );
        }
        deliveryNoteLineQuantities.push({
          bl_ligne_id: entry.line.id,
          quantite_milli: qtyMilli
        });
        // Only direct BL lines (no commande_ligne_id) were counted in direct BL encours
        if (!entry.line.commande_ligne_id && qLiv > 0n) {
          const blLineTtc = tndStringToMillimesBigInt(entry.line.montant_ttc);
          invoicedDirectBlTtcMillimes += halfUpDivBigInt(blLineTtc * qtyMilli, qLiv);
        }
      }
    }

    const distinctOrderLineIds = Array.from(
      new Set(
        existing.lignes
          .map((l) => l.commande_ligne_id)
          .filter((oid): oid is string => Boolean(oid))
      )
    );

    if (distinctOrderLineIds.length > 0) {
      const orderLinesById = new Map<
        string,
        {
          id: string;
          numero_commande: string;
          qte_commandee: string;
          qte_facturee: string;
          qte_soldee: string;
          montant_ttc: string;
        }
      >();

      if (order) {
        for (const ol of order.lignes) {
          orderLinesById.set(ol.id, {
            id: ol.id,
            numero_commande: order.numero_commande,
            qte_commandee: ol.qte_commandee,
            qte_facturee: ol.qte_facturee,
            qte_soldee: ol.qte_soldee,
            montant_ttc: ol.montant_ttc
          });
        }
      }

      const missingOrderLineIds = distinctOrderLineIds.filter((oid) => !orderLinesById.has(oid));
      if (missingOrderLineIds.length > 0) {
        if (this.repository.findOrderLinesByIds) {
          const lookedUp = await this.repository.findOrderLinesByIds(
            ctx.tenantId,
            missingOrderLineIds
          );
          for (const ol of lookedUp) {
            orderLinesById.set(ol.id, ol);
          }
        } else if (linkedBls.length > 0) {
          const orderIds = Array.from(
            new Set(
              linkedBls
                .flatMap((b) => [b.commande_id, ...b.lignes.map((l) => l.commande_id ?? null)])
                .filter((oid): oid is string => Boolean(oid))
            )
          );
          for (const oid of orderIds) {
            const ord = await this.repository.findOrderForInvoicing(ctx.tenantId, oid);
            if (ord) {
              for (const ol of ord.lignes) {
                orderLinesById.set(ol.id, {
                  id: ol.id,
                  numero_commande: ord.numero_commande,
                  qte_commandee: ol.qte_commandee,
                  qte_facturee: ol.qte_facturee,
                  qte_soldee: ol.qte_soldee,
                  montant_ttc: ol.montant_ttc
                });
              }
            }
          }
        }
      }

      // Aggregate requested quantity per commande_ligne_id in case multiple BL lines point to the same order line
      const qtyByOrderLineId = new Map<string, bigint>();
      for (const line of existing.lignes) {
        if (!line.commande_ligne_id) continue;
        const qtyMilli = tndStringToMillimesBigInt(line.quantite);
        qtyByOrderLineId.set(
          line.commande_ligne_id,
          (qtyByOrderLineId.get(line.commande_ligne_id) ?? 0n) + qtyMilli
        );
      }

      for (const [orderLineId, totalQtyMilli] of qtyByOrderLineId.entries()) {
        const orderLine = orderLinesById.get(orderLineId);
        if (!orderLine) continue;
        const qCmd = tndStringToMillimesBigInt(orderLine.qte_commandee);
        const qFac = tndStringToMillimesBigInt(orderLine.qte_facturee);
        const qSol = tndStringToMillimesBigInt(orderLine.qte_soldee);
        const remaining = qCmd - qFac - qSol;
        if (totalQtyMilli > remaining) {
          throw new AppError(
            400,
            "ERR-CMD-OVER-INVOICING",
            `La quantité facturée dépasse le reliquat restant sur la commande ${orderLine.numero_commande}`
          );
        }
        orderLineQuantities.push({
          commande_ligne_id: orderLine.id,
          quantite_milli: totalQtyMilli
        });
        if (qCmd > 0n) {
          const orderLineTtc = tndStringToMillimesBigInt(orderLine.montant_ttc);
          invoicedOrderTtcMillimes += halfUpDivBigInt(orderLineTtc * totalQtyMilli, qCmd);
        }
      }
    }

    const dateFactureIso = formatIsoDate(existing.date_facture);
    const fiscalParams = await this.repository.getTenantFiscalParams(ctx.tenantId);
    const tenantSnapshot = await this.repository.getTenantCompanySnapshot(ctx.tenantId);

    const validateBlLineMap = new Map(
      linkedBls.flatMap((b) => b.lignes.map((l) => [l.id, l] as const))
    );

    const { linesWrite, fiscal } = await this.computeLinesAndTotals({
      ctx,
      customer,
      dateFactureIso,
      lignesInput: existing.lignes.map((l) => ({
        commande_ligne_id: l.commande_ligne_id,
        bl_ligne_id: l.bl_ligne_id ?? null,
        article_id: l.article_id,
        designation_complementaire: l.designation_complementaire,
        quantite: l.quantite,
        prix_unitaire_ht: l.prix_unitaire_ht,
        discount_type: l.discount_type,
        taux_remise_pct: Number(l.taux_remise_pct),
        remise_fixe_tnd: l.remise_fixe_tnd,
        tva_id: l.tva_id
      })),
      order,
      ...(validateBlLineMap.size > 0 ? { blLineById: validateBlLineMap } : {}),
      fodecRateBps: fiscalParams.fodecRateBps,
      stampDutyMillimes: fiscalParams.stampDutyMillimes
    });

    const penaliteMillimes = tndStringToMillimesBigInt(existing.penalite_appliquee_tnd);
    const netAPayerMillimes = BigInt(fiscal.totals.total_ttc_millimes) + penaliteMillimes;
    const netAPayerTtc = millimesBigIntToTndString(netAPayerMillimes);

    const { tranches, lastDueDate } = buildPaymentSchedule(
      dateFactureIso,
      paymentTerm,
      netAPayerMillimes
    );

    const validatedAt = new Date();
    const collectedWarnings: StockWarningDto[] = [];

    const validated = await this.repository.validateAtomic({
      tenantId: ctx.tenantId,
      invoiceId: existing.id,
      exerciceComptable: existing.exercice_comptable,
      numberFormat: fiscalParams.invoiceNumberFormat,
      userId: ctx.userId,
      validatedAt,
      montant_brut_ht: millimesBigIntToTndString(BigInt(fiscal.totals.total_gross_ht_millimes)),
      total_remise: millimesBigIntToTndString(BigInt(fiscal.totals.total_discount_millimes)),
      montant_ht: millimesBigIntToTndString(BigInt(fiscal.totals.total_net_ht_millimes)),
      montant_fodec: millimesBigIntToTndString(BigInt(fiscal.totals.total_fodec_millimes)),
      total_base_tva: millimesBigIntToTndString(BigInt(fiscal.totals.total_vat_base_millimes)),
      montant_tva: millimesBigIntToTndString(BigInt(fiscal.totals.total_vat_millimes)),
      total_tva_suspendue: millimesBigIntToTndString(
        BigInt(fiscal.totals.total_suspended_vat_millimes)
      ),
      timbre_fiscal_applique: fiscal.stamp_duty_applied,
      timbre_fiscal: millimesBigIntToTndString(BigInt(fiscal.totals.stamp_duty_millimes)),
      montant_ttc: millimesBigIntToTndString(BigInt(fiscal.totals.total_ttc_millimes)),
      net_a_payer_ttc: netAPayerTtc,
      net_a_payer_millimes: netAPayerMillimes,
      date_echeance: lastDueDate,
      vat_suspension_applied: fiscal.vat_suspension.applied,
      vat_suspension_cert_snapshot: fiscal.vat_suspension.certificate_number,
      vat_suspension_po_snapshot: fiscal.vat_suspension.purchase_order_ref,
      montant_lettres_fr: amountToWordsTnd(netAPayerMillimes, "fr"),
      montant_lettres_ar: amountToWordsTnd(netAPayerMillimes, "ar"),
      ventilation_tva_json: fiscal.vat_breakdown,
      client_snapshot_json: buildClientSnapshot(customer),
      tenant_snapshot_json: tenantSnapshot,
      lignes: linesWrite,
      echeancier: tranches,
      orderLineQuantities,
      invoicedOrderTtcMillimes,
      deliveryNoteLineQuantities,
      invoicedDirectBlTtcMillimes,
      onInTx: async (tx, txCtx) => {
        if (!this.inventoryService || txCtx.stockMouvementGenereBefore) {
          return { stockMouvementGenere: txCtx.stockMouvementGenereBefore };
        }
        // Strict anti-double-exit: ONLY direct lines without bl_ligne_id
        const directLines = existing.lignes.filter((l) => !l.bl_ligne_id);
        if (directLines.length === 0) {
          return { stockMouvementGenere: false };
        }

        const stockedIds = await this.inventoryService.findStockedArticleIds(
          ctx.tenantId,
          directLines.map((l) => l.article_id),
          tx
        );
        if (stockedIds.size === 0) {
          return { stockMouvementGenere: false };
        }

        const firstOrderDepotId =
          Array.from(txCtx.orderLinePreState.values()).find((s) => s.order_depot_id)
            ?.order_depot_id ?? null;
        const resolvedDepotId = await this.inventoryService.resolveActiveWarehouseId(
          ctx.tenantId,
          txCtx.depotId,
          firstOrderDepotId,
          tx
        );
        if (!resolvedDepotId) {
          throw new AppError(
            400,
            "ERR-STK-WAREHOUSE-REQUIRED",
            "Aucun dépôt actif configuré pour enregistrer la sortie de stock"
          );
        }

        const reservationEnabled = await this.inventoryService.isOrderReservationEnabled(
          ctx.tenantId,
          tx
        );
        const remainingReservedByOrderLine = new Map<string, bigint>();
        for (const [olId, pre] of txCtx.orderLinePreState.entries()) {
          const qCmd = tndStringToMillimesBigInt(pre.qte_commandee);
          const qLiv = tndStringToMillimesBigInt(pre.qte_livree_before);
          const qFac = tndStringToMillimesBigInt(pre.qte_facturee_before);
          const qSol = tndStringToMillimesBigInt(pre.qte_soldee_before);
          const consumed = qLiv > qFac ? qLiv : qFac;
          const rem = qCmd > consumed + qSol ? qCmd - consumed - qSol : 0n;
          remainingReservedByOrderLine.set(olId, rem);
        }

        let generatedAny = false;
        for (const line of directLines) {
          if (!stockedIds.has(line.article_id)) continue;

          if (reservationEnabled && line.commande_ligne_id) {
            const rem = remainingReservedByOrderLine.get(line.commande_ligne_id) ?? 0n;
            const qtyMilli = tndStringToMillimesBigInt(line.quantite);
            const toRelease = qtyMilli < rem ? qtyMilli : rem;
            if (toRelease > 0n) {
              const pre = txCtx.orderLinePreState.get(line.commande_ligne_id);
              const reserveDepotId =
                (pre?.order_depot_id
                  ? await this.inventoryService.resolveActiveWarehouseId(
                      ctx.tenantId,
                      pre.order_depot_id,
                      null,
                      tx
                    )
                  : null) ?? resolvedDepotId;
              await this.inventoryService.releaseReservation(tx, {
                tenantId: ctx.tenantId,
                depotId: reserveDepotId,
                articleId: line.article_id,
                quantite: millimesBigIntToTndString(toRelease)
              });
              remainingReservedByOrderLine.set(line.commande_ligne_id, rem - toRelease);
            }
          }

          const exitRes = await this.inventoryService.recordExit(tx, {
            tenantId: ctx.tenantId,
            userId: ctx.userId,
            depotId: resolvedDepotId,
            articleId: line.article_id,
            typeMouvement: "LIVRAISON",
            quantite: line.quantite,
            sourceDocType: "INVOICE",
            sourceDocId: existing.id,
            sourceDocNumero: txCtx.referenceFacture,
            dateMouvement: existing.date_facture
          });
          if (!exitRes.skipped) {
            generatedAny = true;
            if (exitRes.warnings.length > 0) {
              collectedWarnings.push(...exitRes.warnings);
            }
          }
        }

        return { stockMouvementGenere: generatedAny };
      }
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.invoice.validated",
      event_version: 1,
      timestamp: validatedAt.toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        invoice_id: validated.id,
        invoice_number: validated.reference_facture,
        customer_id: validated.client_id,
        ...(linkedBlIds.length > 0 ? { source_delivery_note_ids: linkedBlIds } : {}),
        total_ht: validated.montant_ht,
        total_fodec: validated.montant_fodec,
        total_tva: validated.montant_tva,
        stamp_duty: validated.timbre_fiscal,
        total_ttc: validated.net_a_payer_ttc,
        vat_suspended: validated.vat_suspension_applied,
        validated_at: validatedAt.toISOString()
      }
    });

    if (linkedBls.length > 0 && this.repository.findDeliveryNotesForInvoicing) {
      const refreshedBls = await this.repository.findDeliveryNotesForInvoicing(
        ctx.tenantId,
        linkedBlIds
      );
      for (const bl of refreshedBls) {
        if (bl.statut === "FACTURE" || bl.statut === "FACTURE_PARTIELLEMENT") {
          await this.eventPublisher.publish({
            event_id: crypto.randomUUID(),
            event_type: "commercial.delivery_note.invoiced",
            event_version: 1,
            timestamp: validatedAt.toISOString(),
            tenant_id: ctx.tenantId,
            user_id: ctx.userId,
            correlation_id: ctx.correlationId,
            payload: {
              delivery_note_id: bl.id,
              numero_bl: bl.numero_bl,
              invoice_id: validated.id,
              invoice_number: validated.reference_facture,
              customer_id: validated.client_id,
              new_status: bl.statut
            }
          });
        }
      }
    }

    const dto = toDto(validated, getTodayIso());
    return collectedWarnings.length > 0 ? { ...dto, warnings: collectedWarnings } : dto;
  }

  async cancelValidation(
    ctx: InvoiceActorContext,
    id: string,
    body: CancelValidationBody
  ): Promise<InvoiceDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Facture introuvable");
    }

    if (existing.statut_facture !== "VALIDEE") {
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        "Seule une facture VALIDEE peut faire l'objet d'une annulation de validation"
      );
    }

    const netAPayerMillimes = tndStringToMillimesBigInt(existing.net_a_payer_ttc);
    const reliquatMillimes = tndStringToMillimesBigInt(existing.reliquat_tnd);
    const avoirsMillimes = tndStringToMillimesBigInt(existing.montant_avoirs_tnd);
    const regleMillimes = tndStringToMillimesBigInt(existing.montant_regle_tnd);

    const hasCreditNotes = this.repository.hasActiveCreditNotes
      ? await this.repository.hasActiveCreditNotes(ctx.tenantId, existing.id)
      : false;
    const hasPaymentAllocations = this.repository.hasActivePaymentAllocations
      ? await this.repository.hasActivePaymentAllocations(ctx.tenantId, existing.id)
      : false;

    if (
      hasCreditNotes ||
      hasPaymentAllocations ||
      avoirsMillimes > 0n ||
      regleMillimes > 0n ||
      existing.statut_reglement !== "NON_REGLEE" ||
      reliquatMillimes !== netAPayerMillimes
    ) {
      throw new AppError(
        409,
        "ERR-FAC-IMMUTABLE-USE-CREDIT-NOTE",
        "Impossible d'annuler la validation d'une facture déjà réglée (partiellement ou totalement) ou liée à un avoir : veuillez émettre une Facture d'Avoir"
      );
    }

    const order = existing.commande_id
      ? await this.repository.findOrderForInvoicing(ctx.tenantId, existing.commande_id)
      : null;

    const orderLineQuantities: Array<{ commande_ligne_id: string; quantite_milli: bigint }> = [];
    let invoicedOrderTtcMillimes = 0n;

    const cancelOrderLineIds = Array.from(
      new Set(
        existing.lignes
          .map((l) => l.commande_ligne_id)
          .filter((oid): oid is string => Boolean(oid))
      )
    );
    if (cancelOrderLineIds.length > 0) {
      const orderLinesById = new Map<
        string,
        { id: string; qte_commandee: string; montant_ttc: string }
      >();
      if (order) {
        for (const ol of order.lignes) {
          orderLinesById.set(ol.id, ol);
        }
      }
      const missingCancelIds = cancelOrderLineIds.filter((oid) => !orderLinesById.has(oid));
      if (missingCancelIds.length > 0 && this.repository.findOrderLinesByIds) {
        const lookedUp = await this.repository.findOrderLinesByIds(
          ctx.tenantId,
          missingCancelIds
        );
        for (const ol of lookedUp) {
          orderLinesById.set(ol.id, ol);
        }
      }
      for (const line of existing.lignes) {
        if (!line.commande_ligne_id) continue;
        const orderLine = orderLinesById.get(line.commande_ligne_id);
        if (!orderLine) continue;
        const qCmd = tndStringToMillimesBigInt(orderLine.qte_commandee);
        const qtyMilli = tndStringToMillimesBigInt(line.quantite);
        orderLineQuantities.push({
          commande_ligne_id: orderLine.id,
          quantite_milli: qtyMilli
        });
        if (qCmd > 0n) {
          const orderLineTtc = tndStringToMillimesBigInt(orderLine.montant_ttc);
          invoicedOrderTtcMillimes += halfUpDivBigInt(orderLineTtc * qtyMilli, qCmd);
        }
      }
    }

    const deliveryNoteLineQuantities: Array<{ bl_ligne_id: string; quantite_milli: bigint }> = [];
    let invoicedDirectBlTtcMillimes = 0n;
    const cancelLinkedBlIds = (existing.delivery_notes ?? []).map((d) => d.bon_livraison_id);
    if (cancelLinkedBlIds.length > 0 && this.repository.findDeliveryNotesForInvoicing) {
      const cancelLinkedBls = await this.repository.findDeliveryNotesForInvoicing(
        ctx.tenantId,
        cancelLinkedBlIds
      );
      const blLineMap = new Map(
        cancelLinkedBls.flatMap((b) => b.lignes.map((l) => [l.id, { bl: b, line: l }] as const))
      );
      for (const line of existing.lignes) {
        if (!line.bl_ligne_id) continue;
        const entry = blLineMap.get(line.bl_ligne_id);
        if (!entry) continue;
        const qtyMilli = tndStringToMillimesBigInt(line.quantite);
        deliveryNoteLineQuantities.push({
          bl_ligne_id: entry.line.id,
          quantite_milli: qtyMilli
        });
        const qLiv = tndStringToMillimesBigInt(entry.line.qte_livree);
        if (!entry.line.commande_ligne_id && qLiv > 0n) {
          const blLineTtc = tndStringToMillimesBigInt(entry.line.montant_ttc);
          invoicedDirectBlTtcMillimes += halfUpDivBigInt(blLineTtc * qtyMilli, qLiv);
        }
      }
    }

    const updated = await this.repository.cancelValidationAtomic({
      tenantId: ctx.tenantId,
      invoiceId: existing.id,
      userId: ctx.userId,
      motif: body.motif_annulation_validation,
      net_a_payer_millimes: netAPayerMillimes,
      orderLineQuantities,
      invoicedOrderTtcMillimes,
      deliveryNoteLineQuantities,
      invoicedDirectBlTtcMillimes,
      onInTx: async (tx, txCtx) => {
        if (!this.inventoryService || !txCtx.stockMouvementGenere) return;
        const exitMovements = await this.inventoryService.findSourceExitMovements(
          ctx.tenantId,
          "INVOICE",
          existing.id,
          tx
        );
        for (const mov of exitMovements) {
          await this.inventoryService.reverseMovement(tx, {
            tenantId: ctx.tenantId,
            userId: ctx.userId,
            movementId: mov.id,
            motif: `Annulation validation facture ${existing.reference_facture}`,
            sourceDocType: "INVOICE",
            sourceDocId: existing.id,
            sourceDocNumero: existing.reference_facture,
            dateMouvement: existing.date_facture
          });
        }

        if (txCtx.reopenedOrderReservations.length > 0) {
          const reservationEnabled = await this.inventoryService.isOrderReservationEnabled(
            ctx.tenantId,
            tx
          );
          if (reservationEnabled) {
            const stockedIds = await this.inventoryService.findStockedArticleIds(
              ctx.tenantId,
              txCtx.reopenedOrderReservations.map((r) => r.article_id),
              tx
            );
            for (const item of txCtx.reopenedOrderReservations) {
              if (!stockedIds.has(item.article_id)) continue;
              const reserveDepotId = await this.inventoryService.resolveActiveWarehouseId(
                ctx.tenantId,
                item.order_depot_id,
                existing.depot_id ?? null,
                tx
              );
              if (!reserveDepotId) continue;
              await this.inventoryService.reserveStock(tx, {
                tenantId: ctx.tenantId,
                depotId: reserveDepotId,
                articleId: item.article_id,
                quantite: item.quantite
              });
            }
          }
        }
      }
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.invoice.validation_cancelled",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        invoice_id: updated.id,
        invoice_number: updated.reference_facture,
        customer_id: updated.client_id,
        total_ttc: updated.net_a_payer_ttc,
        commentaire: body.motif_annulation_validation
      }
    });

    return toDto(updated, getTodayIso());
  }

  async generatePdf(
    ctx: InvoiceActorContext,
    id: string,
    lang: "fr" | "ar" = "fr"
  ): Promise<{ buffer: Buffer; filename: string }> {
    const invoice = await this.getById(ctx, id);
    const buffer = await generateInvoicePdfBuffer(invoice, lang);
    const safeRef = invoice.reference_facture.replace(/[^A-Za-z0-9_-]/g, "_");
    return {
      buffer,
      filename: `Facture_${safeRef}.pdf`
    };
  }
}
