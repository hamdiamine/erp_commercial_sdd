import crypto from "node:crypto";
import type {
  StockMovementType,
  StockSourceDocType
} from "../../generated/prisma/index.js";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import {
  calculateNewCumpMillimes,
  calculateValueMillimes,
  formatScaled3,
  parseScaled3
} from "../../lib/stock-cump.js";
import type {
  InventoryRepository,
  LockedStockLevelRow,
  StockArticleInfo,
  StockLevelListRecord,
  StockMovementRecord,
  StockTx
} from "./inventory.repository.js";
import type {
  CreateStockAdjustmentBody,
  ListStockLevelsQuery,
  ListStockMovementsQuery
} from "./inventory.schema.js";

export interface InventoryActorContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

export type EffectiveNegativeStockPolicy = "BLOQUE" | "ALERTE" | "AUTORISE";

export interface StockWarningDto {
  code: "WARN-STK-NEGATIVE-STOCK";
  article_id: string;
  depot_id: string;
  stock_apres: string;
}

export interface RecordEntryParams {
  tenantId: string;
  userId: string;
  depotId: string;
  articleId: string;
  typeMouvement: StockMovementType;
  quantite: string;
  coutUnitaireTnd?: string;
  sourceDocType: StockSourceDocType;
  sourceDocId?: string | null;
  sourceDocNumero?: string | null;
  motif?: string | null;
  dateMouvement?: Date;
}

export interface RecordExitParams {
  tenantId: string;
  userId: string;
  depotId: string;
  articleId: string;
  typeMouvement: StockMovementType;
  quantite: string;
  sourceDocType: StockSourceDocType;
  sourceDocId?: string | null;
  sourceDocNumero?: string | null;
  motif?: string | null;
  dateMouvement?: Date;
}

export interface ReserveStockParams {
  tenantId: string;
  depotId: string;
  articleId: string;
  quantite: string;
}

export interface StockMovementExecutionResult {
  skipped: boolean;
  movement: StockMovementRecord | null;
  stockLevel: LockedStockLevelRow | null;
  warnings: StockWarningDto[];
}

export interface StockLevelsListResponseDto {
  data: StockLevelListRecord[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
  total_valeur_stock_tnd: string;
  kpis: {
    nb_articles_stockes: number;
    nb_sous_seuil: number;
    nb_rupture_ou_negatif: number;
  };
}

export interface StockMovementsListResponseDto {
  data: StockMovementRecord[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

/**
 * Reusable transactional StockEngine + Inventory REST service.
 * All write engine primitives accept `tx: StockTx` so Lots 1B, 1C, and 1D can compose
 * stock movements atomically inside their own document validation transactions.
 */
export class InventoryService {
  constructor(
    private readonly repository: InventoryRepository,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  async resolveNegativeStockPolicy(
    tx: StockTx,
    tenantId: string,
    article: Pick<StockArticleInfo, "politique_stock_negatif">
  ): Promise<EffectiveNegativeStockPolicy> {
    if (article.politique_stock_negatif !== "HERITE_TENANT") {
      return article.politique_stock_negatif;
    }
    return this.repository.findTenantNegativeStockPolicy(tenantId, tx);
  }

  async recordEntry(
    tx: StockTx,
    params: RecordEntryParams
  ): Promise<StockMovementExecutionResult> {
    const article = await this.repository.findArticleForStock(
      params.tenantId,
      params.articleId,
      tx
    );
    if (!article) {
      throw new AppError(404, "ERR-REF-NOT-FOUND", "Article not found");
    }
    if (article.mode_gestion_stock === "NON_STOCKE") {
      return { skipped: true, movement: null, stockLevel: null, warnings: [] };
    }

    const warehouse = await this.repository.findWarehouseForStock(
      params.tenantId,
      params.depotId,
      tx
    );
    if (!warehouse) {
      throw new AppError(404, "ERR-STK-WAREHOUSE-NOT-FOUND", "Warehouse not found");
    }
    if (warehouse.statut !== "ACTIF") {
      throw new AppError(409, "ERR-STK-WAREHOUSE-INACTIVE", "Warehouse is inactive");
    }

    const qtyScaled = parseScaled3(params.quantite);
    if (qtyScaled <= 0n) {
      throw new AppError(400, "ERR-STK-INVALID-QUANTITY", "Quantity must be strictly positive");
    }

    const locked = await this.repository.ensureAndLockStockLevel(
      params.tenantId,
      params.depotId,
      params.articleId,
      tx
    );

    const stockBeforeScaled = parseScaled3(locked.qte_physique);
    const reservedScaled = parseScaled3(locked.qte_reservee);
    const cumpBeforeMillimes = parseScaled3(locked.cump_tnd);

    let unitCostMillimes: bigint;
    if (params.coutUnitaireTnd !== undefined) {
      unitCostMillimes = parseScaled3(params.coutUnitaireTnd);
    } else if (cumpBeforeMillimes > 0n) {
      unitCostMillimes = cumpBeforeMillimes;
    } else {
      throw new AppError(
        400,
        "ERR-STK-UNIT-COST-REQUIRED",
        "Unit cost is required for stock entry when current CUMP is 0.000 TND"
      );
    }

    const newCumpMillimes = calculateNewCumpMillimes({
      stockBeforeScaled,
      cumpBeforeMillimes,
      qtyInScaled: qtyScaled,
      unitCostInMillimes: unitCostMillimes
    });

    const newPhysicalScaled = stockBeforeScaled + qtyScaled;
    const newAvailableScaled = newPhysicalScaled - reservedScaled;
    const totalValueMillimes = calculateValueMillimes(qtyScaled, unitCostMillimes);
    const movementDate = params.dateMouvement ?? new Date();

    const movement = await this.repository.createStockMovement(
      params.tenantId,
      {
        depot_id: params.depotId,
        article_id: params.articleId,
        type_mouvement: params.typeMouvement,
        sens: "ENTREE",
        quantite: formatScaled3(qtyScaled),
        cout_unitaire_tnd: formatScaled3(unitCostMillimes),
        valeur_totale_tnd: formatScaled3(totalValueMillimes),
        cump_apres_tnd: formatScaled3(newCumpMillimes),
        stock_apres: formatScaled3(newPhysicalScaled),
        source_doc_type: params.sourceDocType,
        source_doc_id: params.sourceDocId ?? null,
        source_doc_numero: params.sourceDocNumero ?? null,
        motif: params.motif ?? null,
        date_mouvement: movementDate,
        created_by: params.userId
      },
      tx
    );

    const updatedLevel = await this.repository.updateStockLevel(
      params.tenantId,
      locked.id,
      {
        qte_physique: formatScaled3(newPhysicalScaled),
        qte_reservee: formatScaled3(reservedScaled),
        qte_disponible: formatScaled3(newAvailableScaled),
        cump_tnd: formatScaled3(newCumpMillimes),
        derniere_entree_at: movementDate
      },
      tx
    );

    return {
      skipped: false,
      movement,
      stockLevel: updatedLevel,
      warnings: []
    };
  }

  async recordExit(
    tx: StockTx,
    params: RecordExitParams
  ): Promise<StockMovementExecutionResult> {
    const article = await this.repository.findArticleForStock(
      params.tenantId,
      params.articleId,
      tx
    );
    if (!article) {
      throw new AppError(404, "ERR-REF-NOT-FOUND", "Article not found");
    }
    if (article.mode_gestion_stock === "NON_STOCKE") {
      return { skipped: true, movement: null, stockLevel: null, warnings: [] };
    }

    const warehouse = await this.repository.findWarehouseForStock(
      params.tenantId,
      params.depotId,
      tx
    );
    if (!warehouse) {
      throw new AppError(404, "ERR-STK-WAREHOUSE-NOT-FOUND", "Warehouse not found");
    }
    if (warehouse.statut !== "ACTIF") {
      throw new AppError(409, "ERR-STK-WAREHOUSE-INACTIVE", "Warehouse is inactive");
    }

    const qtyScaled = parseScaled3(params.quantite);
    if (qtyScaled <= 0n) {
      throw new AppError(400, "ERR-STK-INVALID-QUANTITY", "Quantity must be strictly positive");
    }

    const locked = await this.repository.ensureAndLockStockLevel(
      params.tenantId,
      params.depotId,
      params.articleId,
      tx
    );

    const stockBeforeScaled = parseScaled3(locked.qte_physique);
    const reservedScaled = parseScaled3(locked.qte_reservee);
    const availableBeforeScaled = parseScaled3(locked.qte_disponible);
    const cumpBeforeMillimes = parseScaled3(locked.cump_tnd);

    const projectedPhysicalScaled = stockBeforeScaled - qtyScaled;
    const projectedAvailableScaled = availableBeforeScaled - qtyScaled;
    const warnings: StockWarningDto[] = [];

    if (projectedAvailableScaled < 0n || projectedPhysicalScaled < 0n) {
      const policy = await this.resolveNegativeStockPolicy(tx, params.tenantId, article);
      if (policy === "BLOQUE") {
        const deficit = -projectedAvailableScaled > 0n
          ? -projectedAvailableScaled
          : -projectedPhysicalScaled;
        throw new AppError(
          409,
          "ERR-STK-INSUFFICIENT-STOCK",
          `Insufficient stock for article "${article.code}" in warehouse "${warehouse.code}"`,
          [
            { field: "article_id", reason: article.id },
            { field: "depot_id", reason: warehouse.id },
            { field: "disponible", reason: formatScaled3(availableBeforeScaled) },
            { field: "demande", reason: formatScaled3(qtyScaled) },
            { field: "manquant", reason: formatScaled3(deficit) }
          ]
        );
      }
      if (policy === "ALERTE") {
        warnings.push({
          code: "WARN-STK-NEGATIVE-STOCK",
          article_id: article.id,
          depot_id: warehouse.id,
          stock_apres: formatScaled3(projectedPhysicalScaled)
        });
      }
    }

    const totalValueMillimes = calculateValueMillimes(qtyScaled, cumpBeforeMillimes);
    const movementDate = params.dateMouvement ?? new Date();

    const movement = await this.repository.createStockMovement(
      params.tenantId,
      {
        depot_id: params.depotId,
        article_id: params.articleId,
        type_mouvement: params.typeMouvement,
        sens: "SORTIE",
        quantite: formatScaled3(qtyScaled),
        cout_unitaire_tnd: formatScaled3(cumpBeforeMillimes),
        valeur_totale_tnd: formatScaled3(totalValueMillimes),
        cump_apres_tnd: formatScaled3(cumpBeforeMillimes),
        stock_apres: formatScaled3(projectedPhysicalScaled),
        source_doc_type: params.sourceDocType,
        source_doc_id: params.sourceDocId ?? null,
        source_doc_numero: params.sourceDocNumero ?? null,
        motif: params.motif ?? null,
        date_mouvement: movementDate,
        created_by: params.userId
      },
      tx
    );

    const updatedLevel = await this.repository.updateStockLevel(
      params.tenantId,
      locked.id,
      {
        qte_physique: formatScaled3(projectedPhysicalScaled),
        qte_reservee: formatScaled3(reservedScaled),
        qte_disponible: formatScaled3(projectedPhysicalScaled - reservedScaled),
        cump_tnd: formatScaled3(cumpBeforeMillimes),
        derniere_sortie_at: movementDate
      },
      tx
    );

    return {
      skipped: false,
      movement,
      stockLevel: updatedLevel,
      warnings
    };
  }

  async reserveStock(
    tx: StockTx,
    params: ReserveStockParams
  ): Promise<{ skipped: boolean; stockLevel: LockedStockLevelRow | null }> {
    const article = await this.repository.findArticleForStock(
      params.tenantId,
      params.articleId,
      tx
    );
    if (!article) {
      throw new AppError(404, "ERR-REF-NOT-FOUND", "Article not found");
    }
    if (article.mode_gestion_stock === "NON_STOCKE") {
      return { skipped: true, stockLevel: null };
    }

    const qtyScaled = parseScaled3(params.quantite);
    if (qtyScaled <= 0n) {
      throw new AppError(400, "ERR-STK-INVALID-QUANTITY", "Quantity must be strictly positive");
    }

    const locked = await this.repository.ensureAndLockStockLevel(
      params.tenantId,
      params.depotId,
      params.articleId,
      tx
    );
    const physicalScaled = parseScaled3(locked.qte_physique);
    const newReservedScaled = parseScaled3(locked.qte_reservee) + qtyScaled;
    const newAvailableScaled = physicalScaled - newReservedScaled;

    const updatedLevel = await this.repository.updateStockLevel(
      params.tenantId,
      locked.id,
      {
        qte_physique: formatScaled3(physicalScaled),
        qte_reservee: formatScaled3(newReservedScaled),
        qte_disponible: formatScaled3(newAvailableScaled),
        cump_tnd: locked.cump_tnd
      },
      tx
    );

    return { skipped: false, stockLevel: updatedLevel };
  }

  async releaseReservation(
    tx: StockTx,
    params: ReserveStockParams
  ): Promise<{ skipped: boolean; stockLevel: LockedStockLevelRow | null }> {
    const article = await this.repository.findArticleForStock(
      params.tenantId,
      params.articleId,
      tx
    );
    if (!article) {
      throw new AppError(404, "ERR-REF-NOT-FOUND", "Article not found");
    }
    if (article.mode_gestion_stock === "NON_STOCKE") {
      return { skipped: true, stockLevel: null };
    }

    const qtyScaled = parseScaled3(params.quantite);
    if (qtyScaled <= 0n) {
      throw new AppError(400, "ERR-STK-INVALID-QUANTITY", "Quantity must be strictly positive");
    }

    const locked = await this.repository.ensureAndLockStockLevel(
      params.tenantId,
      params.depotId,
      params.articleId,
      tx
    );
    const physicalScaled = parseScaled3(locked.qte_physique);
    const currentReservedScaled = parseScaled3(locked.qte_reservee);
    const newReservedScaled =
      currentReservedScaled > qtyScaled ? currentReservedScaled - qtyScaled : 0n;
    const newAvailableScaled = physicalScaled - newReservedScaled;

    const updatedLevel = await this.repository.updateStockLevel(
      params.tenantId,
      locked.id,
      {
        qte_physique: formatScaled3(physicalScaled),
        qte_reservee: formatScaled3(newReservedScaled),
        qte_disponible: formatScaled3(newAvailableScaled),
        cump_tnd: locked.cump_tnd
      },
      tx
    );

    return { skipped: false, stockLevel: updatedLevel };
  }

  async listStockLevels(
    ctx: InventoryActorContext,
    query: ListStockLevelsQuery
  ): Promise<StockLevelsListResponseDto> {
    const result = await this.repository.findStockLevels(ctx.tenantId, {
      ...(query.depot_id ? { depot_id: query.depot_id } : {}),
      ...(query.article_id ? { article_id: query.article_id } : {}),
      ...(query.search ? { search: query.search } : {}),
      ...(query.alert_only !== undefined ? { alert_only: query.alert_only } : {}),
      ...(query.non_zero_only !== undefined ? { non_zero_only: query.non_zero_only } : {}),
      page: query.page,
      limit: query.limit
    });

    return {
      data: result.items,
      meta: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        total_pages: Math.max(1, Math.ceil(result.total / query.limit))
      },
      total_valeur_stock_tnd: result.total_valeur_stock_tnd,
      kpis: result.kpis
    };
  }

  async listStockMovements(
    ctx: InventoryActorContext,
    query: ListStockMovementsQuery
  ): Promise<StockMovementsListResponseDto> {
    const { items, total } = await this.repository.findStockMovements(ctx.tenantId, {
      ...(query.depot_id ? { depot_id: query.depot_id } : {}),
      ...(query.article_id ? { article_id: query.article_id } : {}),
      ...(query.type_mouvement ? { type_mouvement: query.type_mouvement } : {}),
      ...(query.sens ? { sens: query.sens } : {}),
      ...(query.source_doc_type ? { source_doc_type: query.source_doc_type } : {}),
      ...(query.date_from ? { date_from: query.date_from } : {}),
      ...(query.date_to ? { date_to: query.date_to } : {}),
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

  async createManualAdjustment(
    ctx: InventoryActorContext,
    body: CreateStockAdjustmentBody
  ): Promise<{ movement: StockMovementRecord; warnings: StockWarningDto[] }> {
    const execution = await this.repository.runInTransaction(async (tx) => {
      const article = await this.repository.findArticleForStock(
        ctx.tenantId,
        body.article_id,
        tx
      );
      if (!article) {
        throw new AppError(404, "ERR-REF-NOT-FOUND", "Article not found");
      }
      if (article.mode_gestion_stock === "NON_STOCKE") {
        throw new AppError(
          400,
          "ERR-STK-ARTICLE-NOT-STOCKED",
          "Manual stock adjustments are only allowed on stock-managed articles"
        );
      }

      const movementDate = body.date_mouvement ? new Date(body.date_mouvement) : new Date();
      if (body.sens === "ENTREE") {
        return this.recordEntry(tx, {
          tenantId: ctx.tenantId,
          userId: ctx.userId,
          depotId: body.depot_id,
          articleId: body.article_id,
          typeMouvement: "AJUSTEMENT_MANUEL",
          quantite: body.quantite,
          ...(body.cout_unitaire_tnd !== undefined
            ? { coutUnitaireTnd: body.cout_unitaire_tnd }
            : {}),
          sourceDocType: "MANUAL_ADJUSTMENT",
          motif: body.motif.trim(),
          dateMouvement: movementDate
        });
      }

      return this.recordExit(tx, {
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        depotId: body.depot_id,
        articleId: body.article_id,
        typeMouvement: "AJUSTEMENT_MANUEL",
        quantite: body.quantite,
        sourceDocType: "MANUAL_ADJUSTMENT",
        motif: body.motif.trim(),
        dateMouvement: movementDate
      });
    });

    if (!execution.movement) {
      throw new AppError(
        400,
        "ERR-STK-ARTICLE-NOT-STOCKED",
        "Manual stock adjustments are only allowed on stock-managed articles"
      );
    }

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.stock.movement.recorded",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        movement_id: execution.movement.id,
        depot_id: execution.movement.depot_id,
        article_id: execution.movement.article_id,
        type_mouvement: execution.movement.type_mouvement,
        sens: execution.movement.sens,
        quantite: execution.movement.quantite,
        cout_unitaire_tnd: execution.movement.cout_unitaire_tnd,
        cump_apres_tnd: execution.movement.cump_apres_tnd,
        stock_apres: execution.movement.stock_apres,
        source_doc_type: execution.movement.source_doc_type,
        source_doc_id: execution.movement.source_doc_id,
        alerte_stock_negatif: execution.warnings.length > 0
      }
    });

    return {
      movement: execution.movement,
      warnings: execution.warnings
    };
  }
}
