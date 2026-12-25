import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import { InMemoryCommercialEventPublisher } from "./lib/kafka.js";
import {
  calculateValueMillimes,
  calculateValueTnd,
  formatScaled3,
  parseScaled3
} from "./lib/stock-cump.js";
import type {
  ClosingSnapshotRowInput,
  CreateStockMovementRepoInput,
  InventoryRepository,
  ListStockClosingLinesFilter,
  ListStockLevelsFilter,
  ListStockMovementsFilter,
  LockedStockLevelRow,
  StockArticleInfo,
  StockClosingLineRecord,
  StockClosingSummaryRecord,
  StockLevelListRecord,
  StockLevelsQueryResult,
  StockMovementRecord,
  StockTx,
  StockWarehouseInfo,
  UpdateStockLevelRepoInput
} from "./modules/inventory/inventory.repository.js";
import type {
  CreateTransferRepoInput,
  ListStockTransfersFilter,
  StockTransferRecord,
  StockTransfersRepository,
  TransferArticleInfo,
  TransferWarehouseSummary,
  UpdateTransferRepoInput,
  ValidatedTransferLineCost
} from "./modules/stock-transfers/stock-transfers.repository.js";
import type {
  CreateInventoryRepoInput,
  InventoryCandidateArticle,
  InventoryWarehouseSummary,
  ListStockInventoriesFilter,
  StockInventoriesRepository,
  StockInventoryRecord,
  UpdateInventoryLineCountRepoInput
} from "./modules/stock-inventories/stock-inventories.repository.js";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function headersFor(tenantId: string, userId: string): Record<string, string> {
  return {
    "x-tenant-id": tenantId,
    "x-user-id": userId,
    "x-correlation-id": crypto.randomUUID()
  };
}

interface StoredClosureRow {
  id: string;
  tenant_id: string;
  exercice: number;
  date_cloture: string;
  depot_id: string;
  article_id: string;
  qte_cloture: string;
  cump_cloture_tnd: string;
  valeur_cloture_tnd: string;
  cloture_at: Date;
  cloture_by: string;
}

class InMemoryLot1BStore {
  articles = new Map<string, StockArticleInfo & { tenant_id: string }>();
  warehouses = new Map<string, StockWarehouseInfo & { tenant_id: string }>();
  levels = new Map<string, LockedStockLevelRow>();
  movements: StockMovementRecord[] = [];
  transfers = new Map<string, StockTransferRecord>();
  inventories = new Map<string, StockInventoryRecord>();
  closures: StoredClosureRow[] = [];
  tenantPolicy = new Map<string, "BLOQUE" | "ALERTE" | "AUTORISE">();
  tenantLockDate = new Map<string, string | null>();
  sequences = new Map<string, number>();

  levelKey(tenantId: string, depotId: string, articleId: string): string {
    return `${tenantId}:${depotId}:${articleId}`;
  }

  async runInTransaction<T>(fn: (tx: StockTx) => Promise<T>): Promise<T> {
    const snapLevels = structuredClone(this.levels);
    const snapMovements = structuredClone(this.movements);
    const snapTransfers = structuredClone(this.transfers);
    const snapInventories = structuredClone(this.inventories);
    const snapClosures = structuredClone(this.closures);
    const snapLockDate = structuredClone(this.tenantLockDate);
    const snapSeq = structuredClone(this.sequences);
    try {
      return await fn({} as StockTx);
    } catch (err) {
      this.levels = snapLevels;
      this.movements = snapMovements;
      this.transfers = snapTransfers;
      this.inventories = snapInventories;
      this.closures = snapClosures;
      this.tenantLockDate = snapLockDate;
      this.sequences = snapSeq;
      throw err;
    }
  }

  nextSequence(tenantId: string, docType: string, exercice: number): number {
    const key = `${tenantId}:${docType}:${exercice}`;
    const next = (this.sequences.get(key) ?? 0) + 1;
    this.sequences.set(key, next);
    return next;
  }

  seedWarehouse(tenantId: string, code: string, libelleFr: string): string {
    const id = crypto.randomUUID();
    this.warehouses.set(id, {
      id,
      tenant_id: tenantId,
      code,
      libelle_fr: libelleFr,
      libelle_ar: null,
      statut: "ACTIF"
    });
    return id;
  }

  seedArticle(
    tenantId: string,
    code: string,
    mode: "NON_STOCKE" | "QUANTITE" | "SERIE" = "QUANTITE",
    policy: "HERITE_TENANT" | "BLOQUE" | "ALERTE" | "AUTORISE" = "HERITE_TENANT"
  ): string {
    const id = crypto.randomUUID();
    this.articles.set(id, {
      id,
      tenant_id: tenantId,
      code,
      designation_fr: `Article ${code}`,
      designation_ar: null,
      mode_gestion_stock: mode,
      politique_stock_negatif: policy,
      seuil_alerte_stock: null,
      stock_securite: null,
      statut: "ACTIF"
    });
    return id;
  }
}

class InMemoryInventoryRepo implements InventoryRepository {
  constructor(private readonly store: InMemoryLot1BStore) {}

  runInTransaction<T>(fn: (tx: StockTx) => Promise<T>): Promise<T> {
    return this.store.runInTransaction(fn);
  }

  async findArticleForStock(tenantId: string, articleId: string): Promise<StockArticleInfo | null> {
    const a = this.store.articles.get(articleId);
    return a && a.tenant_id === tenantId ? a : null;
  }

  async findWarehouseForStock(tenantId: string, depotId: string): Promise<StockWarehouseInfo | null> {
    const w = this.store.warehouses.get(depotId);
    return w && w.tenant_id === tenantId ? w : null;
  }

  async findTenantNegativeStockPolicy(tenantId: string): Promise<"BLOQUE" | "ALERTE" | "AUTORISE"> {
    return this.store.tenantPolicy.get(tenantId) ?? "BLOQUE";
  }

  async findTenantStockLockDate(tenantId: string): Promise<string | null> {
    return this.store.tenantLockDate.get(tenantId) ?? null;
  }

  async findStockMovementById(tenantId: string, id: string): Promise<StockMovementRecord | null> {
    return this.store.movements.find((m) => m.tenant_id === tenantId && m.id === id) ?? null;
  }

  async findReversalByOriginId(
    tenantId: string,
    originId: string
  ): Promise<StockMovementRecord | null> {
    return (
      this.store.movements.find(
        (m) => m.tenant_id === tenantId && m.mouvement_origine_id === originId
      ) ?? null
    );
  }

  async ensureAndLockStockLevel(
    tenantId: string,
    depotId: string,
    articleId: string
  ): Promise<LockedStockLevelRow> {
    const key = this.store.levelKey(tenantId, depotId, articleId);
    let row = this.store.levels.get(key);
    if (!row) {
      row = {
        id: crypto.randomUUID(),
        tenant_id: tenantId,
        depot_id: depotId,
        article_id: articleId,
        qte_physique: "0.000",
        qte_reservee: "0.000",
        qte_disponible: "0.000",
        cump_tnd: "0.000",
        derniere_entree_at: null,
        derniere_sortie_at: null,
        updated_at: new Date()
      };
      this.store.levels.set(key, row);
    }
    return { ...row };
  }

  async updateStockLevel(
    tenantId: string,
    stockLevelId: string,
    input: UpdateStockLevelRepoInput
  ): Promise<LockedStockLevelRow> {
    for (const [key, row] of this.store.levels.entries()) {
      if (row.id === stockLevelId && row.tenant_id === tenantId) {
        const updated: LockedStockLevelRow = {
          ...row,
          qte_physique: input.qte_physique,
          qte_reservee: input.qte_reservee,
          qte_disponible: input.qte_disponible,
          cump_tnd: input.cump_tnd,
          derniere_entree_at: input.derniere_entree_at ?? row.derniere_entree_at,
          derniere_sortie_at: input.derniere_sortie_at ?? row.derniere_sortie_at,
          updated_at: new Date()
        };
        this.store.levels.set(key, updated);
        return { ...updated };
      }
    }
    throw new Error("Stock level not found");
  }

  async createStockMovement(
    tenantId: string,
    input: CreateStockMovementRepoInput
  ): Promise<StockMovementRecord> {
    const depot = this.store.warehouses.get(input.depot_id)!;
    const article = this.store.articles.get(input.article_id)!;
    const record: StockMovementRecord = {
      id: crypto.randomUUID(),
      tenant_id: tenantId,
      depot_id: input.depot_id,
      depot: {
        id: depot.id,
        code: depot.code,
        libelle_fr: depot.libelle_fr,
        libelle_ar: depot.libelle_ar
      },
      article_id: input.article_id,
      article: {
        id: article.id,
        code: article.code,
        designation_fr: article.designation_fr,
        designation_ar: article.designation_ar
      },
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
      reversed_by_movement_id: null,
      motif: input.motif,
      date_mouvement: input.date_mouvement,
      created_at: new Date(),
      created_by: input.created_by
    };
    this.store.movements.push(record);
    return record;
  }

  async findStockLevels(
    tenantId: string,
    filter: ListStockLevelsFilter
  ): Promise<StockLevelsQueryResult> {
    const items: StockLevelListRecord[] = [];
    let totalMillimes = 0n;
    for (const row of this.store.levels.values()) {
      if (row.tenant_id !== tenantId) continue;
      if (filter.depot_id && row.depot_id !== filter.depot_id) continue;
      if (filter.article_id && row.article_id !== filter.article_id) continue;
      const depot = this.store.warehouses.get(row.depot_id)!;
      const article = this.store.articles.get(row.article_id)!;
      const val = calculateValueTnd(row.qte_physique, row.cump_tnd);
      totalMillimes += parseScaled3(val);
      items.push({
        ...row,
        depot: {
          id: depot.id,
          code: depot.code,
          libelle_fr: depot.libelle_fr,
          libelle_ar: depot.libelle_ar
        },
        article: {
          ...article,
          unite_code: "U"
        },
        valeur_stock_tnd: val,
        statut_alerte: "OK"
      });
    }
    return {
      items,
      total: items.length,
      total_valeur_stock_tnd: formatScaled3(totalMillimes),
      kpis: {
        nb_articles_stockes: items.length,
        nb_sous_seuil: 0,
        nb_rupture_ou_negatif: 0
      }
    };
  }

  async findStockLevelsByFiscalYear(
    tenantId: string,
    exercice: number,
    filter: ListStockLevelsFilter
  ): Promise<StockLevelsQueryResult> {
    const yearStart = new Date(`${exercice}-01-01T00:00:00.000Z`).getTime();
    const yearEnd = new Date(`${exercice}-12-31T23:59:59.999Z`).getTime();

    const buckets = new Map<
      string,
      {
        depotId: string;
        articleId: string;
        qteInitiale: bigint;
        totalEntrees: bigint;
        totalSorties: bigint;
        cumpMillimes: bigint;
      }
    >();

    for (const c of this.store.closures) {
      if (c.tenant_id !== tenantId || c.exercice !== exercice - 1) continue;
      if (filter.depot_id && c.depot_id !== filter.depot_id) continue;
      if (filter.article_id && c.article_id !== filter.article_id) continue;
      const key = `${c.depot_id}:${c.article_id}`;
      buckets.set(key, {
        depotId: c.depot_id,
        articleId: c.article_id,
        qteInitiale: parseScaled3(c.qte_cloture),
        totalEntrees: 0n,
        totalSorties: 0n,
        cumpMillimes: parseScaled3(c.cump_cloture_tnd)
      });
    }

    const yearMovs = this.store.movements
      .filter((m) => {
        if (m.tenant_id !== tenantId) return false;
        if (filter.depot_id && m.depot_id !== filter.depot_id) return false;
        if (filter.article_id && m.article_id !== filter.article_id) return false;
        const ts = m.date_mouvement.getTime();
        return ts >= yearStart && ts <= yearEnd;
      })
      .sort((a, b) => a.date_mouvement.getTime() - b.date_mouvement.getTime());

    for (const m of yearMovs) {
      const key = `${m.depot_id}:${m.article_id}`;
      let b = buckets.get(key);
      if (!b) {
        b = {
          depotId: m.depot_id,
          articleId: m.article_id,
          qteInitiale: 0n,
          totalEntrees: 0n,
          totalSorties: 0n,
          cumpMillimes: 0n
        };
        buckets.set(key, b);
      }
      const qty = parseScaled3(m.quantite);
      if (m.sens === "ENTREE") b.totalEntrees += qty;
      else b.totalSorties += qty;
      b.cumpMillimes = parseScaled3(m.cump_apres_tnd);
    }

    let totalMillimes = 0n;
    const items: StockLevelListRecord[] = Array.from(buckets.entries()).map(([key, b]) => {
      const depot = this.store.warehouses.get(b.depotId)!;
      const article = this.store.articles.get(b.articleId)!;
      const qteFinale = b.qteInitiale + b.totalEntrees - b.totalSorties;
      const valMillimes = calculateValueMillimes(qteFinale, b.cumpMillimes);
      totalMillimes += valMillimes;
      return {
        id: `${exercice}:${key}`,
        tenant_id: tenantId,
        depot_id: depot.id,
        depot: {
          id: depot.id,
          code: depot.code,
          libelle_fr: depot.libelle_fr,
          libelle_ar: depot.libelle_ar
        },
        article_id: article.id,
        article: { ...article, unite_code: "U" },
        qte_physique: formatScaled3(qteFinale),
        qte_reservee: "0.000",
        qte_disponible: formatScaled3(qteFinale),
        cump_tnd: formatScaled3(b.cumpMillimes),
        valeur_stock_tnd: formatScaled3(valMillimes),
        statut_alerte: "OK",
        derniere_entree_at: null,
        derniere_sortie_at: null,
        updated_at: new Date(),
        qte_initiale: formatScaled3(b.qteInitiale),
        total_entrees: formatScaled3(b.totalEntrees),
        total_sorties: formatScaled3(b.totalSorties),
        qte_finale: formatScaled3(qteFinale),
        valeur_finale_tnd: formatScaled3(valMillimes)
      };
    });

    return {
      items,
      total: items.length,
      total_valeur_stock_tnd: formatScaled3(totalMillimes),
      kpis: {
        nb_articles_stockes: items.length,
        nb_sous_seuil: 0,
        nb_rupture_ou_negatif: 0
      }
    };
  }

  async findStockMovements(
    tenantId: string,
    filter: ListStockMovementsFilter
  ): Promise<{ items: StockMovementRecord[]; total: number }> {
    const items = this.store.movements.filter((m) => {
      if (m.tenant_id !== tenantId) return false;
      if (filter.depot_id && m.depot_id !== filter.depot_id) return false;
      if (filter.article_id && m.article_id !== filter.article_id) return false;
      if (filter.type_mouvement && m.type_mouvement !== filter.type_mouvement) return false;
      if (filter.source_doc_type && m.source_doc_type !== filter.source_doc_type) return false;
      return true;
    });
    return { items, total: items.length };
  }

  async listClosings(tenantId: string): Promise<StockClosingSummaryRecord[]> {
    const byYear = new Map<
      number,
      { exercice: number; date_cloture: string; nb: number; total: bigint; at: Date; by: string }
    >();
    for (const c of this.store.closures) {
      if (c.tenant_id !== tenantId) continue;
      const cur = byYear.get(c.exercice);
      const val = parseScaled3(c.valeur_cloture_tnd);
      if (!cur) {
        byYear.set(c.exercice, {
          exercice: c.exercice,
          date_cloture: c.date_cloture,
          nb: 1,
          total: val,
          at: c.cloture_at,
          by: c.cloture_by
        });
      } else {
        cur.nb += 1;
        cur.total += val;
      }
    }
    return Array.from(byYear.values()).map((x) => ({
      exercice: x.exercice,
      date_cloture: x.date_cloture,
      nb_lignes: x.nb,
      valeur_totale_tnd: formatScaled3(x.total),
      cloture_at: x.at,
      cloture_by: x.by
    }));
  }

  async findClosingLines(
    tenantId: string,
    exercice: number,
    _filter: ListStockClosingLinesFilter
  ): Promise<{
    items: StockClosingLineRecord[];
    total: number;
    summary: StockClosingSummaryRecord | null;
  }> {
    const rows = this.store.closures.filter(
      (c) => c.tenant_id === tenantId && c.exercice === exercice
    );
    if (rows.length === 0) return { items: [], total: 0, summary: null };
    let totalMillimes = 0n;
    const items: StockClosingLineRecord[] = rows.map((r) => {
      totalMillimes += parseScaled3(r.valeur_cloture_tnd);
      const depot = this.store.warehouses.get(r.depot_id)!;
      const article = this.store.articles.get(r.article_id)!;
      return {
        ...r,
        depot: {
          id: depot.id,
          code: depot.code,
          libelle_fr: depot.libelle_fr,
          libelle_ar: depot.libelle_ar
        },
        article: {
          id: article.id,
          code: article.code,
          designation_fr: article.designation_fr,
          designation_ar: article.designation_ar,
          unite_code: "U"
        }
      };
    });
    const first = rows[0]!;
    return {
      items,
      total: items.length,
      summary: {
        exercice,
        date_cloture: first.date_cloture,
        nb_lignes: rows.length,
        valeur_totale_tnd: formatScaled3(totalMillimes),
        cloture_at: first.cloture_at,
        cloture_by: first.cloture_by
      }
    };
  }

  async countClosingsForYear(tenantId: string, exercice: number): Promise<number> {
    return this.store.closures.filter(
      (c) => c.tenant_id === tenantId && c.exercice === exercice
    ).length;
  }

  async findLatestClosedFiscalYear(tenantId: string): Promise<number | null> {
    const years = this.store.closures
      .filter((c) => c.tenant_id === tenantId)
      .map((c) => c.exercice);
    return years.length > 0 ? Math.max(...years) : null;
  }

  async countOpenDocumentsUpToDate(
    tenantId: string,
    dateClotureIso: string
  ): Promise<{ openTransfers: number; openInventories: number }> {
    let openTransfers = 0;
    for (const t of this.store.transfers.values()) {
      if (t.tenant_id === tenantId && t.statut === "BROUILLON" && t.date_transfert <= dateClotureIso) {
        openTransfers += 1;
      }
    }
    let openInventories = 0;
    for (const inv of this.store.inventories.values()) {
      if (
        inv.tenant_id === tenantId &&
        (inv.statut === "BROUILLON" || inv.statut === "EN_COURS") &&
        inv.date_inventaire <= dateClotureIso
      ) {
        openInventories += 1;
      }
    }
    return { openTransfers, openInventories };
  }

  async computeClosingSnapshotUpToDate(
    tenantId: string,
    dateClotureIso: string
  ): Promise<ClosingSnapshotRowInput[]> {
    const cutoff = new Date(`${dateClotureIso}T23:59:59.999Z`).getTime();
    const movs = this.store.movements
      .filter((m) => m.tenant_id === tenantId && m.date_mouvement.getTime() <= cutoff)
      .sort((a, b) => a.date_mouvement.getTime() - b.date_mouvement.getTime());

    const acc = new Map<
      string,
      { depot_id: string; article_id: string; qty: bigint; cump: bigint }
    >();
    for (const m of movs) {
      const key = `${m.depot_id}:${m.article_id}`;
      let e = acc.get(key);
      if (!e) {
        e = { depot_id: m.depot_id, article_id: m.article_id, qty: 0n, cump: 0n };
        acc.set(key, e);
      }
      const q = parseScaled3(m.quantite);
      e.qty += m.sens === "ENTREE" ? q : -q;
      e.cump = parseScaled3(m.cump_apres_tnd);
    }

    return Array.from(acc.values()).map((e) => ({
      depot_id: e.depot_id,
      article_id: e.article_id,
      qte_cloture: formatScaled3(e.qty),
      cump_cloture_tnd: formatScaled3(e.cump),
      valeur_cloture_tnd: formatScaled3(calculateValueMillimes(e.qty, e.cump))
    }));
  }

  async insertClosingSnapshot(
    tenantId: string,
    params: {
      exercice: number;
      dateCloture: Date;
      clotureBy: string;
      rows: ClosingSnapshotRowInput[];
    }
  ): Promise<void> {
    const iso = params.dateCloture.toISOString().slice(0, 10);
    for (const r of params.rows) {
      this.store.closures.push({
        id: crypto.randomUUID(),
        tenant_id: tenantId,
        exercice: params.exercice,
        date_cloture: iso,
        depot_id: r.depot_id,
        article_id: r.article_id,
        qte_cloture: r.qte_cloture,
        cump_cloture_tnd: r.cump_cloture_tnd,
        valeur_cloture_tnd: r.valeur_cloture_tnd,
        cloture_at: new Date(),
        cloture_by: params.clotureBy
      });
    }
  }

  async upsertTenantStockLockDate(tenantId: string, dateClotureIso: string): Promise<void> {
    this.store.tenantLockDate.set(tenantId, dateClotureIso);
  }
}

class InMemoryTransfersRepo implements StockTransfersRepository {
  constructor(private readonly store: InMemoryLot1BStore) {}

  runInTransaction<T>(fn: (tx: StockTx) => Promise<T>): Promise<T> {
    return this.store.runInTransaction(fn);
  }

  async findWarehouseById(tenantId: string, id: string): Promise<TransferWarehouseSummary | null> {
    const w = this.store.warehouses.get(id);
    return w && w.tenant_id === tenantId ? w : null;
  }

  async findArticlesByIds(tenantId: string, ids: string[]): Promise<TransferArticleInfo[]> {
    const out: TransferArticleInfo[] = [];
    for (const id of ids) {
      const a = this.store.articles.get(id);
      if (a && a.tenant_id === tenantId) {
        out.push({
          id: a.id,
          code: a.code,
          designation_fr: a.designation_fr,
          designation_ar: a.designation_ar,
          unite_code: "U",
          mode_gestion_stock: a.mode_gestion_stock,
          statut: a.statut
        });
      }
    }
    return out;
  }

  async findAll(
    tenantId: string,
    filter: ListStockTransfersFilter
  ): Promise<{ items: StockTransferRecord[]; total: number }> {
    const items = Array.from(this.store.transfers.values()).filter((t) => {
      if (t.tenant_id !== tenantId) return false;
      if (filter.statut && t.statut !== filter.statut) return false;
      if (filter.depot_source_id && t.depot_source_id !== filter.depot_source_id) return false;
      if (filter.depot_destination_id && t.depot_destination_id !== filter.depot_destination_id)
        return false;
      return true;
    });
    return { items, total: items.length };
  }

  async findById(
    tenantId: string,
    id: string,
    options?: { includeMovements?: boolean }
  ): Promise<StockTransferRecord | null> {
    const t = this.store.transfers.get(id);
    if (!t || t.tenant_id !== tenantId) return null;
    if (!options?.includeMovements) return structuredClone(t);
    const movements = this.store.movements
      .filter((m) => m.tenant_id === tenantId && m.source_doc_type === "STOCK_TRANSFER" && m.source_doc_id === id)
      .map((m) => ({
        id: m.id,
        depot_id: m.depot_id,
        depot_code: m.depot.code,
        depot_libelle_fr: m.depot.libelle_fr,
        depot_libelle_ar: m.depot.libelle_ar,
        article_id: m.article_id,
        article_code: m.article.code,
        type_mouvement: m.type_mouvement,
        sens: m.sens,
        quantite: m.quantite,
        cout_unitaire_tnd: m.cout_unitaire_tnd,
        valeur_totale_tnd: m.valeur_totale_tnd,
        cump_apres_tnd: m.cump_apres_tnd,
        stock_apres: m.stock_apres,
        date_mouvement: m.date_mouvement
      }));
    return { ...structuredClone(t), movements };
  }

  async createDraft(tenantId: string, input: CreateTransferRepoInput): Promise<StockTransferRecord> {
    const id = crypto.randomUUID();
    const src = this.store.warehouses.get(input.depot_source_id)!;
    const dst = this.store.warehouses.get(input.depot_destination_id)!;
    const now = new Date();
    const rec: StockTransferRecord = {
      id,
      tenant_id: tenantId,
      numero_transfert: input.numero_transfert,
      has_legal_number: false,
      exercice_comptable: input.exercice_comptable,
      depot_source_id: src.id,
      depot_source: { id: src.id, code: src.code, libelle_fr: src.libelle_fr, libelle_ar: src.libelle_ar },
      depot_destination_id: dst.id,
      depot_destination: { id: dst.id, code: dst.code, libelle_fr: dst.libelle_fr, libelle_ar: dst.libelle_ar },
      date_transfert: input.date_transfert.toISOString().slice(0, 10),
      statut: "BROUILLON",
      motif: input.motif,
      notes: input.notes,
      validated_at: null,
      validated_by: null,
      cancelled_at: null,
      cancelled_by: null,
      motif_annulation: null,
      created_at: now,
      created_by: input.created_by,
      updated_at: now,
      updated_by: input.created_by,
      version_lock: 1,
      lignes: input.lignes.map((l) => ({
        id: crypto.randomUUID(),
        transfert_id: id,
        ...l,
        cout_unitaire_tnd: "0.000",
        valeur_totale_tnd: "0.000"
      }))
    };
    this.store.transfers.set(id, rec);
    return structuredClone(rec);
  }

  async updateDraft(
    tenantId: string,
    id: string,
    input: UpdateTransferRepoInput
  ): Promise<StockTransferRecord> {
    const existing = this.store.transfers.get(id)!;
    const src = this.store.warehouses.get(input.depot_source_id)!;
    const dst = this.store.warehouses.get(input.depot_destination_id)!;
    const updated: StockTransferRecord = {
      ...existing,
      exercice_comptable: input.exercice_comptable,
      depot_source_id: src.id,
      depot_source: { id: src.id, code: src.code, libelle_fr: src.libelle_fr, libelle_ar: src.libelle_ar },
      depot_destination_id: dst.id,
      depot_destination: { id: dst.id, code: dst.code, libelle_fr: dst.libelle_fr, libelle_ar: dst.libelle_ar },
      date_transfert: input.date_transfert.toISOString().slice(0, 10),
      motif: input.motif,
      notes: input.notes,
      updated_by: input.updated_by,
      updated_at: new Date(),
      version_lock: existing.version_lock + 1,
      lignes: input.lignes.map((l) => ({
        id: crypto.randomUUID(),
        transfert_id: id,
        ...l,
        cout_unitaire_tnd: "0.000",
        valeur_totale_tnd: "0.000"
      }))
    };
    if (updated.tenant_id !== tenantId) throw new Error("Cross-tenant");
    this.store.transfers.set(id, updated);
    return structuredClone(updated);
  }

  async cancelDraft(
    tenantId: string,
    id: string,
    userId: string,
    motif: string
  ): Promise<StockTransferRecord> {
    const existing = this.store.transfers.get(id)!;
    if (existing.tenant_id !== tenantId) throw new Error("Cross-tenant");
    const updated: StockTransferRecord = {
      ...existing,
      statut: "ANNULE",
      cancelled_at: new Date(),
      cancelled_by: userId,
      motif_annulation: motif,
      updated_by: userId,
      version_lock: existing.version_lock + 1
    };
    this.store.transfers.set(id, updated);
    return structuredClone(updated);
  }

  async allocateNextLegalNumber(_tx: StockTx, tenantId: string, exercice: number): Promise<string> {
    const seq = this.store.nextSequence(tenantId, "STOCK_TRANSFER", exercice);
    return `TRF-${exercice}-${String(seq).padStart(5, "0")}`;
  }

  async markValidated(
    _tx: StockTx,
    tenantId: string,
    id: string,
    params: {
      numero_transfert: string;
      validated_by: string;
      validated_at: Date;
      lineCosts: ValidatedTransferLineCost[];
    }
  ): Promise<StockTransferRecord> {
    const existing = this.store.transfers.get(id)!;
    if (existing.tenant_id !== tenantId) throw new Error("Cross-tenant");
    const costMap = new Map(params.lineCosts.map((c) => [c.lineId, c]));
    const updated: StockTransferRecord = {
      ...existing,
      numero_transfert: params.numero_transfert,
      has_legal_number: true,
      statut: "VALIDE",
      validated_at: params.validated_at,
      validated_by: params.validated_by,
      updated_by: params.validated_by,
      version_lock: existing.version_lock + 1,
      lignes: existing.lignes.map((l) => {
        const c = costMap.get(l.id);
        return c ? { ...l, cout_unitaire_tnd: c.cout_unitaire_tnd, valeur_totale_tnd: c.valeur_totale_tnd } : l;
      })
    };
    this.store.transfers.set(id, updated);
    return structuredClone(updated);
  }
}

class InMemoryInventoriesRepo implements StockInventoriesRepository {
  constructor(private readonly store: InMemoryLot1BStore) {}

  runInTransaction<T>(fn: (tx: StockTx) => Promise<T>): Promise<T> {
    return this.store.runInTransaction(fn);
  }

  async findWarehouseById(tenantId: string, id: string): Promise<InventoryWarehouseSummary | null> {
    const w = this.store.warehouses.get(id);
    return w && w.tenant_id === tenantId ? w : null;
  }

  async findOpenInventoryForWarehouse(tenantId: string, depotId: string) {
    for (const inv of this.store.inventories.values()) {
      if (
        inv.tenant_id === tenantId &&
        inv.depot_id === depotId &&
        (inv.statut === "BROUILLON" || inv.statut === "EN_COURS")
      ) {
        return { id: inv.id, numero_inventaire: inv.numero_inventaire, statut: inv.statut };
      }
    }
    return null;
  }

  async findCandidateArticlesForWarehouse(
    tenantId: string,
    depotId: string,
    articleIds?: string[]
  ): Promise<InventoryCandidateArticle[]> {
    const list: InventoryCandidateArticle[] = [];
    for (const a of this.store.articles.values()) {
      if (a.tenant_id !== tenantId) continue;
      if (articleIds && articleIds.length > 0) {
        if (!articleIds.includes(a.id)) continue;
      } else {
        if (a.mode_gestion_stock === "NON_STOCKE" || a.statut !== "ACTIF") continue;
      }
      const lvl = this.store.levels.get(this.store.levelKey(tenantId, depotId, a.id));
      list.push({
        id: a.id,
        code: a.code,
        designation_fr: a.designation_fr,
        designation_ar: a.designation_ar,
        unite_code: "U",
        mode_gestion_stock: a.mode_gestion_stock,
        statut: a.statut,
        qte_theorique: lvl?.qte_physique ?? "0.000",
        cump_reference_tnd: lvl?.cump_tnd ?? "0.000"
      });
    }
    return list.sort((x, y) => x.code.localeCompare(y.code));
  }

  async findAll(
    tenantId: string,
    filter: ListStockInventoriesFilter
  ): Promise<{ items: StockInventoryRecord[]; total: number }> {
    const items = Array.from(this.store.inventories.values()).filter((i) => {
      if (i.tenant_id !== tenantId) return false;
      if (filter.depot_id && i.depot_id !== filter.depot_id) return false;
      if (filter.statut && i.statut !== filter.statut) return false;
      return true;
    });
    return { items, total: items.length };
  }

  async findById(
    tenantId: string,
    id: string,
    options?: { includeMovements?: boolean }
  ): Promise<StockInventoryRecord | null> {
    const inv = this.store.inventories.get(id);
    if (!inv || inv.tenant_id !== tenantId) return null;
    if (!options?.includeMovements) return structuredClone(inv);
    const movements = this.store.movements
      .filter((m) => m.tenant_id === tenantId && m.source_doc_type === "STOCK_INVENTORY" && m.source_doc_id === id)
      .map((m) => ({
        id: m.id,
        depot_id: m.depot_id,
        article_id: m.article_id,
        article_code: m.article.code,
        type_mouvement: m.type_mouvement,
        sens: m.sens,
        quantite: m.quantite,
        cout_unitaire_tnd: m.cout_unitaire_tnd,
        valeur_totale_tnd: m.valeur_totale_tnd,
        cump_apres_tnd: m.cump_apres_tnd,
        stock_apres: m.stock_apres,
        date_mouvement: m.date_mouvement
      }));
    return { ...structuredClone(inv), movements };
  }

  async createDraft(tenantId: string, input: CreateInventoryRepoInput): Promise<StockInventoryRecord> {
    const id = crypto.randomUUID();
    const depot = this.store.warehouses.get(input.depot_id)!;
    const now = new Date();
    const rec: StockInventoryRecord = {
      id,
      tenant_id: tenantId,
      numero_inventaire: input.numero_inventaire,
      has_legal_number: false,
      exercice_comptable: input.exercice_comptable,
      depot_id: depot.id,
      depot: { id: depot.id, code: depot.code, libelle_fr: depot.libelle_fr, libelle_ar: depot.libelle_ar },
      portee: input.portee,
      date_inventaire: input.date_inventaire.toISOString().slice(0, 10),
      statut: "BROUILLON",
      notes: input.notes,
      validated_at: null,
      validated_by: null,
      cancelled_at: null,
      cancelled_by: null,
      motif_annulation: null,
      created_at: now,
      created_by: input.created_by,
      updated_at: now,
      updated_by: input.created_by,
      version_lock: 1,
      lignes: input.lignes.map((l) => ({
        id: crypto.randomUUID(),
        inventaire_id: id,
        ...l,
        qte_comptee: null,
        ecart: null,
        cout_unitaire_tnd: null,
        valeur_ecart_tnd: null,
        motif_ecart: null
      }))
    };
    this.store.inventories.set(id, rec);
    return structuredClone(rec);
  }

  async updateLineCounts(
    tenantId: string,
    inventoryId: string,
    userId: string,
    updates: UpdateInventoryLineCountRepoInput[]
  ): Promise<StockInventoryRecord> {
    const existing = this.store.inventories.get(inventoryId)!;
    if (existing.tenant_id !== tenantId) throw new Error("Cross-tenant");
    const uMap = new Map(updates.map((u) => [u.lineId, u]));
    const updated: StockInventoryRecord = {
      ...existing,
      statut: "EN_COURS",
      updated_by: userId,
      updated_at: new Date(),
      version_lock: existing.version_lock + 1,
      lignes: existing.lignes.map((l) => {
        const u = uMap.get(l.id);
        return u
          ? {
              ...l,
              qte_comptee: u.qte_comptee,
              ecart: u.ecart,
              cout_unitaire_tnd: u.cout_unitaire_tnd,
              valeur_ecart_tnd: u.valeur_ecart_tnd,
              motif_ecart: u.motif_ecart
            }
          : l;
      })
    };
    this.store.inventories.set(inventoryId, updated);
    return structuredClone(updated);
  }

  async cancelInventory(
    tenantId: string,
    id: string,
    userId: string,
    motif: string
  ): Promise<StockInventoryRecord> {
    const existing = this.store.inventories.get(id)!;
    if (existing.tenant_id !== tenantId) throw new Error("Cross-tenant");
    const updated: StockInventoryRecord = {
      ...existing,
      statut: "ANNULE",
      cancelled_at: new Date(),
      cancelled_by: userId,
      motif_annulation: motif,
      updated_by: userId,
      version_lock: existing.version_lock + 1
    };
    this.store.inventories.set(id, updated);
    return structuredClone(updated);
  }

  async allocateNextLegalNumber(_tx: StockTx, tenantId: string, exercice: number): Promise<string> {
    const seq = this.store.nextSequence(tenantId, "STOCK_INVENTORY", exercice);
    return `INV-${exercice}-${String(seq).padStart(5, "0")}`;
  }

  async markValidated(
    _tx: StockTx,
    tenantId: string,
    id: string,
    params: { numero_inventaire: string; validated_by: string; validated_at: Date }
  ): Promise<StockInventoryRecord> {
    const existing = this.store.inventories.get(id)!;
    if (existing.tenant_id !== tenantId) throw new Error("Cross-tenant");
    const updated: StockInventoryRecord = {
      ...existing,
      numero_inventaire: params.numero_inventaire,
      has_legal_number: true,
      statut: "VALIDE",
      validated_at: params.validated_at,
      validated_by: params.validated_by,
      updated_by: params.validated_by,
      version_lock: existing.version_lock + 1
    };
    this.store.inventories.set(id, updated);
    return structuredClone(updated);
  }
}

function createTestContext() {
  const store = new InMemoryLot1BStore();
  const eventPublisher = new InMemoryCommercialEventPublisher();
  const app = buildApp({
    eventPublisher,
    inventoryRepository: new InMemoryInventoryRepo(store),
    stockTransfersRepository: new InMemoryTransfersRepo(store),
    stockInventoriesRepository: new InMemoryInventoriesRepo(store)
  });
  return { store, eventPublisher, app };
}

describe("Stock Lot 1B — Transfers, Physical Inventories & Fiscal Year Closing (Model A)", () => {
  it("executes atomic inter-warehouse transfer with exact CUMP recomputation and shared source_doc_id", async () => {
    const { store, eventPublisher, app } = createTestContext();
    const depA = store.seedWarehouse(TENANT_A, "DEP-A", "Dépôt A");
    const depB = store.seedWarehouse(TENANT_A, "DEP-B", "Dépôt B");
    const art = store.seedArticle(TENANT_A, "ART-001");

    // Initialize Dépôt A: 10 units @ 100.000 TND
    const initA = await app.inject({
      method: "POST",
      url: "/api/inventory/movements/manual",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_id: depA,
        article_id: art,
        type_mouvement: "INITIALISATION",
        quantite: "10.000",
        cout_unitaire_tnd: "100.000",
        date_mouvement: "2026-03-01T08:00:00.000Z"
      }
    });
    expect(initA.statusCode).toBe(201);

    // Initialize Dépôt B: 2 units @ 130.000 TND
    const initB = await app.inject({
      method: "POST",
      url: "/api/inventory/movements/manual",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_id: depB,
        article_id: art,
        type_mouvement: "INITIALISATION",
        quantite: "2.000",
        cout_unitaire_tnd: "130.000",
        date_mouvement: "2026-03-01T09:00:00.000Z"
      }
    });
    expect(initB.statusCode).toBe(201);

    // Create draft transfer of 4 units from A to B
    const createRes = await app.inject({
      method: "POST",
      url: "/api/inventory/transfers",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_source_id: depA,
        depot_destination_id: depB,
        date_transfert: "2026-03-10",
        motif: "Réapprovisionnement Dépôt B",
        lignes: [{ article_id: art, quantite: "4.000" }]
      }
    });
    expect(createRes.statusCode).toBe(201);
    const draft = createRes.json();
    expect(draft.statut).toBe("BROUILLON");

    // Validate transfer
    const valRes = await app.inject({
      method: "POST",
      url: `/api/inventory/transfers/${draft.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(valRes.statusCode).toBe(200);
    const { transfer, warnings } = valRes.json();
    expect(warnings).toEqual([]);
    expect(transfer.statut).toBe("VALIDE");
    expect(transfer.numero_transfert).toBe("TRF-2026-00001");
    expect(transfer.lignes[0].cout_unitaire_tnd).toBe("100.000");
    expect(transfer.lignes[0].valeur_totale_tnd).toBe("400.000");

    // Verify both movements share source_doc_id and exact CUMP values
    const trfMovs = store.movements.filter((m) => m.source_doc_id === transfer.id);
    expect(trfMovs).toHaveLength(2);
    const exitMov = trfMovs.find((m) => m.type_mouvement === "TRANSFERT_SORTIE")!;
    const entryMov = trfMovs.find((m) => m.type_mouvement === "TRANSFERT_ENTREE")!;
    expect(exitMov.depot_id).toBe(depA);
    expect(exitMov.quantite).toBe("4.000");
    expect(exitMov.cout_unitaire_tnd).toBe("100.000");
    expect(exitMov.cump_apres_tnd).toBe("100.000");
    expect(exitMov.stock_apres).toBe("6.000");

    expect(entryMov.depot_id).toBe(depB);
    expect(entryMov.quantite).toBe("4.000");
    expect(entryMov.cout_unitaire_tnd).toBe("100.000");
    // (2*130 + 4*100) / 6 = 660 / 6 = 110.000
    expect(entryMov.cump_apres_tnd).toBe("110.000");
    expect(entryMov.stock_apres).toBe("6.000");

    expect(
      eventPublisher.events.some((e) => e.event_type === "commercial.stock.transfer.validated")
    ).toBe(true);

    // Validated transfer is immutable (cannot be cancelled)
    const cancelValRes = await app.inject({
      method: "POST",
      url: `/api/inventory/transfers/${draft.id}/cancel`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { motif: "Test annulation" }
    });
    expect(cancelValRes.statusCode).toBe(409);
  });

  it("enforces transfer guards: same warehouse, non-stocked article, and full rollback on BLOQUE insufficient stock", async () => {
    const { store, app } = createTestContext();
    const depA = store.seedWarehouse(TENANT_A, "DEP-A", "Dépôt A");
    const depB = store.seedWarehouse(TENANT_A, "DEP-B", "Dépôt B");
    const artStocked = store.seedArticle(TENANT_A, "ART-STK", "QUANTITE");
    const artService = store.seedArticle(TENANT_A, "SRV-001", "NON_STOCKE");

    // Same warehouse rejected
    const sameRes = await app.inject({
      method: "POST",
      url: "/api/inventory/transfers",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_source_id: depA,
        depot_destination_id: depA,
        date_transfert: "2026-04-01",
        lignes: [{ article_id: artStocked, quantite: "1.000" }]
      }
    });
    expect(sameRes.statusCode).toBe(400);
    expect(sameRes.json().code).toBe("ERR-STK-TRANSFER-SAME-WAREHOUSE");

    // Non-stocked article rejected
    const nonStockedRes = await app.inject({
      method: "POST",
      url: "/api/inventory/transfers",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_source_id: depA,
        depot_destination_id: depB,
        date_transfert: "2026-04-01",
        lignes: [{ article_id: artService, quantite: "1.000" }]
      }
    });
    expect(nonStockedRes.statusCode).toBe(400);
    expect(nonStockedRes.json().code).toBe("ERR-STK-NON-STOCKED-ARTICLE");

    // Insufficient stock in BLOQUE mode rolls back entire transaction (0 movements created)
    store.tenantPolicy.set(TENANT_A, "BLOQUE");
    const draftRes = await app.inject({
      method: "POST",
      url: "/api/inventory/transfers",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_source_id: depA,
        depot_destination_id: depB,
        date_transfert: "2026-04-01",
        lignes: [{ article_id: artStocked, quantite: "5.000" }]
      }
    });
    expect(draftRes.statusCode).toBe(201);
    const draftId = draftRes.json().id;

    const valRes = await app.inject({
      method: "POST",
      url: `/api/inventory/transfers/${draftId}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(valRes.statusCode).toBe(409);
    expect(valRes.json().code).toBe("ERR-STK-INSUFFICIENT-STOCK");
    expect(store.movements).toHaveLength(0);
    expect(store.transfers.get(draftId)?.statut).toBe("BROUILLON");
  });

  it("handles physical inventory with +2, -1, 0 variances and prevents concurrent open inventories on same warehouse", async () => {
    const { store, eventPublisher, app } = createTestContext();
    const dep = store.seedWarehouse(TENANT_A, "DEP-1", "Dépôt Principal");
    const art1 = store.seedArticle(TENANT_A, "ART-1");
    const art2 = store.seedArticle(TENANT_A, "ART-2");
    const art3 = store.seedArticle(TENANT_A, "ART-3");

    // Seed initial stocks: ART-1 = 10 @ 20.000, ART-2 = 8 @ 15.000, ART-3 = 5 @ 50.000
    for (const [article_id, quantite, cout_unitaire_tnd] of [
      [art1, "10.000", "20.000"],
      [art2, "8.000", "15.000"],
      [art3, "5.000", "50.000"]
    ] as const) {
      const r = await app.inject({
        method: "POST",
        url: "/api/inventory/movements/manual",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          depot_id: dep,
          article_id,
          type_mouvement: "INITIALISATION",
          quantite,
          cout_unitaire_tnd,
          date_mouvement: "2026-05-01T08:00:00.000Z"
        }
      });
      expect(r.statusCode).toBe(201);
    }

    // Create inventory
    const invCreate = await app.inject({
      method: "POST",
      url: "/api/inventory/inventories",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_id: dep,
        date_inventaire: "2026-06-30",
        portee: "COMPLET"
      }
    });
    expect(invCreate.statusCode).toBe(201);
    const inv = invCreate.json();
    expect(inv.statut).toBe("BROUILLON");
    expect(inv.lignes).toHaveLength(3);

    // Second open inventory on same warehouse rejected
    const dupInv = await app.inject({
      method: "POST",
      url: "/api/inventory/inventories",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_id: dep,
        date_inventaire: "2026-06-30",
        portee: "COMPLET"
      }
    });
    expect(dupInv.statusCode).toBe(409);
    expect(dupInv.json().code).toBe("ERR-STK-INVENTORY-ALREADY-OPEN");

    // Validation before counts rejected
    const incompleteRes = await app.inject({
      method: "POST",
      url: `/api/inventory/inventories/${inv.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(incompleteRes.statusCode).toBe(400);
    expect(incompleteRes.json().code).toBe("ERR-STK-INVENTORY-INCOMPLETE");

    // Enter counts: ART-1 = 12 (+2), ART-2 = 7 (-1), ART-3 = 5 (0)
    const countsRes = await app.inject({
      method: "PATCH",
      url: `/api/inventory/inventories/${inv.id}/counts`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        lignes: [
          { article_id: art1, qte_comptee: "12.000", motif_ecart: "Surplus trouvé" },
          { article_id: art2, qte_comptee: "7.000", motif_ecart: "Casse" },
          { article_id: art3, qte_comptee: "5.000" }
        ]
      }
    });
    expect(countsRes.statusCode).toBe(200);
    expect(countsRes.json().statut).toBe("EN_COURS");

    // Validate inventory
    const valRes = await app.inject({
      method: "POST",
      url: `/api/inventory/inventories/${inv.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(valRes.statusCode).toBe(200);
    const validated = valRes.json();
    expect(validated.statut).toBe("VALIDE");
    expect(validated.numero_inventaire).toBe("INV-2026-00001");

    const invMovs = store.movements.filter((m) => m.source_doc_id === inv.id);
    expect(invMovs).toHaveLength(2);
    expect(invMovs.find((m) => m.article_id === art1)?.type_mouvement).toBe("INVENTAIRE_PLUS");
    expect(invMovs.find((m) => m.article_id === art1)?.quantite).toBe("2.000");
    expect(invMovs.find((m) => m.article_id === art2)?.type_mouvement).toBe("INVENTAIRE_MOINS");
    expect(invMovs.find((m) => m.article_id === art2)?.quantite).toBe("1.000");
    expect(invMovs.find((m) => m.article_id === art3)).toBeUndefined();

    expect(
      eventPublisher.events.some((e) => e.event_type === "commercial.stock.inventory.validated")
    ).toBe(true);
  });

  it("closes fiscal year 2026 (Model A) excluding 2027 movements, locks period, blocks open docs, and reads 2027 by fiscal year", async () => {
    const { store, app } = createTestContext();
    const dep = store.seedWarehouse(TENANT_A, "DEP-1", "Dépôt Principal");
    const dep2 = store.seedWarehouse(TENANT_A, "DEP-2", "Dépôt 2");
    const art = store.seedArticle(TENANT_A, "ART-CLOT");

    // 2026-06-15: +10 @ 50.000
    await app.inject({
      method: "POST",
      url: "/api/inventory/movements/manual",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_id: dep,
        article_id: art,
        type_mouvement: "INITIALISATION",
        quantite: "10.000",
        cout_unitaire_tnd: "50.000",
        date_mouvement: "2026-06-15T10:00:00.000Z"
      }
    });

    // 2027-01-05: +3 @ 60.000 (already posted in N+1 before closing N!)
    await app.inject({
      method: "POST",
      url: "/api/inventory/movements/manual",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_id: dep,
        article_id: art,
        type_mouvement: "AJUSTEMENT_ENTREE",
        quantite: "3.000",
        cout_unitaire_tnd: "60.000",
        motif: "Entrée début 2027",
        date_mouvement: "2027-01-05T10:00:00.000Z"
      }
    });

    // Open inventory in 2026 blocks closing 2026
    const openInv = await app.inject({
      method: "POST",
      url: "/api/inventory/inventories",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_id: dep,
        date_inventaire: "2026-12-30",
        portee: "COMPLET"
      }
    });
    expect(openInv.statusCode).toBe(201);

    const blockedClose = await app.inject({
      method: "POST",
      url: "/api/inventory/closings",
      headers: headersFor(TENANT_A, USER_A),
      payload: { exercice: 2026 }
    });
    expect(blockedClose.statusCode).toBe(409);
    expect(blockedClose.json().code).toBe("ERR-STK-OPEN-DOCUMENTS-IN-PERIOD");

    // Cancel the open inventory so we can close 2026
    await app.inject({
      method: "POST",
      url: `/api/inventory/inventories/${openInv.json().id}/cancel`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { motif: "Annulation avant clôture" }
    });

    const movCountBeforeClose = store.movements.length;

    // Close 2026
    const closeRes = await app.inject({
      method: "POST",
      url: "/api/inventory/closings",
      headers: headersFor(TENANT_A, USER_A),
      payload: { exercice: 2026 }
    });
    expect(closeRes.statusCode).toBe(201);
    const summary = closeRes.json();
    expect(summary.exercice).toBe(2026);
    expect(summary.date_cloture).toBe("2026-12-31");
    expect(summary.nb_lignes).toBe(1);
    expect(summary.valeur_totale_tnd).toBe("500.000"); // 10 * 50.000 (excludes 2027-01-05!)

    // Strictly 0 INITIALISATION movements created on 2027-01-01
    expect(store.movements).toHaveLength(movCountBeforeClose);

    // Re-closing 2026 fails with ERR-STK-FISCAL-YEAR-ALREADY-CLOSED
    const recloseRes = await app.inject({
      method: "POST",
      url: "/api/inventory/closings",
      headers: headersFor(TENANT_A, USER_A),
      payload: { exercice: 2026 }
    });
    expect(recloseRes.statusCode).toBe(409);
    expect(recloseRes.json().code).toBe("ERR-STK-FISCAL-YEAR-ALREADY-CLOSED");

    // Any movement or transfer dated <= 2026-12-31 fails with ERR-STK-PERIOD-LOCKED
    const lockedMov = await app.inject({
      method: "POST",
      url: "/api/inventory/movements/manual",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_id: dep,
        article_id: art,
        type_mouvement: "AJUSTEMENT_ENTREE",
        quantite: "1.000",
        cout_unitaire_tnd: "50.000",
        motif: "Tentative rétroactive",
        date_mouvement: "2026-12-31T18:00:00.000Z"
      }
    });
    expect(lockedMov.statusCode).toBe(409);
    expect(lockedMov.json().code).toBe("ERR-STK-PERIOD-LOCKED");

    const lockedTrfDraft = await app.inject({
      method: "POST",
      url: "/api/inventory/transfers",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_source_id: dep,
        depot_destination_id: dep2,
        date_transfert: "2026-12-20",
        lignes: [{ article_id: art, quantite: "1.000" }]
      }
    });
    const lockedTrfVal = await app.inject({
      method: "POST",
      url: `/api/inventory/transfers/${lockedTrfDraft.json().id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(lockedTrfVal.statusCode).toBe(409);
    expect(lockedTrfVal.json().code).toBe("ERR-STK-PERIOD-LOCKED");

    // By-fiscal-year read for 2027: qte_initiale = 10.000, total_entrees = 3.000, total_sorties = 0.000, qte_finale = 13.000
    const fy2027Res = await app.inject({
      method: "GET",
      url: "/api/inventory/stock?exercice=2027",
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(fy2027Res.statusCode).toBe(200);
    const fy2027 = fy2027Res.json();
    expect(fy2027.exercice).toBe(2027);
    expect(fy2027.data).toHaveLength(1);
    expect(fy2027.data[0].qte_initiale).toBe("10.000");
    expect(fy2027.data[0].total_entrees).toBe("3.000");
    expect(fy2027.data[0].total_sorties).toBe("0.000");
    expect(fy2027.data[0].qte_finale).toBe("13.000");

    // Cross-tenant isolation: Tenant B gets 404 on Tenant A's transfer, closing, and inventory
    const crossTrf = await app.inject({
      method: "GET",
      url: `/api/inventory/transfers/${lockedTrfDraft.json().id}`,
      headers: headersFor(TENANT_B, USER_B)
    });
    expect(crossTrf.statusCode).toBe(404);

    const crossInv = await app.inject({
      method: "GET",
      url: `/api/inventory/inventories/${openInv.json().id}`,
      headers: headersFor(TENANT_B, USER_B)
    });
    expect(crossInv.statusCode).toBe(404);

    const crossClosing = await app.inject({
      method: "GET",
      url: "/api/inventory/closings/2026",
      headers: headersFor(TENANT_B, USER_B)
    });
    expect(crossClosing.statusCode).toBe(404);
  });
});
