import crypto from "node:crypto";
import {
  calculateDocumentTotals,
  FiscalCalculationError,
  type CustomerFiscalProfileInput,
  type FiscalLineInput,
  type LineDiscountInput
} from "@repo/domain";
import type {
  LineDiscountType,
  OrderStatus,
  Prisma,
  QuoteStatus,
  TariffSource
} from "../../generated/prisma/index.js";
import {
  createEmptyLinkedDocuments,
  type LinkedDocumentsGroup
} from "../../lib/document-links.js";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import { generateQuotePdfBuffer } from "../../lib/quote-pdf.js";
import type { TenantContext } from "../../middlewares/tenantContext.js";
import type { SalesPricingRepository } from "../sales-pricing/sales-pricing.repository.js";
import {
  decimalToScaledBigInt,
  evaluateVatSuspensionStatus,
  type SalesPricingService,
  type VatSuspensionStatus
} from "../sales-pricing/sales-pricing.service.js";
import type {
  QuoteCustomerSummaryRecord,
  QuoteKpisRecord,
  QuoteLineRecord,
  QuoteLineWriteData,
  QuoteRecord,
  QuotesRepository
} from "./quotes.repository.js";
import type {
  CreateQuoteBody,
  ListQuotesQuery,
  QuoteLineInput,
  RejectQuoteBody,
  UnlockExpiredQuoteBody,
  UpdateQuoteBody
} from "./quotes.schema.js";

export interface VatBreakdownItemDto {
  vat_code: string;
  theoretical_vat_rate_bps: number;
  effective_vat_rate_bps: number;
  vat_base_tnd: string;
  vat_tnd: string;
  theoretical_vat_tnd: string;
}

export interface QuoteClientSnapshotDto {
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

export interface QuoteLineDto {
  id: string;
  ordre: number;
  article_id: string;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  designation_complementaire: string | null;
  unite_code_snapshot: string;
  quantite: string;
  qte_commandee: string;
  qte_facturee_directe: string;
  qte_reliquat: string;
  prix_unitaire_ht: string;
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

export interface QuoteVersionDto {
  id: string;
  numero_devis: string;
  version_num: number;
  statut: QuoteStatus;
  date_devis: string;
  total_ttc: string;
  created_at: string;
}

export interface QuoteConvertedOrderDto {
  id: string;
  numero_commande: string;
  reference_bc_client: string | null;
  date_commande: string;
  statut: OrderStatus;
  total_ttc: string;
}

export interface QuoteDto {
  id: string;
  tenant_id: string;
  numero_devis: string;
  version_num: number;
  parent_devis_id: string | null;
  client_id: string;
  date_devis: string;
  duree_validite_jours: number;
  date_expiration: string;
  date_livraison_prevue: string;
  modalite_paiement_id: string;
  commercial_user_id: string;
  convertir_fiche_tarif: boolean;
  fiche_tarif_generee_id: string | null;
  statut: QuoteStatus;
  alerte_encours: boolean;
  depassement_encours_tnd: string | null;
  motif_rejet_id: string | null;
  commentaire_rejet: string | null;
  validated_by: string | null;
  validated_at: string | null;
  expiration_debloquee: boolean;
  debloque_expiration_par: string | null;
  debloque_expiration_at: string | null;
  motif_deblocage_expiration: string | null;
  is_expired: boolean;
  notes: string | null;
  total_brut_ht: string;
  total_remise: string;
  total_net_ht: string;
  total_fodec: string;
  total_base_tva: string;
  total_tva: string;
  total_tva_suspendue: string;
  total_ttc: string;
  vat_breakdown: VatBreakdownItemDto[];
  vat_suspension_status: VatSuspensionStatus;
  client_snapshot: QuoteClientSnapshotDto | null;
  client?: {
    id: string;
    code_client: string;
    raison_sociale: string;
    matricule_fiscal: string;
    adresse: string;
    telephone: string;
    niveau_risque: string;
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
  modalite_paiement?: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  };
  motif_rejet?: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  } | null;
  fiche_tarif_generee?: {
    id: string;
    code: string;
    intitule: string;
  } | null;
  lignes: QuoteLineDto[];
  commandes: QuoteConvertedOrderDto[];
  versions?: QuoteVersionDto[];
  documentsLies: LinkedDocumentsGroup;
  created_at: string;
  updated_at: string;
  version_lock: number;
}

export interface PaginatedQuotesDto {
  data: QuoteDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
  kpis: QuoteKpisRecord;
}

function formatDateIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseIsoDateUtc(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function addDaysIso(isoDate: string, days: number): string {
  const d = parseIsoDateUtc(isoDate);
  d.setUTCDate(d.getUTCDate() + days);
  return formatDateIso(d);
}

function millimesToTndString(millimes: number): string {
  const neg = millimes < 0;
  const abs = Math.abs(millimes);
  const intPart = Math.floor(abs / 1000);
  const fracPart = String(abs % 1000).padStart(3, "0");
  return `${neg ? "-" : ""}${String(intPart)}.${fracPart}`;
}

function bpsToPctString(bps: number): string {
  const intPart = Math.floor(bps / 100);
  const fracPart = String(bps % 100).padStart(2, "0");
  return `${String(intPart)}.${fracPart}`;
}

function tndStringToMillimes(raw: string): number {
  return Number(decimalToScaledBigInt(raw, 3));
}

function pctStringToBps(raw: string): number {
  return Number(decimalToScaledBigInt(raw, 2));
}

function pctNumberToBps(val: number): number {
  return Math.round(val * 100);
}

function buildCustomerFiscalProfile(customer: QuoteCustomerSummaryRecord): CustomerFiscalProfileInput {
  const hasValidSuspensionFields =
    customer.exonere_tva &&
    customer.vat_suspension_cert_number !== null &&
    customer.vat_suspension_cert_number.trim().length > 0 &&
    customer.vat_suspension_valid_from !== null &&
    customer.vat_suspension_valid_until !== null;

  return {
    fodec_exempt: customer.fodec_exempt,
    stamp_duty_exempt: customer.stamp_duty_exempt,
    vat_suspension: hasValidSuspensionFields
      ? {
          certificate_number: customer.vat_suspension_cert_number!.trim(),
          ...(customer.vat_suspension_po_ref
            ? { purchase_order_ref: customer.vat_suspension_po_ref }
            : {}),
          valid_from: formatDateIso(customer.vat_suspension_valid_from!),
          valid_until: formatDateIso(customer.vat_suspension_valid_until!)
        }
      : null
  };
}

function buildClientSnapshot(customer: QuoteCustomerSummaryRecord): QuoteClientSnapshotDto {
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
      ? formatDateIso(customer.vat_suspension_valid_from)
      : null,
    vat_suspension_valid_until: customer.vat_suspension_valid_until
      ? formatDateIso(customer.vat_suspension_valid_until)
      : null
  };
}

function evaluateCreditExposure(
  customer: Pick<QuoteCustomerSummaryRecord, "encours_autorise_tnd" | "encours_consomme_tnd">,
  quoteTotalTtcMillimes: number
): { alerteEncours: boolean; depassementEncoursTnd: string | null } {
  const autorise = BigInt(tndStringToMillimes(customer.encours_autorise_tnd));
  const consomme = BigInt(tndStringToMillimes(customer.encours_consomme_tnd));
  const projected = consomme + BigInt(quoteTotalTtcMillimes);

  if (projected > autorise) {
    const excess = Number(projected - autorise);
    return {
      alerteEncours: true,
      depassementEncoursTnd: millimesToTndString(excess)
    };
  }

  return {
    alerteEncours: false,
    depassementEncoursTnd: null
  };
}

function scaledBigIntToDecimalString(value: bigint): string {
  const safe = value < 0n ? 0n : value;
  const intPart = (safe / 1000n).toString();
  const fracPart = (safe % 1000n).toString().padStart(3, "0");
  return `${intPart}.${fracPart}`;
}

function toLineDto(line: QuoteLineRecord): QuoteLineDto {
  const qty = decimalToScaledBigInt(line.quantite, 3);
  const ordered = decimalToScaledBigInt(line.qte_commandee ?? "0.000", 3);
  const directlyInvoiced = decimalToScaledBigInt(line.qte_facturee_directe ?? "0.000", 3);
  const consumed = ordered + directlyInvoiced;
  const remaining = qty > consumed ? qty - consumed : 0n;

  return {
    id: line.id,
    ordre: line.ordre,
    article_id: line.article_id,
    code_article_snapshot: line.code_article_snapshot,
    designation_snapshot_fr: line.designation_snapshot_fr,
    designation_snapshot_ar: line.designation_snapshot_ar,
    designation_complementaire: line.designation_complementaire,
    unite_code_snapshot: line.unite_code_snapshot,
    quantite: line.quantite,
    qte_commandee: scaledBigIntToDecimalString(ordered),
    qte_facturee_directe: scaledBigIntToDecimalString(directlyInvoiced),
    qte_reliquat: scaledBigIntToDecimalString(remaining),
    prix_unitaire_ht: line.prix_unitaire_ht,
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

function toDto(record: QuoteRecord, versions?: QuoteVersionDto[]): QuoteDto {
  const dateDevisIso = formatDateIso(record.date_devis);
  const dateExpirationIso = formatDateIso(record.date_expiration);
  const todayIso = formatDateIso(new Date());
  const isExpired = record.statut === "EXPIRE" || dateExpirationIso < todayIso;
  const vatBreakdown: VatBreakdownItemDto[] = Array.isArray(record.vat_breakdown_json)
    ? (record.vat_breakdown_json as VatBreakdownItemDto[])
    : [];

  const vatSuspensionStatus: VatSuspensionStatus = record.client
    ? evaluateVatSuspensionStatus(record.client, dateDevisIso)
    : "NONE";

  return {
    id: record.id,
    tenant_id: record.tenant_id,
    numero_devis: record.numero_devis,
    version_num: record.version_num,
    parent_devis_id: record.parent_devis_id,
    client_id: record.client_id,
    date_devis: dateDevisIso,
    duree_validite_jours: record.duree_validite_jours,
    date_expiration: dateExpirationIso,
    date_livraison_prevue: formatDateIso(record.date_livraison_prevue),
    modalite_paiement_id: record.modalite_paiement_id,
    commercial_user_id: record.commercial_user_id,
    convertir_fiche_tarif: record.convertir_fiche_tarif,
    fiche_tarif_generee_id: record.fiche_tarif_generee_id,
    statut: record.statut,
    alerte_encours: record.alerte_encours,
    depassement_encours_tnd: record.depassement_encours_tnd,
    motif_rejet_id: record.motif_rejet_id,
    commentaire_rejet: record.commentaire_rejet,
    validated_by: record.validated_by,
    validated_at: record.validated_at ? record.validated_at.toISOString() : null,
    expiration_debloquee: record.expiration_debloquee,
    debloque_expiration_par: record.debloque_expiration_par,
    debloque_expiration_at: record.debloque_expiration_at
      ? record.debloque_expiration_at.toISOString()
      : null,
    motif_deblocage_expiration: record.motif_deblocage_expiration,
    is_expired: isExpired,
    notes: record.notes,
    total_brut_ht: record.total_brut_ht,
    total_remise: record.total_remise,
    total_net_ht: record.total_net_ht,
    total_fodec: record.total_fodec,
    total_base_tva: record.total_base_tva,
    total_tva: record.total_tva,
    total_tva_suspendue: record.total_tva_suspendue,
    total_ttc: record.total_ttc,
    vat_breakdown: vatBreakdown,
    vat_suspension_status: vatSuspensionStatus,
    client_snapshot: (record.client_snapshot_json as QuoteClientSnapshotDto | null) ?? null,
    ...(record.client
      ? {
          client: {
            id: record.client.id,
            code_client: record.client.code_client,
            raison_sociale: record.client.raison_sociale,
            matricule_fiscal: record.client.matricule_fiscal,
            adresse: record.client.adresse,
            telephone: record.client.telephone,
            niveau_risque: record.client.niveau_risque,
            encours_autorise_tnd: record.client.encours_autorise_tnd,
            encours_consomme_tnd: record.client.encours_consomme_tnd,
            exonere_tva: record.client.exonere_tva,
            fodec_exempt: record.client.fodec_exempt,
            stamp_duty_exempt: record.client.stamp_duty_exempt,
            vat_suspension_cert_number: record.client.vat_suspension_cert_number,
            vat_suspension_po_ref: record.client.vat_suspension_po_ref,
            vat_suspension_valid_from: record.client.vat_suspension_valid_from
              ? formatDateIso(record.client.vat_suspension_valid_from)
              : null,
            vat_suspension_valid_until: record.client.vat_suspension_valid_until
              ? formatDateIso(record.client.vat_suspension_valid_until)
              : null
          }
        }
      : {}),
    ...(record.modalite_paiement ? { modalite_paiement: record.modalite_paiement } : {}),
    ...(record.motif_rejet !== undefined ? { motif_rejet: record.motif_rejet } : {}),
    ...(record.fiche_tarif_generee !== undefined
      ? { fiche_tarif_generee: record.fiche_tarif_generee }
      : {}),
    lignes: record.lignes.map(toLineDto),
    commandes: (record.converted_orders ?? []).map((o) => ({
      id: o.id,
      numero_commande: o.numero_commande,
      reference_bc_client: o.reference_bc_client,
      date_commande: formatDateIso(o.date_commande),
      statut: o.statut,
      total_ttc: o.total_ttc
    })),
    ...(versions ? { versions } : {}),
    documentsLies: record.documentsLies ?? createEmptyLinkedDocuments(),
    created_at: record.created_at.toISOString(),
    updated_at: record.updated_at.toISOString(),
    version_lock: record.version_lock
  };
}

export class QuotesService {
  constructor(
    private readonly repository: QuotesRepository,
    private readonly salesPricingService: SalesPricingService,
    private readonly salesPricingRepository: SalesPricingRepository,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  private async expireOutdated(ctx: TenantContext): Promise<void> {
    const todayIso = formatDateIso(new Date());
    const expired = await this.repository.expireOutdatedQuotes(
      ctx.tenantId,
      parseIsoDateUtc(todayIso)
    );
    for (const item of expired) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "commercial.quote.expired",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: ctx.tenantId,
        user_id: ctx.userId,
        correlation_id: ctx.correlationId,
        payload: {
          quote_id: item.id,
          numero_devis: item.numero_devis,
          date_expiration: formatDateIso(item.date_expiration)
        }
      });
    }
  }

  private async computeLinesAndTotals(
    ctx: TenantContext,
    customer: QuoteCustomerSummaryRecord,
    dateDevisIso: string,
    lineInputs: readonly QuoteLineInput[]
  ): Promise<{
    lines: QuoteLineWriteData[];
    totalBrutHt: string;
    totalRemise: string;
    totalNetHt: string;
    totalFodec: string;
    totalBaseTva: string;
    totalTva: string;
    totalTvaSuspendue: string;
    totalTtc: string;
    totalTtcMillimes: number;
    vatBreakdown: VatBreakdownItemDto[];
  }> {
    const fiscalParams = await this.repository.getTenantFiscalParams(ctx.tenantId);

    interface PreparedLineMeta {
      ordre: number;
      lineId: string;
      articleId: string;
      codeArticle: string;
      designationFr: string;
      designationAr: string | null;
      designationComplementaire: string | null;
      uniteCode: string;
      quantite: string;
      prixUnitaireHt: string;
      tarifSource: TariffSource;
      tarifSourceId: string | null;
      discountType: LineDiscountType;
      tauxRemisePct: string;
      remiseFixeTnd: string;
      remiseDepassePlafond: boolean;
      soumisFodec: boolean;
      tvaId: string;
      tvaCode: string;
      tauxTvaTheorique: string;
    }

    const preparedMeta: PreparedLineMeta[] = [];
    const fiscalLineInputs: FiscalLineInput[] = [];

    const pricingCustomer = {
      id: customer.id,
      tenant_id: ctx.tenantId,
      code_client: customer.code_client,
      raison_sociale: customer.raison_sociale,
      categorie_client_id: customer.categorie_client_id,
      secteur_zone_id: customer.secteur_zone_id,
      statut: customer.statut,
      exonere_tva: customer.exonere_tva,
      fodec_exempt: customer.fodec_exempt,
      stamp_duty_exempt: customer.stamp_duty_exempt,
      vat_suspension_cert_number: customer.vat_suspension_cert_number,
      vat_suspension_po_ref: customer.vat_suspension_po_ref,
      vat_suspension_valid_from: customer.vat_suspension_valid_from,
      vat_suspension_valid_until: customer.vat_suspension_valid_until,
      categorie_client: customer.categorie_client,
      secteur_zone: customer.secteur_zone
    };

    for (let idx = 0; idx < lineInputs.length; idx += 1) {
      const input = lineInputs[idx]!;
      const qtyScaled = decimalToScaledBigInt(input.quantite, 3);
      if (qtyScaled <= 0n) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          `La quantité de la ligne ${String(idx + 1)} doit être strictement positive`
        );
      }

      const article = await this.salesPricingRepository.findArticleForPricing(
        ctx.tenantId,
        input.article_id
      );
      if (!article) {
        throw new AppError(404, "NOT_FOUND", `Article introuvable (ligne ${String(idx + 1)})`);
      }

      const resolved = await this.salesPricingService.resolveWithLoadedEntities(
        ctx.tenantId,
        pricingCustomer,
        article,
        dateDevisIso,
        qtyScaled,
        false
      );

      const effectivePrice = input.prix_unitaire_ht ?? resolved.prix_unitaire_ht;
      let tarifSource: TariffSource = resolved.tarif_source;
      let tarifSourceId: string | null = resolved.tarif_source_id;

      if (effectivePrice === null) {
        throw new AppError(
          400,
          "ERR-SALES-NO-ACTIVE-PRICE",
          `Aucun prix résolu pour l'article ${article.code} : veuillez saisir un PU HT`
        );
      }

      if (
        input.prix_unitaire_ht !== undefined &&
        resolved.prix_unitaire_ht !== null &&
        input.prix_unitaire_ht !== resolved.prix_unitaire_ht
      ) {
        tarifSource = "MANUEL";
        tarifSourceId = null;
      }

      let tvaId = resolved.tva_id;
      let tvaCode = resolved.tva_code;
      let tauxTva = resolved.taux_tva;
      if (input.tva_id && input.tva_id !== resolved.tva_id) {
        const customVat = await this.repository.findVatRateById(ctx.tenantId, input.tva_id);
        if (!customVat) {
          throw new AppError(404, "NOT_FOUND", `Taux TVA introuvable (ligne ${String(idx + 1)})`);
        }
        tvaId = customVat.id;
        tvaCode = customVat.code;
        tauxTva = customVat.taux;
      }

      const discountType: LineDiscountType = input.discount_type ?? "PERCENT";
      let discountInput: LineDiscountInput = { type: "NONE", value: 0 };
      let tauxRemisePctStr = "0.00";
      let remiseFixeTndStr = "0.000";
      let remiseDepassePlafond = false;

      if (discountType === "PERCENT") {
        const bps = pctNumberToBps(input.taux_remise_pct ?? 0);
        tauxRemisePctStr = bpsToPctString(bps);
        discountInput = { type: "PERCENT", value: bps };
        if (resolved.remise_max_pct !== null) {
          const maxBps = pctStringToBps(resolved.remise_max_pct);
          if (bps > maxBps) {
            remiseDepassePlafond = true;
          }
        }
      } else if (discountType === "FIXED") {
        remiseFixeTndStr = input.remise_fixe_tnd ?? "0.000";
        discountInput = { type: "FIXED", value: tndStringToMillimes(remiseFixeTndStr) };
      }

      const lineId = `L-${String(idx + 1)}`;
      preparedMeta.push({
        ordre: idx + 1,
        lineId,
        articleId: article.id,
        codeArticle: article.code,
        designationFr: article.designation_fr,
        designationAr: article.designation_ar,
        designationComplementaire: input.designation_complementaire ?? null,
        uniteCode: article.unite.code,
        quantite: input.quantite,
        prixUnitaireHt: effectivePrice,
        tarifSource,
        tarifSourceId,
        discountType,
        tauxRemisePct: tauxRemisePctStr,
        remiseFixeTnd: remiseFixeTndStr,
        remiseDepassePlafond,
        soumisFodec: article.soumis_fodec,
        tvaId,
        tvaCode,
        tauxTvaTheorique: tauxTva
      });

      fiscalLineInputs.push({
        line_id: lineId,
        quantity: input.quantite,
        unit_price_ht_millimes: tndStringToMillimes(effectivePrice),
        discount: discountInput,
        fodec_applicable: article.soumis_fodec,
        vat_code: tvaCode,
        vat_rate_bps: pctStringToBps(tauxTva)
      });
    }

    let fiscalResult;
    try {
      fiscalResult = calculateDocumentTotals({
        document_type: "QUOTE",
        document_date: dateDevisIso,
        tenant_config: {
          currency: "TND",
          fodec_rate_bps: fiscalParams.fodec_rate_bps,
          stamp_duty_millimes: fiscalParams.stamp_duty_millimes
        },
        customer: buildCustomerFiscalProfile(customer),
        lines: fiscalLineInputs
      });
    } catch (error) {
      if (error instanceof FiscalCalculationError) {
        throw new AppError(400, error.code, error.message);
      }
      throw error;
    }

    const lines: QuoteLineWriteData[] = preparedMeta.map((meta, idx) => {
      const calc = fiscalResult.lines[idx]!;
      return {
        ordre: meta.ordre,
        article_id: meta.articleId,
        code_article_snapshot: meta.codeArticle,
        designation_snapshot_fr: meta.designationFr,
        designation_snapshot_ar: meta.designationAr,
        designation_complementaire: meta.designationComplementaire,
        unite_code_snapshot: meta.uniteCode,
        quantite: meta.quantite,
        prix_unitaire_ht: meta.prixUnitaireHt,
        tarif_source: meta.tarifSource,
        tarif_source_id: meta.tarifSourceId,
        discount_type: meta.discountType,
        taux_remise_pct: meta.tauxRemisePct,
        remise_fixe_tnd: meta.remiseFixeTnd,
        remise_depasse_plafond: meta.remiseDepassePlafond,
        soumis_fodec: calc.fodec_applied,
        tva_id: meta.tvaId,
        tva_code_snapshot: meta.tvaCode,
        taux_tva_theorique: bpsToPctString(calc.theoretical_vat_rate_bps),
        taux_tva_effectif: bpsToPctString(calc.effective_vat_rate_bps),
        brut_ht: millimesToTndString(calc.gross_ht_millimes),
        montant_remise: millimesToTndString(calc.discount_millimes),
        net_ht: millimesToTndString(calc.net_ht_millimes),
        montant_fodec: millimesToTndString(calc.fodec_millimes),
        base_tva: millimesToTndString(calc.vat_base_millimes),
        montant_tva: millimesToTndString(calc.line_vat_millimes),
        montant_ttc: millimesToTndString(calc.line_ttc_millimes)
      };
    });

    const vatBreakdown: VatBreakdownItemDto[] = fiscalResult.vat_breakdown.map((item) => ({
      vat_code: item.vat_code,
      theoretical_vat_rate_bps: item.theoretical_vat_rate_bps,
      effective_vat_rate_bps: item.effective_vat_rate_bps,
      vat_base_tnd: millimesToTndString(item.vat_base_millimes),
      vat_tnd: millimesToTndString(item.vat_millimes),
      theoretical_vat_tnd: millimesToTndString(item.theoretical_vat_millimes)
    }));

    return {
      lines,
      totalBrutHt: millimesToTndString(fiscalResult.totals.total_gross_ht_millimes),
      totalRemise: millimesToTndString(fiscalResult.totals.total_discount_millimes),
      totalNetHt: millimesToTndString(fiscalResult.totals.total_net_ht_millimes),
      totalFodec: millimesToTndString(fiscalResult.totals.total_fodec_millimes),
      totalBaseTva: millimesToTndString(fiscalResult.totals.total_vat_base_millimes),
      totalTva: millimesToTndString(fiscalResult.totals.total_vat_millimes),
      totalTvaSuspendue: millimesToTndString(fiscalResult.totals.total_suspended_vat_millimes),
      totalTtc: millimesToTndString(fiscalResult.totals.total_ttc_millimes),
      totalTtcMillimes: fiscalResult.totals.total_ttc_millimes,
      vatBreakdown
    };
  }

  async list(ctx: TenantContext, query: ListQuotesQuery): Promise<PaginatedQuotesDto> {
    await this.expireOutdated(ctx);

    const search = query.q ?? query.search;
    const clientId = query.client_id ?? query.clientId;
    const dateFromRaw = query.date_from ?? query.dateFrom;
    const dateToRaw = query.date_to ?? query.dateTo;
    const convertiblesOnly = query.convertiblesOnly ?? query.convertibles_only;

    const { rows, total, kpis } = await this.repository.list(ctx.tenantId, {
      page: query.page,
      limit: query.limit,
      search,
      statut: query.statut,
      clientId,
      dateFrom: dateFromRaw ? parseIsoDateUtc(dateFromRaw) : undefined,
      dateTo: dateToRaw ? parseIsoDateUtc(dateToRaw) : undefined,
      convertiblesOnly
    });

    const totalPages = Math.max(1, Math.ceil(total / query.limit));

    return {
      data: rows.map((r) => toDto(r)),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        total_pages: totalPages
      },
      kpis
    };
  }

  async getById(ctx: TenantContext, id: string): Promise<QuoteDto> {
    await this.expireOutdated(ctx);

    const record = await this.repository.findById(ctx.tenantId, id);
    if (!record) {
      throw new AppError(404, "NOT_FOUND", "Devis introuvable");
    }

    const versionsRaw = await this.repository.findVersionsByNumber(
      ctx.tenantId,
      record.numero_devis
    );
    const versions: QuoteVersionDto[] = versionsRaw.map((v) => ({
      id: v.id,
      numero_devis: v.numero_devis,
      version_num: v.version_num,
      statut: v.statut,
      date_devis: formatDateIso(v.date_devis),
      total_ttc: v.total_ttc,
      created_at: v.created_at.toISOString()
    }));

    return toDto(record, versions);
  }

  async create(ctx: TenantContext, body: CreateQuoteBody): Promise<QuoteDto> {
    if (body.date_livraison_prevue < body.date_devis) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "La date de livraison prévue doit être supérieure ou égale à la date du devis"
      );
    }

    const customer = await this.repository.findCustomer(ctx.tenantId, body.client_id);
    if (!customer) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }

    const paymentTermOk = await this.repository.paymentTermExists(
      ctx.tenantId,
      body.modalite_paiement_id
    );
    if (!paymentTermOk) {
      throw new AppError(404, "NOT_FOUND", "Modalité de paiement introuvable");
    }

    const computed = await this.computeLinesAndTotals(ctx, customer, body.date_devis, body.lignes);
    const creditCheck = evaluateCreditExposure(customer, computed.totalTtcMillimes);
    const dateExpirationIso = addDaysIso(body.date_devis, body.duree_validite_jours);
    const exercice = Number.parseInt(body.date_devis.slice(0, 4), 10);

    const created = await this.repository.create({
      tenant_id: ctx.tenantId,
      version_num: 1,
      parent_devis_id: null,
      exercice,
      client_id: customer.id,
      date_devis: parseIsoDateUtc(body.date_devis),
      duree_validite_jours: body.duree_validite_jours,
      date_expiration: parseIsoDateUtc(dateExpirationIso),
      date_livraison_prevue: parseIsoDateUtc(body.date_livraison_prevue),
      modalite_paiement_id: body.modalite_paiement_id,
      commercial_user_id: body.commercial_user_id ?? ctx.userId,
      convertir_fiche_tarif: body.convertir_fiche_tarif,
      statut: "EN_COURS",
      alerte_encours: creditCheck.alerteEncours,
      depassement_encours_tnd: creditCheck.depassementEncoursTnd,
      notes: body.notes ?? null,
      total_brut_ht: computed.totalBrutHt,
      total_remise: computed.totalRemise,
      total_net_ht: computed.totalNetHt,
      total_fodec: computed.totalFodec,
      total_base_tva: computed.totalBaseTva,
      total_tva: computed.totalTva,
      total_tva_suspendue: computed.totalTvaSuspendue,
      total_ttc: computed.totalTtc,
      vat_breakdown_json: computed.vatBreakdown as unknown as Prisma.InputJsonValue,
      created_by: ctx.userId,
      updated_by: ctx.userId,
      lignes: computed.lines
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.quote.created",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        quote_id: created.id,
        numero_devis: created.numero_devis,
        version_num: created.version_num,
        customer_id: created.client_id,
        total_ttc: created.total_ttc,
        alerte_encours: created.alerte_encours
      }
    });

    return toDto(created);
  }

  async update(ctx: TenantContext, id: string, body: UpdateQuoteBody): Promise<QuoteDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Devis introuvable");
    }

    if (existing.statut !== "EN_COURS") {
      throw new AppError(
        409,
        "ERR-DEV-NOT-EDITABLE",
        "Un devis ne peut être modifié que lorsqu'il est au statut EN_COURS"
      );
    }

    if (body.version_lock !== undefined && body.version_lock !== existing.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Conflit de version optimiste sur le devis"
      );
    }

    const nextDateDevisIso = body.date_devis ?? formatDateIso(existing.date_devis);
    const nextDuree = body.duree_validite_jours ?? existing.duree_validite_jours;
    const nextDateLivraisonIso =
      body.date_livraison_prevue ?? formatDateIso(existing.date_livraison_prevue);
    const nextPaymentTermId = body.modalite_paiement_id ?? existing.modalite_paiement_id;
    const nextConvertir = body.convertir_fiche_tarif ?? existing.convertir_fiche_tarif;
    const nextNotes = body.notes !== undefined ? body.notes : existing.notes;

    if (nextDateLivraisonIso < nextDateDevisIso) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "La date de livraison prévue doit être supérieure ou égale à la date du devis"
      );
    }

    if (body.modalite_paiement_id && body.modalite_paiement_id !== existing.modalite_paiement_id) {
      const ok = await this.repository.paymentTermExists(ctx.tenantId, body.modalite_paiement_id);
      if (!ok) {
        throw new AppError(404, "NOT_FOUND", "Modalité de paiement introuvable");
      }
    }

    const customer = await this.repository.findCustomer(ctx.tenantId, existing.client_id);
    if (!customer) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }

    const lineInputs: QuoteLineInput[] =
      body.lignes ??
      existing.lignes.map((l) => ({
        article_id: l.article_id,
        designation_complementaire: l.designation_complementaire,
        quantite: l.quantite,
        prix_unitaire_ht: l.prix_unitaire_ht,
        discount_type: l.discount_type,
        taux_remise_pct: Number(l.taux_remise_pct),
        remise_fixe_tnd: l.remise_fixe_tnd,
        tva_id: l.tva_id
      }));

    const computed = await this.computeLinesAndTotals(ctx, customer, nextDateDevisIso, lineInputs);
    const creditCheck = evaluateCreditExposure(customer, computed.totalTtcMillimes);
    const nextExpirationIso = addDaysIso(nextDateDevisIso, nextDuree);

    const updated = await this.repository.update(ctx.tenantId, id, {
      date_devis: parseIsoDateUtc(nextDateDevisIso),
      duree_validite_jours: nextDuree,
      date_expiration: parseIsoDateUtc(nextExpirationIso),
      date_livraison_prevue: parseIsoDateUtc(nextDateLivraisonIso),
      modalite_paiement_id: nextPaymentTermId,
      convertir_fiche_tarif: nextConvertir,
      alerte_encours: creditCheck.alerteEncours,
      depassement_encours_tnd: creditCheck.depassementEncoursTnd,
      notes: nextNotes,
      total_brut_ht: computed.totalBrutHt,
      total_remise: computed.totalRemise,
      total_net_ht: computed.totalNetHt,
      total_fodec: computed.totalFodec,
      total_base_tva: computed.totalBaseTva,
      total_tva: computed.totalTva,
      total_tva_suspendue: computed.totalTvaSuspendue,
      total_ttc: computed.totalTtc,
      vat_breakdown_json: computed.vatBreakdown as unknown as Prisma.InputJsonValue,
      updated_by: ctx.userId,
      lignes: computed.lines
    });

    return toDto(updated);
  }

  async submit(ctx: TenantContext, id: string): Promise<QuoteDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Devis introuvable");
    }

    if (existing.statut !== "EN_COURS") {
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        "Seul un devis EN_COURS peut être soumis à validation"
      );
    }

    const customer = await this.repository.findCustomer(ctx.tenantId, existing.client_id);
    if (!customer) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }

    const creditCheck = evaluateCreditExposure(customer, tndStringToMillimes(existing.total_ttc));

    const submitted = await this.repository.submit(
      ctx.tenantId,
      id,
      creditCheck.alerteEncours,
      creditCheck.depassementEncoursTnd,
      ctx.userId
    );

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.quote.submitted",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        quote_id: submitted.id,
        numero_devis: submitted.numero_devis,
        version_num: submitted.version_num,
        customer_id: submitted.client_id,
        total_ttc: submitted.total_ttc
      }
    });

    return toDto(submitted);
  }

  async validate(ctx: TenantContext, id: string): Promise<QuoteDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Devis introuvable");
    }

    if (existing.statut !== "EN_VALIDATION") {
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        "Seul un devis EN_VALIDATION peut être validé"
      );
    }

    const customer = await this.repository.findCustomer(ctx.tenantId, existing.client_id);
    if (!customer) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }

    const snapshot = buildClientSnapshot(customer);
    const validatedAt = new Date();

    let createPriceListPayload:
      | {
          code: string;
          intitule: string;
          client_id: string;
          date_debut: Date;
          date_fin: Date;
          lignes: Array<{
            article_id: string;
            qte_min: string;
            qte_max: string;
            prix_unitaire_ht: string;
            taux_remise_pct: string;
          }>;
        }
      | undefined;

    if (existing.convertir_fiche_tarif && !existing.fiche_tarif_generee_id) {
      // Deduplicate by article_id so the generated price list never has overlapping tiers
      const uniqueByArticle = new Map<
        string,
        {
          article_id: string;
          qte_min: string;
          qte_max: string;
          prix_unitaire_ht: string;
          taux_remise_pct: string;
        }
      >();
      for (const line of existing.lignes) {
        if (!uniqueByArticle.has(line.article_id)) {
          uniqueByArticle.set(line.article_id, {
            article_id: line.article_id,
            qte_min: "1.000",
            qte_max: "999999.000",
            prix_unitaire_ht: line.prix_unitaire_ht,
            taux_remise_pct: line.discount_type === "PERCENT" ? line.taux_remise_pct : "0.00"
          });
        }
      }

      createPriceListPayload = {
        code: `FT-${existing.numero_devis}-V${String(existing.version_num)}`.slice(0, 30),
        intitule: `Tarif issu du devis ${existing.numero_devis} v${String(existing.version_num)} — ${customer.raison_sociale}`.slice(
          0,
          150
        ),
        client_id: existing.client_id,
        date_debut: existing.date_devis,
        date_fin: existing.date_expiration,
        lignes: [...uniqueByArticle.values()]
      };
    }

    const validated = await this.repository.validateAndMaybeCreatePriceList({
      tenantId: ctx.tenantId,
      quoteId: existing.id,
      validatedBy: ctx.userId,
      validatedAt,
      clientSnapshotJson: snapshot as unknown as Prisma.InputJsonValue,
      ...(createPriceListPayload ? { createPriceList: createPriceListPayload } : {})
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.quote.validated",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        quote_id: validated.id,
        numero_devis: validated.numero_devis,
        version_num: validated.version_num,
        customer_id: validated.client_id,
        total_ttc: validated.total_ttc,
        fiche_tarif_generee_id: validated.fiche_tarif_generee_id,
        validated_at: validatedAt.toISOString()
      }
    });

    return toDto(validated);
  }

  async reject(ctx: TenantContext, id: string, body: RejectQuoteBody): Promise<QuoteDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Devis introuvable");
    }

    if (existing.statut !== "EN_VALIDATION") {
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        "Seul un devis EN_VALIDATION peut être rejeté"
      );
    }

    const reason = await this.repository.findRejectionReason(ctx.tenantId, body.motif_rejet_id);
    if (!reason) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Motif de rejet invalide ou non rattaché à la catégorie MOTIF_REJET"
      );
    }

    const rejected = await this.repository.reject(
      ctx.tenantId,
      id,
      reason.id,
      body.commentaire ?? null,
      ctx.userId
    );

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.quote.rejected",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        quote_id: rejected.id,
        numero_devis: rejected.numero_devis,
        version_num: rejected.version_num,
        customer_id: rejected.client_id,
        motif_rejet_id: rejected.motif_rejet_id,
        commentaire: rejected.commentaire_rejet
      }
    });

    return toDto(rejected);
  }

  async revise(ctx: TenantContext, id: string): Promise<QuoteDto> {
    const source = await this.repository.findById(ctx.tenantId, id);
    if (!source) {
      throw new AppError(404, "NOT_FOUND", "Devis introuvable");
    }

    if (source.statut !== "VALIDE" && source.statut !== "REJETE" && source.statut !== "EXPIRE") {
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        "Seul un devis VALIDE, REJETE ou EXPIRE peut faire l'objet d'une révision vN+1"
      );
    }

    const maxVersion = await this.repository.getMaxVersionNumber(
      ctx.tenantId,
      source.numero_devis
    );
    const nextVersion = maxVersion + 1;
    const exercice = source.date_devis.getUTCFullYear();

    const revised = await this.repository.create({
      tenant_id: ctx.tenantId,
      numero_devis: source.numero_devis,
      version_num: nextVersion,
      parent_devis_id: source.id,
      exercice,
      client_id: source.client_id,
      date_devis: source.date_devis,
      duree_validite_jours: source.duree_validite_jours,
      date_expiration: source.date_expiration,
      date_livraison_prevue: source.date_livraison_prevue,
      modalite_paiement_id: source.modalite_paiement_id,
      commercial_user_id: source.commercial_user_id,
      convertir_fiche_tarif: source.convertir_fiche_tarif,
      statut: "EN_COURS",
      alerte_encours: source.alerte_encours,
      depassement_encours_tnd: source.depassement_encours_tnd,
      notes: source.notes,
      total_brut_ht: source.total_brut_ht,
      total_remise: source.total_remise,
      total_net_ht: source.total_net_ht,
      total_fodec: source.total_fodec,
      total_base_tva: source.total_base_tva,
      total_tva: source.total_tva,
      total_tva_suspendue: source.total_tva_suspendue,
      total_ttc: source.total_ttc,
      vat_breakdown_json: source.vat_breakdown_json as Prisma.InputJsonValue,
      created_by: ctx.userId,
      updated_by: ctx.userId,
      lignes: source.lignes.map((l) => ({
        ordre: l.ordre,
        article_id: l.article_id,
        code_article_snapshot: l.code_article_snapshot,
        designation_snapshot_fr: l.designation_snapshot_fr,
        designation_snapshot_ar: l.designation_snapshot_ar,
        designation_complementaire: l.designation_complementaire,
        unite_code_snapshot: l.unite_code_snapshot,
        quantite: l.quantite,
        prix_unitaire_ht: l.prix_unitaire_ht,
        tarif_source: l.tarif_source,
        tarif_source_id: l.tarif_source_id,
        discount_type: l.discount_type,
        taux_remise_pct: l.taux_remise_pct,
        remise_fixe_tnd: l.remise_fixe_tnd,
        remise_depasse_plafond: l.remise_depasse_plafond,
        soumis_fodec: l.soumis_fodec,
        tva_id: l.tva_id,
        tva_code_snapshot: l.tva_code_snapshot,
        taux_tva_theorique: l.taux_tva_theorique,
        taux_tva_effectif: l.taux_tva_effectif,
        brut_ht: l.brut_ht,
        montant_remise: l.montant_remise,
        net_ht: l.net_ht,
        montant_fodec: l.montant_fodec,
        base_tva: l.base_tva,
        montant_tva: l.montant_tva,
        montant_ttc: l.montant_ttc
      }))
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.quote.created",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        quote_id: revised.id,
        numero_devis: revised.numero_devis,
        version_num: revised.version_num,
        customer_id: revised.client_id,
        total_ttc: revised.total_ttc,
        alerte_encours: revised.alerte_encours
      }
    });

    return toDto(revised);
  }

  async unlockExpired(
    ctx: TenantContext,
    id: string,
    body: UnlockExpiredQuoteBody
  ): Promise<QuoteDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Devis introuvable");
    }

    if (
      existing.statut !== "VALIDE" &&
      existing.statut !== "CONVERTI_PARTIELLEMENT" &&
      existing.statut !== "EXPIRE"
    ) {
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        "Seul un devis VALIDE, CONVERTI_PARTIELLEMENT ou EXPIRE peut être débloqué après expiration"
      );
    }

    const todayIso = formatDateIso(new Date());
    const dateExpirationIso = formatDateIso(existing.date_expiration);
    const isExpired = existing.statut === "EXPIRE" || dateExpirationIso < todayIso;
    if (!isExpired) {
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        "Ce devis n'est pas expiré et ne nécessite pas de déblocage"
      );
    }

    if (existing.expiration_debloquee) {
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        "L'expiration de ce devis a déjà été débloquée"
      );
    }

    const motif = (body.motif ?? body.motif_deblocage_expiration ?? "").trim();
    const unlockedAt = new Date();
    const updated = await this.repository.unlockExpired({
      tenantId: ctx.tenantId,
      quoteId: existing.id,
      userId: ctx.userId,
      unlockedAt,
      motif
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.quote.expiration_unlocked",
      event_version: 1,
      timestamp: unlockedAt.toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        quote_id: updated.id,
        numero_devis: updated.numero_devis,
        date_expiration: dateExpirationIso,
        motif_deblocage_expiration: motif,
        unlocked_at: unlockedAt.toISOString()
      }
    });

    return toDto(updated);
  }

  async generatePdf(
    ctx: TenantContext,
    id: string
  ): Promise<{ buffer: Buffer; filename: string }> {
    const quote = await this.getById(ctx, id);
    const buffer = await generateQuotePdfBuffer(quote);
    const filename = `${quote.numero_devis}-v${String(quote.version_num)}.pdf`;
    return { buffer, filename };
  }
}
