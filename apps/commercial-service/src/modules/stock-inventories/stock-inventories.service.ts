import crypto from "node:crypto";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import {
  calculateValueMillimes,
  formatScaled3,
  parseScaled3
} from "../../lib/stock-cump.js";
import type { InventoryService } from "../inventory/inventory.service.js";
import type {
  CreateInventoryLineRepoInput,
  StockInventoriesRepository,
  StockInventoryRecord,
  UpdateInventoryLineCountRepoInput
} from "./stock-inventories.repository.js";
import type {
  CancelStockInventoryBody,
  CreateStockInventoryBody,
  ListStockInventoriesQuery,
  UpdateInventoryCountsBody
} from "./stock-inventories.schema.js";

export interface StockInventoryActorContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

export interface StockInventoriesListResponseDto {
  data: StockInventoryRecord[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export class StockInventoriesService {
  constructor(
    private readonly repository: StockInventoriesRepository,
    private readonly inventoryService: InventoryService,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  async list(
    ctx: StockInventoryActorContext,
    query: ListStockInventoriesQuery
  ): Promise<StockInventoriesListResponseDto> {
    const { items, total } = await this.repository.findAll(ctx.tenantId, {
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

  async getById(
    ctx: StockInventoryActorContext,
    id: string
  ): Promise<StockInventoryRecord> {
    const inventory = await this.repository.findById(ctx.tenantId, id, {
      includeMovements: true
    });
    if (!inventory) {
      throw new AppError(404, "ERR-STK-INVENTORY-NOT-FOUND", "Stock inventory not found");
    }
    return inventory;
  }

  async create(
    ctx: StockInventoryActorContext,
    body: CreateStockInventoryBody
  ): Promise<StockInventoryRecord> {
    const warehouse = await this.repository.findWarehouseById(ctx.tenantId, body.depot_id);
    if (!warehouse) {
      throw new AppError(404, "ERR-STK-WAREHOUSE-NOT-FOUND", "Warehouse not found");
    }
    if (warehouse.statut !== "ACTIF") {
      throw new AppError(409, "ERR-STK-WAREHOUSE-INACTIVE", "Warehouse is inactive");
    }

    const openExisting = await this.repository.findOpenInventoryForWarehouse(
      ctx.tenantId,
      body.depot_id
    );
    if (openExisting) {
      throw new AppError(
        409,
        "ERR-STK-INVENTORY-ALREADY-OPEN",
        `An open inventory (${openExisting.numero_inventaire}) already exists for this warehouse`,
        [{ field: "depot_id", reason: openExisting.id }]
      );
    }

    const requestedArticleIds =
      body.article_ids && body.article_ids.length > 0
        ? Array.from(new Set(body.article_ids))
        : undefined;

    if (body.portee === "PARTIEL" && (!requestedArticleIds || requestedArticleIds.length === 0)) {
      throw new AppError(
        400,
        "ERR-VALIDATION",
        "Partial inventory requires at least one article_id",
        [{ field: "article_ids", reason: "Required for PARTIEL scope" }]
      );
    }

    const candidates = await this.repository.findCandidateArticlesForWarehouse(
      ctx.tenantId,
      body.depot_id,
      requestedArticleIds
    );

    if (requestedArticleIds) {
      if (candidates.length !== requestedArticleIds.length) {
        throw new AppError(404, "ERR-REF-NOT-FOUND", "One or more articles were not found");
      }
      for (const art of candidates) {
        if (art.mode_gestion_stock === "NON_STOCKE") {
          throw new AppError(
            400,
            "ERR-STK-NON-STOCKED-ARTICLE",
            `Article "${art.code}" is not stock-managed and cannot be inventoried`
          );
        }
      }
    }

    if (candidates.length === 0) {
      throw new AppError(
        400,
        "ERR-VALIDATION",
        "No stock-managed articles found for this inventory"
      );
    }

    const lines: CreateInventoryLineRepoInput[] = candidates.map((art, index) => ({
      ordre: index + 1,
      article_id: art.id,
      code_article_snapshot: art.code,
      designation_snapshot_fr: art.designation_fr,
      designation_snapshot_ar: art.designation_ar,
      unite_code_snapshot: art.unite_code,
      qte_theorique: art.qte_theorique,
      cump_reference_tnd: art.cump_reference_tnd
    }));

    const dateInventaire = new Date(`${body.date_inventaire}T00:00:00.000Z`);
    const exercice = dateInventaire.getUTCFullYear();
    const draftNumber = `BROUIL-INV-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    return this.repository.createDraft(ctx.tenantId, {
      numero_inventaire: draftNumber,
      exercice_comptable: exercice,
      depot_id: body.depot_id,
      portee: body.portee,
      date_inventaire: dateInventaire,
      notes: body.notes?.trim() || null,
      created_by: ctx.userId,
      lignes: lines
    });
  }

  async updateCounts(
    ctx: StockInventoryActorContext,
    id: string,
    body: UpdateInventoryCountsBody
  ): Promise<StockInventoryRecord> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "ERR-STK-INVENTORY-NOT-FOUND", "Stock inventory not found");
    }
    if (existing.statut !== "BROUILLON" && existing.statut !== "EN_COURS") {
      throw new AppError(
        409,
        "ERR-STK-INVENTORY-INVALID-STATUS",
        "Counts can only be updated on BROUILLON or EN_COURS inventories"
      );
    }

    const lineByArticleId = new Map(existing.lignes.map((l) => [l.article_id, l]));
    const updates: UpdateInventoryLineCountRepoInput[] = [];

    for (const inputLine of body.lignes) {
      const target = lineByArticleId.get(inputLine.article_id);
      if (!target) {
        throw new AppError(
          400,
          "ERR-VALIDATION",
          `Article ${inputLine.article_id} is not part of this inventory`
        );
      }

      const qteTheoriqueScaled = parseScaled3(target.qte_theorique);
      const qteCompteeScaled = parseScaled3(inputLine.qte_comptee);
      const ecartScaled = qteCompteeScaled - qteTheoriqueScaled;

      const explicitUnitCost =
        inputLine.cout_unitaire_tnd !== undefined ? inputLine.cout_unitaire_tnd : target.cout_unitaire_tnd;
      const effectiveCostStr = explicitUnitCost ?? target.cump_reference_tnd;
      const effectiveCostMillimes = parseScaled3(effectiveCostStr);
      const valeurEcartMillimes = calculateValueMillimes(ecartScaled, effectiveCostMillimes);

      updates.push({
        lineId: target.id,
        qte_comptee: formatScaled3(qteCompteeScaled),
        ecart: formatScaled3(ecartScaled),
        cout_unitaire_tnd: explicitUnitCost ?? null,
        valeur_ecart_tnd: formatScaled3(valeurEcartMillimes),
        motif_ecart:
          inputLine.motif_ecart !== undefined
            ? inputLine.motif_ecart?.trim() || null
            : target.motif_ecart
      });
    }

    return this.repository.updateLineCounts(ctx.tenantId, id, ctx.userId, updates);
  }

  async cancel(
    ctx: StockInventoryActorContext,
    id: string,
    body: CancelStockInventoryBody
  ): Promise<StockInventoryRecord> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "ERR-STK-INVENTORY-NOT-FOUND", "Stock inventory not found");
    }
    if (existing.statut !== "BROUILLON" && existing.statut !== "EN_COURS") {
      throw new AppError(
        409,
        "ERR-STK-INVENTORY-INVALID-STATUS",
        "Only BROUILLON or EN_COURS inventories can be cancelled"
      );
    }

    return this.repository.cancelInventory(ctx.tenantId, id, ctx.userId, body.motif.trim());
  }

  async validate(
    ctx: StockInventoryActorContext,
    id: string
  ): Promise<StockInventoryRecord> {
    const { inventory, nbLignesEcart } = await this.repository.runInTransaction(async (tx) => {
      const existing = await this.repository.findById(ctx.tenantId, id, { tx });
      if (!existing) {
        throw new AppError(404, "ERR-STK-INVENTORY-NOT-FOUND", "Stock inventory not found");
      }
      if (existing.statut !== "BROUILLON" && existing.statut !== "EN_COURS") {
        throw new AppError(
          409,
          "ERR-STK-INVENTORY-INVALID-STATUS",
          "Only BROUILLON or EN_COURS inventories can be validated"
        );
      }

      const missingCounts = existing.lignes.filter((l) => l.qte_comptee === null);
      if (missingCounts.length > 0) {
        throw new AppError(
          400,
          "ERR-STK-INVENTORY-INCOMPLETE",
          `${missingCounts.length} inventory line(s) do not have a counted quantity yet`,
          missingCounts.slice(0, 10).map((l) => ({
            field: "qte_comptee",
            reason: l.code_article_snapshot
          }))
        );
      }

      const movementDate = new Date(`${existing.date_inventaire}T12:00:00.000Z`);
      await this.inventoryService.assertPeriodNotLocked(tx, ctx.tenantId, movementDate);

      const legalNumber = existing.has_legal_number
        ? existing.numero_inventaire
        : await this.repository.allocateNextLegalNumber(
            tx,
            ctx.tenantId,
            existing.exercice_comptable
          );

      let varianceCount = 0;

      for (const line of existing.lignes) {
        const qteTheoriqueScaled = parseScaled3(line.qte_theorique);
        const qteCompteeScaled = parseScaled3(line.qte_comptee ?? "0.000");
        const ecartScaled = qteCompteeScaled - qteTheoriqueScaled;

        if (ecartScaled === 0n) {
          continue;
        }

        varianceCount += 1;

        if (ecartScaled > 0n) {
          const unitCost = line.cout_unitaire_tnd ?? line.cump_reference_tnd;
          await this.inventoryService.recordEntry(tx, {
            tenantId: ctx.tenantId,
            userId: ctx.userId,
            depotId: existing.depot_id,
            articleId: line.article_id,
            typeMouvement: "INVENTAIRE_PLUS",
            quantite: formatScaled3(ecartScaled),
            coutUnitaireTnd: unitCost,
            sourceDocType: "STOCK_INVENTORY",
            sourceDocId: existing.id,
            sourceDocNumero: legalNumber,
            motif: line.motif_ecart ?? `Régularisation inventaire ${legalNumber}`,
            dateMouvement: movementDate
          });
        } else {
          const absEcartScaled = -ecartScaled;
          await this.inventoryService.recordExit(tx, {
            tenantId: ctx.tenantId,
            userId: ctx.userId,
            depotId: existing.depot_id,
            articleId: line.article_id,
            typeMouvement: "INVENTAIRE_MOINS",
            quantite: formatScaled3(absEcartScaled),
            sourceDocType: "STOCK_INVENTORY",
            sourceDocId: existing.id,
            sourceDocNumero: legalNumber,
            motif: line.motif_ecart ?? `Régularisation inventaire ${legalNumber}`,
            dateMouvement: movementDate
          });
        }
      }

      const validated = await this.repository.markValidated(tx, ctx.tenantId, existing.id, {
        numero_inventaire: legalNumber,
        validated_by: ctx.userId,
        validated_at: new Date()
      });

      const withMovements = await this.repository.findById(ctx.tenantId, validated.id, {
        includeMovements: true,
        tx
      });

      return {
        inventory: withMovements ?? validated,
        nbLignesEcart: varianceCount
      };
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.stock.inventory.validated",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        inventory_id: inventory.id,
        numero_inventaire: inventory.numero_inventaire,
        depot_id: inventory.depot_id,
        nb_lignes_ecart: nbLignesEcart
      }
    });

    return inventory;
  }
}
