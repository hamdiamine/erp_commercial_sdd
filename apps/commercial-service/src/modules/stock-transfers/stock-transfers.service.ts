import crypto from "node:crypto";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import type {
  InventoryService,
  StockWarningDto
} from "../inventory/inventory.service.js";
import type {
  CreateTransferLineRepoInput,
  StockTransferRecord,
  StockTransfersRepository,
  ValidatedTransferLineCost
} from "./stock-transfers.repository.js";
import type {
  CancelStockTransferBody,
  CreateStockTransferBody,
  ListStockTransfersQuery,
  UpdateStockTransferBody
} from "./stock-transfers.schema.js";

export interface StockTransferActorContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

export interface StockTransfersListResponseDto {
  data: StockTransferRecord[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export class StockTransfersService {
  constructor(
    private readonly repository: StockTransfersRepository,
    private readonly inventoryService: InventoryService,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  async list(
    ctx: StockTransferActorContext,
    query: ListStockTransfersQuery
  ): Promise<StockTransfersListResponseDto> {
    const { items, total } = await this.repository.findAll(ctx.tenantId, {
      ...(query.statut ? { statut: query.statut } : {}),
      ...(query.depot_source_id ? { depot_source_id: query.depot_source_id } : {}),
      ...(query.depot_destination_id
        ? { depot_destination_id: query.depot_destination_id }
        : {}),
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
    ctx: StockTransferActorContext,
    id: string
  ): Promise<StockTransferRecord> {
    const transfer = await this.repository.findById(ctx.tenantId, id, {
      includeMovements: true
    });
    if (!transfer) {
      throw new AppError(404, "ERR-STK-TRANSFER-NOT-FOUND", "Stock transfer not found");
    }
    return transfer;
  }

  private async validateHeaderAndPrepareLines(
    tenantId: string,
    body: CreateStockTransferBody
  ): Promise<{
    dateTransfert: Date;
    exercice: number;
    lines: CreateTransferLineRepoInput[];
  }> {
    if (body.depot_source_id === body.depot_destination_id) {
      throw new AppError(
        400,
        "ERR-STK-TRANSFER-SAME-WAREHOUSE",
        "Source and destination warehouses must be different"
      );
    }

    const [sourceWarehouse, destWarehouse] = await Promise.all([
      this.repository.findWarehouseById(tenantId, body.depot_source_id),
      this.repository.findWarehouseById(tenantId, body.depot_destination_id)
    ]);

    if (!sourceWarehouse) {
      throw new AppError(404, "ERR-STK-WAREHOUSE-NOT-FOUND", "Source warehouse not found");
    }
    if (sourceWarehouse.statut !== "ACTIF") {
      throw new AppError(409, "ERR-STK-WAREHOUSE-INACTIVE", "Source warehouse is inactive");
    }
    if (!destWarehouse) {
      throw new AppError(
        404,
        "ERR-STK-WAREHOUSE-NOT-FOUND",
        "Destination warehouse not found"
      );
    }
    if (destWarehouse.statut !== "ACTIF") {
      throw new AppError(
        409,
        "ERR-STK-WAREHOUSE-INACTIVE",
        "Destination warehouse is inactive"
      );
    }

    const uniqueArticleIds = Array.from(new Set(body.lignes.map((l) => l.article_id)));
    const articles = await this.repository.findArticlesByIds(tenantId, uniqueArticleIds);
    const articleMap = new Map(articles.map((a) => [a.id, a]));

    const lines: CreateTransferLineRepoInput[] = body.lignes.map((line, index) => {
      const article = articleMap.get(line.article_id);
      if (!article) {
        throw new AppError(404, "ERR-REF-NOT-FOUND", "Article not found");
      }
      if (article.mode_gestion_stock === "NON_STOCKE") {
        throw new AppError(
          400,
          "ERR-STK-NON-STOCKED-ARTICLE",
          `Article "${article.code}" is not stock-managed and cannot be transferred`
        );
      }
      return {
        ordre: index + 1,
        article_id: article.id,
        code_article_snapshot: article.code,
        designation_snapshot_fr: article.designation_fr,
        designation_snapshot_ar: article.designation_ar,
        unite_code_snapshot: article.unite_code,
        quantite: line.quantite
      };
    });

    const dateTransfert = new Date(`${body.date_transfert}T00:00:00.000Z`);
    const exercice = dateTransfert.getUTCFullYear();

    return { dateTransfert, exercice, lines };
  }

  async create(
    ctx: StockTransferActorContext,
    body: CreateStockTransferBody
  ): Promise<StockTransferRecord> {
    const { dateTransfert, exercice, lines } = await this.validateHeaderAndPrepareLines(
      ctx.tenantId,
      body
    );

    const draftNumber = `BROUIL-TRF-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    return this.repository.createDraft(ctx.tenantId, {
      numero_transfert: draftNumber,
      exercice_comptable: exercice,
      depot_source_id: body.depot_source_id,
      depot_destination_id: body.depot_destination_id,
      date_transfert: dateTransfert,
      motif: body.motif?.trim() || null,
      notes: body.notes?.trim() || null,
      created_by: ctx.userId,
      lignes: lines
    });
  }

  async update(
    ctx: StockTransferActorContext,
    id: string,
    body: UpdateStockTransferBody
  ): Promise<StockTransferRecord> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "ERR-STK-TRANSFER-NOT-FOUND", "Stock transfer not found");
    }
    if (existing.statut !== "BROUILLON") {
      throw new AppError(
        409,
        "ERR-STK-TRANSFER-INVALID-STATUS",
        "Only draft stock transfers can be updated"
      );
    }
    if (body.version_lock !== undefined && body.version_lock !== existing.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Stock transfer has been modified by another user"
      );
    }

    const { dateTransfert, exercice, lines } = await this.validateHeaderAndPrepareLines(
      ctx.tenantId,
      body
    );

    return this.repository.updateDraft(ctx.tenantId, id, {
      exercice_comptable: exercice,
      depot_source_id: body.depot_source_id,
      depot_destination_id: body.depot_destination_id,
      date_transfert: dateTransfert,
      motif: body.motif?.trim() || null,
      notes: body.notes?.trim() || null,
      updated_by: ctx.userId,
      lignes: lines
    });
  }

  async cancel(
    ctx: StockTransferActorContext,
    id: string,
    body: CancelStockTransferBody
  ): Promise<StockTransferRecord> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "ERR-STK-TRANSFER-NOT-FOUND", "Stock transfer not found");
    }
    if (existing.statut !== "BROUILLON") {
      throw new AppError(
        409,
        "ERR-STK-TRANSFER-INVALID-STATUS",
        "Only draft stock transfers can be cancelled; validated transfers are immutable"
      );
    }

    return this.repository.cancelDraft(ctx.tenantId, id, ctx.userId, body.motif.trim());
  }

  async validate(
    ctx: StockTransferActorContext,
    id: string
  ): Promise<{ transfer: StockTransferRecord; warnings: StockWarningDto[] }> {
    const { transfer, warnings } = await this.repository.runInTransaction(async (tx) => {
      const existing = await this.repository.findById(ctx.tenantId, id, { tx });
      if (!existing) {
        throw new AppError(404, "ERR-STK-TRANSFER-NOT-FOUND", "Stock transfer not found");
      }
      if (existing.statut !== "BROUILLON") {
        throw new AppError(
          409,
          "ERR-STK-TRANSFER-INVALID-STATUS",
          "Only draft stock transfers can be validated"
        );
      }
      if (existing.depot_source_id === existing.depot_destination_id) {
        throw new AppError(
          400,
          "ERR-STK-TRANSFER-SAME-WAREHOUSE",
          "Source and destination warehouses must be different"
        );
      }
      if (existing.lignes.length === 0) {
        throw new AppError(
          400,
          "ERR-VALIDATION",
          "Transfer must contain at least one line"
        );
      }

      const movementDate = new Date(`${existing.date_transfert}T12:00:00.000Z`);
      await this.inventoryService.assertPeriodNotLocked(tx, ctx.tenantId, movementDate);

      // Deterministic lock ordering by (depot_id, article_id) to prevent deadlocks
      const lockPairsMap = new Map<string, { depotId: string; articleId: string }>();
      for (const line of existing.lignes) {
        const srcKey = `${existing.depot_source_id}:${line.article_id}`;
        const dstKey = `${existing.depot_destination_id}:${line.article_id}`;
        lockPairsMap.set(srcKey, {
          depotId: existing.depot_source_id,
          articleId: line.article_id
        });
        lockPairsMap.set(dstKey, {
          depotId: existing.depot_destination_id,
          articleId: line.article_id
        });
      }
      const sortedPairs = Array.from(lockPairsMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, pair]) => pair);
      await this.inventoryService.lockStockLevelPairs(tx, ctx.tenantId, sortedPairs);

      const legalNumber = existing.has_legal_number
        ? existing.numero_transfert
        : await this.repository.allocateNextLegalNumber(
            tx,
            ctx.tenantId,
            existing.exercice_comptable
          );

      const allWarnings: StockWarningDto[] = [];
      const lineCosts: ValidatedTransferLineCost[] = [];

      for (const line of existing.lignes) {
        const exitResult = await this.inventoryService.recordExit(tx, {
          tenantId: ctx.tenantId,
          userId: ctx.userId,
          depotId: existing.depot_source_id,
          articleId: line.article_id,
          typeMouvement: "TRANSFERT_SORTIE",
          quantite: line.quantite,
          sourceDocType: "STOCK_TRANSFER",
          sourceDocId: existing.id,
          sourceDocNumero: legalNumber,
          motif: existing.motif,
          dateMouvement: movementDate
        });

        if (exitResult.skipped || !exitResult.movement) {
          throw new AppError(
            400,
            "ERR-STK-NON-STOCKED-ARTICLE",
            `Article "${line.code_article_snapshot}" is not stock-managed and cannot be transferred`
          );
        }

        allWarnings.push(...exitResult.warnings);

        const exitUnitCost = exitResult.movement.cout_unitaire_tnd;
        const exitTotalValue = exitResult.movement.valeur_totale_tnd;

        await this.inventoryService.recordEntry(tx, {
          tenantId: ctx.tenantId,
          userId: ctx.userId,
          depotId: existing.depot_destination_id,
          articleId: line.article_id,
          typeMouvement: "TRANSFERT_ENTREE",
          quantite: line.quantite,
          coutUnitaireTnd: exitUnitCost,
          sourceDocType: "STOCK_TRANSFER",
          sourceDocId: existing.id,
          sourceDocNumero: legalNumber,
          motif: existing.motif,
          dateMouvement: movementDate
        });

        lineCosts.push({
          lineId: line.id,
          cout_unitaire_tnd: exitUnitCost,
          valeur_totale_tnd: exitTotalValue
        });
      }

      const validated = await this.repository.markValidated(tx, ctx.tenantId, existing.id, {
        numero_transfert: legalNumber,
        validated_by: ctx.userId,
        validated_at: new Date(),
        lineCosts
      });

      const withMovements = await this.repository.findById(ctx.tenantId, validated.id, {
        includeMovements: true,
        tx
      });

      return {
        transfer: withMovements ?? validated,
        warnings: allWarnings
      };
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.stock.transfer.validated",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        transfer_id: transfer.id,
        numero_transfert: transfer.numero_transfert,
        depot_source_id: transfer.depot_source_id,
        depot_destination_id: transfer.depot_destination_id,
        nb_lignes: transfer.lignes.length
      }
    });

    return { transfer, warnings };
  }
}
