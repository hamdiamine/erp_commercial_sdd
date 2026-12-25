import crypto from "node:crypto";
import type {
  ActiveStatus,
  ArticleStatus,
  NegativeStockPolicy,
  Prisma,
  PrismaClient,
  StockManagementMode,
  StockMovementDirection,
  StockMovementType,
  StockSourceDocType
} from "../../generated/prisma/index.js";
import {
  calculateValueMillimes,
  formatScaled3,
  parseScaled3
} from "../../lib/stock-cump.js";

export type StockTx = Prisma.TransactionClient;

export interface StockArticleInfo {
  id: string;
  code: string;
  designation_fr: string;
  designation_ar: string | null;
  mode_gestion_stock: StockManagementMode;
  politique_stock_negatif: NegativeStockPolicy;
  seuil_alerte_stock: string | null;
  stock_securite: string | null;
  statut: ArticleStatus;
}

export interface StockWarehouseInfo {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  statut: ActiveStatus;
}

export interface LockedStockLevelRow {
  id: string;
  tenant_id: string;
  depot_id: string;
  article_id: string;
  qte_physique: string;
  qte_reservee: string;
  qte_disponible: string;
  cump_tnd: string;
  derniere_entree_at: Date | null;
  derniere_sortie_at: Date | null;
  updated_at: Date;
}

export type StockAlertStatus = "OK" | "SOUS_SEUIL" | "RUPTURE" | "NEGATIF";

export interface StockLevelListRecord {
  id: string;
  tenant_id: string;
  depot_id: string;
  depot: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  };
  article_id: string;
  article: {
    id: string;
    code: string;
    designation_fr: string;
    designation_ar: string | null;
    mode_gestion_stock: StockManagementMode;
    politique_stock_negatif: NegativeStockPolicy;
    seuil_alerte_stock: string | null;
    stock_securite: string | null;
    unite_code: string;
  };
  qte_physique: string;
  qte_reservee: string;
  qte_disponible: string;
  cump_tnd: string;
  valeur_stock_tnd: string;
  statut_alerte: StockAlertStatus;
  derniere_entree_at: Date | null;
  derniere_sortie_at: Date | null;
  updated_at: Date;
}

export interface StockMovementRecord {
  id: string;
  tenant_id: string;
  depot_id: string;
  depot: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  };
  article_id: string;
  article: {
    id: string;
    code: string;
    designation_fr: string;
    designation_ar: string | null;
  };
  type_mouvement: StockMovementType;
  sens: StockMovementDirection;
  quantite: string;
  cout_unitaire_tnd: string;
  valeur_totale_tnd: string;
  cump_apres_tnd: string;
  stock_apres: string;
  source_doc_type: StockSourceDocType;
  source_doc_id: string | null;
  source_doc_numero: string | null;
  mouvement_origine_id: string | null;
  beneficiaire_ref: string | null;
  reversed_by_movement_id: string | null;
  motif: string | null;
  date_mouvement: Date;
  created_at: Date;
  created_by: string;
}

export interface ListStockLevelsFilter {
  depot_id?: string;
  article_id?: string;
  search?: string;
  alert_only?: boolean;
  non_zero_only?: boolean;
  page: number;
  limit: number;
}

export interface ListStockMovementsFilter {
  depot_id?: string;
  article_id?: string;
  type_mouvement?: StockMovementType;
  sens?: StockMovementDirection;
  source_doc_type?: StockSourceDocType;
  date_from?: string;
  date_to?: string;
  page: number;
  limit: number;
}

export interface CreateStockMovementRepoInput {
  depot_id: string;
  article_id: string;
  type_mouvement: StockMovementType;
  sens: StockMovementDirection;
  quantite: string;
  cout_unitaire_tnd: string;
  valeur_totale_tnd: string;
  cump_apres_tnd: string;
  stock_apres: string;
  source_doc_type: StockSourceDocType;
  source_doc_id: string | null;
  source_doc_numero: string | null;
  mouvement_origine_id?: string | null;
  beneficiaire_ref?: string | null;
  motif: string | null;
  date_mouvement: Date;
  created_by: string;
}

export interface UpdateStockLevelRepoInput {
  qte_physique: string;
  qte_reservee: string;
  qte_disponible: string;
  cump_tnd: string;
  derniere_entree_at?: Date | null;
  derniere_sortie_at?: Date | null;
}

export interface StockLevelsQueryResult {
  items: StockLevelListRecord[];
  total: number;
  total_valeur_stock_tnd: string;
  kpis: {
    nb_articles_stockes: number;
    nb_sous_seuil: number;
    nb_rupture_ou_negatif: number;
  };
}

export interface InventoryRepository {
  runInTransaction<T>(fn: (tx: StockTx) => Promise<T>): Promise<T>;
  findArticleForStock(
    tenantId: string,
    articleId: string,
    tx?: StockTx
  ): Promise<StockArticleInfo | null>;
  findWarehouseForStock(
    tenantId: string,
    depotId: string,
    tx?: StockTx
  ): Promise<StockWarehouseInfo | null>;
  findTenantNegativeStockPolicy(
    tenantId: string,
    tx?: StockTx
  ): Promise<"BLOQUE" | "ALERTE" | "AUTORISE">;
  findTenantStockLockDate(tenantId: string, tx?: StockTx): Promise<string | null>;
  findStockMovementById(
    tenantId: string,
    id: string,
    tx?: StockTx
  ): Promise<StockMovementRecord | null>;
  findReversalByOriginId(
    tenantId: string,
    originMovementId: string,
    tx?: StockTx
  ): Promise<StockMovementRecord | null>;
  ensureAndLockStockLevel(
    tenantId: string,
    depotId: string,
    articleId: string,
    tx: StockTx
  ): Promise<LockedStockLevelRow>;
  updateStockLevel(
    tenantId: string,
    stockLevelId: string,
    input: UpdateStockLevelRepoInput,
    tx: StockTx
  ): Promise<LockedStockLevelRow>;
  createStockMovement(
    tenantId: string,
    input: CreateStockMovementRepoInput,
    tx: StockTx
  ): Promise<StockMovementRecord>;
  findStockLevels(
    tenantId: string,
    filter: ListStockLevelsFilter
  ): Promise<StockLevelsQueryResult>;
  findStockMovements(
    tenantId: string,
    filter: ListStockMovementsFilter
  ): Promise<{ items: StockMovementRecord[]; total: number }>;
}

function computeAlertStatus(
  qteDisponibleStr: string,
  seuilAlerteStr: string | null
): StockAlertStatus {
  const disp = parseScaled3(qteDisponibleStr);
  if (disp < 0n) return "NEGATIF";
  if (disp === 0n) return "RUPTURE";
  if (seuilAlerteStr !== null) {
    const seuil = parseScaled3(seuilAlerteStr);
    if (disp <= seuil) return "SOUS_SEUIL";
  }
  return "OK";
}

function toFixed3(value: Prisma.Decimal | string | number): string {
  if (typeof value === "string") return formatScaled3(parseScaled3(value));
  if (typeof value === "number") return formatScaled3(parseScaled3(value.toFixed(3)));
  return formatScaled3(parseScaled3(value.toFixed(3)));
}

const MOVEMENT_INCLUDE = {
  depot: {
    select: {
      id: true,
      code: true,
      libelle_fr: true,
      libelle_ar: true
    }
  },
  article: {
    select: {
      id: true,
      code: true,
      designation_fr: true,
      designation_ar: true
    }
  },
  contre_passations: {
    select: {
      id: true
    },
    take: 1
  }
} as const;

type PrismaMovementRow = Prisma.StockMovementGetPayload<{
  include: typeof MOVEMENT_INCLUDE;
}>;

function mapMovement(row: PrismaMovementRow): StockMovementRecord {
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    depot_id: row.depot_id,
    depot: row.depot,
    article_id: row.article_id,
    article: row.article,
    type_mouvement: row.type_mouvement,
    sens: row.sens,
    quantite: toFixed3(row.quantite),
    cout_unitaire_tnd: toFixed3(row.cout_unitaire_tnd),
    valeur_totale_tnd: toFixed3(row.valeur_totale_tnd),
    cump_apres_tnd: toFixed3(row.cump_apres_tnd),
    stock_apres: toFixed3(row.stock_apres),
    source_doc_type: row.source_doc_type,
    source_doc_id: row.source_doc_id,
    source_doc_numero: row.source_doc_numero,
    mouvement_origine_id: row.mouvement_origine_id,
    beneficiaire_ref: row.beneficiaire_ref,
    reversed_by_movement_id: row.contre_passations[0]?.id ?? null,
    motif: row.motif,
    date_mouvement: row.date_mouvement,
    created_at: row.created_at,
    created_by: row.created_by
  };
}

export class PrismaInventoryRepository implements InventoryRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async runInTransaction<T>(fn: (tx: StockTx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((tx) => fn(tx));
  }

  async findArticleForStock(
    tenantId: string,
    articleId: string,
    tx?: StockTx
  ): Promise<StockArticleInfo | null> {
    const db = tx ?? this.prisma;
    const row = await db.articleService.findFirst({
      where: { tenant_id: tenantId, id: articleId },
      select: {
        id: true,
        code: true,
        designation_fr: true,
        designation_ar: true,
        mode_gestion_stock: true,
        politique_stock_negatif: true,
        seuil_alerte_stock: true,
        stock_securite: true,
        statut: true
      }
    });
    if (!row) return null;
    return {
      id: row.id,
      code: row.code,
      designation_fr: row.designation_fr,
      designation_ar: row.designation_ar,
      mode_gestion_stock: row.mode_gestion_stock,
      politique_stock_negatif: row.politique_stock_negatif,
      seuil_alerte_stock: row.seuil_alerte_stock ? toFixed3(row.seuil_alerte_stock) : null,
      stock_securite: row.stock_securite ? toFixed3(row.stock_securite) : null,
      statut: row.statut
    };
  }

  async findWarehouseForStock(
    tenantId: string,
    depotId: string,
    tx?: StockTx
  ): Promise<StockWarehouseInfo | null> {
    const db = tx ?? this.prisma;
    return db.warehouse.findFirst({
      where: { tenant_id: tenantId, id: depotId },
      select: {
        id: true,
        code: true,
        libelle_fr: true,
        libelle_ar: true,
        statut: true
      }
    });
  }

  async findTenantNegativeStockPolicy(
    tenantId: string,
    tx?: StockTx
  ): Promise<"BLOQUE" | "ALERTE" | "AUTORISE"> {
    const db = tx ?? this.prisma;
    const param = await db.generalParameter.findFirst({
      where: {
        tenant_id: tenantId,
        code: "STOCK_NEGATIF_AUTORISE"
      },
      select: { valeur_string: true }
    });
    const raw = param?.valeur_string?.trim().toUpperCase();
    if (raw === "ALERTE" || raw === "AUTORISE" || raw === "BLOQUE") {
      return raw;
    }
    return "BLOQUE";
  }

  async findTenantStockLockDate(tenantId: string, tx?: StockTx): Promise<string | null> {
    const db = tx ?? this.prisma;
    const param = await db.generalParameter.findFirst({
      where: {
        tenant_id: tenantId,
        code: "DATE_VERROUILLAGE_STOCK"
      },
      select: { valeur_string: true }
    });
    const raw = param?.valeur_string?.trim();
    if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      return null;
    }
    return raw;
  }

  async findStockMovementById(
    tenantId: string,
    id: string,
    tx?: StockTx
  ): Promise<StockMovementRecord | null> {
    const db = tx ?? this.prisma;
    const row = await db.stockMovement.findFirst({
      where: { tenant_id: tenantId, id },
      include: MOVEMENT_INCLUDE
    });
    return row ? mapMovement(row) : null;
  }

  async findReversalByOriginId(
    tenantId: string,
    originMovementId: string,
    tx?: StockTx
  ): Promise<StockMovementRecord | null> {
    const db = tx ?? this.prisma;
    const row = await db.stockMovement.findFirst({
      where: {
        tenant_id: tenantId,
        mouvement_origine_id: originMovementId
      },
      include: MOVEMENT_INCLUDE
    });
    return row ? mapMovement(row) : null;
  }

  async ensureAndLockStockLevel(
    tenantId: string,
    depotId: string,
    articleId: string,
    tx: StockTx
  ): Promise<LockedStockLevelRow> {
    const newId = crypto.randomUUID();
    await tx.$executeRaw`
      INSERT INTO "stk_stock_depot" (
        "id", "tenant_id", "depot_id", "article_id",
        "qte_physique", "qte_reservee", "qte_disponible", "cump_tnd", "updated_at"
      )
      VALUES (
        ${newId}::uuid, ${tenantId}::uuid, ${depotId}::uuid, ${articleId}::uuid,
        0.000, 0.000, 0.000, 0.000, CURRENT_TIMESTAMP
      )
      ON CONFLICT ("tenant_id", "depot_id", "article_id") DO NOTHING
    `;

    const rows = await tx.$queryRaw<
      Array<{
        id: string;
        tenant_id: string;
        depot_id: string;
        article_id: string;
        qte_physique: Prisma.Decimal;
        qte_reservee: Prisma.Decimal;
        qte_disponible: Prisma.Decimal;
        cump_tnd: Prisma.Decimal;
        derniere_entree_at: Date | null;
        derniere_sortie_at: Date | null;
        updated_at: Date;
      }>
    >`
      SELECT
        "id", "tenant_id", "depot_id", "article_id",
        "qte_physique", "qte_reservee", "qte_disponible", "cump_tnd",
        "derniere_entree_at", "derniere_sortie_at", "updated_at"
      FROM "stk_stock_depot"
      WHERE "tenant_id" = ${tenantId}::uuid
        AND "depot_id" = ${depotId}::uuid
        AND "article_id" = ${articleId}::uuid
      FOR UPDATE
    `;

    const row = rows[0];
    if (!row) {
      throw new Error("Failed to lock stk_stock_depot row");
    }

    return {
      id: row.id,
      tenant_id: row.tenant_id,
      depot_id: row.depot_id,
      article_id: row.article_id,
      qte_physique: toFixed3(row.qte_physique),
      qte_reservee: toFixed3(row.qte_reservee),
      qte_disponible: toFixed3(row.qte_disponible),
      cump_tnd: toFixed3(row.cump_tnd),
      derniere_entree_at: row.derniere_entree_at,
      derniere_sortie_at: row.derniere_sortie_at,
      updated_at: row.updated_at
    };
  }

  async updateStockLevel(
    tenantId: string,
    stockLevelId: string,
    input: UpdateStockLevelRepoInput,
    tx: StockTx
  ): Promise<LockedStockLevelRow> {
    const updated = await tx.stockLevel.update({
      where: { id: stockLevelId },
      data: {
        qte_physique: input.qte_physique,
        qte_reservee: input.qte_reservee,
        qte_disponible: input.qte_disponible,
        cump_tnd: input.cump_tnd,
        ...(input.derniere_entree_at !== undefined
          ? { derniere_entree_at: input.derniere_entree_at }
          : {}),
        ...(input.derniere_sortie_at !== undefined
          ? { derniere_sortie_at: input.derniere_sortie_at }
          : {})
      }
    });

    if (updated.tenant_id !== tenantId) {
      throw new Error("Cross-tenant stock level update blocked");
    }

    return {
      id: updated.id,
      tenant_id: updated.tenant_id,
      depot_id: updated.depot_id,
      article_id: updated.article_id,
      qte_physique: toFixed3(updated.qte_physique),
      qte_reservee: toFixed3(updated.qte_reservee),
      qte_disponible: toFixed3(updated.qte_disponible),
      cump_tnd: toFixed3(updated.cump_tnd),
      derniere_entree_at: updated.derniere_entree_at,
      derniere_sortie_at: updated.derniere_sortie_at,
      updated_at: updated.updated_at
    };
  }

  async createStockMovement(
    tenantId: string,
    input: CreateStockMovementRepoInput,
    tx: StockTx
  ): Promise<StockMovementRecord> {
    const row = await tx.stockMovement.create({
      data: {
        tenant_id: tenantId,
        depot_id: input.depot_id,
        article_id: input.article_id,
        type_mouvement: input.type_mouvement,
        sens: input.sens,
        quantite: input.quantite,
        cout_unitaire_tnd: input.cout_unitaire_tnd,
        valeur_totale_tnd: input.valeur_totale_tnd,
        cump_apres_tnd: input.cump_apres_tnd,
        stock_apres: input.stock_apres,
        source_doc_type: input.source_doc_type,
        source_doc_id: input.source_doc_id,
        source_doc_numero: input.source_doc_numero,
        mouvement_origine_id: input.mouvement_origine_id ?? null,
        beneficiaire_ref: input.beneficiaire_ref ?? null,
        motif: input.motif,
        date_mouvement: input.date_mouvement,
        created_by: input.created_by
      },
      include: MOVEMENT_INCLUDE
    });
    return mapMovement(row);
  }

  async findStockLevels(
    tenantId: string,
    filter: ListStockLevelsFilter
  ): Promise<StockLevelsQueryResult> {
    const where: Prisma.StockLevelWhereInput = {
      tenant_id: tenantId,
      ...(filter.depot_id ? { depot_id: filter.depot_id } : {}),
      ...(filter.article_id ? { article_id: filter.article_id } : {})
    };

    if (filter.search) {
      where.article = {
        OR: [
          { code: { contains: filter.search, mode: "insensitive" } },
          { designation_fr: { contains: filter.search, mode: "insensitive" } },
          { designation_ar: { contains: filter.search, mode: "insensitive" } }
        ]
      };
    }

    const rows = await this.prisma.stockLevel.findMany({
      where,
      include: {
        depot: {
          select: { id: true, code: true, libelle_fr: true, libelle_ar: true }
        },
        article: {
          select: {
            id: true,
            code: true,
            designation_fr: true,
            designation_ar: true,
            mode_gestion_stock: true,
            politique_stock_negatif: true,
            seuil_alerte_stock: true,
            stock_securite: true,
            unite: { select: { code: true } }
          }
        }
      },
      orderBy: [{ article: { code: "asc" } }, { depot: { code: "asc" } }]
    });

    let totalValueMillimes = 0n;
    let nbSousSeuil = 0;
    let nbRuptureOuNegatif = 0;

    const allMapped: StockLevelListRecord[] = rows.map((row) => {
      const qtePhysique = toFixed3(row.qte_physique);
      const qteReservee = toFixed3(row.qte_reservee);
      const qteDisponible = toFixed3(row.qte_disponible);
      const cumpTnd = toFixed3(row.cump_tnd);
      const seuilAlerte = row.article.seuil_alerte_stock
        ? toFixed3(row.article.seuil_alerte_stock)
        : null;
      const stockSecurite = row.article.stock_securite
        ? toFixed3(row.article.stock_securite)
        : null;

      const valueMillimes = calculateValueMillimes(
        parseScaled3(qtePhysique),
        parseScaled3(cumpTnd)
      );
      totalValueMillimes += valueMillimes;

      const statutAlerte = computeAlertStatus(qteDisponible, seuilAlerte);
      if (statutAlerte === "SOUS_SEUIL") nbSousSeuil += 1;
      if (statutAlerte === "RUPTURE" || statutAlerte === "NEGATIF") nbRuptureOuNegatif += 1;

      return {
        id: row.id,
        tenant_id: row.tenant_id,
        depot_id: row.depot_id,
        depot: row.depot,
        article_id: row.article_id,
        article: {
          id: row.article.id,
          code: row.article.code,
          designation_fr: row.article.designation_fr,
          designation_ar: row.article.designation_ar,
          mode_gestion_stock: row.article.mode_gestion_stock,
          politique_stock_negatif: row.article.politique_stock_negatif,
          seuil_alerte_stock: seuilAlerte,
          stock_securite: stockSecurite,
          unite_code: row.article.unite.code
        },
        qte_physique: qtePhysique,
        qte_reservee: qteReservee,
        qte_disponible: qteDisponible,
        cump_tnd: cumpTnd,
        valeur_stock_tnd: formatScaled3(valueMillimes),
        statut_alerte: statutAlerte,
        derniere_entree_at: row.derniere_entree_at,
        derniere_sortie_at: row.derniere_sortie_at,
        updated_at: row.updated_at
      };
    });

    const filtered = allMapped.filter((item) => {
      if (filter.non_zero_only && parseScaled3(item.qte_physique) === 0n) {
        return false;
      }
      if (filter.alert_only && item.statut_alerte === "OK") {
        return false;
      }
      return true;
    });

    const total = filtered.length;
    const start = (filter.page - 1) * filter.limit;
    const paged = filtered.slice(start, start + filter.limit);

    return {
      items: paged,
      total,
      total_valeur_stock_tnd: formatScaled3(totalValueMillimes),
      kpis: {
        nb_articles_stockes: allMapped.length,
        nb_sous_seuil: nbSousSeuil,
        nb_rupture_ou_negatif: nbRuptureOuNegatif
      }
    };
  }

  async findStockMovements(
    tenantId: string,
    filter: ListStockMovementsFilter
  ): Promise<{ items: StockMovementRecord[]; total: number }> {
    const where: Prisma.StockMovementWhereInput = {
      tenant_id: tenantId,
      ...(filter.depot_id ? { depot_id: filter.depot_id } : {}),
      ...(filter.article_id ? { article_id: filter.article_id } : {}),
      ...(filter.type_mouvement ? { type_mouvement: filter.type_mouvement } : {}),
      ...(filter.sens ? { sens: filter.sens } : {}),
      ...(filter.source_doc_type ? { source_doc_type: filter.source_doc_type } : {})
    };

    if (filter.date_from || filter.date_to) {
      where.date_mouvement = {
        ...(filter.date_from ? { gte: new Date(`${filter.date_from}T00:00:00.000Z`) } : {}),
        ...(filter.date_to ? { lte: new Date(`${filter.date_to}T23:59:59.999Z`) } : {})
      };
    }

    const skip = (filter.page - 1) * filter.limit;
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.stockMovement.findMany({
        where,
        include: MOVEMENT_INCLUDE,
        orderBy: [{ date_mouvement: "desc" }, { created_at: "desc" }],
        skip,
        take: filter.limit
      }),
      this.prisma.stockMovement.count({ where })
    ]);

    return {
      items: rows.map(mapMovement),
      total
    };
  }
}
