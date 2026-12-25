import crypto from "node:crypto";
import type { Prisma } from "../../generated/prisma/index.js";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import {
  buildSupplierSnapshot,
  calculatePurchasingDocumentFiscal,
  parseIsoDateStrict,
  type PurchasingFiscalLineInput
} from "../../lib/purchasing-fiscal.js";
import { formatScaled3, parseScaled3 } from "../../lib/stock-cump.js";
import type { StockTx } from "../inventory/inventory.repository.js";
import type { InventoryService } from "../inventory/inventory.service.js";
import type {
  CreateGoodsReceiptLineRepoInput,
  GoodsReceiptRecord,
  GoodsReceiptsRepository
} from "./goods-receipts.repository.js";
import type {
  CreateGoodsReceiptBody,
  ListGoodsReceiptsQuery,
  UpdateGoodsReceiptBody
} from "./goods-receipts.schema.js";

export interface GoodsReceiptActorContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

export interface GoodsReceiptsListResponseDto {
  data: GoodsReceiptRecord[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export class GoodsReceiptsService {
  constructor(
    private readonly repository: GoodsReceiptsRepository,
    private readonly inventoryService: InventoryService,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  async list(
    ctx: GoodsReceiptActorContext,
    query: ListGoodsReceiptsQuery
  ): Promise<GoodsReceiptsListResponseDto> {
    const { items, total } = await this.repository.findAll(ctx.tenantId, {
      ...(query.fournisseur_id ? { fournisseur_id: query.fournisseur_id } : {}),
      ...(query.commande_id ? { commande_id: query.commande_id } : {}),
      ...(query.depot_id ? { depot_id: query.depot_id } : {}),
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

  async getById(ctx: GoodsReceiptActorContext, id: string): Promise<GoodsReceiptRecord> {
    const receipt = await this.repository.findById(ctx.tenantId, id);
    if (!receipt) {
      throw new AppError(404, "ERR-ACH-BR-NOT-FOUND", "Goods receipt not found");
    }
    return receipt;
  }

  private async preparePayload(
    tenantId: string,
    body: CreateGoodsReceiptBody,
    tx?: StockTx
  ) {
    const supplier = await this.repository.findSupplierById(tenantId, body.fournisseur_id, tx);
    if (!supplier) {
      throw new AppError(404, "ERR-FRN-NOT-FOUND", "Supplier not found");
    }
    if (supplier.statut !== "ACTIF") {
      throw new AppError(409, "ERR-FRN-INACTIVE", "Supplier is inactive");
    }

    let po = null;
    if (body.commande_id) {
      po = await this.repository.findPurchaseOrderForReceipt(tenantId, body.commande_id, tx);
      if (!po) {
        throw new AppError(404, "ERR-ACH-PO-NOT-FOUND", "Purchase order not found");
      }
      if (po.fournisseur_id !== supplier.id) {
        throw new AppError(
          400,
          "ERR-ACH-SUPPLIER-MISMATCH",
          "Purchase order belongs to a different supplier"
        );
      }
      if (po.statut !== "VALIDE" && po.statut !== "RECUE_PARTIELLEMENT") {
        throw new AppError(
          409,
          "ERR-ACH-PO-INVALID-STATUS",
          "Purchase order must be validated or partially received to create a goods receipt"
        );
      }
    }
    const poLineMap = new Map((po?.lignes ?? []).map((l) => [l.id, l]));

    let depotId = body.depot_id ?? po?.depot_id ?? null;
    if (depotId) {
      const depot = await this.repository.findWarehouseById(tenantId, depotId, tx);
      if (!depot) {
        throw new AppError(404, "ERR-STK-WAREHOUSE-NOT-FOUND", "Warehouse not found");
      }
      if (depot.statut !== "ACTIF") {
        throw new AppError(409, "ERR-STK-WAREHOUSE-INACTIVE", "Warehouse is inactive");
      }
    } else {
      const defaultDepot = await this.repository.findDefaultWarehouse(tenantId, tx);
      if (!defaultDepot) {
        throw new AppError(
          400,
          "ERR-STK-WAREHOUSE-REQUIRED",
          "Warehouse is required for goods receipt"
        );
      }
      depotId = defaultDepot.id;
    }

    const articleIds = new Set<string>();
    const vatIds = new Set<string>();
    const poQtyAgg = new Map<string, bigint>();

    for (const line of body.lignes) {
      const poLine = line.commande_ligne_id ? poLineMap.get(line.commande_ligne_id) ?? null : null;
      if (line.commande_ligne_id && !poLine) {
        throw new AppError(
          404,
          "ERR-ACH-PO-LINE-NOT-FOUND",
          "Referenced purchase order line not found"
        );
      }
      if (poLine) {
        const prev = poQtyAgg.get(poLine.id) ?? 0n;
        const add = parseScaled3(line.qte_recue);
        const remaining = parseScaled3(poLine.qte_commandee) - parseScaled3(poLine.qte_recue);
        if (prev + add > remaining) {
          throw new AppError(
            400,
            "ERR-ACH-RECEIPT-EXCEEDS-PO",
            `Received quantity exceeds remaining quantity on purchase order line`,
            [
              { field: "commande_ligne_id", reason: poLine.id },
              { field: "restant", reason: formatScaled3(remaining) }
            ]
          );
        }
        poQtyAgg.set(poLine.id, prev + add);
      }

      const effectiveArticleId = line.article_id ?? poLine?.article_id ?? null;
      if (effectiveArticleId) {
        articleIds.add(effectiveArticleId);
      }
      const effectiveTvaId = line.tva_id ?? poLine?.tva_id;
      if (effectiveTvaId) {
        vatIds.add(effectiveTvaId);
      }
    }

    const articles = await this.repository.findArticlesByIds(
      tenantId,
      Array.from(articleIds),
      tx
    );
    const articleMap = new Map(articles.map((a) => [a.id, a]));
    for (const a of articles) {
      vatIds.add(a.tva_defaut_id);
    }

    const vatRates = await this.repository.findVatRatesByIds(
      tenantId,
      Array.from(vatIds),
      tx
    );
    const vatMap = new Map(vatRates.map((v) => [v.id, v]));

    const vatSuspensionApplied =
      body.vat_suspension_applied ??
      po?.vat_suspension_applied ??
      supplier.regime_tva === "SUSPENSION";
    const vatCert =
      body.vat_suspension_cert_number !== undefined
        ? body.vat_suspension_cert_number
        : (po?.vat_suspension_cert_number ?? null);
    const vatPoRef =
      body.vat_suspension_po_ref !== undefined
        ? body.vat_suspension_po_ref
        : (po?.vat_suspension_po_ref ?? null);

    const fiscalParams = await this.repository.findFiscalParams(tenantId, tx);

    const fiscalInputs: PurchasingFiscalLineInput[] = [];
    const lineMeta: Array<{
      commande_ligne_id: string | null;
      ordre: number;
      article_id: string | null;
      code_article_snapshot: string;
      designation_snapshot_fr: string;
      designation_snapshot_ar: string | null;
      unite_code_snapshot: string;
      qte_recue: string;
      prix_unitaire_ht: string;
      discount_type: "NONE" | "PERCENT" | "FIXED";
      taux_remise_pct: string;
      remise_fixe_tnd: string;
      soumis_fodec: boolean;
      tva_id: string;
      tva_code_snapshot: string;
    }> = [];

    body.lignes.forEach((line, idx) => {
      const poLine = line.commande_ligne_id ? poLineMap.get(line.commande_ligne_id) ?? null : null;
      const effectiveArticleId = line.article_id ?? poLine?.article_id ?? null;
      const art = effectiveArticleId ? articleMap.get(effectiveArticleId) ?? null : null;
      if (effectiveArticleId && !art) {
        throw new AppError(404, "ERR-REF-NOT-FOUND", "Article not found");
      }

      const tvaId = line.tva_id ?? poLine?.tva_id ?? art?.tva_defaut_id;
      if (!tvaId) {
        throw new AppError(400, "ERR-REF-VAT-REQUIRED", "VAT rate is required");
      }
      const vat = vatMap.get(tvaId);
      if (!vat) {
        throw new AppError(404, "ERR-REF-NOT-FOUND", "VAT rate not found");
      }

      const qtyNorm = formatScaled3(parseScaled3(line.qte_recue));
      const priceNorm = formatScaled3(
        parseScaled3(line.prix_unitaire_ht ?? poLine?.prix_unitaire_ht ?? "0.000")
      );
      const discountType = line.discount_type ?? poLine?.discount_type ?? "PERCENT";
      const tauxRemiseNorm = Number(
        line.taux_remise_pct ?? poLine?.taux_remise_pct ?? "0.00"
      ).toFixed(2);
      const remiseFixeNorm = formatScaled3(
        parseScaled3(line.remise_fixe_tnd ?? poLine?.remise_fixe_tnd ?? "0.000")
      );
      const soumisFodec =
        line.soumis_fodec ?? poLine?.soumis_fodec ?? art?.soumis_fodec ?? false;

      const designationFr =
        line.designation_fr?.trim() ||
        poLine?.designation_snapshot_fr ||
        art?.designation_fr ||
        "";
      if (!designationFr) {
        throw new AppError(400, "ERR-ACH-LINE-INVALID", "Line designation is required");
      }

      fiscalInputs.push({
        lineId: `br-line-${idx + 1}`,
        quantite: qtyNorm,
        prixUnitaireHt: priceNorm,
        discountType,
        tauxRemisePct: tauxRemiseNorm,
        remiseFixeTnd: remiseFixeNorm,
        soumisFodec,
        tvaCode: vat.code,
        tauxTvaPct: vat.taux
      });

      lineMeta.push({
        commande_ligne_id: poLine?.id ?? null,
        ordre: idx + 1,
        article_id: art?.id ?? null,
        code_article_snapshot: art?.code ?? poLine?.code_article_snapshot ?? "LIBRE",
        designation_snapshot_fr: designationFr,
        designation_snapshot_ar:
          line.designation_ar !== undefined
            ? line.designation_ar
            : (poLine?.designation_snapshot_ar ?? art?.designation_ar ?? null),
        unite_code_snapshot:
          line.unite_code?.trim() || poLine?.unite_code_snapshot || art?.unite_code || "U",
        qte_recue: qtyNorm,
        prix_unitaire_ht: priceNorm,
        discount_type: discountType,
        taux_remise_pct: tauxRemiseNorm,
        remise_fixe_tnd: remiseFixeNorm,
        soumis_fodec: soumisFodec,
        tva_id: vat.id,
        tva_code_snapshot: vat.code
      });
    });

    const dateReception = parseIsoDateStrict(body.date_reception);
    const computed = calculatePurchasingDocumentFiscal({
      documentType: "DELIVERY_NOTE",
      documentDateIso: body.date_reception,
      supplierVatRegime: supplier.regime_tva,
      vatSuspensionApplied,
      vatSuspensionCertNumber: vatCert,
      vatSuspensionPoRef: vatPoRef,
      applyStampDuty: false,
      fiscalParams,
      lines: fiscalInputs
    });

    const repoLines: CreateGoodsReceiptLineRepoInput[] = lineMeta.map((meta, idx) => {
      const calc = computed.lines[idx]!;
      return {
        ...meta,
        cout_unitaire_net_ht_tnd: calc.cout_unitaire_net_ht_tnd,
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
      po,
      depotId,
      dateReception,
      exercice: dateReception.getUTCFullYear(),
      vatSuspensionApplied: computed.vat_suspension_applied,
      vatCert: vatCert?.trim() || null,
      vatPoRef: vatPoRef?.trim() || null,
      computed,
      repoLines
    };
  }

  async create(
    ctx: GoodsReceiptActorContext,
    body: CreateGoodsReceiptBody
  ): Promise<GoodsReceiptRecord> {
    const prepared = await this.preparePayload(ctx.tenantId, body);
    const draftNumber = `BROUIL-BR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    return this.repository.createDraft(ctx.tenantId, {
      numero_br: draftNumber,
      exercice_comptable: prepared.exercice,
      commande_id: prepared.po?.id ?? null,
      fournisseur_id: prepared.supplier.id,
      depot_id: prepared.depotId,
      date_reception: prepared.dateReception,
      reference_bl_fournisseur: body.reference_bl_fournisseur?.trim() || null,
      vat_suspension_applied: prepared.vatSuspensionApplied,
      vat_suspension_cert_number: prepared.vatCert,
      vat_suspension_po_ref: prepared.vatPoRef,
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
    });
  }

  async update(
    ctx: GoodsReceiptActorContext,
    id: string,
    body: UpdateGoodsReceiptBody
  ): Promise<GoodsReceiptRecord> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "ERR-ACH-BR-NOT-FOUND", "Goods receipt not found");
    }
    if (existing.statut !== "BROUILLON") {
      throw new AppError(
        409,
        "ERR-ACH-BR-IMMUTABLE",
        "Only draft goods receipts can be updated"
      );
    }
    if (body.version_lock !== undefined && body.version_lock !== existing.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Goods receipt has been modified by another user"
      );
    }

    const prepared = await this.preparePayload(ctx.tenantId, body);

    return this.repository.updateDraft(ctx.tenantId, id, {
      exercice_comptable: prepared.exercice,
      commande_id: prepared.po?.id ?? null,
      fournisseur_id: prepared.supplier.id,
      depot_id: prepared.depotId,
      date_reception: prepared.dateReception,
      reference_bl_fournisseur: body.reference_bl_fournisseur?.trim() || null,
      vat_suspension_applied: prepared.vatSuspensionApplied,
      vat_suspension_cert_number: prepared.vatCert,
      vat_suspension_po_ref: prepared.vatPoRef,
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

  async cancel(ctx: GoodsReceiptActorContext, id: string): Promise<GoodsReceiptRecord> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "ERR-ACH-BR-NOT-FOUND", "Goods receipt not found");
    }
    if (existing.statut !== "BROUILLON") {
      throw new AppError(
        409,
        "ERR-ACH-BR-IMMUTABLE",
        "Validated goods receipts are immutable; use a supplier credit note with stock return"
      );
    }
    return this.repository.cancelDraft(ctx.tenantId, id, ctx.userId);
  }

  async validate(ctx: GoodsReceiptActorContext, id: string): Promise<GoodsReceiptRecord> {
    const validated = await this.repository.runInTransaction(async (tx) => {
      const existing = await this.repository.findById(ctx.tenantId, id, tx);
      if (!existing) {
        throw new AppError(404, "ERR-ACH-BR-NOT-FOUND", "Goods receipt not found");
      }
      if (existing.statut !== "BROUILLON") {
        throw new AppError(
          409,
          "ERR-ACH-BR-INVALID-STATUS",
          "Only draft goods receipts can be validated"
        );
      }

      const receiptDate = parseIsoDateStrict(existing.date_reception);
      // Period lock check upfront (Model A)
      await this.inventoryService.assertPeriodNotLocked(tx, ctx.tenantId, receiptDate);

      // Re-verify PO remaining quantities inside transaction
      if (existing.commande_id) {
        const po = await this.repository.findPurchaseOrderForReceipt(
          ctx.tenantId,
          existing.commande_id,
          tx
        );
        if (!po) {
          throw new AppError(404, "ERR-ACH-PO-NOT-FOUND", "Purchase order not found");
        }
        if (po.statut !== "VALIDE" && po.statut !== "RECUE_PARTIELLEMENT") {
          throw new AppError(
            409,
            "ERR-ACH-PO-INVALID-STATUS",
            "Purchase order is no longer receivable"
          );
        }
        const poLineMap = new Map(po.lignes.map((l) => [l.id, l]));
        const agg = new Map<string, bigint>();
        for (const line of existing.lignes) {
          if (!line.commande_ligne_id) continue;
          const poLine = poLineMap.get(line.commande_ligne_id);
          if (!poLine) {
            throw new AppError(404, "ERR-ACH-PO-LINE-NOT-FOUND", "PO line not found");
          }
          const nextTotal = (agg.get(poLine.id) ?? 0n) + parseScaled3(line.qte_recue);
          const remaining = parseScaled3(poLine.qte_commandee) - parseScaled3(poLine.qte_recue);
          if (nextTotal > remaining) {
            throw new AppError(
              400,
              "ERR-ACH-RECEIPT-EXCEEDS-PO",
              "Received quantity exceeds remaining quantity on purchase order line"
            );
          }
          agg.set(poLine.id, nextTotal);
        }
      }

      const legalNumber = await this.repository.allocateNextLegalNumber(
        tx,
        ctx.tenantId,
        existing.exercice_comptable
      );

      let anyStockMovement = false;
      for (const line of existing.lignes) {
        if (!line.article_id) continue;
        const exec = await this.inventoryService.recordEntry(tx, {
          tenantId: ctx.tenantId,
          userId: ctx.userId,
          depotId: existing.depot_id,
          articleId: line.article_id,
          typeMouvement: "ENTREE_ACHAT",
          quantite: line.qte_recue,
          coutUnitaireTnd: line.cout_unitaire_net_ht_tnd,
          sourceDocType: "GOODS_RECEIPT",
          sourceDocId: existing.id,
          sourceDocNumero: legalNumber,
          dateMouvement: receiptDate
        });
        if (!exec.skipped) {
          anyStockMovement = true;
        }
      }

      if (existing.commande_id) {
        const increments = existing.lignes
          .filter((l): l is typeof l & { commande_ligne_id: string } =>
            Boolean(l.commande_ligne_id)
          )
          .map((l) => ({
            commandeLigneId: l.commande_ligne_id,
            qteRecue: l.qte_recue
          }));
        if (increments.length > 0) {
          await this.repository.incrementPoReceivedQuantitiesAndSyncStatus(
            tx,
            ctx.tenantId,
            existing.commande_id,
            increments,
            ctx.userId
          );
        }
      }

      return this.repository.markValidated(tx, ctx.tenantId, existing.id, {
        numero_br: legalNumber,
        stock_mouvement_genere: anyStockMovement,
        validated_by: ctx.userId,
        validated_at: new Date()
      });
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.purchase.receipt.validated",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        goods_receipt_id: validated.id,
        numero_br: validated.numero_br,
        fournisseur_id: validated.fournisseur_id,
        depot_id: validated.depot_id,
        commande_id: validated.commande_id,
        total_net_ht: validated.total_net_ht,
        total_ttc: validated.total_ttc,
        stock_mouvement_genere: validated.stock_mouvement_genere
      }
    });

    return validated;
  }
}
