import crypto from "node:crypto";
import type {
  ActiveStatus,
  ArticleStatus,
  Prisma,
  PrismaClient,
  StockInventoryScope,
  StockInventoryStatus,
  StockManagementMode,
  StockMovementDirection,
  StockMovementType
} from "../../generated/prisma/index.js";
import { formatScaled3, parseScaled3 } from "../../lib/stock-cump.js";
import type { StockTx } from "../inventory/inventory.repository.js";

export interface InventoryWarehouseSummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  statut: ActiveStatus;
}

export interface InventoryCandidateArticle {
  id: string;
  code: string;
  designation_fr: string;
  designation_ar: string | null;
  unite_code: string;
  mode_gestion_stock: StockManagementMode;
  statut: ArticleStatus;
  qte_theorique: string;
  cump_reference_tnd: string;
}

export interface StockInventoryLineRecord {
  id: string;
  inventaire_id: string;
  ordre: number;
  article_id: string;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  unite_code_snapshot: string;
  qte_theorique: string;
  qte_comptee: string | null;
  ecart: string | null;
  cump_reference_tnd: string;
  cout_unitaire_tnd: string | null;
  valeur_ecart_tnd: string | null;
  motif_ecart: string | null;
}

export interface StockInventoryMovementSummary {
  id: string;
  depot_id: string;
  article_id: string;
  article_code: string;
  type_mouvement: StockMovementType;
  sens: StockMovementDirection;
  quantite: string;
  cout_unitaire_tnd: string;
  valeur_totale_tnd: string;
  cump_apres_tnd: string;
  stock_apres: string;
  date_mouvement: Date;
}

export interface StockInventoryRecord {
  id: string;
  tenant_id: string;
  numero_inventaire: string;
  has_legal_number: boolean;
  exercice_comptable: number;
  depot_id: string;
  depot: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  };
  portee: StockInventoryScope;
  date_inventaire: string;
  statut: StockInventoryStatus;
  notes: string | null;
  validated_at: Date | null;
  validated_by: string | null;
  cancelled_at: Date | null;
  cancelled_by: string | null;
  motif_annulation: string | null;
  created_at: Date;
  created_by: string;
  updated_at: Date;
  updated_by: string;
  version_lock: number;
  lignes: StockInventoryLineRecord[];
  movements?: StockInventoryMovementSummary[];
}

export interface ListStockInventoriesFilter {
  depot_id?: string;
  statut?: StockInventoryStatus;
  date_from?: string;
  date_to?: string;
  search?: string;
  page: number;
  limit: number;
}

export interface CreateInventoryLineRepoInput {
  ordre: number;
  article_id: string;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  unite_code_snapshot: string;
  qte_theorique: string;
  cump_reference_tnd: string;
}

export interface CreateInventoryRepoInput {
  numero_inventaire: string;
  exercice_comptable: number;
  depot_id: string;
  portee: StockInventoryScope;
  date_inventaire: Date;
  notes: string | null;
  created_by: string;
  lignes: CreateInventoryLineRepoInput[];
}

export interface UpdateInventoryLineCountRepoInput {
  lineId: string;
  qte_comptee: string;
  ecart: string;
  cout_unitaire_tnd: string | null;
  valeur_ecart_tnd: string;
  motif_ecart: string | null;
}

export interface StockInventoriesRepository {
  runInTransaction<T>(fn: (tx: StockTx) => Promise<T>): Promise<T>;
  findWarehouseById(
    tenantId: string,
    id: string,
    tx?: StockTx
  ): Promise<InventoryWarehouseSummary | null>;
  findOpenInventoryForWarehouse(
    tenantId: string,
    depotId: string,
    tx?: StockTx
  ): Promise<{ id: string; numero_inventaire: string; statut: StockInventoryStatus } | null>;
  findCandidateArticlesForWarehouse(
    tenantId: string,
    depotId: string,
    articleIds?: string[],
    tx?: StockTx
  ): Promise<InventoryCandidateArticle[]>;
  findAll(
    tenantId: string,
    filter: ListStockInventoriesFilter
  ): Promise<{ items: StockInventoryRecord[]; total: number }>;
  findById(
    tenantId: string,
    id: string,
    options?: { includeMovements?: boolean; tx?: StockTx }
  ): Promise<StockInventoryRecord | null>;
  createDraft(
    tenantId: string,
    input: CreateInventoryRepoInput,
    tx?: StockTx
  ): Promise<StockInventoryRecord>;
  updateLineCounts(
    tenantId: string,
    inventoryId: string,
    userId: string,
    updates: UpdateInventoryLineCountRepoInput[],
    tx?: StockTx
  ): Promise<StockInventoryRecord>;
  cancelInventory(
    tenantId: string,
    id: string,
    userId: string,
    motif: string,
    tx?: StockTx
  ): Promise<StockInventoryRecord>;
  allocateNextLegalNumber(
    tx: StockTx,
    tenantId: string,
    exercice: number
  ): Promise<string>;
  markValidated(
    tx: StockTx,
    tenantId: string,
    id: string,
    params: {
      numero_inventaire: string;
      validated_by: string;
      validated_at: Date;
    }
  ): Promise<StockInventoryRecord>;
}

function toFixed3(value: Prisma.Decimal | string | number): string {
  if (typeof value === "string") return formatScaled3(parseScaled3(value));
  if (typeof value === "number") return formatScaled3(parseScaled3(value.toFixed(3)));
  return formatScaled3(parseScaled3(value.toFixed(3)));
}

function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

const INVENTORY_INCLUDE = {
  depot: {
    select: { id: true, code: true, libelle_fr: true, libelle_ar: true }
  },
  lignes: {
    orderBy: { ordre: "asc" as const }
  }
} as const;

type PrismaInventoryRow = Prisma.StockInventoryGetPayload<{
  include: typeof INVENTORY_INCLUDE;
}>;

function mapInventory(
  row: PrismaInventoryRow,
  movements?: StockInventoryMovementSummary[]
): StockInventoryRecord {
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    numero_inventaire: row.numero_inventaire,
    has_legal_number: row.has_legal_number,
    exercice_comptable: row.exercice_comptable,
    depot_id: row.depot_id,
    depot: row.depot,
    portee: row.portee,
    date_inventaire: formatDateOnly(row.date_inventaire),
    statut: row.statut,
    notes: row.notes,
    validated_at: row.validated_at,
    validated_by: row.validated_by,
    cancelled_at: row.cancelled_at,
    cancelled_by: row.cancelled_by,
    motif_annulation: row.motif_annulation,
    created_at: row.created_at,
    created_by: row.created_by,
    updated_at: row.updated_at,
    updated_by: row.updated_by,
    version_lock: row.version_lock,
    lignes: row.lignes.map((l) => ({
      id: l.id,
      inventaire_id: l.inventaire_id,
      ordre: l.ordre,
      article_id: l.article_id,
      code_article_snapshot: l.code_article_snapshot,
      designation_snapshot_fr: l.designation_snapshot_fr,
      designation_snapshot_ar: l.designation_snapshot_ar,
      unite_code_snapshot: l.unite_code_snapshot,
      qte_theorique: toFixed3(l.qte_theorique),
      qte_comptee: l.qte_comptee !== null ? toFixed3(l.qte_comptee) : null,
      ecart: l.ecart !== null ? toFixed3(l.ecart) : null,
      cump_reference_tnd: toFixed3(l.cump_reference_tnd),
      cout_unitaire_tnd: l.cout_unitaire_tnd !== null ? toFixed3(l.cout_unitaire_tnd) : null,
      valeur_ecart_tnd: l.valeur_ecart_tnd !== null ? toFixed3(l.valeur_ecart_tnd) : null,
      motif_ecart: l.motif_ecart
    })),
    ...(movements !== undefined ? { movements } : {})
  };
}

export class PrismaStockInventoriesRepository implements StockInventoriesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async runInTransaction<T>(fn: (tx: StockTx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((tx) => fn(tx));
  }

  async findWarehouseById(
    tenantId: string,
    id: string,
    tx?: StockTx
  ): Promise<InventoryWarehouseSummary | null> {
    const db = tx ?? this.prisma;
    return db.warehouse.findFirst({
      where: { tenant_id: tenantId, id },
      select: { id: true, code: true, libelle_fr: true, libelle_ar: true, statut: true }
    });
  }

  async findOpenInventoryForWarehouse(
    tenantId: string,
    depotId: string,
    tx?: StockTx
  ): Promise<{ id: string; numero_inventaire: string; statut: StockInventoryStatus } | null> {
    const db = tx ?? this.prisma;
    return db.stockInventory.findFirst({
      where: {
        tenant_id: tenantId,
        depot_id: depotId,
        statut: { in: ["BROUILLON", "EN_COURS"] }
      },
      select: { id: true, numero_inventaire: true, statut: true }
    });
  }

  async findCandidateArticlesForWarehouse(
    tenantId: string,
    depotId: string,
    articleIds?: string[],
    tx?: StockTx
  ): Promise<InventoryCandidateArticle[]> {
    const db = tx ?? this.prisma;
    const where: Prisma.ArticleServiceWhereInput =
      articleIds && articleIds.length > 0
        ? { tenant_id: tenantId, id: { in: articleIds } }
        : {
            tenant_id: tenantId,
            mode_gestion_stock: { not: "NON_STOCKE" },
            statut: "ACTIF"
          };

    const articles = await db.articleService.findMany({
      where,
      select: {
        id: true,
        code: true,
        designation_fr: true,
        designation_ar: true,
        mode_gestion_stock: true,
        statut: true,
        unite: { select: { code: true } },
        stock_levels: {
          where: { tenant_id: tenantId, depot_id: depotId },
          select: { qte_physique: true, cump_tnd: true }
        }
      },
      orderBy: { code: "asc" }
    });

    return articles.map((a) => {
      const level = a.stock_levels[0];
      return {
        id: a.id,
        code: a.code,
        designation_fr: a.designation_fr,
        designation_ar: a.designation_ar,
        unite_code: a.unite.code,
        mode_gestion_stock: a.mode_gestion_stock,
        statut: a.statut,
        qte_theorique: level ? toFixed3(level.qte_physique) : "0.000",
        cump_reference_tnd: level ? toFixed3(level.cump_tnd) : "0.000"
      };
    });
  }

  async findAll(
    tenantId: string,
    filter: ListStockInventoriesFilter
  ): Promise<{ items: StockInventoryRecord[]; total: number }> {
    const where: Prisma.StockInventoryWhereInput = {
      tenant_id: tenantId,
      ...(filter.depot_id ? { depot_id: filter.depot_id } : {}),
      ...(filter.statut ? { statut: filter.statut } : {})
    };

    if (filter.date_from || filter.date_to) {
      where.date_inventaire = {
        ...(filter.date_from ? { gte: new Date(`${filter.date_from}T00:00:00.000Z`) } : {}),
        ...(filter.date_to ? { lte: new Date(`${filter.date_to}T00:00:00.000Z`) } : {})
      };
    }

    if (filter.search) {
      where.OR = [
        { numero_inventaire: { contains: filter.search, mode: "insensitive" } },
        { notes: { contains: filter.search, mode: "insensitive" } }
      ];
    }

    const skip = (filter.page - 1) * filter.limit;
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.stockInventory.findMany({
        where,
        include: INVENTORY_INCLUDE,
        orderBy: [{ date_inventaire: "desc" }, { created_at: "desc" }],
        skip,
        take: filter.limit
      }),
      this.prisma.stockInventory.count({ where })
    ]);

    return {
      items: rows.map((r) => mapInventory(r)),
      total
    };
  }

  async findById(
    tenantId: string,
    id: string,
    options?: { includeMovements?: boolean; tx?: StockTx }
  ): Promise<StockInventoryRecord | null> {
    const db = options?.tx ?? this.prisma;
    const row = await db.stockInventory.findFirst({
      where: { tenant_id: tenantId, id },
      include: INVENTORY_INCLUDE
    });
    if (!row) return null;

    let movements: StockInventoryMovementSummary[] | undefined;
    if (options?.includeMovements) {
      const movRows = await db.stockMovement.findMany({
        where: {
          tenant_id: tenantId,
          source_doc_type: "STOCK_INVENTORY",
          source_doc_id: id
        },
        include: {
          article: { select: { code: true } }
        },
        orderBy: [{ created_at: "asc" }]
      });
      movements = movRows.map((m) => ({
        id: m.id,
        depot_id: m.depot_id,
        article_id: m.article_id,
        article_code: m.article.code,
        type_mouvement: m.type_mouvement,
        sens: m.sens,
        quantite: toFixed3(m.quantite),
        cout_unitaire_tnd: toFixed3(m.cout_unitaire_tnd),
        valeur_totale_tnd: toFixed3(m.valeur_totale_tnd),
        cump_apres_tnd: toFixed3(m.cump_apres_tnd),
        stock_apres: toFixed3(m.stock_apres),
        date_mouvement: m.date_mouvement
      }));
    }

    return mapInventory(row, movements);
  }

  async createDraft(
    tenantId: string,
    input: CreateInventoryRepoInput,
    tx?: StockTx
  ): Promise<StockInventoryRecord> {
    const db = tx ?? this.prisma;
    const created = await db.stockInventory.create({
      data: {
        tenant_id: tenantId,
        numero_inventaire: input.numero_inventaire,
        has_legal_number: false,
        exercice_comptable: input.exercice_comptable,
        depot_id: input.depot_id,
        portee: input.portee,
        date_inventaire: input.date_inventaire,
        statut: "BROUILLON",
        notes: input.notes,
        created_by: input.created_by,
        updated_by: input.created_by,
        lignes: {
          create: input.lignes.map((l) => ({
            tenant_id: tenantId,
            ordre: l.ordre,
            article_id: l.article_id,
            code_article_snapshot: l.code_article_snapshot,
            designation_snapshot_fr: l.designation_snapshot_fr,
            designation_snapshot_ar: l.designation_snapshot_ar,
            unite_code_snapshot: l.unite_code_snapshot,
            qte_theorique: l.qte_theorique,
            cump_reference_tnd: l.cump_reference_tnd
          }))
        }
      },
      include: INVENTORY_INCLUDE
    });
    return mapInventory(created);
  }

  async updateLineCounts(
    tenantId: string,
    inventoryId: string,
    userId: string,
    updates: UpdateInventoryLineCountRepoInput[],
    tx?: StockTx
  ): Promise<StockInventoryRecord> {
    const run = async (db: StockTx) => {
      for (const u of updates) {
        await db.stockInventoryLine.update({
          where: { id: u.lineId },
          data: {
            qte_comptee: u.qte_comptee,
            ecart: u.ecart,
            cout_unitaire_tnd: u.cout_unitaire_tnd,
            valeur_ecart_tnd: u.valeur_ecart_tnd,
            motif_ecart: u.motif_ecart
          }
        });
      }

      const updated = await db.stockInventory.update({
        where: { id: inventoryId },
        data: {
          statut: "EN_COURS",
          updated_by: userId,
          version_lock: { increment: 1 }
        },
        include: INVENTORY_INCLUDE
      });

      if (updated.tenant_id !== tenantId) {
        throw new Error("Cross-tenant inventory count update blocked");
      }
      return mapInventory(updated);
    };

    if (tx) return run(tx);
    return this.prisma.$transaction((innerTx) => run(innerTx));
  }

  async cancelInventory(
    tenantId: string,
    id: string,
    userId: string,
    motif: string,
    tx?: StockTx
  ): Promise<StockInventoryRecord> {
    const db = tx ?? this.prisma;
    const updated = await db.stockInventory.update({
      where: { id },
      data: {
        statut: "ANNULE",
        cancelled_at: new Date(),
        cancelled_by: userId,
        motif_annulation: motif,
        updated_by: userId,
        version_lock: { increment: 1 }
      },
      include: INVENTORY_INCLUDE
    });
    if (updated.tenant_id !== tenantId) {
      throw new Error("Cross-tenant inventory cancel blocked");
    }
    return mapInventory(updated);
  }

  async allocateNextLegalNumber(
    tx: StockTx,
    tenantId: string,
    exercice: number
  ): Promise<string> {
    await tx.$executeRaw`
      INSERT INTO com_sequence_document (id, tenant_id, document_type, exercice, dernier_numero, updated_at)
      VALUES (${crypto.randomUUID()}::uuid, ${tenantId}::uuid, 'STOCK_INVENTORY'::"SalesDocumentType", ${exercice}, 0, NOW())
      ON CONFLICT (tenant_id, document_type, exercice) DO NOTHING
    `;

    const seqRows = await tx.$queryRaw<Array<{ dernier_numero: number }>>`
      SELECT dernier_numero
      FROM com_sequence_document
      WHERE tenant_id = ${tenantId}::uuid
        AND document_type = 'STOCK_INVENTORY'::"SalesDocumentType"
        AND exercice = ${exercice}
      FOR UPDATE
    `;

    const nextSeq = (seqRows[0]?.dernier_numero ?? 0) + 1;

    await tx.$executeRaw`
      UPDATE com_sequence_document
      SET dernier_numero = ${nextSeq}, updated_at = NOW()
      WHERE tenant_id = ${tenantId}::uuid
        AND document_type = 'STOCK_INVENTORY'::"SalesDocumentType"
        AND exercice = ${exercice}
    `;

    return `INV-${exercice}-${String(nextSeq).padStart(5, "0")}`;
  }

  async markValidated(
    tx: StockTx,
    tenantId: string,
    id: string,
    params: {
      numero_inventaire: string;
      validated_by: string;
      validated_at: Date;
    }
  ): Promise<StockInventoryRecord> {
    const updated = await tx.stockInventory.update({
      where: { id },
      data: {
        numero_inventaire: params.numero_inventaire,
        has_legal_number: true,
        statut: "VALIDE",
        validated_at: params.validated_at,
        validated_by: params.validated_by,
        updated_by: params.validated_by,
        version_lock: { increment: 1 }
      },
      include: INVENTORY_INCLUDE
    });
    if (updated.tenant_id !== tenantId) {
      throw new Error("Cross-tenant inventory validate blocked");
    }
    return mapInventory(updated);
  }
}
