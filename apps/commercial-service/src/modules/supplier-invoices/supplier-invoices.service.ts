import crypto from "node:crypto";
import type { Prisma } from "../../generated/prisma/index.js";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import {
  addDaysUtc,
  assertVatSuspensionReferences,
  buildSupplierSnapshot,
  calculatePurchasingDocumentFiscal,
  parseIsoDateStrict,
  type PurchasingFiscalLineInput
} from "../../lib/purchasing-fiscal.js";
import { formatScaled3, parseScaled3 } from "../../lib/stock-cump.js";
import type { StockTx } from "../inventory/inventory.repository.js";
import type { InventoryService } from "../inventory/inventory.service.js";
import type {
  CreateSupplierInvoiceLineRepoInput,
  SupplierInvoiceRecord,
  SupplierInvoicesRepository
} from "./supplier-invoices.repository.js";
import type {
  CreateSupplierInvoiceBody,
  ListSupplierInvoicesQuery,
  UpdateSupplierInvoiceBody
} from "./supplier-invoices.schema.js";

export interface SupplierInvoiceActorContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

export interface SupplierInvoicesListResponseDto {
  data: SupplierInvoiceRecord[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

function isPrismaUniqueError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === "P2002"
  );
}

export class SupplierInvoicesService {
  constructor(
    private readonly repository: SupplierInvoicesRepository,
    private readonly inventoryService: InventoryService,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  async list(
    ctx: SupplierInvoiceActorContext,
    query: ListSupplierInvoicesQuery
  ): Promise<SupplierInvoicesListResponseDto> {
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

  async getById(ctx: SupplierInvoiceActorContext, id: string): Promise<SupplierInvoiceRecord> {
    const invoice = await this.repository.findById(ctx.tenantId, id);
    if (!invoice) {
      throw new AppError(404, "ERR-ACH-INVOICE-NOT-FOUND", "Supplier invoice not found");
    }
    return invoice;
  }

  private async preparePayload(
    tenantId: string,
    body: CreateSupplierInvoiceBody,
    excludeInvoiceId?: string,
    tx?: StockTx
  ) {
    const supplier = await this.repository.findSupplierById(tenantId, body.fournisseur_id, tx);
    if (!supplier) {
      throw new AppError(404, "ERR-FRN-NOT-FOUND", "Supplier not found");
    }
    if (supplier.statut !== "ACTIF") {
      throw new AppError(409, "ERR-FRN-INACTIVE", "Supplier is inactive");
    }

    const normalizedSupplierInvNum = body.numero_facture_fournisseur.trim().toUpperCase();
    const isDuplicate = await this.repository.existsActiveSupplierInvoiceNumber(
      tenantId,
      supplier.id,
      normalizedSupplierInvNum,
      excludeInvoiceId,
      tx
    );
    if (isDuplicate) {
      throw new AppError(
        409,
        "ERR-ACH-DUPLICATE-SUPPLIER-INVOICE",
        `Supplier invoice number "${normalizedSupplierInvNum}" already exists for this supplier`,
        [{ field: "numero_facture_fournisseur", reason: "duplicate" }]
      );
    }

    let depotId: string | null = body.depot_id ?? null;
    if (depotId) {
      const depot = await this.repository.findWarehouseById(tenantId, depotId, tx);
      if (!depot) {
        throw new AppError(404, "ERR-STK-WAREHOUSE-NOT-FOUND", "Warehouse not found");
      }
      if (depot.statut !== "ACTIF") {
        throw new AppError(409, "ERR-STK-WAREHOUSE-INACTIVE", "Warehouse is inactive");
      }
    }

    const brLineIds = Array.from(
      new Set(body.lignes.map((l) => l.br_ligne_id).filter((v): v is string => Boolean(v)))
    );
    const brLines = await this.repository.findBrLinesByIds(tenantId, brLineIds, tx);
    const brLineMap = new Map(brLines.map((l) => [l.id, l]));

    const receiptIdsSet = new Set<string>();
    const brQtyAgg = new Map<string, bigint>();
    const articleIds = new Set<string>();
    const vatIds = new Set<string>();

    for (const line of body.lignes) {
      if (line.br_ligne_id) {
        const brLine = brLineMap.get(line.br_ligne_id);
        if (!brLine) {
          throw new AppError(404, "ERR-ACH-BR-LINE-NOT-FOUND", "Goods receipt line not found");
        }
        if (brLine.fournisseur_id !== supplier.id) {
          throw new AppError(
            400,
            "ERR-ACH-SUPPLIER-MISMATCH",
            "Goods receipt belongs to a different supplier"
          );
        }
        if (brLine.br_statut !== "VALIDE" && brLine.br_statut !== "FACTURE_PARTIELLEMENT") {
          throw new AppError(
            409,
            "ERR-ACH-BR-INVALID-STATUS",
            "Goods receipt must be validated or partially invoiced"
          );
        }
        const prev = brQtyAgg.get(brLine.id) ?? 0n;
        const add = parseScaled3(line.quantite);
        const remaining = parseScaled3(brLine.qte_recue) - parseScaled3(brLine.qte_facturee);
        if (prev + add > remaining) {
          throw new AppError(
            400,
            "ERR-ACH-INVOICE-EXCEEDS-RECEIPT",
            "Invoiced quantity exceeds remaining uninvoiced quantity on goods receipt line",
            [
              { field: "br_ligne_id", reason: brLine.id },
              { field: "restant", reason: formatScaled3(remaining) }
            ]
          );
        }
        brQtyAgg.set(brLine.id, prev + add);
        receiptIdsSet.add(brLine.bon_reception_id);

        const effArt = line.article_id ?? brLine.article_id;
        if (effArt) articleIds.add(effArt);
        vatIds.add(line.tva_id ?? brLine.tva_id);
      } else {
        if (line.article_id) articleIds.add(line.article_id);
        if (line.tva_id) vatIds.add(line.tva_id);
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
      body.vat_suspension_applied ?? supplier.regime_tva === "SUSPENSION";
    const fiscalParams = await this.repository.findFiscalParams(tenantId, tx);

    const fiscalInputs: PurchasingFiscalLineInput[] = [];
    const lineMeta: Array<{
      commande_ligne_id: string | null;
      br_ligne_id: string | null;
      ordre: number;
      article_id: string | null;
      code_article_snapshot: string;
      designation_snapshot_fr: string;
      designation_snapshot_ar: string | null;
      unite_code_snapshot: string;
      quantite: string;
      prix_unitaire_ht: string;
      discount_type: "NONE" | "PERCENT" | "FIXED";
      taux_remise_pct: string;
      remise_fixe_tnd: string;
      soumis_fodec: boolean;
      tva_id: string;
      tva_code_snapshot: string;
    }> = [];

    let hasDirectStockedLine = false;

    body.lignes.forEach((line, idx) => {
      const brLine = line.br_ligne_id ? brLineMap.get(line.br_ligne_id) ?? null : null;
      const effectiveArticleId = line.article_id ?? brLine?.article_id ?? null;
      const art = effectiveArticleId ? articleMap.get(effectiveArticleId) ?? null : null;
      if (effectiveArticleId && !art) {
        throw new AppError(404, "ERR-REF-NOT-FOUND", "Article not found");
      }

      if (!brLine && art && art.mode_gestion_stock !== "NON_STOCKE") {
        hasDirectStockedLine = true;
      }

      const tvaId = line.tva_id ?? brLine?.tva_id ?? art?.tva_defaut_id;
      if (!tvaId) {
        throw new AppError(400, "ERR-REF-VAT-REQUIRED", "VAT rate is required");
      }
      const vat = vatMap.get(tvaId);
      if (!vat) {
        throw new AppError(404, "ERR-REF-NOT-FOUND", "VAT rate not found");
      }

      const qtyNorm = formatScaled3(parseScaled3(line.quantite));
      const priceNorm = formatScaled3(
        parseScaled3(line.prix_unitaire_ht ?? brLine?.prix_unitaire_ht ?? "0.000")
      );
      const discountType = line.discount_type ?? brLine?.discount_type ?? "PERCENT";
      const tauxRemiseNorm = Number(
        line.taux_remise_pct ?? brLine?.taux_remise_pct ?? "0.00"
      ).toFixed(2);
      const remiseFixeNorm = formatScaled3(
        parseScaled3(line.remise_fixe_tnd ?? brLine?.remise_fixe_tnd ?? "0.000")
      );
      const soumisFodec =
        line.soumis_fodec ?? brLine?.soumis_fodec ?? art?.soumis_fodec ?? false;

      const designationFr =
        line.designation_fr?.trim() ||
        brLine?.designation_snapshot_fr ||
        art?.designation_fr ||
        "";
      if (!designationFr) {
        throw new AppError(400, "ERR-ACH-LINE-INVALID", "Line designation is required");
      }

      fiscalInputs.push({
        lineId: `fa-line-${idx + 1}`,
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
        commande_ligne_id: line.commande_ligne_id ?? brLine?.commande_ligne_id ?? null,
        br_ligne_id: brLine?.id ?? null,
        ordre: idx + 1,
        article_id: art?.id ?? null,
        code_article_snapshot: art?.code ?? brLine?.code_article_snapshot ?? "LIBRE",
        designation_snapshot_fr: designationFr,
        designation_snapshot_ar:
          line.designation_ar !== undefined
            ? line.designation_ar
            : (brLine?.designation_snapshot_ar ?? art?.designation_ar ?? null),
        unite_code_snapshot:
          line.unite_code?.trim() || brLine?.unite_code_snapshot || art?.unite_code || "U",
        quantite: qtyNorm,
        prix_unitaire_ht: priceNorm,
        discount_type: discountType,
        taux_remise_pct: tauxRemiseNorm,
        remise_fixe_tnd: remiseFixeNorm,
        soumis_fodec: soumisFodec,
        tva_id: vat.id,
        tva_code_snapshot: vat.code
      });
    });

    if (hasDirectStockedLine && !depotId) {
      const defaultDepot = await this.repository.findDefaultWarehouse(tenantId, tx);
      depotId = defaultDepot?.id ?? null;
    }

    const dateFacture = parseIsoDateStrict(body.date_facture);
    const dateEcheance = body.date_echeance
      ? parseIsoDateStrict(body.date_echeance)
      : addDaysUtc(dateFacture, supplier.delai_paiement_jours);

    const computed = calculatePurchasingDocumentFiscal({
      documentType: "INVOICE",
      documentDateIso: body.date_facture,
      supplierVatRegime: supplier.regime_tva,
      vatSuspensionApplied,
      vatSuspensionCertNumber: body.vat_suspension_cert_number,
      vatSuspensionPoRef: body.vat_suspension_po_ref,
      applyStampDuty: body.timbre_fiscal_applique,
      fiscalParams,
      lines: fiscalInputs
    });

    const repoLines: CreateSupplierInvoiceLineRepoInput[] = lineMeta.map((meta, idx) => {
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

    // Infer commande_id if all BR lines share a single commande_id
    let inferredCommandeId = body.commande_id ?? null;
    if (!inferredCommandeId && brLines.length > 0) {
      const poIds = Array.from(
        new Set(brLines.map((l) => l.commande_id).filter((v): v is string => Boolean(v)))
      );
      if (poIds.length === 1) {
        inferredCommandeId = poIds[0]!;
      }
    }

    return {
      supplier,
      normalizedSupplierInvNum,
      commandeId: inferredCommandeId,
      depotId,
      dateFacture,
      dateEcheance,
      exercice: dateFacture.getUTCFullYear(),
      vatSuspensionApplied: computed.vat_suspension_applied,
      receiptIds: Array.from(receiptIdsSet),
      computed,
      repoLines
    };
  }

  async create(
    ctx: SupplierInvoiceActorContext,
    body: CreateSupplierInvoiceBody
  ): Promise<SupplierInvoiceRecord> {
    const prepared = await this.preparePayload(ctx.tenantId, body);
    const draftNumber = `BROUIL-FA-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    try {
      return await this.repository.createDraft(ctx.tenantId, {
        numero_interne: draftNumber,
        numero_facture_fournisseur: prepared.normalizedSupplierInvNum,
        exercice_comptable: prepared.exercice,
        commande_id: prepared.commandeId,
        fournisseur_id: prepared.supplier.id,
        depot_id: prepared.depotId,
        date_facture: prepared.dateFacture,
        date_echeance: prepared.dateEcheance,
        vat_suspension_applied: prepared.vatSuspensionApplied,
        vat_suspension_cert_number: body.vat_suspension_cert_number?.trim() || null,
        vat_suspension_po_ref: body.vat_suspension_po_ref?.trim() || null,
        timbre_fiscal_applique: prepared.computed.timbre_fiscal_applique,
        timbre_fiscal: prepared.computed.timbre_fiscal,
        montant_brut_ht: prepared.computed.total_brut_ht,
        total_remise: prepared.computed.total_remise,
        montant_ht: prepared.computed.total_net_ht,
        montant_fodec: prepared.computed.total_fodec,
        total_base_tva: prepared.computed.total_base_tva,
        montant_tva: prepared.computed.total_tva,
        total_tva_suspendue: prepared.computed.total_tva_suspendue,
        montant_ttc: prepared.computed.total_ttc,
        net_a_payer_ttc: prepared.computed.net_a_payer_ttc,
        devise: body.devise.toUpperCase(),
        ventilation_tva_json: prepared.computed.vat_breakdown as unknown as Prisma.InputJsonValue,
        fournisseur_snapshot_json: buildSupplierSnapshot(
          prepared.supplier
        ) as Prisma.InputJsonValue,
        notes: body.notes?.trim() || null,
        created_by: ctx.userId,
        receiptIds: prepared.receiptIds,
        lignes: prepared.repoLines
      });
    } catch (err) {
      if (isPrismaUniqueError(err)) {
        throw new AppError(
          409,
          "ERR-ACH-DUPLICATE-SUPPLIER-INVOICE",
          `Supplier invoice number "${prepared.normalizedSupplierInvNum}" already exists for this supplier`
        );
      }
      throw err;
    }
  }

  async update(
    ctx: SupplierInvoiceActorContext,
    id: string,
    body: UpdateSupplierInvoiceBody
  ): Promise<SupplierInvoiceRecord> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "ERR-ACH-INVOICE-NOT-FOUND", "Supplier invoice not found");
    }
    if (existing.statut !== "BROUILLON") {
      throw new AppError(
        409,
        "ERR-ACH-INVOICE-IMMUTABLE",
        "Validated or cancelled supplier invoices are strictly immutable"
      );
    }
    if (body.version_lock !== undefined && body.version_lock !== existing.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Supplier invoice has been modified by another user"
      );
    }

    const prepared = await this.preparePayload(ctx.tenantId, body, id);

    try {
      return await this.repository.updateDraft(ctx.tenantId, id, {
        numero_facture_fournisseur: prepared.normalizedSupplierInvNum,
        exercice_comptable: prepared.exercice,
        commande_id: prepared.commandeId,
        fournisseur_id: prepared.supplier.id,
        depot_id: prepared.depotId,
        date_facture: prepared.dateFacture,
        date_echeance: prepared.dateEcheance,
        vat_suspension_applied: prepared.vatSuspensionApplied,
        vat_suspension_cert_number: body.vat_suspension_cert_number?.trim() || null,
        vat_suspension_po_ref: body.vat_suspension_po_ref?.trim() || null,
        timbre_fiscal_applique: prepared.computed.timbre_fiscal_applique,
        timbre_fiscal: prepared.computed.timbre_fiscal,
        montant_brut_ht: prepared.computed.total_brut_ht,
        total_remise: prepared.computed.total_remise,
        montant_ht: prepared.computed.total_net_ht,
        montant_fodec: prepared.computed.total_fodec,
        total_base_tva: prepared.computed.total_base_tva,
        montant_tva: prepared.computed.total_tva,
        total_tva_suspendue: prepared.computed.total_tva_suspendue,
        montant_ttc: prepared.computed.total_ttc,
        net_a_payer_ttc: prepared.computed.net_a_payer_ttc,
        devise: body.devise.toUpperCase(),
        ventilation_tva_json: prepared.computed.vat_breakdown as unknown as Prisma.InputJsonValue,
        fournisseur_snapshot_json: buildSupplierSnapshot(
          prepared.supplier
        ) as Prisma.InputJsonValue,
        notes: body.notes?.trim() || null,
        updated_by: ctx.userId,
        receiptIds: prepared.receiptIds,
        lignes: prepared.repoLines
      });
    } catch (err) {
      if (isPrismaUniqueError(err)) {
        throw new AppError(
          409,
          "ERR-ACH-DUPLICATE-SUPPLIER-INVOICE",
          `Supplier invoice number "${prepared.normalizedSupplierInvNum}" already exists for this supplier`
        );
      }
      throw err;
    }
  }

  async cancel(ctx: SupplierInvoiceActorContext, id: string): Promise<SupplierInvoiceRecord> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "ERR-ACH-INVOICE-NOT-FOUND", "Supplier invoice not found");
    }
    if (existing.statut !== "BROUILLON") {
      throw new AppError(
        409,
        "ERR-ACH-INVOICE-IMMUTABLE",
        "Validated supplier invoices are strictly immutable; issue a supplier credit note instead"
      );
    }
    return this.repository.cancelDraft(ctx.tenantId, id, ctx.userId);
  }

  async validate(ctx: SupplierInvoiceActorContext, id: string): Promise<SupplierInvoiceRecord> {
    const validated = await this.repository.runInTransaction(async (tx) => {
      const existing = await this.repository.findById(ctx.tenantId, id, tx);
      if (!existing) {
        throw new AppError(404, "ERR-ACH-INVOICE-NOT-FOUND", "Supplier invoice not found");
      }
      if (existing.statut !== "BROUILLON") {
        throw new AppError(
          409,
          "ERR-ACH-INVOICE-IMMUTABLE",
          "Only draft supplier invoices can be validated"
        );
      }

      assertVatSuspensionReferences({
        vatSuspensionApplied: existing.vat_suspension_applied,
        certNumber: existing.vat_suspension_cert_number,
        poRef: existing.vat_suspension_po_ref
      });

      // Re-verify BR lines remaining quantities inside tx
      const brLineIds = Array.from(
        new Set(
          existing.lignes
            .map((l) => l.br_ligne_id)
            .filter((v): v is string => Boolean(v))
        )
      );
      if (brLineIds.length > 0) {
        const brLines = await this.repository.findBrLinesByIds(ctx.tenantId, brLineIds, tx);
        const brLineMap = new Map(brLines.map((l) => [l.id, l]));
        const agg = new Map<string, bigint>();
        for (const line of existing.lignes) {
          if (!line.br_ligne_id) continue;
          const brLine = brLineMap.get(line.br_ligne_id);
          if (!brLine) {
            throw new AppError(404, "ERR-ACH-BR-LINE-NOT-FOUND", "Goods receipt line not found");
          }
          const next = (agg.get(brLine.id) ?? 0n) + parseScaled3(line.quantite);
          const remaining = parseScaled3(brLine.qte_recue) - parseScaled3(brLine.qte_facturee);
          if (next > remaining) {
            throw new AppError(
              400,
              "ERR-ACH-INVOICE-EXCEEDS-RECEIPT",
              "Invoiced quantity exceeds remaining quantity on goods receipt line"
            );
          }
          agg.set(brLine.id, next);
        }
      }

      const legalNumber = await this.repository.allocateNextLegalNumber(
        tx,
        ctx.tenantId,
        existing.exercice_comptable
      );

      // Direct lines (br_ligne_id IS NULL) carrying stocked articles generate ENTREE_ACHAT
      const directArticleIds = Array.from(
        new Set(
          existing.lignes
            .filter((l) => !l.br_ligne_id && l.article_id)
            .map((l) => l.article_id!)
        )
      );
      const directArticles = await this.repository.findArticlesByIds(
        ctx.tenantId,
        directArticleIds,
        tx
      );
      const directArticleMap = new Map(directArticles.map((a) => [a.id, a]));

      const directStockedLines = existing.lignes.filter((l) => {
        if (l.br_ligne_id || !l.article_id) return false;
        const art = directArticleMap.get(l.article_id);
        return Boolean(art && art.mode_gestion_stock !== "NON_STOCKE");
      });

      let resolvedDepotId = existing.depot_id;
      let anyStockMovement = false;
      const invoiceDate = parseIsoDateStrict(existing.date_facture);

      if (directStockedLines.length > 0) {
        if (!resolvedDepotId) {
          const defaultDepot = await this.repository.findDefaultWarehouse(ctx.tenantId, tx);
          if (!defaultDepot) {
            throw new AppError(
              400,
              "ERR-STK-WAREHOUSE-REQUIRED",
              "Warehouse is required for direct supplier invoice with stocked articles"
            );
          }
          resolvedDepotId = defaultDepot.id;
        }

        // Model A period lock + ENTREE_ACHAT for direct stocked lines ONLY (zero double entry!)
        for (const line of directStockedLines) {
          const exec = await this.inventoryService.recordEntry(tx, {
            tenantId: ctx.tenantId,
            userId: ctx.userId,
            depotId: resolvedDepotId,
            articleId: line.article_id!,
            typeMouvement: "ENTREE_ACHAT",
            quantite: line.quantite,
            coutUnitaireTnd: line.cout_unitaire_net_ht_tnd,
            sourceDocType: "SUPPLIER_INVOICE",
            sourceDocId: existing.id,
            sourceDocNumero: legalNumber,
            dateMouvement: invoiceDate
          });
          if (!exec.skipped) {
            anyStockMovement = true;
          }
        }
      }

      const brIncrements = existing.lignes
        .filter((l): l is typeof l & { br_ligne_id: string } => Boolean(l.br_ligne_id))
        .map((l) => ({ brLigneId: l.br_ligne_id, quantite: l.quantite }));

      const poIncrements = existing.lignes
        .filter((l): l is typeof l & { commande_ligne_id: string } =>
          Boolean(l.commande_ligne_id)
        )
        .map((l) => ({ commandeLigneId: l.commande_ligne_id, quantite: l.quantite }));

      await this.repository.incrementInvoicedQuantitiesAndSyncReceipts(
        tx,
        ctx.tenantId,
        brIncrements,
        poIncrements,
        ctx.userId
      );

      return this.repository.markValidated(tx, ctx.tenantId, existing.id, {
        numero_interne: legalNumber,
        depot_id: resolvedDepotId,
        stock_mouvement_genere: anyStockMovement,
        reliquat_tnd: existing.net_a_payer_ttc,
        validated_by: ctx.userId,
        validated_at: new Date()
      });
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.purchase.invoice.validated",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        supplier_invoice_id: validated.id,
        numero_interne: validated.numero_interne,
        numero_facture_fournisseur: validated.numero_facture_fournisseur,
        fournisseur_id: validated.fournisseur_id,
        net_a_payer_ttc: validated.net_a_payer_ttc,
        stock_mouvement_genere: validated.stock_mouvement_genere
      }
    });

    return validated;
  }
}
