import crypto from "node:crypto";
import type { Prisma } from "../../generated/prisma/index.js";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import {
  assertVatSuspensionReferences,
  buildSupplierSnapshot,
  calculatePurchasingDocumentFiscal,
  parseIsoDateStrict,
  type PurchasingFiscalLineInput
} from "../../lib/purchasing-fiscal.js";
import { formatScaled3, parseScaled3 } from "../../lib/stock-cump.js";
import type {
  CreatePurchaseOrderLineRepoInput,
  PurchaseOrderRecord,
  PurchaseOrdersRepository,
  PurchaseOrderTx
} from "./purchase-orders.repository.js";
import type {
  CreatePurchaseOrderBody,
  ListPurchaseOrdersQuery,
  MotifActionBody,
  UpdatePurchaseOrderBody
} from "./purchase-orders.schema.js";

export interface PurchaseOrderActorContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

export interface PurchaseOrdersListResponseDto {
  data: PurchaseOrderRecord[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export class PurchaseOrdersService {
  constructor(
    private readonly repository: PurchaseOrdersRepository,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  async list(
    ctx: PurchaseOrderActorContext,
    query: ListPurchaseOrdersQuery
  ): Promise<PurchaseOrdersListResponseDto> {
    const { items, total } = await this.repository.findAll(ctx.tenantId, {
      ...(query.fournisseur_id ? { fournisseur_id: query.fournisseur_id } : {}),
      ...(query.statut ? { statut: query.statut } : {}),
      ...(query.date_from ? { date_from: query.date_from } : {}),
      ...(query.date_to ? { date_to: query.date_to } : {}),
      ...(query.search ? { search: query.search } : {}),
      page: query.page,
      limit: query.limit
    });

    return {
      data: items,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.limit))
      }
    };
  }

  async getById(ctx: PurchaseOrderActorContext, id: string): Promise<PurchaseOrderRecord> {
    const order = await this.repository.findById(ctx.tenantId, id);
    if (!order) {
      throw new AppError(404, "ERR-ACH-PO-NOT-FOUND", "Purchase order not found");
    }
    return order;
  }

  private async preparePayload(
    tenantId: string,
    body: CreatePurchaseOrderBody,
    tx?: PurchaseOrderTx
  ) {
    const supplier = await this.repository.findSupplierById(tenantId, body.fournisseur_id, tx);
    if (!supplier) {
      throw new AppError(404, "ERR-FRN-NOT-FOUND", "Supplier not found");
    }
    if (supplier.statut !== "ACTIF") {
      throw new AppError(409, "ERR-FRN-INACTIVE", "Supplier is inactive");
    }

    let depotId: string | null = null;
    if (body.depot_id) {
      const depot = await this.repository.findWarehouseById(tenantId, body.depot_id, tx);
      if (!depot) {
        throw new AppError(404, "ERR-STK-WAREHOUSE-NOT-FOUND", "Warehouse not found");
      }
      if (depot.statut !== "ACTIF") {
        throw new AppError(409, "ERR-STK-WAREHOUSE-INACTIVE", "Warehouse is inactive");
      }
      depotId = depot.id;
    } else {
      const defaultDepot = await this.repository.findDefaultWarehouse(tenantId, tx);
      depotId = defaultDepot?.id ?? null;
    }

    const articleIds = Array.from(
      new Set(body.lignes.map((l) => l.article_id).filter((v): v is string => Boolean(v)))
    );
    const articles = await this.repository.findArticlesByIds(tenantId, articleIds, tx);
    const articleMap = new Map(articles.map((a) => [a.id, a]));

    const vatIdsSet = new Set<string>();
    for (const line of body.lignes) {
      if (line.article_id) {
        const art = articleMap.get(line.article_id);
        if (!art) {
          throw new AppError(404, "ERR-REF-NOT-FOUND", "Article not found");
        }
        vatIdsSet.add(line.tva_id ?? art.tva_defaut_id);
      } else {
        if (!line.designation_fr || !line.tva_id) {
          throw new AppError(
            400,
            "ERR-ACH-LINE-INVALID",
            "Free-text purchase line requires designation_fr and tva_id"
          );
        }
        vatIdsSet.add(line.tva_id);
      }
    }

    const vatRates = await this.repository.findVatRatesByIds(
      tenantId,
      Array.from(vatIdsSet),
      tx
    );
    const vatMap = new Map(vatRates.map((v) => [v.id, v]));

    const vatSuspensionApplied =
      body.vat_suspension_applied ?? supplier.regime_tva === "SUSPENSION";

    const fiscalParams = await this.repository.findFiscalParams(tenantId, tx);

    const fiscalInputs: PurchasingFiscalLineInput[] = [];
    const lineMeta: Array<{
      ordre: number;
      article_id: string | null;
      code_article_snapshot: string;
      designation_snapshot_fr: string;
      designation_snapshot_ar: string | null;
      unite_code_snapshot: string;
      qte_commandee: string;
      prix_unitaire_ht: string;
      discount_type: "NONE" | "PERCENT" | "FIXED";
      taux_remise_pct: string;
      remise_fixe_tnd: string;
      soumis_fodec: boolean;
      tva_id: string;
      tva_code_snapshot: string;
    }> = [];

    body.lignes.forEach((line, idx) => {
      const art = line.article_id ? articleMap.get(line.article_id) ?? null : null;
      const tvaId = line.tva_id ?? art?.tva_defaut_id;
      if (!tvaId) {
        throw new AppError(400, "ERR-REF-VAT-REQUIRED", "VAT rate is required");
      }
      const vat = vatMap.get(tvaId);
      if (!vat) {
        throw new AppError(404, "ERR-REF-NOT-FOUND", "VAT rate not found");
      }
      const soumisFodec = line.soumis_fodec ?? art?.soumis_fodec ?? false;
      const qtyNorm = formatScaled3(parseScaled3(line.qte_commandee));
      const priceNorm = formatScaled3(parseScaled3(line.prix_unitaire_ht));
      const remiseFixeNorm = formatScaled3(parseScaled3(line.remise_fixe_tnd ?? "0.000"));
      const tauxRemiseNorm = Number(line.taux_remise_pct ?? "0.00").toFixed(2);
      const lineId = `po-line-${idx + 1}`;

      fiscalInputs.push({
        lineId,
        quantite: qtyNorm,
        prixUnitaireHt: priceNorm,
        discountType: line.discount_type,
        tauxRemisePct: tauxRemiseNorm,
        remiseFixeTnd: remiseFixeNorm,
        soumisFodec,
        tvaCode: vat.code,
        tauxTvaPct: vat.taux
      });

      lineMeta.push({
        ordre: idx + 1,
        article_id: art?.id ?? null,
        code_article_snapshot: art?.code ?? "LIBRE",
        designation_snapshot_fr: line.designation_fr?.trim() || art?.designation_fr || "",
        designation_snapshot_ar:
          line.designation_ar !== undefined
            ? line.designation_ar
            : (art?.designation_ar ?? null),
        unite_code_snapshot: line.unite_code?.trim() || art?.unite_code || "U",
        qte_commandee: qtyNorm,
        prix_unitaire_ht: priceNorm,
        discount_type: line.discount_type,
        taux_remise_pct: tauxRemiseNorm,
        remise_fixe_tnd: remiseFixeNorm,
        soumis_fodec: soumisFodec,
        tva_id: vat.id,
        tva_code_snapshot: vat.code
      });
    });

    const dateCommande = parseIsoDateStrict(body.date_commande);
    const dateLivraisonPrevue = body.date_livraison_prevue
      ? parseIsoDateStrict(body.date_livraison_prevue)
      : null;

    const computed = calculatePurchasingDocumentFiscal({
      documentType: "QUOTE",
      documentDateIso: body.date_commande,
      supplierVatRegime: supplier.regime_tva,
      vatSuspensionApplied,
      vatSuspensionCertNumber: body.vat_suspension_cert_number,
      vatSuspensionPoRef: body.vat_suspension_po_ref,
      applyStampDuty: false,
      fiscalParams,
      lines: fiscalInputs
    });

    const repoLines: CreatePurchaseOrderLineRepoInput[] = lineMeta.map((meta, idx) => {
      const calc = computed.lines[idx]!;
      return {
        ...meta,
        taux_tva_theorique: calc.taux_tva_theorique,
        taux_tva_effectif: calc.taux_tva_effectif,
        brut_ht: calc.brut_ht,
        montant_remise: calc.montant_remise,
        net_ht: calc.net_ht,
        montant_fodec: calc.montant_fodec,
        base_tva: calc.base_tva,
        montant_tva: calc.montant_tva,
        montant_ttc: calc.montant_ttc
      };
    });

    return {
      supplier,
      depotId,
      dateCommande,
      dateLivraisonPrevue,
      exercice: dateCommande.getUTCFullYear(),
      vatSuspensionApplied: computed.vat_suspension_applied,
      computed,
      repoLines
    };
  }

  async create(
    ctx: PurchaseOrderActorContext,
    body: CreatePurchaseOrderBody
  ): Promise<PurchaseOrderRecord> {
    return this.repository.runInTransaction(async (tx) => {
      const prepared = await this.preparePayload(ctx.tenantId, body, tx);
      const numero = await this.repository.allocateNextOrderNumber(
        tx,
        ctx.tenantId,
        prepared.exercice
      );

      return this.repository.create(
        ctx.tenantId,
        {
          numero_commande: numero,
          exercice_comptable: prepared.exercice,
          fournisseur_id: prepared.supplier.id,
          depot_id: prepared.depotId,
          date_commande: prepared.dateCommande,
          date_livraison_prevue: prepared.dateLivraisonPrevue,
          reference_devis_fournisseur: body.reference_devis_fournisseur?.trim() || null,
          vat_suspension_applied: prepared.vatSuspensionApplied,
          vat_suspension_cert_number: body.vat_suspension_cert_number?.trim() || null,
          vat_suspension_po_ref: body.vat_suspension_po_ref?.trim() || null,
          total_brut_ht: prepared.computed.total_brut_ht,
          total_remise: prepared.computed.total_remise,
          total_net_ht: prepared.computed.total_net_ht,
          total_fodec: prepared.computed.total_fodec,
          total_base_tva: prepared.computed.total_base_tva,
          total_tva: prepared.computed.total_tva,
          total_tva_suspendue: prepared.computed.total_tva_suspendue,
          total_ttc: prepared.computed.total_ttc,
          vat_breakdown_json: prepared.computed.vat_breakdown as unknown as Prisma.InputJsonValue,
          fournisseur_snapshot_json: buildSupplierSnapshot(
            prepared.supplier
          ) as Prisma.InputJsonValue,
          notes: body.notes?.trim() || null,
          created_by: ctx.userId,
          lignes: prepared.repoLines
        },
        tx
      );
    });
  }

  async update(
    ctx: PurchaseOrderActorContext,
    id: string,
    body: UpdatePurchaseOrderBody
  ): Promise<PurchaseOrderRecord> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "ERR-ACH-PO-NOT-FOUND", "Purchase order not found");
    }
    if (existing.statut !== "BROUILLON") {
      throw new AppError(
        409,
        "ERR-ACH-PO-INVALID-STATUS",
        "Only draft purchase orders can be updated"
      );
    }
    if (body.version_lock !== undefined && body.version_lock !== existing.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Purchase order has been modified by another user"
      );
    }

    const prepared = await this.preparePayload(ctx.tenantId, body);

    return this.repository.updateDraft(ctx.tenantId, id, {
      exercice_comptable: prepared.exercice,
      fournisseur_id: prepared.supplier.id,
      depot_id: prepared.depotId,
      date_commande: prepared.dateCommande,
      date_livraison_prevue: prepared.dateLivraisonPrevue,
      reference_devis_fournisseur: body.reference_devis_fournisseur?.trim() || null,
      vat_suspension_applied: prepared.vatSuspensionApplied,
      vat_suspension_cert_number: body.vat_suspension_cert_number?.trim() || null,
      vat_suspension_po_ref: body.vat_suspension_po_ref?.trim() || null,
      total_brut_ht: prepared.computed.total_brut_ht,
      total_remise: prepared.computed.total_remise,
      total_net_ht: prepared.computed.total_net_ht,
      total_fodec: prepared.computed.total_fodec,
      total_base_tva: prepared.computed.total_base_tva,
      total_tva: prepared.computed.total_tva,
      total_tva_suspendue: prepared.computed.total_tva_suspendue,
      total_ttc: prepared.computed.total_ttc,
      vat_breakdown_json: prepared.computed.vat_breakdown as unknown as Prisma.InputJsonValue,
      fournisseur_snapshot_json: buildSupplierSnapshot(
        prepared.supplier
      ) as Prisma.InputJsonValue,
      notes: body.notes?.trim() || null,
      updated_by: ctx.userId,
      lignes: prepared.repoLines
    });
  }

  async validate(ctx: PurchaseOrderActorContext, id: string): Promise<PurchaseOrderRecord> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "ERR-ACH-PO-NOT-FOUND", "Purchase order not found");
    }
    if (existing.statut !== "BROUILLON") {
      throw new AppError(
        409,
        "ERR-ACH-PO-INVALID-STATUS",
        "Only draft purchase orders can be validated"
      );
    }
    assertVatSuspensionReferences({
      vatSuspensionApplied: existing.vat_suspension_applied,
      certNumber: existing.vat_suspension_cert_number,
      poRef: existing.vat_suspension_po_ref
    });

    const validated = await this.repository.markValidated(
      ctx.tenantId,
      id,
      ctx.userId,
      new Date()
    );

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.purchase.order.validated",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        purchase_order_id: validated.id,
        numero_commande: validated.numero_commande,
        fournisseur_id: validated.fournisseur_id,
        total_ttc: validated.total_ttc
      }
    });

    return validated;
  }

  async close(
    ctx: PurchaseOrderActorContext,
    id: string,
    body: MotifActionBody
  ): Promise<PurchaseOrderRecord> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "ERR-ACH-PO-NOT-FOUND", "Purchase order not found");
    }
    if (existing.statut !== "VALIDE" && existing.statut !== "RECUE_PARTIELLEMENT") {
      throw new AppError(
        409,
        "ERR-ACH-PO-INVALID-STATUS",
        "Only validated or partially received purchase orders can be closed"
      );
    }

    return this.repository.markClosed(ctx.tenantId, id, ctx.userId, body.motif.trim());
  }

  async cancel(
    ctx: PurchaseOrderActorContext,
    id: string,
    body: MotifActionBody
  ): Promise<PurchaseOrderRecord> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "ERR-ACH-PO-NOT-FOUND", "Purchase order not found");
    }
    if (existing.statut !== "BROUILLON" && existing.statut !== "VALIDE") {
      throw new AppError(
        409,
        "ERR-ACH-PO-INVALID-STATUS",
        "Purchase order cannot be cancelled in its current status"
      );
    }
    const totalReceived = existing.lignes.reduce(
      (acc, l) => acc + parseScaled3(l.qte_recue),
      0n
    );
    const linkedInvoices = await this.repository.countNonCancelledLinkedInvoices(
      ctx.tenantId,
      id
    );
    if (totalReceived > 0n || linkedInvoices > 0) {
      throw new AppError(
        409,
        "ERR-ACH-PO-HAS-RECEIPTS",
        "Cannot cancel purchase order with linked receipts or invoices; use close instead"
      );
    }

    return this.repository.markCancelled(ctx.tenantId, id, ctx.userId, body.motif.trim());
  }
}
