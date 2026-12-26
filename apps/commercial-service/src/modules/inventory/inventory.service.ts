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
  StockClosingLineRecord,
  StockClosingSummaryRecord,
  StockLevelListRecord,
  StockMovementRecord,
  StockTx
} from "./inventory.repository.js";
import {
  MANUAL_STOCK_MOVEMENT_TYPES,
  type CreateManualStockMovementBody,
  type CreateStockClosingBody,
  type ListStockClosingLinesQuery,
  type ListStockLevelsQuery,
  type ListStockMovementsQuery,
  type ManualStockMovementType,
  type ReverseStockMovementBody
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
  mouvementOrigineId?: string | null;
  beneficiaireRef?: string | null;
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
  mouvementOrigineId?: string | null;
  beneficiaireRef?: string | null;
  motif?: string | null;
  dateMouvement?: Date;
}

export interface ReverseMovementParams {
  tenantId: string;
  userId: string;
  movementId: string;
  motif: string;
  sourceDocType?: StockSourceDocType;
  sourceDocId?: string | null;
  sourceDocNumero?: string | null;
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
  exercice?: number;
}

export interface StockClosingsListResponseDto {
  date_verrouillage_stock: string | null;
  data: StockClosingSummaryRecord[];
}

export interface StockClosingDetailResponseDto {
  summary: StockClosingSummaryRecord;
  data: StockClosingLineRecord[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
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

const MANUAL_TYPE_SET: ReadonlySet<StockMovementType> = new Set<StockMovementType>(
  MANUAL_STOCK_MOVEMENT_TYPES
);

const REVERSAL_TYPE_SET: ReadonlySet<StockMovementType> = new Set<StockMovementType>([
  "ANNULATION_SORTIE",
  "ANNULATION_ENTREE"
]);

function isManualMovementType(
  type: StockMovementType
): type is ManualStockMovementType {
  return MANUAL_TYPE_SET.has(type);
}

function isPrismaUniqueError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === "P2002"
  );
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

  async resolveActiveWarehouseId(
    tenantId: string,
    explicitDepotId?: string | null,
    fallbackDepotId?: string | null,
    tx?: StockTx
  ): Promise<string | null> {
    const candidateId = explicitDepotId ?? fallbackDepotId ?? null;
    if (candidateId) {
      const warehouse = await this.repository.findWarehouseForStock(tenantId, candidateId, tx);
      if (!warehouse) {
        throw new AppError(404, "ERR-STK-WAREHOUSE-NOT-FOUND", "Warehouse not found");
      }
      if (warehouse.statut !== "ACTIF") {
        throw new AppError(409, "ERR-STK-WAREHOUSE-INACTIVE", "Warehouse is inactive");
      }
      return warehouse.id;
    }
    return this.repository.findDefaultActiveWarehouseId
      ? this.repository.findDefaultActiveWarehouseId(tenantId, tx)
      : null;
  }

  async isOrderReservationEnabled(tenantId: string, tx?: StockTx): Promise<boolean> {
    return this.repository.isOrderReservationEnabled
      ? this.repository.isOrderReservationEnabled(tenantId, tx)
      : true;
  }

  async findStockedArticleIds(
    tenantId: string,
    articleIds: readonly string[],
    tx?: StockTx
  ): Promise<Set<string>> {
    return this.repository.findStockedArticleIds
      ? this.repository.findStockedArticleIds(tenantId, articleIds, tx)
      : new Set();
  }

  async findSourceExitMovements(
    tenantId: string,
    sourceDocType: "DELIVERY_NOTE" | "INVOICE",
    sourceDocId: string,
    tx?: StockTx
  ): Promise<
    Array<{
      id: string;
      article_id: string;
      depot_id: string;
      quantite: string;
      cout_unitaire_tnd: string;
    }>
  > {
    return this.repository.findSourceExitMovements
      ? this.repository.findSourceExitMovements(tenantId, sourceDocType, sourceDocId, tx)
      : [];
  }

  async findArticleCurrentCump(
    tenantId: string,
    depotId: string,
    articleId: string,
    tx?: StockTx
  ): Promise<string> {
    return this.repository.findArticleCurrentCump
      ? this.repository.findArticleCurrentCump(tenantId, depotId, articleId, tx)
      : "0.000";
  }

  /**
   * Model A continuous ledger guardrail: rejects any movement or reversal dated
   * on or before the tenant's `DATE_VERROUILLAGE_STOCK`.
   */
  async assertPeriodNotLocked(
    tx: StockTx,
    tenantId: string,
    movementDate: Date
  ): Promise<void> {
    const lockDate = await this.repository.findTenantStockLockDate(tenantId, tx);
    if (!lockDate) {
      return;
    }
    const movementIsoDate = movementDate.toISOString().slice(0, 10);
    if (movementIsoDate <= lockDate) {
      throw new AppError(
        409,
        "ERR-STK-PERIOD-LOCKED",
        `Stock period is locked up to ${lockDate}; movement date ${movementIsoDate} is not allowed`,
        [
          { field: "date_mouvement", reason: movementIsoDate },
          { field: "date_verrouillage_stock", reason: lockDate }
        ]
      );
    }
  }

  /**
   * Acquires row-level FOR UPDATE locks on (depot_id, article_id) pairs in caller-supplied
   * deterministic order to prevent deadlocks on multi-warehouse transfers.
   */
  async lockStockLevelPairs(
    tx: StockTx,
    tenantId: string,
    pairs: ReadonlyArray<{ depotId: string; articleId: string }>
  ): Promise<void> {
    for (const pair of pairs) {
      await this.repository.ensureAndLockStockLevel(
        tenantId,
        pair.depotId,
        pair.articleId,
        tx
      );
    }
  }

  async recordEntry(
    tx: StockTx,
    params: RecordEntryParams
  ): Promise<StockMovementExecutionResult> {
    const movementDate = params.dateMouvement ?? new Date();
    await this.assertPeriodNotLocked(tx, params.tenantId, movementDate);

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
        mouvement_origine_id: params.mouvementOrigineId ?? null,
        beneficiaire_ref: params.beneficiaireRef ?? null,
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
    const movementDate = params.dateMouvement ?? new Date();
    await this.assertPeriodNotLocked(tx, params.tenantId, movementDate);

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
        const deficit =
          -projectedAvailableScaled > 0n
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
        mouvement_origine_id: params.mouvementOrigineId ?? null,
        beneficiaire_ref: params.beneficiaireRef ?? null,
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

  /**
   * Immutable reversal (RG-STK-04): writes a mirror movement linked via `mouvement_origine_id`.
   * - Reversing a SORTIE writes `ANNULATION_SORTIE` (ENTREE) at the exact original `cout_unitaire_tnd`.
   * - Reversing an ENTREE writes `ANNULATION_ENTREE` (SORTIE) at current CUMP with strict RG-STK-01.
   */
  async reverseMovement(
    tx: StockTx,
    params: ReverseMovementParams
  ): Promise<StockMovementExecutionResult> {
    const original = await this.repository.findStockMovementById(
      params.tenantId,
      params.movementId,
      tx
    );
    if (!original) {
      throw new AppError(404, "ERR-STK-MOVEMENT-NOT-FOUND", "Stock movement not found");
    }

    if (
      REVERSAL_TYPE_SET.has(original.type_mouvement) ||
      original.reversed_by_movement_id !== null
    ) {
      throw new AppError(
        409,
        "ERR-STK-MOVEMENT-ALREADY-REVERSED",
        "This stock movement has already been reversed or is itself a reversal"
      );
    }

    const existingReversal = await this.repository.findReversalByOriginId(
      params.tenantId,
      original.id,
      tx
    );
    if (existingReversal) {
      throw new AppError(
        409,
        "ERR-STK-MOVEMENT-ALREADY-REVERSED",
        "This stock movement has already been reversed"
      );
    }

    const movementDate = params.dateMouvement ?? new Date();
    await this.assertPeriodNotLocked(tx, params.tenantId, movementDate);

    try {
      if (original.sens === "SORTIE") {
        return await this.recordEntry(tx, {
          tenantId: params.tenantId,
          userId: params.userId,
          depotId: original.depot_id,
          articleId: original.article_id,
          typeMouvement: "ANNULATION_SORTIE",
          quantite: original.quantite,
          coutUnitaireTnd: original.cout_unitaire_tnd,
          sourceDocType: params.sourceDocType ?? "REVERSAL",
          sourceDocId: params.sourceDocId ?? original.source_doc_id,
          sourceDocNumero: params.sourceDocNumero ?? original.source_doc_numero,
          mouvementOrigineId: original.id,
          motif: params.motif.trim(),
          dateMouvement: movementDate
        });
      }

      return await this.recordExit(tx, {
        tenantId: params.tenantId,
        userId: params.userId,
        depotId: original.depot_id,
        articleId: original.article_id,
        typeMouvement: "ANNULATION_ENTREE",
        quantite: original.quantite,
        sourceDocType: params.sourceDocType ?? "REVERSAL",
        sourceDocId: params.sourceDocId ?? original.source_doc_id,
        sourceDocNumero: params.sourceDocNumero ?? original.source_doc_numero,
        mouvementOrigineId: original.id,
        motif: params.motif.trim(),
        dateMouvement: movementDate
      });
    } catch (err) {
      if (isPrismaUniqueError(err)) {
        throw new AppError(
          409,
          "ERR-STK-MOVEMENT-ALREADY-REVERSED",
          "This stock movement has already been reversed"
        );
      }
      throw err;
    }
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
    const filter = {
      ...(query.depot_id ? { depot_id: query.depot_id } : {}),
      ...(query.article_id ? { article_id: query.article_id } : {}),
      ...(query.search ? { search: query.search } : {}),
      ...(query.alert_only !== undefined ? { alert_only: query.alert_only } : {}),
      ...(query.non_zero_only !== undefined ? { non_zero_only: query.non_zero_only } : {}),
      page: query.page,
      limit: query.limit
    };

    const result =
      query.exercice !== undefined
        ? await this.repository.findStockLevelsByFiscalYear(
            ctx.tenantId,
            query.exercice,
            filter
          )
        : await this.repository.findStockLevels(ctx.tenantId, filter);

    return {
      data: result.items,
      meta: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        total_pages: Math.max(1, Math.ceil(result.total / query.limit))
      },
      total_valeur_stock_tnd: result.total_valeur_stock_tnd,
      kpis: result.kpis,
      ...(query.exercice !== undefined ? { exercice: query.exercice } : {})
    };
  }

  async listClosings(ctx: InventoryActorContext): Promise<StockClosingsListResponseDto> {
    const [dateVerrouillageStock, data] = await Promise.all([
      this.repository.findTenantStockLockDate(ctx.tenantId),
      this.repository.listClosings(ctx.tenantId)
    ]);
    return {
      date_verrouillage_stock: dateVerrouillageStock,
      data
    };
  }

  async getClosingDetails(
    ctx: InventoryActorContext,
    exercice: number,
    query: ListStockClosingLinesQuery
  ): Promise<StockClosingDetailResponseDto> {
    const { items, total, summary } = await this.repository.findClosingLines(
      ctx.tenantId,
      exercice,
      {
        ...(query.depot_id ? { depot_id: query.depot_id } : {}),
        ...(query.search ? { search: query.search } : {}),
        page: query.page,
        limit: query.limit
      }
    );

    if (!summary) {
      throw new AppError(
        404,
        "ERR-STK-CLOSING-NOT-FOUND",
        `Stock closing snapshot for fiscal year ${exercice} was not found`
      );
    }

    return {
      summary,
      data: items,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.limit))
      }
    };
  }

  /**
   * Model A Stock Fiscal Year Closing:
   * - Freezes an immutable snapshot in `stk_cloture_exercice` as of `date_cloture` (YYYY-12-31)
   * - Sets `DATE_VERROUILLAGE_STOCK = date_cloture` in `ref_parametre_general`
   * - Never creates any `INITIALISATION` movement on 01/01/N+1.
   */
  async closeFiscalYear(
    ctx: InventoryActorContext,
    body: CreateStockClosingBody
  ): Promise<StockClosingSummaryRecord> {
    const exercice = body.exercice;
    const dateClotureIso = body.date_cloture ?? `${exercice}-12-31`;
    if (!dateClotureIso.startsWith(`${exercice}-`)) {
      throw new AppError(
        400,
        "ERR-VALIDATION",
        `Closing date ${dateClotureIso} must belong to fiscal year ${exercice}`
      );
    }

    const summary = await this.repository.runInTransaction(async (tx) => {
      const existingCount = await this.repository.countClosingsForYear(
        ctx.tenantId,
        exercice,
        tx
      );
      const currentLockDate = await this.repository.findTenantStockLockDate(ctx.tenantId, tx);
      if (existingCount > 0 || (currentLockDate !== null && currentLockDate === dateClotureIso)) {
        throw new AppError(
          409,
          "ERR-STK-FISCAL-YEAR-ALREADY-CLOSED",
          `Stock fiscal year ${exercice} is already closed`
        );
      }

      const latestClosedYear = await this.repository.findLatestClosedFiscalYear(
        ctx.tenantId,
        tx
      );
      if (
        (latestClosedYear !== null && exercice <= latestClosedYear) ||
        (currentLockDate !== null && dateClotureIso <= currentLockDate)
      ) {
        throw new AppError(
          409,
          "ERR-STK-FISCAL-YEAR-ORDER",
          `Fiscal year ${exercice} cannot be closed before or on an already locked period`
        );
      }

      const { openTransfers, openInventories } =
        await this.repository.countOpenDocumentsUpToDate(ctx.tenantId, dateClotureIso, tx);
      if (openTransfers > 0 || openInventories > 0) {
        throw new AppError(
          409,
          "ERR-STK-OPEN-DOCUMENTS-IN-PERIOD",
          `Cannot close fiscal year ${exercice}: ${openTransfers} open transfer(s) and ${openInventories} open inventory(ies) remain in period`,
          [
            { field: "open_transfers", reason: String(openTransfers) },
            { field: "open_inventories", reason: String(openInventories) }
          ]
        );
      }

      const snapshotRows = await this.repository.computeClosingSnapshotUpToDate(
        ctx.tenantId,
        dateClotureIso,
        tx
      );

      const dateCloture = new Date(`${dateClotureIso}T00:00:00.000Z`);
      await this.repository.insertClosingSnapshot(
        ctx.tenantId,
        {
          exercice,
          dateCloture,
          clotureBy: ctx.userId,
          rows: snapshotRows
        },
        tx
      );

      await this.repository.upsertTenantStockLockDate(
        ctx.tenantId,
        dateClotureIso,
        ctx.userId,
        tx
      );

      let totalMillimes = 0n;
      for (const r of snapshotRows) {
        totalMillimes += parseScaled3(r.valeur_cloture_tnd);
      }

      return {
        exercice,
        date_cloture: dateClotureIso,
        nb_lignes: snapshotRows.length,
        valeur_totale_tnd: formatScaled3(totalMillimes),
        cloture_at: new Date(),
        cloture_by: ctx.userId
      };
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.stock.fiscal_year.closed",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        exercice: summary.exercice,
        date_cloture: summary.date_cloture,
        nb_lignes_figees: summary.nb_lignes,
        valeur_totale_tnd: summary.valeur_totale_tnd
      }
    });

    return summary;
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

  async createManualMovement(
    ctx: InventoryActorContext,
    body: CreateManualStockMovementBody
  ): Promise<{ movement: StockMovementRecord; warnings: StockWarningDto[] }> {
    // RG-STK-00: Strict separation between Automatic and Manual movement types
    if (!isManualMovementType(body.type_mouvement)) {
      throw new AppError(
        400,
        "ERR-STK-AUTO-MOVEMENT-FORBIDDEN",
        `Movement type "${body.type_mouvement}" is automatic and cannot be created manually`
      );
    }

    const trimmedMotif = body.motif?.trim() ?? "";

    if (body.type_mouvement === "INITIALISATION") {
      if (body.cout_unitaire_tnd === undefined) {
        throw new AppError(
          400,
          "ERR-STK-INIT-COST-REQUIRED",
          "Unit cost (cout_unitaire_tnd) is required for INITIALISATION movements"
        );
      }
    } else if (trimmedMotif.length < 5) {
      throw new AppError(
        400,
        "ERR-VALIDATION",
        "Motif is required (minimum 5 characters) for this manual movement type",
        [{ field: "motif", reason: "Motif must be at least 5 characters" }]
      );
    }

    const manualType = body.type_mouvement;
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
          "Manual stock movements are only allowed on stock-managed articles"
        );
      }

      const movementDate = body.date_mouvement ? new Date(body.date_mouvement) : new Date();

      if (manualType === "INITIALISATION") {
        return this.recordEntry(tx, {
          tenantId: ctx.tenantId,
          userId: ctx.userId,
          depotId: body.depot_id,
          articleId: body.article_id,
          typeMouvement: "INITIALISATION",
          quantite: body.quantite,
          ...(body.cout_unitaire_tnd !== undefined
            ? { coutUnitaireTnd: body.cout_unitaire_tnd }
            : {}),
          sourceDocType: "INITIALIZATION",
          motif: trimmedMotif.length > 0 ? trimmedMotif : "Initialisation stock",
          dateMouvement: movementDate
        });
      }

      if (manualType === "AJUSTEMENT_ENTREE") {
        return this.recordEntry(tx, {
          tenantId: ctx.tenantId,
          userId: ctx.userId,
          depotId: body.depot_id,
          articleId: body.article_id,
          typeMouvement: "AJUSTEMENT_ENTREE",
          quantite: body.quantite,
          ...(body.cout_unitaire_tnd !== undefined
            ? { coutUnitaireTnd: body.cout_unitaire_tnd }
            : {}),
          sourceDocType: "MANUAL_ADJUSTMENT",
          motif: trimmedMotif,
          dateMouvement: movementDate
        });
      }

      if (manualType === "CONSOMMATION") {
        return this.recordExit(tx, {
          tenantId: ctx.tenantId,
          userId: ctx.userId,
          depotId: body.depot_id,
          articleId: body.article_id,
          typeMouvement: "CONSOMMATION",
          quantite: body.quantite,
          sourceDocType: "CONSUMPTION",
          beneficiaireRef: body.beneficiaire_ref?.trim() || null,
          motif: trimmedMotif,
          dateMouvement: movementDate
        });
      }

      // AJUSTEMENT_SORTIE
      return this.recordExit(tx, {
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        depotId: body.depot_id,
        articleId: body.article_id,
        typeMouvement: "AJUSTEMENT_SORTIE",
        quantite: body.quantite,
        sourceDocType: "MANUAL_ADJUSTMENT",
        motif: trimmedMotif,
        dateMouvement: movementDate
      });
    });

    if (!execution.movement) {
      throw new AppError(
        400,
        "ERR-STK-ARTICLE-NOT-STOCKED",
        "Manual stock movements are only allowed on stock-managed articles"
      );
    }

    await this.publishMovementRecordedEvent(ctx, execution.movement, execution.warnings);

    return {
      movement: execution.movement,
      warnings: execution.warnings
    };
  }

  async reverseStockMovement(
    ctx: InventoryActorContext,
    movementId: string,
    body: ReverseStockMovementBody
  ): Promise<{ movement: StockMovementRecord; warnings: StockWarningDto[] }> {
    const execution = await this.repository.runInTransaction(async (tx) => {
      return this.reverseMovement(tx, {
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        movementId,
        motif: body.motif,
        ...(body.date_mouvement ? { dateMouvement: new Date(body.date_mouvement) } : {})
      });
    });

    if (!execution.movement) {
      throw new AppError(
        400,
        "ERR-STK-ARTICLE-NOT-STOCKED",
        "Stock movement reversal is only allowed on stock-managed articles"
      );
    }

    await this.publishMovementRecordedEvent(ctx, execution.movement, execution.warnings);

    return {
      movement: execution.movement,
      warnings: execution.warnings
    };
  }

  private async publishMovementRecordedEvent(
    ctx: InventoryActorContext,
    movement: StockMovementRecord,
    warnings: StockWarningDto[]
  ): Promise<void> {
    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.stock.movement.recorded",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        movement_id: movement.id,
        depot_id: movement.depot_id,
        article_id: movement.article_id,
        type_mouvement: movement.type_mouvement,
        sens: movement.sens,
        quantite: movement.quantite,
        cout_unitaire_tnd: movement.cout_unitaire_tnd,
        cump_apres_tnd: movement.cump_apres_tnd,
        stock_apres: movement.stock_apres,
        source_doc_type: movement.source_doc_type,
        source_doc_id: movement.source_doc_id,
        mouvement_origine_id: movement.mouvement_origine_id,
        alerte_stock_negatif: warnings.length > 0
      }
    });
  }
}
