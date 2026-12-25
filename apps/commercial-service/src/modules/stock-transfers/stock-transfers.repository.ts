import crypto from "node:crypto";
import type {
  ActiveStatus,
  ArticleStatus,
  Prisma,
  PrismaClient,
  StockManagementMode,
  StockMovementDirection,
  StockMovementType,
  StockTransferStatus
} from "../../generated/prisma/index.js";
import { formatScaled3, parseScaled3 } from "../../lib/stock-cump.js";
import type { StockTx } from "../inventory/inventory.repository.js";

export interface TransferWarehouseSummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  statut: ActiveStatus;
}

export interface TransferArticleInfo {
  id: string;
  code: string;
  designation_fr: string;
  designation_ar: string | null;
  unite_code: string;
  mode_gestion_stock: StockManagementMode;
  statut: ArticleStatus;
}

export interface StockTransferLineRecord {
  id: string;
  transfert_id: string;
  ordre: number;
  article_id: string;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  unite_code_snapshot: string;
  quantite: string;
  cout_unitaire_tnd: string;
  valeur_totale_tnd: string;
}

export interface StockTransferMovementSummary {
  id: string;
  depot_id: string;
  depot_code: string;
  depot_libelle_fr: string;
  depot_libelle_ar: string | null;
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

export interface StockTransferRecord {
  id: string;
  tenant_id: string;
  numero_transfert: string;
  has_legal_number: boolean;
  exercice_comptable: number;
  depot_source_id: string;
  depot_source: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  };
  depot_destination_id: string;
  depot_destination: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  };
  date_transfert: string;
  statut: StockTransferStatus;
  motif: string | null;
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
  lignes: StockTransferLineRecord[];
  movements?: StockTransferMovementSummary[];
}

export interface ListStockTransfersFilter {
  statut?: StockTransferStatus;
  depot_source_id?: string;
  depot_destination_id?: string;
  date_from?: string;
  date_to?: string;
  search?: string;
  page: number;
  limit: number;
}

export interface CreateTransferLineRepoInput {
  ordre: number;
  article_id: string;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  unite_code_snapshot: string;
  quantite: string;
}

export interface CreateTransferRepoInput {
  numero_transfert: string;
  exercice_comptable: number;
  depot_source_id: string;
  depot_destination_id: string;
  date_transfert: Date;
  motif: string | null;
  notes: string | null;
  created_by: string;
  lignes: CreateTransferLineRepoInput[];
}

export interface UpdateTransferRepoInput {
  exercice_comptable: number;
  depot_source_id: string;
  depot_destination_id: string;
  date_transfert: Date;
  motif: string | null;
  notes: string | null;
  updated_by: string;
  lignes: CreateTransferLineRepoInput[];
}

export interface ValidatedTransferLineCost {
  lineId: string;
  cout_unitaire_tnd: string;
  valeur_totale_tnd: string;
}

export interface StockTransfersRepository {
  runInTransaction<T>(fn: (tx: StockTx) => Promise<T>): Promise<T>;
  findWarehouseById(
    tenantId: string,
    id: string,
    tx?: StockTx
  ): Promise<TransferWarehouseSummary | null>;
  findArticlesByIds(
    tenantId: string,
    ids: string[],
    tx?: StockTx
  ): Promise<TransferArticleInfo[]>;
  findAll(
    tenantId: string,
    filter: ListStockTransfersFilter
  ): Promise<{ items: StockTransferRecord[]; total: number }>;
  findById(
    tenantId: string,
    id: string,
    options?: { includeMovements?: boolean; tx?: StockTx }
  ): Promise<StockTransferRecord | null>;
  createDraft(
    tenantId: string,
    input: CreateTransferRepoInput,
    tx?: StockTx
  ): Promise<StockTransferRecord>;
  updateDraft(
    tenantId: string,
    id: string,
    input: UpdateTransferRepoInput,
    tx?: StockTx
  ): Promise<StockTransferRecord>;
  cancelDraft(
    tenantId: string,
    id: string,
    userId: string,
    motif: string,
    tx?: StockTx
  ): Promise<StockTransferRecord>;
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
      numero_transfert: string;
      validated_by: string;
      validated_at: Date;
      lineCosts: ValidatedTransferLineCost[];
    }
  ): Promise<StockTransferRecord>;
}

function toFixed3(value: Prisma.Decimal | string | number): string {
  if (typeof value === "string") return formatScaled3(parseScaled3(value));
  if (typeof value === "number") return formatScaled3(parseScaled3(value.toFixed(3)));
  return formatScaled3(parseScaled3(value.toFixed(3)));
}

function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

const TRANSFER_INCLUDE = {
  depot_source: {
    select: { id: true, code: true, libelle_fr: true, libelle_ar: true }
  },
  depot_destination: {
    select: { id: true, code: true, libelle_fr: true, libelle_ar: true }
  },
  lignes: {
    orderBy: { ordre: "asc" as const }
  }
} as const;

type PrismaTransferRow = Prisma.StockTransferGetPayload<{
  include: typeof TRANSFER_INCLUDE;
}>;

function mapTransfer(
  row: PrismaTransferRow,
  movements?: StockTransferMovementSummary[]
): StockTransferRecord {
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    numero_transfert: row.numero_transfert,
    has_legal_number: row.has_legal_number,
    exercice_comptable: row.exercice_comptable,
    depot_source_id: row.depot_source_id,
    depot_source: row.depot_source,
    depot_destination_id: row.depot_destination_id,
    depot_destination: row.depot_destination,
    date_transfert: formatDateOnly(row.date_transfert),
    statut: row.statut,
    motif: row.motif,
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
      transfert_id: l.transfert_id,
      ordre: l.ordre,
      article_id: l.article_id,
      code_article_snapshot: l.code_article_snapshot,
      designation_snapshot_fr: l.designation_snapshot_fr,
      designation_snapshot_ar: l.designation_snapshot_ar,
      unite_code_snapshot: l.unite_code_snapshot,
      quantite: toFixed3(l.quantite),
      cout_unitaire_tnd: toFixed3(l.cout_unitaire_tnd),
      valeur_totale_tnd: toFixed3(l.valeur_totale_tnd)
    })),
    ...(movements !== undefined ? { movements } : {})
  };
}

export class PrismaStockTransfersRepository implements StockTransfersRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async runInTransaction<T>(fn: (tx: StockTx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((tx) => fn(tx));
  }

  async findWarehouseById(
    tenantId: string,
    id: string,
    tx?: StockTx
  ): Promise<TransferWarehouseSummary | null> {
    const db = tx ?? this.prisma;
    return db.warehouse.findFirst({
      where: { tenant_id: tenantId, id },
      select: {
        id: true,
        code: true,
        libelle_fr: true,
        libelle_ar: true,
        statut: true
      }
    });
  }

  async findArticlesByIds(
    tenantId: string,
    ids: string[],
    tx?: StockTx
  ): Promise<TransferArticleInfo[]> {
    if (ids.length === 0) return [];
    const db = tx ?? this.prisma;
    const rows = await db.articleService.findMany({
      where: { tenant_id: tenantId, id: { in: ids } },
      select: {
        id: true,
        code: true,
        designation_fr: true,
        designation_ar: true,
        mode_gestion_stock: true,
        statut: true,
        unite: { select: { code: true } }
      }
    });
    return rows.map((r) => ({
      id: r.id,
      code: r.code,
      designation_fr: r.designation_fr,
      designation_ar: r.designation_ar,
      unite_code: r.unite.code,
      mode_gestion_stock: r.mode_gestion_stock,
      statut: r.statut
    }));
  }

  async findAll(
    tenantId: string,
    filter: ListStockTransfersFilter
  ): Promise<{ items: StockTransferRecord[]; total: number }> {
    const where: Prisma.StockTransferWhereInput = {
      tenant_id: tenantId,
      ...(filter.statut ? { statut: filter.statut } : {}),
      ...(filter.depot_source_id ? { depot_source_id: filter.depot_source_id } : {}),
      ...(filter.depot_destination_id
        ? { depot_destination_id: filter.depot_destination_id }
        : {})
    };

    if (filter.date_from || filter.date_to) {
      where.date_transfert = {
        ...(filter.date_from ? { gte: new Date(`${filter.date_from}T00:00:00.000Z`) } : {}),
        ...(filter.date_to ? { lte: new Date(`${filter.date_to}T00:00:00.000Z`) } : {})
      };
    }

    if (filter.search) {
      where.OR = [
        { numero_transfert: { contains: filter.search, mode: "insensitive" } },
        { motif: { contains: filter.search, mode: "insensitive" } }
      ];
    }

    const skip = (filter.page - 1) * filter.limit;
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.stockTransfer.findMany({
        where,
        include: TRANSFER_INCLUDE,
        orderBy: [{ date_transfert: "desc" }, { created_at: "desc" }],
        skip,
        take: filter.limit
      }),
      this.prisma.stockTransfer.count({ where })
    ]);

    return {
      items: rows.map((r) => mapTransfer(r)),
      total
    };
  }

  async findById(
    tenantId: string,
    id: string,
    options?: { includeMovements?: boolean; tx?: StockTx }
  ): Promise<StockTransferRecord | null> {
    const db = options?.tx ?? this.prisma;
    const row = await db.stockTransfer.findFirst({
      where: { tenant_id: tenantId, id },
      include: TRANSFER_INCLUDE
    });
    if (!row) return null;

    let movements: StockTransferMovementSummary[] | undefined;
    if (options?.includeMovements) {
      const movRows = await db.stockMovement.findMany({
        where: {
          tenant_id: tenantId,
          source_doc_type: "STOCK_TRANSFER",
          source_doc_id: id
        },
        include: {
          depot: { select: { code: true, libelle_fr: true, libelle_ar: true } },
          article: { select: { code: true } }
        },
        orderBy: [{ created_at: "asc" }]
      });
      movements = movRows.map((m) => ({
        id: m.id,
        depot_id: m.depot_id,
        depot_code: m.depot.code,
        depot_libelle_fr: m.depot.libelle_fr,
        depot_libelle_ar: m.depot.libelle_ar,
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

    return mapTransfer(row, movements);
  }

  async createDraft(
    tenantId: string,
    input: CreateTransferRepoInput,
    tx?: StockTx
  ): Promise<StockTransferRecord> {
    const db = tx ?? this.prisma;
    const created = await db.stockTransfer.create({
      data: {
        tenant_id: tenantId,
        numero_transfert: input.numero_transfert,
        has_legal_number: false,
        exercice_comptable: input.exercice_comptable,
        depot_source_id: input.depot_source_id,
        depot_destination_id: input.depot_destination_id,
        date_transfert: input.date_transfert,
        statut: "BROUILLON",
        motif: input.motif,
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
            quantite: l.quantite,
            cout_unitaire_tnd: "0.000",
            valeur_totale_tnd: "0.000"
          }))
        }
      },
      include: TRANSFER_INCLUDE
    });
    return mapTransfer(created);
  }

  async updateDraft(
    tenantId: string,
    id: string,
    input: UpdateTransferRepoInput,
    tx?: StockTx
  ): Promise<StockTransferRecord> {
    const run = async (db: StockTx) => {
      await db.stockTransferLine.deleteMany({
        where: { tenant_id: tenantId, transfert_id: id }
      });

      const updated = await db.stockTransfer.update({
        where: { id },
        data: {
          exercice_comptable: input.exercice_comptable,
          depot_source_id: input.depot_source_id,
          depot_destination_id: input.depot_destination_id,
          date_transfert: input.date_transfert,
          motif: input.motif,
          notes: input.notes,
          updated_by: input.updated_by,
          version_lock: { increment: 1 },
          lignes: {
            create: input.lignes.map((l) => ({
              tenant_id: tenantId,
              ordre: l.ordre,
              article_id: l.article_id,
              code_article_snapshot: l.code_article_snapshot,
              designation_snapshot_fr: l.designation_snapshot_fr,
              designation_snapshot_ar: l.designation_snapshot_ar,
              unite_code_snapshot: l.unite_code_snapshot,
              quantite: l.quantite,
              cout_unitaire_tnd: "0.000",
              valeur_totale_tnd: "0.000"
            }))
          }
        },
        include: TRANSFER_INCLUDE
      });

      if (updated.tenant_id !== tenantId) {
        throw new Error("Cross-tenant transfer update blocked");
      }
      return mapTransfer(updated);
    };

    if (tx) return run(tx);
    return this.prisma.$transaction((innerTx) => run(innerTx));
  }

  async cancelDraft(
    tenantId: string,
    id: string,
    userId: string,
    motif: string,
    tx?: StockTx
  ): Promise<StockTransferRecord> {
    const db = tx ?? this.prisma;
    const updated = await db.stockTransfer.update({
      where: { id },
      data: {
        statut: "ANNULE",
        cancelled_at: new Date(),
        cancelled_by: userId,
        motif_annulation: motif,
        updated_by: userId,
        version_lock: { increment: 1 }
      },
      include: TRANSFER_INCLUDE
    });
    if (updated.tenant_id !== tenantId) {
      throw new Error("Cross-tenant transfer cancel blocked");
    }
    return mapTransfer(updated);
  }

  async allocateNextLegalNumber(
    tx: StockTx,
    tenantId: string,
    exercice: number
  ): Promise<string> {
    await tx.$executeRaw`
      INSERT INTO com_sequence_document (id, tenant_id, document_type, exercice, dernier_numero, updated_at)
      VALUES (${crypto.randomUUID()}::uuid, ${tenantId}::uuid, 'STOCK_TRANSFER'::"SalesDocumentType", ${exercice}, 0, NOW())
      ON CONFLICT (tenant_id, document_type, exercice) DO NOTHING
    `;

    const seqRows = await tx.$queryRaw<Array<{ dernier_numero: number }>>`
      SELECT dernier_numero
      FROM com_sequence_document
      WHERE tenant_id = ${tenantId}::uuid
        AND document_type = 'STOCK_TRANSFER'::"SalesDocumentType"
        AND exercice = ${exercice}
      FOR UPDATE
    `;

    const nextSeq = (seqRows[0]?.dernier_numero ?? 0) + 1;

    await tx.$executeRaw`
      UPDATE com_sequence_document
      SET dernier_numero = ${nextSeq}, updated_at = NOW()
      WHERE tenant_id = ${tenantId}::uuid
        AND document_type = 'STOCK_TRANSFER'::"SalesDocumentType"
        AND exercice = ${exercice}
    `;

    return `TRF-${exercice}-${String(nextSeq).padStart(5, "0")}`;
  }

  async markValidated(
    tx: StockTx,
    tenantId: string,
    id: string,
    params: {
      numero_transfert: string;
      validated_by: string;
      validated_at: Date;
      lineCosts: ValidatedTransferLineCost[];
    }
  ): Promise<StockTransferRecord> {
    for (const lc of params.lineCosts) {
      await tx.stockTransferLine.update({
        where: { id: lc.lineId },
        data: {
          cout_unitaire_tnd: lc.cout_unitaire_tnd,
          valeur_totale_tnd: lc.valeur_totale_tnd
        }
      });
    }

    const updated = await tx.stockTransfer.update({
      where: { id },
      data: {
        numero_transfert: params.numero_transfert,
        has_legal_number: true,
        statut: "VALIDE",
        validated_at: params.validated_at,
        validated_by: params.validated_by,
        updated_by: params.validated_by,
        version_lock: { increment: 1 }
      },
      include: TRANSFER_INCLUDE
    });

    if (updated.tenant_id !== tenantId) {
      throw new Error("Cross-tenant transfer validate blocked");
    }
    return mapTransfer(updated);
  }
}
