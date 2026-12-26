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
  TariffSource
} from "../../generated/prisma/index.js";
import {
  createEmptyLinkedDocuments,
  type LinkedDocumentsGroup
} from "../../lib/document-links.js";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import { generateOrderPdfBuffer } from "../../lib/order-pdf.js";
import type { TenantContext } from "../../middlewares/tenantContext.js";
import type { InventoryService } from "../inventory/inventory.service.js";
import type {
  QuoteClientSnapshotDto,
  VatBreakdownItemDto
} from "../quotes/quotes.service.js";
import type { QuoteCustomerSummaryRecord } from "../quotes/quotes.repository.js";
import type { QuoteLineInput } from "../quotes/quotes.schema.js";
import type { SalesPricingRepository } from "../sales-pricing/sales-pricing.repository.js";
import {
  decimalToScaledBigInt,
  evaluateVatSuspensionStatus,
  type SalesPricingService,
  type VatSuspensionStatus
} from "../sales-pricing/sales-pricing.service.js";
import type {
  DuplicateOrderAlertRecord,
  OrderKpisRecord,
  OrderLineRecord,
  OrderLineWriteData,
  OrderRecord,
  OrdersRepository
} from "./orders.repository.js";
import type {
  CloseOrCancelOrderBody,
  ConvertQuoteToOrderBody,
  CreateOrderBody,
  ListOrdersQuery,
  UnblockOrderBody,
  UpdateOrderBody,
  ValidateCancelOrderBody
} from "./orders.schema.js";

export interface OrderLineDto {
  id: string;
  devis_ligne_id: string | null;
  ordre: number;
  article_id: string;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  designation_complementaire: string | null;
  unite_code_snapshot: string;
  qte_commandee: string;
  qte_livree: string;
  qte_facturee: string;
  qte_soldee: string;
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

export interface OrderDto {
  id: string;
  tenant_id: string;
  numero_commande: string;
  reference_bc_client: string | null;
  devis_id: string | null;
  client_id: string;
  depot_id: string | null;
  depot?: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  } | null;
  secteur_zone_id: string;
  date_commande: string;
  date_livraison_prevue: string;
  modalite_paiement_id: string;
  responsable_suivi_id: string;
  formule_penalite_id: string | null;
  statut: OrderStatus;
  statut_avant_annulation: OrderStatus | null;
  est_bloquee_encours: boolean;
  depassement_encours_tnd: string | null;
  debloquee_par_user_id: string | null;
  debloquee_at: string | null;
  motif_deblocage: string | null;
  motif_solde_annul_id: string | null;
  demandeur_annulation_id: string | null;
  valideur_annulation_id: string | null;
  commentaire_cycle: string | null;
  commandes_doublons: DuplicateOrderAlertRecord[];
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
  client_snapshot: QuoteClientSnapshotDto;
  devis?: {
    id: string;
    numero_devis: string;
    version_num: number;
  } | null;
  client?: {
    id: string;
    code_client: string;
    raison_sociale: string;
    matricule_fiscal: string;
    adresse: string;
    telephone: string;
    niveau_risque: string;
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
  modalite_paiement?: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  };
  formule_penalite?: {
    id: string;
    code: string;
    intitule: string;
  } | null;
  motif_solde_annul?: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  } | null;
  lignes: OrderLineDto[];
  billing_summary?: {
    delivered_pct: number;
    uninvoiced_delivery_notes: Array<{
      id: string;
      numero_bl: string;
      date_livraison: string;
    }>;
    has_uninvoiced_delivered_lines: boolean;
    has_direct_remaining_lines: boolean;
  };
  documentsLies: LinkedDocumentsGroup;
  created_at: string;
  updated_at: string;
  version_lock: number;
}

export interface PaginatedOrdersDto {
  data: OrderDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
  kpis: OrderKpisRecord;
}

function formatDateIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseIsoDateUtc(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function millimesToTndString(millimes: number): string {
  const neg = millimes < 0;
  const abs = Math.abs(millimes);
  const intPart = Math.floor(abs / 1000);
  const fracPart = String(abs % 1000).padStart(3, "0");
  return `${neg ? "-" : ""}${String(intPart)}.${fracPart}`;
}

function bigIntMillimesToString(m: bigint): string {
  const safe = m < 0n ? 0n : m;
  return `${(safe / 1000n).toString()}.${(safe % 1000n).toString().padStart(3, "0")}`;
}

function bpsToPctString(bps: number): string {
  return `${String(Math.floor(bps / 100))}.${String(bps % 100).padStart(2, "0")}`;
}

function tndStringToMillimes(raw: string): number {
  return Number(decimalToScaledBigInt(raw, 3));
}

function pctStringToBps(raw: string): number {
  return Number(decimalToScaledBigInt(raw, 2));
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

function computeRemainingTtcMillimes(order: OrderRecord): bigint {
  // Exact proportional remaining TTC based on uninvoiced/unclosed quantities
  let totalRemaining = 0n;
  for (const line of order.lignes) {
    const qCmd = decimalToScaledBigInt(line.qte_commandee, 3);
    const qFac = decimalToScaledBigInt(line.qte_facturee, 3);
    const qSoldee = decimalToScaledBigInt(line.qte_soldee, 3);
    const qRem = qCmd > qFac + qSoldee ? qCmd - qFac - qSoldee : 0n;
    if (qCmd > 0n && qRem > 0n) {
      const lineTtc = decimalToScaledBigInt(line.montant_ttc, 3);
      if (qRem === qCmd) {
        totalRemaining += lineTtc;
      } else {
        totalRemaining += (lineTtc * qRem * 2n + qCmd) / (2n * qCmd);
      }
    }
  }
  const orderTtc = decimalToScaledBigInt(order.total_ttc, 3);
  return totalRemaining > orderTtc ? orderTtc : totalRemaining;
}

function normalizeOptionalRef(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function quantityInputToDecimalString(val: number | string): string {
  if (typeof val === "string") {
    const scaled = decimalToScaledBigInt(val.trim(), 3);
    return bigIntMillimesToString(scaled);
  }
  const scaled = BigInt(Math.round(val * 1000));
  return bigIntMillimesToString(scaled);
}

function toLineDto(line: OrderLineRecord): OrderLineDto {
  const qCmd = decimalToScaledBigInt(line.qte_commandee, 3);
  const qLiv = decimalToScaledBigInt(line.qte_livree, 3);
  const qSoldee = decimalToScaledBigInt(line.qte_soldee, 3);
  const qRel = qCmd > qLiv + qSoldee ? qCmd - qLiv - qSoldee : 0n;

  return {
    id: line.id,
    devis_ligne_id: line.devis_ligne_id,
    ordre: line.ordre,
    article_id: line.article_id,
    code_article_snapshot: line.code_article_snapshot,
    designation_snapshot_fr: line.designation_snapshot_fr,
    designation_snapshot_ar: line.designation_snapshot_ar,
    designation_complementaire: line.designation_complementaire,
    unite_code_snapshot: line.unite_code_snapshot,
    qte_commandee: line.qte_commandee,
    qte_livree: line.qte_livree,
    qte_facturee: line.qte_facturee,
    qte_soldee: line.qte_soldee,
    qte_reliquat: bigIntMillimesToString(qRel),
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

function toDto(record: OrderRecord): OrderDto {
  const dateCmdIso = formatDateIso(record.date_commande);
  const vatBreakdown: VatBreakdownItemDto[] = Array.isArray(record.vat_breakdown_json)
    ? (record.vat_breakdown_json as VatBreakdownItemDto[])
    : [];

  const vatSuspensionStatus: VatSuspensionStatus = record.client
    ? evaluateVatSuspensionStatus(record.client, dateCmdIso)
    : "NONE";

  return {
    id: record.id,
    tenant_id: record.tenant_id,
    numero_commande: record.numero_commande,
    reference_bc_client: record.reference_bc_client,
    devis_id: record.devis_id,
    client_id: record.client_id,
    depot_id: record.depot_id ?? null,
    ...(record.depot !== undefined ? { depot: record.depot } : {}),
    secteur_zone_id: record.secteur_zone_id,
    date_commande: dateCmdIso,
    date_livraison_prevue: formatDateIso(record.date_livraison_prevue),
    modalite_paiement_id: record.modalite_paiement_id,
    responsable_suivi_id: record.responsable_suivi_id,
    formule_penalite_id: record.formule_penalite_id,
    statut: record.statut,
    statut_avant_annulation: record.statut_avant_annulation,
    est_bloquee_encours: record.est_bloquee_encours,
    depassement_encours_tnd: record.depassement_encours_tnd,
    debloquee_par_user_id: record.debloquee_par_user_id,
    debloquee_at: record.debloquee_at ? record.debloquee_at.toISOString() : null,
    motif_deblocage: record.motif_deblocage,
    motif_solde_annul_id: record.motif_solde_annul_id,
    demandeur_annulation_id: record.demandeur_annulation_id,
    valideur_annulation_id: record.valideur_annulation_id,
    commentaire_cycle: record.commentaire_cycle,
    commandes_doublons: record.commandes_doublons_ids,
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
    client_snapshot: record.client_snapshot_json as QuoteClientSnapshotDto,
    ...(record.devis !== undefined ? { devis: record.devis } : {}),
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
            statut: record.client.statut,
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
    ...(record.formule_penalite !== undefined ? { formule_penalite: record.formule_penalite } : {}),
    ...(record.motif_solde_annul !== undefined
      ? { motif_solde_annul: record.motif_solde_annul }
      : {}),
    lignes: record.lignes.map(toLineDto),
    ...(record.billing_summary
      ? {
          billing_summary: {
            delivered_pct: record.billing_summary.delivered_pct,
            uninvoiced_delivery_notes: record.billing_summary.uninvoiced_delivery_notes.map(
              (bl) => ({
                id: bl.id,
                numero_bl: bl.numero_bl,
                date_livraison: formatDateIso(bl.date_livraison)
              })
            ),
            has_uninvoiced_delivered_lines:
              record.billing_summary.has_uninvoiced_delivered_lines,
            has_direct_remaining_lines: record.billing_summary.has_direct_remaining_lines
          }
        }
      : {}),
    documentsLies: record.documentsLies ?? createEmptyLinkedDocuments(),
    created_at: record.created_at.toISOString(),
    updated_at: record.updated_at.toISOString(),
    version_lock: record.version_lock
  };
}

export class OrdersService {
  constructor(
    private readonly repository: OrdersRepository,
    private readonly salesPricingService: SalesPricingService,
    private readonly salesPricingRepository: SalesPricingRepository,
    private readonly eventPublisher: CommercialEventPublisher,
    private readonly inventoryService?: InventoryService
  ) {}

  private async reserveOrderLinesInTx(
    tx: Prisma.TransactionClient,
    tenantId: string,
    depotId: string | null | undefined,
    lines: ReadonlyArray<{ article_id: string; qte_commandee: string }>
  ): Promise<void> {
    if (!this.inventoryService || lines.length === 0) return;
    const enabled = await this.inventoryService.isOrderReservationEnabled(tenantId, tx);
    if (!enabled) return;

    const stockedIds = await this.inventoryService.findStockedArticleIds(
      tenantId,
      lines.map((l) => l.article_id),
      tx
    );
    if (stockedIds.size === 0) return;

    const resolvedDepotId = await this.inventoryService.resolveActiveWarehouseId(
      tenantId,
      depotId,
      null,
      tx
    );
    if (!resolvedDepotId) return;

    for (const line of lines) {
      if (!stockedIds.has(line.article_id)) continue;
      if (decimalToScaledBigInt(line.qte_commandee, 3) <= 0n) continue;
      await this.inventoryService.reserveStock(tx, {
        tenantId,
        depotId: resolvedDepotId,
        articleId: line.article_id,
        quantite: line.qte_commandee
      });
    }
  }

  private async releaseOrderLinesRemainingInTx(
    tx: Prisma.TransactionClient,
    tenantId: string,
    depotId: string | null | undefined,
    lines: ReadonlyArray<{
      article_id: string;
      qte_commandee: string;
      qte_livree: string;
      qte_facturee: string;
      qte_soldee: string;
    }>
  ): Promise<void> {
    if (!this.inventoryService || lines.length === 0) return;
    const enabled = await this.inventoryService.isOrderReservationEnabled(tenantId, tx);
    if (!enabled) return;

    const stockedIds = await this.inventoryService.findStockedArticleIds(
      tenantId,
      lines.map((l) => l.article_id),
      tx
    );
    if (stockedIds.size === 0) return;

    const resolvedDepotId = await this.inventoryService.resolveActiveWarehouseId(
      tenantId,
      depotId,
      null,
      tx
    );
    if (!resolvedDepotId) return;

    for (const line of lines) {
      if (!stockedIds.has(line.article_id)) continue;
      const qCmd = decimalToScaledBigInt(line.qte_commandee, 3);
      const qLiv = decimalToScaledBigInt(line.qte_livree, 3);
      const qFac = decimalToScaledBigInt(line.qte_facturee, 3);
      const qSol = decimalToScaledBigInt(line.qte_soldee, 3);
      const consumed = qLiv > qFac ? qLiv : qFac;
      const remaining = qCmd > consumed + qSol ? qCmd - consumed - qSol : 0n;
      if (remaining <= 0n) continue;
      await this.inventoryService.releaseReservation(tx, {
        tenantId,
        depotId: resolvedDepotId,
        articleId: line.article_id,
        quantite: bigIntMillimesToString(remaining)
      });
    }
  }

  private assertCustomerAllowedForOrder(customer: QuoteCustomerSummaryRecord): void {
    if (
      customer.statut === "BLOQUE_RECOUVREMENT" ||
      customer.statut === "CONTENTIEUX" ||
      customer.statut === "INACTIF"
    ) {
      throw new AppError(
        403,
        "ERR-CMD-001",
        `Création de commande refusée : le client ${customer.code_client} est au statut ${customer.statut}`
      );
    }
  }

  private async computeLinesAndTotals(
    ctx: TenantContext,
    customer: QuoteCustomerSummaryRecord,
    dateCommandeIso: string,
    lineInputs: readonly (QuoteLineInput & { devis_ligne_id?: string | null })[]
  ): Promise<{
    lines: OrderLineWriteData[];
    totalBrutHt: string;
    totalRemise: string;
    totalNetHt: string;
    totalFodec: string;
    totalBaseTva: string;
    totalTva: string;
    totalTvaSuspendue: string;
    totalTtc: string;
    totalTtcMillimes: bigint;
    vatBreakdown: VatBreakdownItemDto[];
  }> {
    const fiscalParams = await this.repository.getTenantFiscalParams(ctx.tenantId);

    interface PreparedMeta {
      ordre: number;
      devisLigneId: string | null;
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
    }

    const preparedMeta: PreparedMeta[] = [];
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
        dateCommandeIso,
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
        const bps = Math.round((input.taux_remise_pct ?? 0) * 100);
        tauxRemisePctStr = bpsToPctString(bps);
        discountInput = { type: "PERCENT", value: bps };
        if (resolved.remise_max_pct !== null && bps > pctStringToBps(resolved.remise_max_pct)) {
          remiseDepassePlafond = true;
        }
      } else if (discountType === "FIXED") {
        remiseFixeTndStr = input.remise_fixe_tnd ?? "0.000";
        discountInput = { type: "FIXED", value: tndStringToMillimes(remiseFixeTndStr) };
      }

      const lineId = `L-${String(idx + 1)}`;
      preparedMeta.push({
        ordre: idx + 1,
        devisLigneId: input.devis_ligne_id ?? null,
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
        tvaCode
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
      // Orders follow QUOTE fiscal profile (no stamp duty, accounting_sign = 1)
      fiscalResult = calculateDocumentTotals({
        document_type: "QUOTE",
        document_date: dateCommandeIso,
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

    const lines: OrderLineWriteData[] = preparedMeta.map((meta, idx) => {
      const calc = fiscalResult.lines[idx]!;
      return {
        ordre: meta.ordre,
        devis_ligne_id: meta.devisLigneId,
        article_id: meta.articleId,
        code_article_snapshot: meta.codeArticle,
        designation_snapshot_fr: meta.designationFr,
        designation_snapshot_ar: meta.designationAr,
        designation_complementaire: meta.designationComplementaire,
        unite_code_snapshot: meta.uniteCode,
        qte_commandee: meta.quantite,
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
      totalTtcMillimes: BigInt(fiscalResult.totals.total_ttc_millimes),
      vatBreakdown
    };
  }

  async list(ctx: TenantContext, query: ListOrdersQuery): Promise<PaginatedOrdersDto> {
    const search = query.q ?? query.search;
    const clientId = query.client_id ?? query.clientId;
    const dateFromRaw = query.date_from ?? query.dateFrom;
    const dateToRaw = query.date_to ?? query.dateTo;

    const { rows, total, kpis } = await this.repository.list(ctx.tenantId, {
      page: query.page,
      limit: query.limit,
      search,
      statut: query.statut,
      clientId,
      origine: query.origine,
      dateFrom: dateFromRaw ? parseIsoDateUtc(dateFromRaw) : undefined,
      dateTo: dateToRaw ? parseIsoDateUtc(dateToRaw) : undefined
    });

    return {
      data: rows.map(toDto),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.limit))
      },
      kpis
    };
  }

  async getById(ctx: TenantContext, id: string): Promise<OrderDto> {
    const record = await this.repository.findById(ctx.tenantId, id);
    if (!record) {
      throw new AppError(404, "NOT_FOUND", "Commande introuvable");
    }
    return toDto(record);
  }

  async create(ctx: TenantContext, body: CreateOrderBody): Promise<OrderDto> {
    if (body.date_livraison_prevue < body.date_commande) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "La date de livraison prévue doit être supérieure ou égale à la date de commande"
      );
    }

    const customer = await this.repository.findCustomer(ctx.tenantId, body.client_id);
    if (!customer) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }
    this.assertCustomerAllowedForOrder(customer);

    const paymentTermOk = await this.repository.paymentTermExists(
      ctx.tenantId,
      body.modalite_paiement_id
    );
    if (!paymentTermOk) {
      throw new AppError(404, "NOT_FOUND", "Modalité de paiement introuvable");
    }

    if (body.formule_penalite_id) {
      const formulaOk = await this.repository.penaltyFormulaExists(
        ctx.tenantId,
        body.formule_penalite_id
      );
      if (!formulaOk) {
        throw new AppError(404, "NOT_FOUND", "Formule de pénalité introuvable ou inactive");
      }
    }

    const computed = await this.computeLinesAndTotals(ctx, customer, body.date_commande, body.lignes);
    const articleIds = [...new Set(computed.lines.map((l) => l.article_id))];
    const duplicates = await this.repository.findDuplicateOpenOrderLines(
      ctx.tenantId,
      customer.id,
      articleIds
    );

    const exercice = Number.parseInt(body.date_commande.slice(0, 4), 10);
    const requestedDepotId = body.depot_id !== undefined ? body.depot_id : body.depotId;
    const resolvedDepotId = this.inventoryService
      ? await this.inventoryService.resolveActiveWarehouseId(ctx.tenantId, requestedDepotId ?? null)
      : (requestedDepotId ?? null);

    const { order, encoursAutoriseTnd, encoursConsommeTnd } =
      await this.repository.createWithCreditControl({
        tenant_id: ctx.tenantId,
        exercice,
        devis_id: null,
        reference_bc_client: normalizeOptionalRef(
          body.reference_bc_client !== undefined ? body.reference_bc_client : body.referenceBcClient
        ),
        client_id: customer.id,
        depot_id: resolvedDepotId,
        secteur_zone_id: customer.secteur_zone_id,
        date_commande: parseIsoDateUtc(body.date_commande),
        date_livraison_prevue: parseIsoDateUtc(body.date_livraison_prevue),
        modalite_paiement_id: body.modalite_paiement_id,
        responsable_suivi_id: body.responsable_suivi_id ?? ctx.userId,
        formule_penalite_id: body.formule_penalite_id ?? null,
        commandes_doublons_ids: duplicates,
        notes: body.notes ?? null,
        total_brut_ht: computed.totalBrutHt,
        total_remise: computed.totalRemise,
        total_net_ht: computed.totalNetHt,
        total_fodec: computed.totalFodec,
        total_base_tva: computed.totalBaseTva,
        total_tva: computed.totalTva,
        total_tva_suspendue: computed.totalTvaSuspendue,
        total_ttc: computed.totalTtc,
        total_ttc_millimes: computed.totalTtcMillimes,
        vat_breakdown_json: computed.vatBreakdown as unknown as Prisma.InputJsonValue,
        client_snapshot_json: buildClientSnapshot(customer) as unknown as Prisma.InputJsonValue,
        created_by: ctx.userId,
        updated_by: ctx.userId,
        lignes: computed.lines,
        onInTx: async (tx, createdOrder) => {
          if (createdOrder.statut === "EN_COURS") {
            await this.reserveOrderLinesInTx(
              tx,
              ctx.tenantId,
              createdOrder.depot_id ?? resolvedDepotId,
              createdOrder.lignes
            );
          }
        }
      });

    await this.publishOrderCreationEvents(ctx, order, encoursAutoriseTnd, encoursConsommeTnd);
    return toDto(order);
  }

  async createFromQuote(
    ctx: TenantContext,
    quoteId: string,
    body?: ConvertQuoteToOrderBody
  ): Promise<OrderDto> {
    const quote = await this.repository.findQuoteForConversion(ctx.tenantId, quoteId);
    if (!quote) {
      throw new AppError(404, "NOT_FOUND", "Devis introuvable");
    }

    if (quote.statut === "CONVERTI") {
      throw new AppError(409, "ERR-DEV-ALREADY-CONVERTED", "Ce devis a déjà été converti en commande");
    }

    const dateCommandeIso = body?.date_commande ?? body?.dateCommande ?? formatDateIso(new Date());
    const dateExpirationIso = formatDateIso(quote.date_expiration);
    const isExpired = quote.statut === "EXPIRE" || dateExpirationIso < dateCommandeIso;

    if (isExpired && !quote.expiration_debloquee) {
      throw new AppError(
        400,
        "ERR-CMD-002",
        "Impossible de convertir un devis expiré en commande sans déblocage préalable"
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
        "Seul un devis VALIDE ou CONVERTI_PARTIELLEMENT peut être converti en commande"
      );
    }

    const customer = await this.repository.findCustomer(ctx.tenantId, quote.client_id);
    if (!customer) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }
    this.assertCustomerAllowedForOrder(customer);

    if (body?.formule_penalite_id) {
      const formulaOk = await this.repository.penaltyFormulaExists(
        ctx.tenantId,
        body.formule_penalite_id
      );
      if (!formulaOk) {
        throw new AppError(404, "NOT_FOUND", "Formule de pénalité introuvable ou inactive");
      }
    }

    const quoteDeliveryIso = formatDateIso(quote.date_livraison_prevue);
    const dateLivraisonIso =
      body?.date_livraison_prevue ??
      body?.dateLivraisonPrevue ??
      (quoteDeliveryIso >= dateCommandeIso ? quoteDeliveryIso : dateCommandeIso);

    if (dateLivraisonIso < dateCommandeIso) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "La date de livraison prévue doit être supérieure ou égale à la date de commande"
      );
    }

    const quoteLineMap = new Map(quote.lignes.map((l) => [l.id, l]));
    const requestedLines = body?.lines ?? body?.lignes;
    const lineInputs: Array<QuoteLineInput & { devis_ligne_id: string }> = [];

    if (!requestedLines) {
      // Default: convert 100% of remaining quantity on every quote line with reliquat > 0
      for (const ql of quote.lignes) {
        const totalQty = decimalToScaledBigInt(ql.quantite, 3);
        const orderedQty = decimalToScaledBigInt(ql.qte_commandee ?? "0.000", 3);
        const directInvoicedQty = decimalToScaledBigInt(ql.qte_facturee_directe ?? "0.000", 3);
        const consumedQty = orderedQty + directInvoicedQty;
        const remaining = totalQty > consumedQty ? totalQty - consumedQty : 0n;
        if (remaining > 0n) {
          lineInputs.push({
            devis_ligne_id: ql.id,
            article_id: ql.article_id,
            designation_complementaire: ql.designation_complementaire,
            quantite: bigIntMillimesToString(remaining),
            prix_unitaire_ht: ql.prix_unitaire_ht,
            discount_type: ql.discount_type,
            taux_remise_pct: Number(ql.taux_remise_pct),
            remise_fixe_tnd: ql.remise_fixe_tnd,
            tva_id: ql.tva_id
          });
        }
      }
      if (lineInputs.length === 0) {
        throw new AppError(
          409,
          "ERR-DEV-ALREADY-CONVERTED",
          "Aucun reliquat restant à convertir sur ce devis"
        );
      }
    } else {
      const seenLineIds = new Set<string>();
      for (const reqLine of requestedLines) {
        const devisLigneId = reqLine.devisLigneId ?? reqLine.devis_ligne_id!;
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

        const qtyStr = quantityInputToDecimalString(reqLine.quantite);
        const qtyScaled = decimalToScaledBigInt(qtyStr, 3);
        if (qtyScaled <= 0n) {
          throw new AppError(400, "VALIDATION_ERROR", "La quantité commandée doit être positive");
        }

        const totalQty = decimalToScaledBigInt(ql.quantite, 3);
        const orderedQty = decimalToScaledBigInt(ql.qte_commandee ?? "0.000", 3);
        const directInvoicedQty = decimalToScaledBigInt(ql.qte_facturee_directe ?? "0.000", 3);
        const consumedQty = orderedQty + directInvoicedQty;
        const remaining = totalQty > consumedQty ? totalQty - consumedQty : 0n;
        if (qtyScaled > remaining) {
          throw new AppError(
            400,
            "ERR-CMD-EXCEEDS-QUOTE",
            `La quantité demandée (${qtyStr}) dépasse le reliquat disponible (${bigIntMillimesToString(remaining)}) pour l'article ${ql.code_article_snapshot}`
          );
        }

        lineInputs.push({
          devis_ligne_id: ql.id,
          article_id: ql.article_id,
          designation_complementaire: ql.designation_complementaire,
          quantite: qtyStr,
          prix_unitaire_ht: ql.prix_unitaire_ht,
          discount_type: ql.discount_type,
          taux_remise_pct: Number(ql.taux_remise_pct),
          remise_fixe_tnd: ql.remise_fixe_tnd,
          tva_id: ql.tva_id
        });
      }
    }

    const computed = await this.computeLinesAndTotals(ctx, customer, dateCommandeIso, lineInputs);
    const articleIds = [...new Set(computed.lines.map((l) => l.article_id))];
    const duplicates = await this.repository.findDuplicateOpenOrderLines(
      ctx.tenantId,
      customer.id,
      articleIds
    );

    const exercice = Number.parseInt(dateCommandeIso.slice(0, 4), 10);
    const referenceBcClient = normalizeOptionalRef(
      body?.reference_bc_client !== undefined ? body.reference_bc_client : body?.referenceBcClient
    );
    const requestedDepotId = body?.depot_id !== undefined ? body.depot_id : body?.depotId;
    const resolvedDepotId = this.inventoryService
      ? await this.inventoryService.resolveActiveWarehouseId(ctx.tenantId, requestedDepotId ?? null)
      : (requestedDepotId ?? null);

    const { order, encoursAutoriseTnd, encoursConsommeTnd } =
      await this.repository.createWithCreditControl({
        tenant_id: ctx.tenantId,
        exercice,
        devis_id: quote.id,
        reference_bc_client: referenceBcClient,
        client_id: customer.id,
        depot_id: resolvedDepotId,
        secteur_zone_id: customer.secteur_zone_id,
        date_commande: parseIsoDateUtc(dateCommandeIso),
        date_livraison_prevue: parseIsoDateUtc(dateLivraisonIso),
        modalite_paiement_id: quote.modalite_paiement_id,
        responsable_suivi_id: body?.responsable_suivi_id ?? ctx.userId,
        formule_penalite_id: body?.formule_penalite_id ?? null,
        commandes_doublons_ids: duplicates,
        notes: quote.notes,
        total_brut_ht: computed.totalBrutHt,
        total_remise: computed.totalRemise,
        total_net_ht: computed.totalNetHt,
        total_fodec: computed.totalFodec,
        total_base_tva: computed.totalBaseTva,
        total_tva: computed.totalTva,
        total_tva_suspendue: computed.totalTvaSuspendue,
        total_ttc: computed.totalTtc,
        total_ttc_millimes: computed.totalTtcMillimes,
        vat_breakdown_json: computed.vatBreakdown as unknown as Prisma.InputJsonValue,
        client_snapshot_json: buildClientSnapshot(customer) as unknown as Prisma.InputJsonValue,
        created_by: ctx.userId,
        updated_by: ctx.userId,
        lignes: computed.lines,
        onInTx: async (tx, createdOrder) => {
          if (createdOrder.statut === "EN_COURS") {
            await this.reserveOrderLinesInTx(
              tx,
              ctx.tenantId,
              createdOrder.depot_id ?? resolvedDepotId,
              createdOrder.lignes
            );
          }
        }
      });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.quote.converted",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        quote_id: quote.id,
        numero_devis: quote.numero_devis,
        order_id: order.id,
        numero_commande: order.numero_commande,
        customer_id: order.client_id
      }
    });

    await this.publishOrderCreationEvents(ctx, order, encoursAutoriseTnd, encoursConsommeTnd);
    return toDto(order);
  }

  private async publishOrderCreationEvents(
    ctx: TenantContext,
    order: OrderRecord,
    encoursAutoriseTnd: string,
    encoursConsommeTnd: string
  ): Promise<void> {
    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.order.created",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        order_id: order.id,
        numero_commande: order.numero_commande,
        source_quote_id: order.devis_id,
        customer_id: order.client_id,
        total_ttc: order.total_ttc,
        statut: order.statut,
        has_duplicate_articles: order.commandes_doublons_ids.length > 0
      }
    });

    if (order.est_bloquee_encours && order.depassement_encours_tnd) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "commercial.order.credit_blocked",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: ctx.tenantId,
        user_id: ctx.userId,
        correlation_id: ctx.correlationId,
        payload: {
          order_id: order.id,
          numero_commande: order.numero_commande,
          customer_id: order.client_id,
          encours_autorise_tnd: encoursAutoriseTnd,
          encours_consomme_tnd: encoursConsommeTnd,
          depassement_tnd: order.depassement_encours_tnd
        }
      });
    }
  }

  async update(ctx: TenantContext, id: string, body: UpdateOrderBody): Promise<OrderDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Commande introuvable");
    }

    if (existing.statut !== "EN_COURS") {
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        "Une commande ne peut être modifiée que lorsqu'elle est au statut EN_COURS"
      );
    }

    if (body.version_lock !== undefined && body.version_lock !== existing.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Conflit de version optimiste sur la commande"
      );
    }

    const dateCmdIso = formatDateIso(existing.date_commande);
    const nextDeliveryIso =
      body.date_livraison_prevue ?? formatDateIso(existing.date_livraison_prevue);
    if (nextDeliveryIso < dateCmdIso) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "La date de livraison prévue doit être supérieure ou égale à la date de commande"
      );
    }

    const nextPaymentTermId = body.modalite_paiement_id ?? existing.modalite_paiement_id;
    if (body.modalite_paiement_id && body.modalite_paiement_id !== existing.modalite_paiement_id) {
      const ok = await this.repository.paymentTermExists(ctx.tenantId, body.modalite_paiement_id);
      if (!ok) {
        throw new AppError(404, "NOT_FOUND", "Modalité de paiement introuvable");
      }
    }

    const nextFormulaId =
      body.formule_penalite_id !== undefined
        ? body.formule_penalite_id
        : existing.formule_penalite_id;
    if (nextFormulaId && nextFormulaId !== existing.formule_penalite_id) {
      const ok = await this.repository.penaltyFormulaExists(ctx.tenantId, nextFormulaId);
      if (!ok) {
        throw new AppError(404, "NOT_FOUND", "Formule de pénalité introuvable ou inactive");
      }
    }

    const customer = await this.repository.findCustomer(ctx.tenantId, existing.client_id);
    if (!customer) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }

    const nextReferenceBcClient =
      body.reference_bc_client !== undefined
        ? normalizeOptionalRef(body.reference_bc_client)
        : body.referenceBcClient !== undefined
          ? normalizeOptionalRef(body.referenceBcClient)
          : existing.reference_bc_client;

    const lineInputs: Array<QuoteLineInput & { devis_ligne_id?: string | null }> =
      body.lignes ??
      existing.lignes.map((l) => ({
        devis_ligne_id: l.devis_ligne_id,
        article_id: l.article_id,
        designation_complementaire: l.designation_complementaire,
        quantite: l.qte_commandee,
        prix_unitaire_ht: l.prix_unitaire_ht,
        discount_type: l.discount_type,
        taux_remise_pct: Number(l.taux_remise_pct),
        remise_fixe_tnd: l.remise_fixe_tnd,
        tva_id: l.tva_id
      }));

    const computed = await this.computeLinesAndTotals(ctx, customer, dateCmdIso, lineInputs);
    const articleIds = [...new Set(computed.lines.map((l) => l.article_id))];
    const duplicates = await this.repository.findDuplicateOpenOrderLines(
      ctx.tenantId,
      customer.id,
      articleIds,
      existing.id
    );

    const requestedDepotId =
      body.depot_id !== undefined ? body.depot_id : body.depotId;
    const nextDepotId =
      requestedDepotId !== undefined
        ? this.inventoryService
          ? await this.inventoryService.resolveActiveWarehouseId(
              ctx.tenantId,
              requestedDepotId
            )
          : requestedDepotId
        : (existing.depot_id ?? null);

    const { order, encoursAutoriseTnd, encoursConsommeTnd } =
      await this.repository.updateWithCreditControl(ctx.tenantId, id, {
        depot_id: nextDepotId,
        reference_bc_client: nextReferenceBcClient,
        date_livraison_prevue: parseIsoDateUtc(nextDeliveryIso),
        modalite_paiement_id: nextPaymentTermId,
        formule_penalite_id: nextFormulaId,
        commandes_doublons_ids: duplicates,
        notes: body.notes !== undefined ? body.notes : existing.notes,
        total_brut_ht: computed.totalBrutHt,
        total_remise: computed.totalRemise,
        total_net_ht: computed.totalNetHt,
        total_fodec: computed.totalFodec,
        total_base_tva: computed.totalBaseTva,
        total_tva: computed.totalTva,
        total_tva_suspendue: computed.totalTvaSuspendue,
        total_ttc: computed.totalTtc,
        old_total_ttc_millimes: decimalToScaledBigInt(existing.total_ttc, 3),
        new_total_ttc_millimes: computed.totalTtcMillimes,
        vat_breakdown_json: computed.vatBreakdown as unknown as Prisma.InputJsonValue,
        updated_by: ctx.userId,
        lignes: computed.lines,
        onInTx: async (tx, updatedOrder) => {
          // Release previous reservations from existing EN_COURS lines, then re-reserve if still EN_COURS
          await this.releaseOrderLinesRemainingInTx(
            tx,
            ctx.tenantId,
            existing.depot_id ?? null,
            existing.lignes
          );
          if (updatedOrder.statut === "EN_COURS") {
            await this.reserveOrderLinesInTx(
              tx,
              ctx.tenantId,
              updatedOrder.depot_id ?? nextDepotId,
              updatedOrder.lignes
            );
          }
        }
      });

    if (order.est_bloquee_encours && order.depassement_encours_tnd) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "commercial.order.credit_blocked",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: ctx.tenantId,
        user_id: ctx.userId,
        correlation_id: ctx.correlationId,
        payload: {
          order_id: order.id,
          numero_commande: order.numero_commande,
          customer_id: order.client_id,
          encours_autorise_tnd: encoursAutoriseTnd,
          encours_consomme_tnd: encoursConsommeTnd,
          depassement_tnd: order.depassement_encours_tnd
        }
      });
    }

    return toDto(order);
  }

  async unblock(ctx: TenantContext, id: string, body: UnblockOrderBody): Promise<OrderDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Commande introuvable");
    }

    if (existing.statut !== "BLOQUEE_ENCOURS") {
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        "Seule une commande BLOQUEE_ENCOURS peut être débloquée"
      );
    }

    const unblockedAt = new Date();
    const updated = await this.repository.unblockCredit({
      tenantId: ctx.tenantId,
      orderId: existing.id,
      userId: ctx.userId,
      motifDeblocage: body.motif_deblocage.trim(),
      unblockedAt,
      orderTotalTtcMillimes: decimalToScaledBigInt(existing.total_ttc, 3),
      onInTx: async (tx, unblockedOrder) => {
        await this.reserveOrderLinesInTx(
          tx,
          ctx.tenantId,
          unblockedOrder.depot_id ?? existing.depot_id ?? null,
          unblockedOrder.lignes
        );
      }
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.order.credit_unblocked",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        order_id: updated.id,
        numero_commande: updated.numero_commande,
        customer_id: updated.client_id,
        motif_deblocage: body.motif_deblocage.trim(),
        unblocked_at: unblockedAt.toISOString()
      }
    });

    return toDto(updated);
  }

  async close(ctx: TenantContext, id: string, body: CloseOrCancelOrderBody): Promise<OrderDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Commande introuvable");
    }

    if (existing.statut !== "EN_COURS" && existing.statut !== "LIVREE_PARTIELLEMENT") {
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        "Seule une commande EN_COURS ou LIVREE_PARTIELLEMENT peut être soldée manuellement"
      );
    }

    const remainingMillimes = computeRemainingTtcMillimes(existing);
    if (remainingMillimes <= 0n) {
      throw new AppError(409, "ERR-SALES-INVALID-TRANSITION", "Aucun reliquat restant à solder");
    }

    const reason = await this.repository.findCloseCancelReason(
      ctx.tenantId,
      body.motif_solde_annul_id
    );
    if (!reason) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Motif invalide ou non rattaché à la catégorie MOTIF_SOLDE_CMD"
      );
    }

    const closed = await this.repository.closeOrder({
      tenantId: ctx.tenantId,
      orderId: existing.id,
      motifId: reason.id,
      commentaire: body.commentaire ?? null,
      releasedTtcMillimes: remainingMillimes,
      updatedBy: ctx.userId,
      onInTx: async (tx) => {
        await this.releaseOrderLinesRemainingInTx(
          tx,
          ctx.tenantId,
          existing.depot_id ?? null,
          existing.lignes
        );
      }
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.order.closed",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        order_id: closed.id,
        numero_commande: closed.numero_commande,
        customer_id: closed.client_id,
        motif_solde_annul_id: reason.id,
        commentaire: body.commentaire ?? null
      }
    });

    return toDto(closed);
  }

  async requestCancel(
    ctx: TenantContext,
    id: string,
    body: CloseOrCancelOrderBody
  ): Promise<OrderDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Commande introuvable");
    }

    if (
      existing.statut !== "EN_COURS" &&
      existing.statut !== "BLOQUEE_ENCOURS" &&
      existing.statut !== "LIVREE_PARTIELLEMENT"
    ) {
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        "Impossible de demander l'annulation dans le statut actuel de la commande"
      );
    }

    const reason = await this.repository.findCloseCancelReason(
      ctx.tenantId,
      body.motif_solde_annul_id
    );
    if (!reason) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Motif invalide ou non rattaché à la catégorie MOTIF_SOLDE_CMD"
      );
    }

    const updated = await this.repository.requestCancelOrder({
      tenantId: ctx.tenantId,
      orderId: existing.id,
      motifId: reason.id,
      commentaire: body.commentaire ?? null,
      requestedBy: ctx.userId,
      previousStatus: existing.statut
    });

    return toDto(updated);
  }

  async validateCancel(
    ctx: TenantContext,
    id: string,
    body: ValidateCancelOrderBody
  ): Promise<OrderDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Commande introuvable");
    }

    if (existing.statut !== "EN_ANNULATION") {
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        "Seule une commande EN_ANNULATION peut faire l'objet d'une décision d'annulation"
      );
    }

    if (existing.demandeur_annulation_id === ctx.userId) {
      throw new AppError(
        403,
        "ERR-CMD-SELF-APPROVE-FORBIDDEN",
        "Séparation des tâches : le valideur de l'annulation doit être différent du demandeur"
      );
    }

    const previousStatus: OrderStatus = existing.statut_avant_annulation ?? "EN_COURS";
    const shouldReleaseCredit =
      body.decision === "VALIDER" && previousStatus !== "BLOQUEE_ENCOURS";
    const releasedMillimes = shouldReleaseCredit ? computeRemainingTtcMillimes(existing) : 0n;

    const updated = await this.repository.validateCancelOrder({
      tenantId: ctx.tenantId,
      orderId: existing.id,
      decision: body.decision,
      commentaire: body.commentaire ?? null,
      validatedBy: ctx.userId,
      restoreStatus: previousStatus,
      releasedTtcMillimes: releasedMillimes,
      onInTx: async (tx) => {
        if (body.decision === "VALIDER" && previousStatus !== "BLOQUEE_ENCOURS") {
          await this.releaseOrderLinesRemainingInTx(
            tx,
            ctx.tenantId,
            existing.depot_id ?? null,
            existing.lignes
          );
        }
      }
    });

    if (body.decision === "VALIDER" && updated.motif_solde_annul_id && updated.demandeur_annulation_id) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "commercial.order.cancelled",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: ctx.tenantId,
        user_id: ctx.userId,
        correlation_id: ctx.correlationId,
        payload: {
          order_id: updated.id,
          numero_commande: updated.numero_commande,
          customer_id: updated.client_id,
          motif_solde_annul_id: updated.motif_solde_annul_id,
          requested_by: updated.demandeur_annulation_id,
          approved_by: ctx.userId
        }
      });
    }

    return toDto(updated);
  }

  async generatePdf(
    ctx: TenantContext,
    id: string
  ): Promise<{ buffer: Buffer; filename: string }> {
    const order = await this.getById(ctx, id);
    const buffer = await generateOrderPdfBuffer(order);
    return { buffer, filename: `${order.numero_commande}.pdf` };
  }
}
