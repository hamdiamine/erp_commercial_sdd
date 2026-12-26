import crypto from "node:crypto";
import {
  calculateDocumentTotals,
  type CustomerFiscalProfileInput,
  type FiscalLineInput,
  type VatBreakdownItem
} from "@repo/domain";
import type { DeliveryNoteStatus, DeliveryNoteType } from "../../generated/prisma/index.js";
import {
  createEmptyLinkedDocuments,
  type LinkedDocumentsGroup
} from "../../lib/document-links.js";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import type { TenantContext } from "../../middlewares/tenantContext.js";
import type {
  InventoryService,
  StockWarningDto
} from "../inventory/inventory.service.js";
import {
  millimesBigIntToTndString,
  tndStringToMillimesBigInt,
  type InvoiceCustomerSummaryRecord,
  type InvoiceTenantSnapshot
} from "../invoices/invoices.repository.js";
import type { SalesPricingRepository } from "../sales-pricing/sales-pricing.repository.js";
import type { SalesPricingService } from "../sales-pricing/sales-pricing.service.js";
import {
  generateDraftDeliveryNoteNumber,
  type CreateDeliveryNoteLineData,
  type DeliverableOrderLineRecord,
  type DeliveryNoteKpisRecord,
  type DeliveryNoteLinkedOrderRecord,
  type DeliveryNoteRecord,
  type DeliveryNotesRepository
} from "./delivery-notes.repository.js";
import type {
  CancelDeliveryNoteBody,
  CreateDeliveryNoteBody,
  CreateDeliveryNoteFromOrderBody,
  DeliveryNoteLineInput,
  ListDeliveryNotesQuery,
  UpdateDeliveryNoteBody
} from "./delivery-notes.schema.js";

function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseIsoDate(isoDate: string): Date {
  const [yStr, mStr, dStr] = isoDate.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    throw new AppError(400, "ERR-BL-INVALID-DATE", `Date invalide : ${isoDate}`);
  }
  return dt;
}

function percentToBps(percentStr: string | number): number {
  const str = typeof percentStr === "number" ? percentStr.toFixed(2) : percentStr.trim();
  const [intPart = "0", fracPart = ""] = str.split(".");
  const padded = fracPart.padEnd(2, "0").slice(0, 2);
  return Number(BigInt(intPart) * 100n + BigInt(padded));
}

function bpsToPercentString(bps: number): string {
  const whole = Math.floor(bps / 100);
  const frac = bps % 100;
  return `${String(whole)}.${String(frac).padStart(2, "0")}`;
}

function millimesToTndString(millimes: number): string {
  return millimesBigIntToTndString(BigInt(millimes));
}

function buildCustomerFiscalProfile(
  customer: InvoiceCustomerSummaryRecord
): CustomerFiscalProfileInput {
  if (
    customer.exonere_tva &&
    customer.vat_suspension_cert_number &&
    customer.vat_suspension_valid_from &&
    customer.vat_suspension_valid_until
  ) {
    return {
      fodec_exempt: customer.fodec_exempt,
      stamp_duty_exempt: customer.stamp_duty_exempt,
      vat_suspension: {
        certificate_number: customer.vat_suspension_cert_number,
        purchase_order_ref: customer.vat_suspension_po_ref ?? undefined,
        valid_from: formatIsoDate(customer.vat_suspension_valid_from),
        valid_until: formatIsoDate(customer.vat_suspension_valid_until)
      }
    };
  }

  return {
    fodec_exempt: customer.fodec_exempt,
    stamp_duty_exempt: customer.stamp_duty_exempt,
    vat_suspension: null
  };
}

function buildClientSnapshot(customer: InvoiceCustomerSummaryRecord): Record<string, unknown> {
  return {
    id: customer.id,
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

export interface DeliverableOrderLineDto {
  commande_ligne_id: string;
  commande_id: string;
  numero_commande: string;
  reference_bc_client: string | null;
  date_commande: string;
  statut_commande: string;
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
  qte_restante_a_livrer: string;
  prix_unitaire_ht: string;
  discount_type: string;
  taux_remise_pct: string;
  remise_fixe_tnd: string;
  soumis_fodec: boolean;
  tva_id: string;
  tva_code_snapshot: string;
  taux_tva_theorique: string;
  taux_tva_effectif: string;
}

export interface DeliveryNoteLineDto {
  id: string;
  ordre: number;
  commande_ligne_id: string | null;
  commande_id: string | null;
  numero_commande: string | null;
  reference_bc_client: string | null;
  article_id: string;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  designation_complementaire: string | null;
  unite_code_snapshot: string;
  qte_livree: string;
  qte_facturee: string;
  qte_restante_a_facturer: string;
  prix_unitaire_ht: string;
  tarif_source: string;
  tarif_source_id: string | null;
  discount_type: string;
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
  numero_serie_lot: string | null;
}

export interface DeliveryNoteDto {
  id: string;
  tenant_id: string;
  numero_bl: string;
  has_legal_number: boolean;
  exercice_comptable: number;
  type_document: DeliveryNoteType;
  commande_id: string | null;
  commande: DeliveryNoteLinkedOrderRecord | null;
  commandes_liees: DeliveryNoteLinkedOrderRecord[];
  client_id: string;
  client: DeliveryNoteRecord["client"] | null;
  depot_id: string | null;
  depot?: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  } | null;
  stock_mouvement_genere: boolean;
  warnings?: StockWarningDto[];
  secteur_zone_id: string;
  date_livraison: string;
  adresse_livraison: string | null;
  transporteur: string | null;
  immatriculation_vehicule: string | null;
  nom_chauffeur: string | null;
  observations: string | null;
  imprimer_valorise: boolean;
  statut: DeliveryNoteStatus;
  validated_by: string | null;
  validated_at: string | null;
  motif_annulation: string | null;
  cancelled_by: string | null;
  cancelled_at: string | null;
  montant_brut_ht: string;
  total_remise: string;
  montant_ht: string;
  montant_fodec: string;
  total_base_tva: string;
  montant_tva: string;
  total_tva_suspendue: string;
  montant_ttc: string;
  ventilation_tva: VatBreakdownItem[];
  client_snapshot: Record<string, unknown>;
  tenant_snapshot: InvoiceTenantSnapshot | null;
  lignes: DeliveryNoteLineDto[];
  factures_liees: Array<{
    facture_id: string;
    reference_facture: string;
    date_facture: string;
    statut_facture: string;
    net_a_payer_ttc: string;
  }>;
  documentsLies: LinkedDocumentsGroup;
  created_at: string;
  updated_at: string;
  version_lock: number;
}

export interface PaginatedDeliveryNotesDto {
  data: DeliveryNoteDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  kpis: DeliveryNoteKpisRecord;
}

function toDeliveryNoteDto(record: DeliveryNoteRecord): DeliveryNoteDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    numero_bl: record.numero_bl,
    has_legal_number: record.has_legal_number,
    exercice_comptable: record.exercice_comptable,
    type_document: record.type_document,
    commande_id: record.commande_id,
    commande: record.commande ?? null,
    commandes_liees:
      record.commandes_liees ?? (record.commande ? [record.commande] : []),
    client_id: record.client_id,
    client: record.client ?? null,
    depot_id: record.depot_id ?? null,
    ...(record.depot !== undefined ? { depot: record.depot } : {}),
    stock_mouvement_genere: Boolean(record.stock_mouvement_genere),
    secteur_zone_id: record.secteur_zone_id,
    date_livraison: formatIsoDate(record.date_livraison),
    adresse_livraison: record.adresse_livraison,
    transporteur: record.transporteur,
    immatriculation_vehicule: record.immatriculation_vehicule,
    nom_chauffeur: record.nom_chauffeur,
    observations: record.observations,
    imprimer_valorise: record.imprimer_valorise,
    statut: record.statut,
    validated_by: record.validated_by,
    validated_at: record.validated_at ? record.validated_at.toISOString() : null,
    motif_annulation: record.motif_annulation,
    cancelled_by: record.cancelled_by,
    cancelled_at: record.cancelled_at ? record.cancelled_at.toISOString() : null,
    montant_brut_ht: record.montant_brut_ht,
    total_remise: record.total_remise,
    montant_ht: record.montant_ht,
    montant_fodec: record.montant_fodec,
    total_base_tva: record.total_base_tva,
    montant_tva: record.montant_tva,
    total_tva_suspendue: record.total_tva_suspendue,
    montant_ttc: record.montant_ttc,
    ventilation_tva: Array.isArray(record.ventilation_tva_json)
      ? (record.ventilation_tva_json as VatBreakdownItem[])
      : [],
    client_snapshot:
      record.client_snapshot_json && typeof record.client_snapshot_json === "object"
        ? (record.client_snapshot_json as Record<string, unknown>)
        : {},
    tenant_snapshot:
      record.tenant_snapshot_json && typeof record.tenant_snapshot_json === "object"
        ? (record.tenant_snapshot_json as InvoiceTenantSnapshot)
        : null,
    lignes: record.lignes.map((l) => {
      const liv = tndStringToMillimesBigInt(l.qte_livree);
      const fac = tndStringToMillimesBigInt(l.qte_facturee);
      const rem = liv > fac ? liv - fac : 0n;
      return {
        id: l.id,
        ordre: l.ordre,
        commande_ligne_id: l.commande_ligne_id,
        commande_id: l.commande_id ?? null,
        numero_commande: l.numero_commande ?? null,
        reference_bc_client: l.reference_bc_client ?? null,
        article_id: l.article_id,
        code_article_snapshot: l.code_article_snapshot,
        designation_snapshot_fr: l.designation_snapshot_fr,
        designation_snapshot_ar: l.designation_snapshot_ar,
        designation_complementaire: l.designation_complementaire,
        unite_code_snapshot: l.unite_code_snapshot,
        qte_livree: l.qte_livree,
        qte_facturee: l.qte_facturee,
        qte_restante_a_facturer: millimesBigIntToTndString(rem),
        prix_unitaire_ht: l.prix_unitaire_ht,
        tarif_source: l.tarif_source,
        tarif_source_id: l.tarif_source_id,
        discount_type: l.discount_type,
        taux_remise_pct: l.taux_remise_pct,
        remise_fixe_tnd: l.remise_fixe_tnd,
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
        montant_ttc: l.montant_ttc,
        numero_serie_lot: l.numero_serie_lot
      };
    }),
    factures_liees: record.factures_liees.map((f) => ({
      facture_id: f.facture_id,
      reference_facture: f.reference_facture,
      date_facture: formatIsoDate(f.date_facture),
      statut_facture: f.statut_facture,
      net_a_payer_ttc: f.net_a_payer_ttc
    })),
    documentsLies: record.documentsLies ?? createEmptyLinkedDocuments(),
    created_at: record.created_at.toISOString(),
    updated_at: record.updated_at.toISOString(),
    version_lock: record.version_lock
  };
}

export class DeliveryNotesService {
  constructor(
    private readonly repo: DeliveryNotesRepository,
    private readonly salesPricingService: SalesPricingService,
    private readonly salesPricingRepo: SalesPricingRepository,
    private readonly publisher: CommercialEventPublisher,
    private readonly inventoryService?: InventoryService
  ) {}

  async list(
    ctx: TenantContext,
    query: ListDeliveryNotesQuery
  ): Promise<PaginatedDeliveryNotesDto> {
    const dateFrom = query.dateFrom ?? query.date_from;
    const dateTo = query.dateTo ?? query.date_to;
    const result = await this.repo.list({
      tenantId: ctx.tenantId,
      page: query.page,
      limit: query.limit,
      q: query.q ?? query.search,
      statut: query.statut,
      typeDocument: query.typeDocument ?? query.type_document,
      clientId: query.clientId ?? query.client_id,
      commandeId: query.commandeId ?? query.commande_id,
      dateFrom: dateFrom ? parseIsoDate(dateFrom) : undefined,
      dateTo: dateTo ? parseIsoDate(dateTo) : undefined,
      nonFacturesUniquement: query.nonFacturesUniquement ?? query.non_factures_uniquement
    });

    return {
      data: result.items.map(toDeliveryNoteDto),
      meta: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / query.limit))
      },
      kpis: result.kpis
    };
  }

  async listDeliverableLines(
    ctx: TenantContext,
    clientId: string
  ): Promise<{ data: DeliverableOrderLineDto[] }> {
    const customer = await this.repo.findCustomerById(ctx.tenantId, clientId);
    if (!customer) {
      throw new AppError(404, "ERR-BL-CLIENT-NOT-FOUND", "Client introuvable dans ce tenant");
    }

    const rows = this.repo.findDeliverableOrderLines
      ? await this.repo.findDeliverableOrderLines(ctx.tenantId, clientId)
      : [];

    return {
      data: rows.map((r) => ({
        commande_ligne_id: r.commande_ligne_id,
        commande_id: r.commande_id,
        numero_commande: r.numero_commande,
        reference_bc_client: r.reference_bc_client,
        date_commande: formatIsoDate(r.date_commande),
        statut_commande: r.statut_commande,
        ordre: r.ordre,
        article_id: r.article_id,
        code_article_snapshot: r.code_article_snapshot,
        designation_snapshot_fr: r.designation_snapshot_fr,
        designation_snapshot_ar: r.designation_snapshot_ar,
        designation_complementaire: r.designation_complementaire,
        unite_code_snapshot: r.unite_code_snapshot,
        qte_commandee: r.qte_commandee,
        qte_livree: r.qte_livree,
        qte_facturee: r.qte_facturee,
        qte_soldee: r.qte_soldee,
        qte_restante_a_livrer: r.qte_restante_a_livrer,
        prix_unitaire_ht: r.prix_unitaire_ht,
        discount_type: r.discount_type,
        taux_remise_pct: r.taux_remise_pct,
        remise_fixe_tnd: r.remise_fixe_tnd,
        soumis_fodec: r.soumis_fodec,
        tva_id: r.tva_id,
        tva_code_snapshot: r.tva_code_snapshot,
        taux_tva_theorique: r.taux_tva_theorique,
        taux_tva_effectif: r.taux_tva_effectif
      }))
    };
  }

  async getById(ctx: TenantContext, id: string): Promise<DeliveryNoteDto> {
    const record = await this.repo.findById(ctx.tenantId, id);
    if (!record) {
      throw new AppError(404, "ERR-BL-NOT-FOUND", "Bon de livraison introuvable");
    }
    return toDeliveryNoteDto(record);
  }

  async create(ctx: TenantContext, body: CreateDeliveryNoteBody): Promise<DeliveryNoteDto> {
    const customer = await this.repo.findCustomerById(ctx.tenantId, body.client_id);
    if (!customer) {
      throw new AppError(404, "ERR-BL-CLIENT-NOT-FOUND", "Client introuvable dans ce tenant");
    }

    const hasDirectLines = body.lignes.some((l) => !l.commande_ligne_id);
    if (
      hasDirectLines &&
      (customer.statut === "BLOQUE_RECOUVREMENT" ||
        customer.statut === "CONTENTIEUX" ||
        customer.statut === "INACTIF")
    ) {
      throw new AppError(
        403,
        "ERR-BL-CLIENT-BLOCKED",
        `Création d'un BL direct refusée : le client est au statut ${customer.statut}`
      );
    }

    const { orderLineMap, resolvedCommandeId } =
      await this.resolveAndValidateOrderLinesForDelivery(ctx, customer.id, body.lignes);

    const deliveryDate = parseIsoDate(body.date_livraison);
    const exercice = deliveryDate.getUTCFullYear();
    const fiscalParams = await this.repo.getFiscalParams(ctx.tenantId);
    const tenantSnapshot = await this.repo.getTenantSnapshot(ctx.tenantId);

    const computed = await this.computeLinesAndTotals(
      ctx,
      customer,
      body.date_livraison,
      body.lignes,
      fiscalParams.fodecRateBps,
      fiscalParams.stampDutyMillimes,
      orderLineMap
    );

    const isPv = body.type_document === "PV_RECEPTION";
    const requestedDepotId = body.depot_id !== undefined ? body.depot_id : body.depotId;
    const resolvedDepotId = this.inventoryService
      ? await this.inventoryService.resolveActiveWarehouseId(ctx.tenantId, requestedDepotId ?? null)
      : (requestedDepotId ?? null);

    const created = await this.repo.create({
      tenant_id: ctx.tenantId,
      numero_bl: generateDraftDeliveryNoteNumber(),
      exercice_comptable: exercice,
      type_document: body.type_document,
      commande_id: resolvedCommandeId,
      client_id: customer.id,
      depot_id: resolvedDepotId,
      secteur_zone_id: body.secteur_zone_id ?? customer.secteur_zone_id,
      date_livraison: deliveryDate,
      adresse_livraison: isPv ? null : (body.adresse_livraison ?? customer.adresse),
      transporteur: isPv ? null : (body.transporteur ?? null),
      immatriculation_vehicule: isPv ? null : (body.immatriculation_vehicule ?? null),
      nom_chauffeur: isPv ? null : (body.nom_chauffeur ?? null),
      observations: body.observations ?? null,
      imprimer_valorise: body.imprimer_valorise ?? fiscalParams.defaultValuedPrint,
      montant_brut_ht: computed.totals.montant_brut_ht,
      total_remise: computed.totals.total_remise,
      montant_ht: computed.totals.montant_ht,
      montant_fodec: computed.totals.montant_fodec,
      total_base_tva: computed.totals.total_base_tva,
      montant_tva: computed.totals.montant_tva,
      total_tva_suspendue: computed.totals.total_tva_suspendue,
      montant_ttc: computed.totals.montant_ttc,
      ventilation_tva_json: computed.vatBreakdown,
      client_snapshot_json: buildClientSnapshot(customer),
      tenant_snapshot_json: tenantSnapshot,
      created_by: ctx.userId,
      lignes: computed.lines
    });

    await this.publisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.delivery_note.created",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        delivery_note_id: created.id,
        numero_bl: created.numero_bl,
        type_document: created.type_document,
        source_order_id: resolvedCommandeId,
        customer_id: created.client_id,
        montant_ttc: created.montant_ttc
      }
    });

    return toDeliveryNoteDto(created);
  }

  async createFromOrder(
    ctx: TenantContext,
    orderId: string,
    body?: CreateDeliveryNoteFromOrderBody
  ): Promise<DeliveryNoteDto> {
    const order = await this.repo.findOrderForDelivery(ctx.tenantId, orderId);
    if (!order) {
      throw new AppError(404, "ERR-CMD-NOT-FOUND", "Commande introuvable dans ce tenant");
    }

    if (order.statut === "BLOQUEE_ENCOURS") {
      throw new AppError(
        409,
        "ERR-CMD-CREDIT-BLOCKED",
        "Impossible de livrer une commande bloquée pour dépassement d'encours"
      );
    }

    if (order.statut !== "EN_COURS" && order.statut !== "LIVREE_PARTIELLEMENT") {
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        `Impossible de créer un BL depuis une commande au statut ${order.statut}`
      );
    }

    const customer = await this.repo.findCustomerById(ctx.tenantId, order.client_id);
    if (!customer) {
      throw new AppError(404, "ERR-BL-CLIENT-NOT-FOUND", "Client introuvable dans ce tenant");
    }

    const dateLivraisonStr = body?.date_livraison ?? formatIsoDate(new Date());
    const deliveryDate = parseIsoDate(dateLivraisonStr);
    const exercice = deliveryDate.getUTCFullYear();
    const fiscalParams = await this.repo.getFiscalParams(ctx.tenantId);
    const tenantSnapshot = await this.repo.getTenantSnapshot(ctx.tenantId);

    const orderLineMap = new Map(order.lignes.map((l) => [l.id, l]));
    const selectedEntries: Array<{
      orderLine: (typeof order.lignes)[number];
      qteLivreeStr: string;
      numeroSerieLot: string | null;
      designationComplementaire: string | null;
    }> = [];

    if (body?.lignes && body.lignes.length > 0) {
      for (const reqLine of body.lignes) {
        const orderLine = orderLineMap.get(reqLine.commande_ligne_id);
        if (!orderLine) {
          throw new AppError(
            400,
            "ERR-BL-ORDER-LINE-NOT-FOUND",
            `Ligne de commande introuvable : ${reqLine.commande_ligne_id}`
          );
        }
        const reqMilli = tndStringToMillimesBigInt(reqLine.qte_livree);
        if (reqMilli <= 0n) {
          throw new AppError(400, "ERR-BL-INVALID-QTY", "La quantité livrée doit être > 0");
        }
        const cmdMilli = tndStringToMillimesBigInt(orderLine.qte_commandee);
        const livMilli = tndStringToMillimesBigInt(orderLine.qte_livree);
        const solMilli = tndStringToMillimesBigInt(orderLine.qte_soldee);
        const remaining = cmdMilli - livMilli - solMilli;

        if (reqMilli > remaining) {
          throw new AppError(
            400,
            "ERR-BL-EXCEEDS-ORDER",
            `Quantité livrée (${reqLine.qte_livree}) supérieure au reliquat livrable (${millimesBigIntToTndString(remaining)}) pour l'article ${orderLine.code_article_snapshot}`
          );
        }

        selectedEntries.push({
          orderLine,
          qteLivreeStr: millimesBigIntToTndString(reqMilli),
          numeroSerieLot: reqLine.numero_serie_lot ?? null,
          designationComplementaire:
            reqLine.designation_complementaire ?? orderLine.designation_complementaire
        });
      }
    } else {
      for (const orderLine of order.lignes) {
        const cmdMilli = tndStringToMillimesBigInt(orderLine.qte_commandee);
        const livMilli = tndStringToMillimesBigInt(orderLine.qte_livree);
        const solMilli = tndStringToMillimesBigInt(orderLine.qte_soldee);
        const remaining = cmdMilli - livMilli - solMilli;
        if (remaining > 0n) {
          selectedEntries.push({
            orderLine,
            qteLivreeStr: millimesBigIntToTndString(remaining),
            numeroSerieLot: null,
            designationComplementaire: orderLine.designation_complementaire
          });
        }
      }
    }

    if (selectedEntries.length === 0) {
      throw new AppError(
        400,
        "ERR-BL-EXCEEDS-ORDER",
        "Aucun reliquat livrable restant sur cette commande"
      );
    }

    // Calculate exact totals using @repo/fiscal-tn (DELIVERY_NOTE -> 0 stamp duty)
    const fiscalLines: FiscalLineInput[] = selectedEntries.map((entry, idx) => {
      const l = entry.orderLine;
      const discount =
        l.discount_type === "FIXED"
          ? { type: "FIXED" as const, value: Number(tndStringToMillimesBigInt(l.remise_fixe_tnd)) }
          : l.discount_type === "PERCENT"
            ? { type: "PERCENT" as const, value: percentToBps(l.taux_remise_pct) }
            : { type: "NONE" as const, value: 0 };

      return {
        line_id: `L-${String(idx + 1)}`,
        quantity: entry.qteLivreeStr,
        unit_price_ht_millimes: Number(tndStringToMillimesBigInt(l.prix_unitaire_ht)),
        discount,
        fodec_applicable: l.soumis_fodec,
        vat_code: l.tva_code_snapshot,
        vat_rate_bps: percentToBps(l.taux_tva_theorique)
      };
    });

    const fiscalResult = calculateDocumentTotals({
      document_type: "DELIVERY_NOTE",
      document_date: dateLivraisonStr,
      tenant_config: {
        currency: "TND",
        fodec_rate_bps: fiscalParams.fodecRateBps,
        stamp_duty_millimes: fiscalParams.stampDutyMillimes
      },
      customer: buildCustomerFiscalProfile(customer),
      lines: fiscalLines
    });

    const linesToPersist: CreateDeliveryNoteLineData[] = selectedEntries.map((entry, idx) => {
      const ol = entry.orderLine;
      const calc = fiscalResult.lines[idx]!;
      return {
        commande_ligne_id: ol.id,
        ordre: idx + 1,
        article_id: ol.article_id,
        code_article_snapshot: ol.code_article_snapshot,
        designation_snapshot_fr: ol.designation_snapshot_fr,
        designation_snapshot_ar: ol.designation_snapshot_ar,
        designation_complementaire: entry.designationComplementaire,
        unite_code_snapshot: ol.unite_code_snapshot,
        qte_livree: entry.qteLivreeStr,
        prix_unitaire_ht: ol.prix_unitaire_ht,
        tarif_source: ol.tarif_source,
        tarif_source_id: ol.tarif_source_id,
        discount_type: ol.discount_type,
        taux_remise_pct: ol.taux_remise_pct,
        remise_fixe_tnd: ol.remise_fixe_tnd,
        soumis_fodec: ol.soumis_fodec,
        tva_id: ol.tva_id,
        tva_code_snapshot: ol.tva_code_snapshot,
        taux_tva_theorique: bpsToPercentString(calc.theoretical_vat_rate_bps),
        taux_tva_effectif: bpsToPercentString(calc.effective_vat_rate_bps),
        brut_ht: millimesToTndString(calc.gross_ht_millimes),
        montant_remise: millimesToTndString(calc.discount_millimes),
        net_ht: millimesToTndString(calc.net_ht_millimes),
        montant_fodec: millimesToTndString(calc.fodec_millimes),
        base_tva: millimesToTndString(calc.vat_base_millimes),
        montant_tva: millimesToTndString(calc.line_vat_millimes),
        montant_ttc: millimesToTndString(calc.line_ttc_millimes),
        numero_serie_lot: entry.numeroSerieLot
      };
    });

    const typeDocument = body?.type_document ?? "BON_LIVRAISON";
    const isPv = typeDocument === "PV_RECEPTION";
    const requestedDepotId = body?.depot_id !== undefined ? body.depot_id : body?.depotId;
    const resolvedDepotId = this.inventoryService
      ? await this.inventoryService.resolveActiveWarehouseId(
          ctx.tenantId,
          requestedDepotId ?? null,
          order.depot_id ?? null
        )
      : (requestedDepotId ?? order.depot_id ?? null);

    const created = await this.repo.create({
      tenant_id: ctx.tenantId,
      numero_bl: generateDraftDeliveryNoteNumber(),
      exercice_comptable: exercice,
      type_document: typeDocument,
      commande_id: order.id,
      client_id: customer.id,
      depot_id: resolvedDepotId,
      secteur_zone_id: order.secteur_zone_id,
      date_livraison: deliveryDate,
      adresse_livraison: isPv ? null : (body?.adresse_livraison ?? customer.adresse),
      transporteur: isPv ? null : (body?.transporteur ?? null),
      immatriculation_vehicule: isPv ? null : (body?.immatriculation_vehicule ?? null),
      nom_chauffeur: isPv ? null : (body?.nom_chauffeur ?? null),
      observations: body?.observations ?? null,
      imprimer_valorise: body?.imprimer_valorise ?? fiscalParams.defaultValuedPrint,
      montant_brut_ht: millimesToTndString(fiscalResult.totals.total_gross_ht_millimes),
      total_remise: millimesToTndString(fiscalResult.totals.total_discount_millimes),
      montant_ht: millimesToTndString(fiscalResult.totals.total_net_ht_millimes),
      montant_fodec: millimesToTndString(fiscalResult.totals.total_fodec_millimes),
      total_base_tva: millimesToTndString(fiscalResult.totals.total_vat_base_millimes),
      montant_tva: millimesToTndString(fiscalResult.totals.total_vat_millimes),
      total_tva_suspendue: millimesToTndString(fiscalResult.totals.total_suspended_vat_millimes),
      montant_ttc: millimesToTndString(fiscalResult.totals.total_ttc_millimes),
      ventilation_tva_json: fiscalResult.vat_breakdown,
      client_snapshot_json: buildClientSnapshot(customer),
      tenant_snapshot_json: tenantSnapshot,
      created_by: ctx.userId,
      lignes: linesToPersist
    });

    await this.publisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.delivery_note.created",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        delivery_note_id: created.id,
        numero_bl: created.numero_bl,
        type_document: created.type_document,
        source_order_id: order.id,
        customer_id: created.client_id,
        montant_ttc: created.montant_ttc
      }
    });

    return toDeliveryNoteDto(created);
  }

  async update(
    ctx: TenantContext,
    id: string,
    body: UpdateDeliveryNoteBody
  ): Promise<DeliveryNoteDto> {
    const existing = await this.repo.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "ERR-BL-NOT-FOUND", "Bon de livraison introuvable");
    }

    if (existing.statut !== "BROUILLON") {
      throw new AppError(
        409,
        "ERR-BL-IMMUTABLE",
        `Impossible de modifier un bon de livraison au statut ${existing.statut}`
      );
    }

    if (body.version_lock !== undefined && body.version_lock !== existing.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Le document a été modifié par un autre utilisateur"
      );
    }

    const customer = await this.repo.findCustomerById(ctx.tenantId, existing.client_id);
    if (!customer) {
      throw new AppError(404, "ERR-BL-CLIENT-NOT-FOUND", "Client introuvable dans ce tenant");
    }

    const nextDateStr = body.date_livraison ?? formatIsoDate(existing.date_livraison);
    const nextDate = parseIsoDate(nextDateStr);
    const nextType = body.type_document ?? existing.type_document;
    const isPv = nextType === "PV_RECEPTION";
    const fiscalParams = await this.repo.getFiscalParams(ctx.tenantId);

    let computedLines: CreateDeliveryNoteLineData[] | undefined;
    let nextCommandeId: string | null | undefined;
    let totalsUpdate:
      | {
          montant_brut_ht: string;
          total_remise: string;
          montant_ht: string;
          montant_fodec: string;
          total_base_tva: string;
          montant_tva: string;
          total_tva_suspendue: string;
          montant_ttc: string;
          ventilation_tva_json: unknown;
        }
      | undefined;

    if (body.lignes) {
      const { orderLineMap, resolvedCommandeId } =
        await this.resolveAndValidateOrderLinesForDelivery(ctx, customer.id, body.lignes);
      nextCommandeId = resolvedCommandeId;

      const computed = await this.computeLinesAndTotals(
        ctx,
        customer,
        nextDateStr,
        body.lignes,
        fiscalParams.fodecRateBps,
        fiscalParams.stampDutyMillimes,
        orderLineMap
      );
      computedLines = computed.lines;
      totalsUpdate = {
        ...computed.totals,
        ventilation_tva_json: computed.vatBreakdown
      };
    }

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

    const updated = await this.repo.update(ctx.tenantId, id, {
      type_document: nextType,
      ...(nextCommandeId !== undefined ? { commande_id: nextCommandeId } : {}),
      ...(nextDepotId !== undefined ? { depot_id: nextDepotId } : {}),
      date_livraison: nextDate,
      exercice_comptable: nextDate.getUTCFullYear(),
      adresse_livraison: isPv
        ? null
        : body.adresse_livraison !== undefined
          ? body.adresse_livraison
          : existing.adresse_livraison,
      transporteur: isPv
        ? null
        : body.transporteur !== undefined
          ? body.transporteur
          : existing.transporteur,
      immatriculation_vehicule: isPv
        ? null
        : body.immatriculation_vehicule !== undefined
          ? body.immatriculation_vehicule
          : existing.immatriculation_vehicule,
      nom_chauffeur: isPv
        ? null
        : body.nom_chauffeur !== undefined
          ? body.nom_chauffeur
          : existing.nom_chauffeur,
      observations: body.observations !== undefined ? body.observations : existing.observations,
      imprimer_valorise:
        body.imprimer_valorise !== undefined ? body.imprimer_valorise : existing.imprimer_valorise,
      ...(totalsUpdate ?? {}),
      client_snapshot_json: buildClientSnapshot(customer),
      updated_by: ctx.userId,
      lignes: computedLines
    });

    return toDeliveryNoteDto(updated);
  }

  async validate(ctx: TenantContext, id: string): Promise<DeliveryNoteDto> {
    const existing = await this.repo.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "ERR-BL-NOT-FOUND", "Bon de livraison introuvable");
    }

    if (existing.statut !== "BROUILLON") {
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        `Seul un BL au statut BROUILLON peut être validé (statut actuel : ${existing.statut})`
      );
    }

    const customer = await this.repo.findCustomerById(ctx.tenantId, existing.client_id);
    if (!customer) {
      throw new AppError(404, "ERR-BL-CLIENT-NOT-FOUND", "Client introuvable dans ce tenant");
    }

    const fiscalParams = await this.repo.getFiscalParams(ctx.tenantId);
    const tenantSnapshot = await this.repo.getTenantSnapshot(ctx.tenantId);
    const dateLivraisonStr = formatIsoDate(existing.date_livraison);

    // Recalculate via @repo/fiscal-tn to guarantee exact totals at validation time
    const fiscalLines: FiscalLineInput[] = existing.lignes.map((l, idx) => ({
      line_id: `L-${String(idx + 1)}`,
      quantity: l.qte_livree,
      unit_price_ht_millimes: Number(tndStringToMillimesBigInt(l.prix_unitaire_ht)),
      discount:
        l.discount_type === "FIXED"
          ? { type: "FIXED", value: Number(tndStringToMillimesBigInt(l.remise_fixe_tnd)) }
          : l.discount_type === "PERCENT"
            ? { type: "PERCENT", value: percentToBps(l.taux_remise_pct) }
            : { type: "NONE", value: 0 },
      fodec_applicable: l.soumis_fodec,
      vat_code: l.tva_code_snapshot,
      vat_rate_bps: percentToBps(l.taux_tva_theorique)
    }));

    const fiscalResult = calculateDocumentTotals({
      document_type: "DELIVERY_NOTE",
      document_date: dateLivraisonStr,
      tenant_config: {
        currency: "TND",
        fodec_rate_bps: fiscalParams.fodecRateBps,
        stamp_duty_millimes: fiscalParams.stampDutyMillimes
      },
      customer: buildCustomerFiscalProfile(customer),
      lines: fiscalLines
    });

    const now = new Date();
    const collectedWarnings: StockWarningDto[] = [];
    let validated: DeliveryNoteRecord;
    try {
      validated = await this.repo.validateAtomic({
        tenantId: ctx.tenantId,
        deliveryNoteId: id,
        userId: ctx.userId,
        exercice: existing.exercice_comptable,
        numberFormat: fiscalParams.deliveryNoteNumberFormat,
        validatedAt: now,
        clientSnapshotJson: buildClientSnapshot(customer),
        tenantSnapshotJson: tenantSnapshot,
        montant_brut_ht: millimesToTndString(fiscalResult.totals.total_gross_ht_millimes),
        total_remise: millimesToTndString(fiscalResult.totals.total_discount_millimes),
        montant_ht: millimesToTndString(fiscalResult.totals.total_net_ht_millimes),
        montant_fodec: millimesToTndString(fiscalResult.totals.total_fodec_millimes),
        total_base_tva: millimesToTndString(fiscalResult.totals.total_vat_base_millimes),
        montant_tva: millimesToTndString(fiscalResult.totals.total_vat_millimes),
        total_tva_suspendue: millimesToTndString(fiscalResult.totals.total_suspended_vat_millimes),
        montant_ttc: millimesToTndString(fiscalResult.totals.total_ttc_millimes),
        ventilation_tva_json: fiscalResult.vat_breakdown,
        lignes: existing.lignes.map((l) => ({
          commande_ligne_id: l.commande_ligne_id,
          ordre: l.ordre,
          article_id: l.article_id,
          code_article_snapshot: l.code_article_snapshot,
          designation_snapshot_fr: l.designation_snapshot_fr,
          designation_snapshot_ar: l.designation_snapshot_ar,
          designation_complementaire: l.designation_complementaire,
          unite_code_snapshot: l.unite_code_snapshot,
          qte_livree: l.qte_livree,
          prix_unitaire_ht: l.prix_unitaire_ht,
          tarif_source: l.tarif_source,
          tarif_source_id: l.tarif_source_id,
          discount_type: l.discount_type,
          taux_remise_pct: l.taux_remise_pct,
          remise_fixe_tnd: l.remise_fixe_tnd,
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
          montant_ttc: l.montant_ttc,
          numero_serie_lot: l.numero_serie_lot
        })),
        onInTx: async (tx, txCtx) => {
          if (!this.inventoryService || txCtx.stockMouvementGenereBefore) {
            return { stockMouvementGenere: txCtx.stockMouvementGenereBefore };
          }
          const stockedIds = await this.inventoryService.findStockedArticleIds(
            ctx.tenantId,
            existing.lignes.map((l) => l.article_id),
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

          // Track remaining reserved per order line across lines of the same BL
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
          for (const line of existing.lignes) {
            if (!stockedIds.has(line.article_id)) continue;

            // Release BC reservation BEFORE recordExit so BC never blocks its own delivery
            if (reservationEnabled && line.commande_ligne_id) {
              const rem = remainingReservedByOrderLine.get(line.commande_ligne_id) ?? 0n;
              const qtyMilli = tndStringToMillimesBigInt(line.qte_livree);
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
              quantite: line.qte_livree,
              sourceDocType: "DELIVERY_NOTE",
              sourceDocId: existing.id,
              sourceDocNumero: txCtx.numeroBl,
              dateMouvement: existing.date_livraison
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
    } catch (err) {
      if (err instanceof Error && err.message === "ERR-BL-EXCEEDS-ORDER") {
        throw new AppError(
          400,
          "ERR-BL-EXCEEDS-ORDER",
          "Quantité livrée supérieure au reliquat livrable de la commande"
        );
      }
      throw err;
    }

    await this.publisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.delivery_note.validated",
      event_version: 1,
      timestamp: now.toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        delivery_note_id: validated.id,
        numero_bl: validated.numero_bl,
        type_document: validated.type_document,
        source_order_id: validated.commande_id,
        customer_id: validated.client_id,
        montant_ht: validated.montant_ht,
        montant_fodec: validated.montant_fodec,
        montant_tva: validated.montant_tva,
        montant_ttc: validated.montant_ttc,
        validated_at: now.toISOString()
      }
    });

    const dto = toDeliveryNoteDto(validated);
    return collectedWarnings.length > 0 ? { ...dto, warnings: collectedWarnings } : dto;
  }

  async cancel(
    ctx: TenantContext,
    id: string,
    body: CancelDeliveryNoteBody
  ): Promise<DeliveryNoteDto> {
    const existing = await this.repo.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "ERR-BL-NOT-FOUND", "Bon de livraison introuvable");
    }

    if (existing.statut !== "VALIDE") {
      if (existing.statut === "FACTURE_PARTIELLEMENT" || existing.statut === "FACTURE") {
        throw new AppError(
          409,
          "ERR-BL-ALREADY-INVOICED",
          "Impossible d'annuler un BL déjà facturé (partiellement ou totalement)"
        );
      }
      throw new AppError(
        409,
        "ERR-SALES-INVALID-TRANSITION",
        `Seul un BL au statut VALIDE non facturé peut être annulé (statut actuel : ${existing.statut})`
      );
    }

    const totalInvoicedQty = existing.lignes.reduce(
      (acc, l) => acc + tndStringToMillimesBigInt(l.qte_facturee),
      0n
    );
    if (totalInvoicedQty > 0n || existing.factures_liees.length > 0) {
      throw new AppError(
        409,
        "ERR-BL-ALREADY-INVOICED",
        "Impossible d'annuler ce BL : une facture (même brouillon) y est déjà rattachée"
      );
    }

    const now = new Date();
    let cancelled: DeliveryNoteRecord;
    try {
      cancelled = await this.repo.cancelAtomic({
        tenantId: ctx.tenantId,
        deliveryNoteId: id,
        userId: ctx.userId,
        motifAnnulation: body.motif_annulation.trim(),
        cancelledAt: now,
        onInTx: async (tx, txCtx) => {
          if (!this.inventoryService || !txCtx.stockMouvementGenere) return;
          const exitMovements = await this.inventoryService.findSourceExitMovements(
            ctx.tenantId,
            "DELIVERY_NOTE",
            existing.id,
            tx
          );
          for (const mov of exitMovements) {
            await this.inventoryService.reverseMovement(tx, {
              tenantId: ctx.tenantId,
              userId: ctx.userId,
              movementId: mov.id,
              motif: `Annulation BL ${existing.numero_bl}`,
              sourceDocType: "DELIVERY_NOTE",
              sourceDocId: existing.id,
              sourceDocNumero: existing.numero_bl,
              dateMouvement: existing.date_livraison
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
    } catch (err) {
      if (err instanceof Error && err.message === "ERR-BL-ALREADY-INVOICED") {
        throw new AppError(
          409,
          "ERR-BL-ALREADY-INVOICED",
          "Impossible d'annuler ce BL : une facture y est déjà rattachée"
        );
      }
      throw err;
    }

    await this.publisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.delivery_note.cancelled",
      event_version: 1,
      timestamp: now.toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        delivery_note_id: cancelled.id,
        numero_bl: cancelled.numero_bl,
        type_document: cancelled.type_document,
        source_order_id: cancelled.commande_id,
        customer_id: cancelled.client_id,
        motif_annulation: body.motif_annulation.trim(),
        cancelled_at: now.toISOString()
      }
    });

    return toDeliveryNoteDto(cancelled);
  }

  private async resolveAndValidateOrderLinesForDelivery(
    ctx: TenantContext,
    customerId: string,
    rawLines: DeliveryNoteLineInput[]
  ): Promise<{
    orderLineMap: Map<string, DeliverableOrderLineRecord>;
    resolvedCommandeId: string | null;
    distinctOrderIds: string[];
  }> {
    const requestedOrderLineIds = Array.from(
      new Set(
        rawLines
          .map((l) => l.commande_ligne_id)
          .filter((id): id is string => Boolean(id))
      )
    );

    if (requestedOrderLineIds.length === 0) {
      return { orderLineMap: new Map(), resolvedCommandeId: null, distinctOrderIds: [] };
    }

    const foundLines = this.repo.findOrderLinesByIds
      ? await this.repo.findOrderLinesByIds(ctx.tenantId, requestedOrderLineIds)
      : [];

    if (foundLines.length !== requestedOrderLineIds.length) {
      throw new AppError(
        404,
        "ERR-BL-ORDER-LINE-NOT-FOUND",
        "Une ou plusieurs lignes de commande sont introuvables dans ce tenant"
      );
    }

    const orderLineMap = new Map(foundLines.map((ol) => [ol.commande_ligne_id, ol]));
    const distinctOrderIds = new Set<string>();

    for (const ol of foundLines) {
      if (ol.client_id !== customerId) {
        throw new AppError(
          400,
          "ERR-BL-MIXED-CLIENTS",
          `La commande ${ol.numero_commande} n'appartient pas au client sélectionné`
        );
      }
      if (ol.statut_commande === "BLOQUEE_ENCOURS") {
        throw new AppError(
          409,
          "ERR-CMD-CREDIT-BLOCKED",
          `Impossible de livrer la commande ${ol.numero_commande} : bloquée pour dépassement d'encours`
        );
      }
      if (ol.statut_commande !== "EN_COURS" && ol.statut_commande !== "LIVREE_PARTIELLEMENT") {
        throw new AppError(
          409,
          "ERR-SALES-INVALID-TRANSITION",
          `Impossible de livrer la commande ${ol.numero_commande} au statut ${ol.statut_commande}`
        );
      }
      distinctOrderIds.add(ol.commande_id);
    }

    // Aggregate requested quantities per commande_ligne_id across all lines in the BL
    const requestedByOrderLine = new Map<string, bigint>();
    for (const reqLine of rawLines) {
      if (!reqLine.commande_ligne_id) continue;
      const qteRaw = reqLine.qte_livree ?? reqLine.quantite ?? "0";
      const reqMilli = tndStringToMillimesBigInt(qteRaw);
      if (reqMilli <= 0n) {
        throw new AppError(400, "ERR-BL-INVALID-QTY", "La quantité livrée doit être > 0");
      }
      requestedByOrderLine.set(
        reqLine.commande_ligne_id,
        (requestedByOrderLine.get(reqLine.commande_ligne_id) ?? 0n) + reqMilli
      );
    }

    for (const [orderLineId, totalReqMilli] of requestedByOrderLine.entries()) {
      const ol = orderLineMap.get(orderLineId)!;
      const remaining =
        tndStringToMillimesBigInt(ol.qte_commandee) -
        tndStringToMillimesBigInt(ol.qte_livree) -
        tndStringToMillimesBigInt(ol.qte_soldee);
      if (totalReqMilli > remaining) {
        throw new AppError(
          400,
          "ERR-BL-EXCEEDS-ORDER",
          `Quantité livrée (${millimesBigIntToTndString(totalReqMilli)}) supérieure au reliquat livrable (${millimesBigIntToTndString(remaining > 0n ? remaining : 0n)}) pour l'article ${ol.code_article_snapshot} (${ol.numero_commande})`
        );
      }
    }

    const allLinesHaveOrder = rawLines.every((l) => Boolean(l.commande_ligne_id));
    const orderIdsArr = Array.from(distinctOrderIds);
    const resolvedCommandeId =
      allLinesHaveOrder && orderIdsArr.length === 1 ? orderIdsArr[0]! : null;

    return {
      orderLineMap,
      resolvedCommandeId,
      distinctOrderIds: orderIdsArr
    };
  }

  private async computeLinesAndTotals(
    ctx: TenantContext,
    customer: InvoiceCustomerSummaryRecord,
    dateLivraison: string,
    rawLines: DeliveryNoteLineInput[],
    fodecRateBps: number,
    stampDutyMillimes: number,
    orderLineMap?: Map<string, DeliverableOrderLineRecord>
  ): Promise<{
    lines: CreateDeliveryNoteLineData[];
    vatBreakdown: VatBreakdownItem[];
    totals: {
      montant_brut_ht: string;
      total_remise: string;
      montant_ht: string;
      montant_fodec: string;
      total_base_tva: string;
      montant_tva: string;
      total_tva_suspendue: string;
      montant_ttc: string;
    };
  }> {
    const resolvedMeta: Array<{
      input: DeliveryNoteLineInput;
      qteStr: string;
      code: string;
      designationFr: string;
      designationAr: string | null;
      uniteCode: string;
      prixUnitaireHt: string;
      tarifSource: CreateDeliveryNoteLineData["tarif_source"];
      tarifSourceId: string | null;
      discountType: CreateDeliveryNoteLineData["discount_type"];
      tauxRemisePct: string;
      remiseFixeTnd: string;
      soumisFodec: boolean;
      tvaId: string;
      tvaCode: string;
      tvaRateBps: number;
    }> = [];

    for (const input of rawLines) {
      const qteRaw = input.qte_livree ?? input.quantite ?? "0";
      const qteMilli = tndStringToMillimesBigInt(qteRaw);
      if (qteMilli <= 0n) {
        throw new AppError(400, "ERR-BL-INVALID-QTY", "La quantité livrée doit être > 0");
      }
      const qteStr = millimesBigIntToTndString(qteMilli);

      const linkedOrderLine = input.commande_ligne_id
        ? orderLineMap?.get(input.commande_ligne_id) ?? null
        : null;

      if (linkedOrderLine) {
        resolvedMeta.push({
          input: {
            ...input,
            article_id: linkedOrderLine.article_id,
            designation_complementaire:
              input.designation_complementaire ?? linkedOrderLine.designation_complementaire
          },
          qteStr,
          code: linkedOrderLine.code_article_snapshot,
          designationFr: linkedOrderLine.designation_snapshot_fr,
          designationAr: linkedOrderLine.designation_snapshot_ar,
          uniteCode: linkedOrderLine.unite_code_snapshot,
          prixUnitaireHt: linkedOrderLine.prix_unitaire_ht,
          tarifSource: linkedOrderLine.tarif_source,
          tarifSourceId: linkedOrderLine.tarif_source_id,
          discountType: linkedOrderLine.discount_type,
          tauxRemisePct: linkedOrderLine.taux_remise_pct,
          remiseFixeTnd: linkedOrderLine.remise_fixe_tnd,
          soumisFodec: linkedOrderLine.soumis_fodec,
          tvaId: linkedOrderLine.tva_id,
          tvaCode: linkedOrderLine.tva_code_snapshot,
          tvaRateBps: percentToBps(linkedOrderLine.taux_tva_theorique)
        });
        continue;
      }

      const articleId = input.article_id;
      if (!articleId) {
        throw new AppError(400, "ERR-BL-ARTICLE-REQUIRED", "L'article est obligatoire");
      }

      const article = await this.salesPricingRepo.findArticleForPricing(ctx.tenantId, articleId);
      if (!article) {
        throw new AppError(404, "ERR-ARTICLE-NOT-FOUND", "Article introuvable dans ce tenant");
      }

      const resolved = await this.salesPricingService.resolve(ctx, {
        client_id: customer.id,
        article_id: articleId,
        date_document: dateLivraison,
        quantite: qteStr
      });

      const prixStr = input.prix_unitaire_ht ?? resolved.prix_unitaire_ht ?? "0.000";
      let tvaId = resolved.tva_id;
      let tvaCode = resolved.tva_code;
      let tvaRateBps = percentToBps(resolved.taux_tva);

      if (input.tva_id && input.tva_id !== resolved.tva_id) {
        const customVat = await this.repo.findVatRateById(ctx.tenantId, input.tva_id);
        if (!customVat) {
          throw new AppError(404, "ERR-VAT-NOT-FOUND", "Taux de TVA introuvable");
        }
        tvaId = customVat.id;
        tvaCode = customVat.code;
        tvaRateBps = percentToBps(customVat.taux);
      }

      const discountType = input.discount_type ?? "PERCENT";
      const tauxRemisePct =
        discountType === "PERCENT"
          ? (input.taux_remise_pct !== undefined
              ? input.taux_remise_pct.toFixed(2)
              : resolved.taux_remise_pct)
          : "0.00";
      const remiseFixeTnd =
        discountType === "FIXED" ? (input.remise_fixe_tnd ?? "0.000") : "0.000";

      resolvedMeta.push({
        input,
        qteStr,
        code: article.code,
        designationFr: resolved.designation_fr,
        designationAr: resolved.designation_ar,
        uniteCode: resolved.unite_code,
        prixUnitaireHt: millimesBigIntToTndString(tndStringToMillimesBigInt(prixStr)),
        tarifSource:
          input.prix_unitaire_ht && input.prix_unitaire_ht !== resolved.prix_unitaire_ht
            ? "MANUEL"
            : resolved.tarif_source,
        tarifSourceId:
          input.prix_unitaire_ht && input.prix_unitaire_ht !== resolved.prix_unitaire_ht
            ? null
            : resolved.tarif_source_id,
        discountType,
        tauxRemisePct,
        remiseFixeTnd,
        soumisFodec: resolved.soumis_fodec,
        tvaId,
        tvaCode,
        tvaRateBps
      });
    }

    const fiscalLines: FiscalLineInput[] = resolvedMeta.map((m, idx) => ({
      line_id: `L-${String(idx + 1)}`,
      quantity: m.qteStr,
      unit_price_ht_millimes: Number(tndStringToMillimesBigInt(m.prixUnitaireHt)),
      discount:
        m.discountType === "FIXED"
          ? { type: "FIXED", value: Number(tndStringToMillimesBigInt(m.remiseFixeTnd)) }
          : m.discountType === "PERCENT"
            ? { type: "PERCENT", value: percentToBps(m.tauxRemisePct) }
            : { type: "NONE", value: 0 },
      fodec_applicable: m.soumisFodec,
      vat_code: m.tvaCode,
      vat_rate_bps: m.tvaRateBps
    }));

    const fiscalResult = calculateDocumentTotals({
      document_type: "DELIVERY_NOTE",
      document_date: dateLivraison,
      tenant_config: {
        currency: "TND",
        fodec_rate_bps: fodecRateBps,
        stamp_duty_millimes: stampDutyMillimes
      },
      customer: buildCustomerFiscalProfile(customer),
      lines: fiscalLines
    });

    const lines: CreateDeliveryNoteLineData[] = resolvedMeta.map((m, idx) => {
      const calc = fiscalResult.lines[idx]!;
      return {
        commande_ligne_id: m.input.commande_ligne_id ?? null,
        ordre: idx + 1,
        article_id: m.input.article_id!,
        code_article_snapshot: m.code,
        designation_snapshot_fr: m.designationFr,
        designation_snapshot_ar: m.designationAr,
        designation_complementaire: m.input.designation_complementaire ?? null,
        unite_code_snapshot: m.uniteCode,
        qte_livree: m.qteStr,
        prix_unitaire_ht: m.prixUnitaireHt,
        tarif_source: m.tarifSource,
        tarif_source_id: m.tarifSourceId,
        discount_type: m.discountType,
        taux_remise_pct: m.tauxRemisePct,
        remise_fixe_tnd: m.remiseFixeTnd,
        soumis_fodec: m.soumisFodec,
        tva_id: m.tvaId,
        tva_code_snapshot: m.tvaCode,
        taux_tva_theorique: bpsToPercentString(calc.theoretical_vat_rate_bps),
        taux_tva_effectif: bpsToPercentString(calc.effective_vat_rate_bps),
        brut_ht: millimesToTndString(calc.gross_ht_millimes),
        montant_remise: millimesToTndString(calc.discount_millimes),
        net_ht: millimesToTndString(calc.net_ht_millimes),
        montant_fodec: millimesToTndString(calc.fodec_millimes),
        base_tva: millimesToTndString(calc.vat_base_millimes),
        montant_tva: millimesToTndString(calc.line_vat_millimes),
        montant_ttc: millimesToTndString(calc.line_ttc_millimes),
        numero_serie_lot: m.input.numero_serie_lot ?? null
      };
    });

    return {
      lines,
      vatBreakdown: fiscalResult.vat_breakdown,
      totals: {
        montant_brut_ht: millimesToTndString(fiscalResult.totals.total_gross_ht_millimes),
        total_remise: millimesToTndString(fiscalResult.totals.total_discount_millimes),
        montant_ht: millimesToTndString(fiscalResult.totals.total_net_ht_millimes),
        montant_fodec: millimesToTndString(fiscalResult.totals.total_fodec_millimes),
        total_base_tva: millimesToTndString(fiscalResult.totals.total_vat_base_millimes),
        montant_tva: millimesToTndString(fiscalResult.totals.total_vat_millimes),
        total_tva_suspendue: millimesToTndString(fiscalResult.totals.total_suspended_vat_millimes),
        montant_ttc: millimesToTndString(fiscalResult.totals.total_ttc_millimes)
      }
    };
  }
}
