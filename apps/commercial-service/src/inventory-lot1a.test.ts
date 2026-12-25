import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import { InMemoryCommercialEventPublisher } from "./lib/kafka.js";
import {
  calculateNewCumpTnd,
  calculateValueTnd,
  formatScaled3,
  parseScaled3
} from "./lib/stock-cump.js";
import {
  InventoryService,
  type InventoryActorContext
} from "./modules/inventory/inventory.service.js";
import type {
  CreateStockMovementRepoInput,
  InventoryRepository,
  ListStockLevelsFilter,
  ListStockMovementsFilter,
  LockedStockLevelRow,
  StockArticleInfo,
  StockLevelListRecord,
  StockLevelsQueryResult,
  StockMovementRecord,
  StockTx,
  StockWarehouseInfo,
  UpdateStockLevelRepoInput
} from "./modules/inventory/inventory.repository.js";
import type {
  CreateSupplierRepoInput,
  ListSuppliersFilter,
  SupplierRecord,
  SuppliersRepository,
  UpdateSupplierRepoInput
} from "./modules/suppliers/suppliers.repository.js";
import type {
  CreateWarehouseRepoInput,
  ListWarehousesFilter,
  UpdateWarehouseRepoInput,
  WarehouseRecord,
  WarehousesRepository
} from "./modules/warehouses/warehouses.repository.js";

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

class InMemorySuppliersRepository implements SuppliersRepository {
  private readonly rows = new Map<string, SupplierRecord>();

  async findManyByTenant(
    tenantId: string,
    filter: ListSuppliersFilter
  ): Promise<{ items: SupplierRecord[]; total: number }> {
    let items = [...this.rows.values()].filter((r) => r.tenant_id === tenantId);
    if (filter.categorie_fournisseur) {
      items = items.filter((r) => r.categorie_fournisseur === filter.categorie_fournisseur);
    }
    if (filter.statut) {
      items = items.filter((r) => r.statut === filter.statut);
    }
    if (filter.search) {
      const q = filter.search.toLowerCase();
      items = items.filter(
        (r) =>
          r.code.toLowerCase().includes(q) ||
          r.raison_sociale.toLowerCase().includes(q) ||
          (r.matricule_fiscal ?? "").toLowerCase().includes(q)
      );
    }
    const total = items.length;
    const start = (filter.page - 1) * filter.limit;
    return { items: items.slice(start, start + filter.limit), total };
  }

  async findById(tenantId: string, id: string): Promise<SupplierRecord | null> {
    const r = this.rows.get(id);
    return r && r.tenant_id === tenantId ? r : null;
  }

  async findByCode(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<SupplierRecord | null> {
    for (const r of this.rows.values()) {
      if (r.tenant_id === tenantId && r.code === normalizedCode && r.id !== excludeId) {
        return r;
      }
    }
    return null;
  }

  async findPaymentTermById(): Promise<{ id: string; statut: "ACTIF" | "INACTIF" } | null> {
    return null;
  }

  async create(tenantId: string, input: CreateSupplierRepoInput): Promise<SupplierRecord> {
    const now = new Date();
    const record: SupplierRecord = {
      id: crypto.randomUUID(),
      tenant_id: tenantId,
      code: input.code,
      raison_sociale: input.raison_sociale,
      matricule_fiscal: input.matricule_fiscal,
      registre_rne: input.registre_rne,
      categorie_fournisseur: input.categorie_fournisseur,
      regime_tva: input.regime_tva,
      delai_paiement_jours: input.delai_paiement_jours,
      devise_defaut: input.devise_defaut,
      modalite_paiement_id: input.modalite_paiement_id,
      modalite_paiement: null,
      email: input.email,
      telephone: input.telephone,
      adresse: input.adresse,
      ville: input.ville,
      code_postal: input.code_postal,
      pays: input.pays,
      notes: input.notes,
      contacts_json: input.contacts_json,
      statut: "ACTIF",
      version_lock: 1,
      created_at: now,
      updated_at: now
    };
    this.rows.set(record.id, record);
    return record;
  }

  async update(
    tenantId: string,
    id: string,
    input: UpdateSupplierRepoInput
  ): Promise<SupplierRecord | null> {
    const current = await this.findById(tenantId, id);
    if (!current) return null;
    if (
      input.expected_version_lock !== undefined &&
      current.version_lock !== input.expected_version_lock
    ) {
      return null;
    }
    const next: SupplierRecord = {
      ...current,
      ...(input.code !== undefined ? { code: input.code } : {}),
      ...(input.raison_sociale !== undefined ? { raison_sociale: input.raison_sociale } : {}),
      ...(input.matricule_fiscal !== undefined ? { matricule_fiscal: input.matricule_fiscal } : {}),
      ...(input.categorie_fournisseur !== undefined
        ? { categorie_fournisseur: input.categorie_fournisseur }
        : {}),
      ...(input.regime_tva !== undefined ? { regime_tva: input.regime_tva } : {}),
      version_lock: current.version_lock + 1,
      updated_at: new Date()
    };
    this.rows.set(id, next);
    return next;
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: "ACTIF" | "INACTIF",
    _updatedBy: string,
    expectedVersionLock?: number
  ): Promise<SupplierRecord | null> {
    const current = await this.findById(tenantId, id);
    if (!current) return null;
    if (expectedVersionLock !== undefined && current.version_lock !== expectedVersionLock) {
      return null;
    }
    const next: SupplierRecord = {
      ...current,
      statut,
      version_lock: current.version_lock + 1,
      updated_at: new Date()
    };
    this.rows.set(id, next);
    return next;
  }
}

class InMemoryWarehousesRepository implements WarehousesRepository {
  public readonly rows = new Map<string, WarehouseRecord>();
  public readonly nonZeroStockDepotIds = new Set<string>();

  async findManyByTenant(
    tenantId: string,
    filter: ListWarehousesFilter
  ): Promise<WarehouseRecord[]> {
    return [...this.rows.values()].filter((r) => {
      if (r.tenant_id !== tenantId) return false;
      if (filter.statut && r.statut !== filter.statut) return false;
      if (filter.type_depot && r.type_depot !== filter.type_depot) return false;
      return true;
    });
  }

  async findById(tenantId: string, id: string): Promise<WarehouseRecord | null> {
    const r = this.rows.get(id);
    return r && r.tenant_id === tenantId ? r : null;
  }

  async findByCode(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<WarehouseRecord | null> {
    for (const r of this.rows.values()) {
      if (r.tenant_id === tenantId && r.code === normalizedCode && r.id !== excludeId) {
        return r;
      }
    }
    return null;
  }

  async findDefaultByTenant(tenantId: string): Promise<WarehouseRecord | null> {
    for (const r of this.rows.values()) {
      if (r.tenant_id === tenantId && r.est_defaut) return r;
    }
    return null;
  }

  async hasNonZeroStock(_tenantId: string, depotId: string): Promise<boolean> {
    return this.nonZeroStockDepotIds.has(depotId);
  }

  async create(tenantId: string, input: CreateWarehouseRepoInput): Promise<WarehouseRecord> {
    if (input.est_defaut) {
      for (const [id, r] of this.rows.entries()) {
        if (r.tenant_id === tenantId && r.est_defaut) {
          this.rows.set(id, { ...r, est_defaut: false, version_lock: r.version_lock + 1 });
        }
      }
    }
    const now = new Date();
    const record: WarehouseRecord = {
      id: crypto.randomUUID(),
      tenant_id: tenantId,
      code: input.code,
      libelle_fr: input.libelle_fr,
      libelle_ar: input.libelle_ar,
      adresse: input.adresse,
      type_depot: input.type_depot,
      est_defaut: input.est_defaut,
      statut: "ACTIF",
      version_lock: 1,
      created_at: now,
      updated_at: now
    };
    this.rows.set(record.id, record);
    return record;
  }

  async update(
    tenantId: string,
    id: string,
    input: UpdateWarehouseRepoInput
  ): Promise<WarehouseRecord | null> {
    const current = await this.findById(tenantId, id);
    if (!current) return null;
    if (
      input.expected_version_lock !== undefined &&
      current.version_lock !== input.expected_version_lock
    ) {
      return null;
    }
    const next: WarehouseRecord = {
      ...current,
      ...(input.code !== undefined ? { code: input.code } : {}),
      ...(input.libelle_fr !== undefined ? { libelle_fr: input.libelle_fr } : {}),
      ...(input.type_depot !== undefined ? { type_depot: input.type_depot } : {}),
      version_lock: current.version_lock + 1,
      updated_at: new Date()
    };
    this.rows.set(id, next);
    return next;
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: "ACTIF" | "INACTIF",
    _updatedBy: string,
    expectedVersionLock?: number
  ): Promise<WarehouseRecord | null> {
    const current = await this.findById(tenantId, id);
    if (!current) return null;
    if (expectedVersionLock !== undefined && current.version_lock !== expectedVersionLock) {
      return null;
    }
    const next: WarehouseRecord = {
      ...current,
      statut,
      version_lock: current.version_lock + 1,
      updated_at: new Date()
    };
    this.rows.set(id, next);
    return next;
  }

  async setDefaultAtomically(tenantId: string, id: string): Promise<WarehouseRecord | null> {
    const target = await this.findById(tenantId, id);
    if (!target) return null;
    for (const [rowId, r] of this.rows.entries()) {
      if (r.tenant_id === tenantId && r.est_defaut && rowId !== id) {
        this.rows.set(rowId, { ...r, est_defaut: false, version_lock: r.version_lock + 1 });
      }
    }
    const updated: WarehouseRecord = {
      ...target,
      est_defaut: true,
      version_lock: target.version_lock + 1,
      updated_at: new Date()
    };
    this.rows.set(id, updated);
    return updated;
  }
}

class InMemoryInventoryRepository implements InventoryRepository {
  public readonly articles = new Map<string, StockArticleInfo & { tenant_id: string }>();
  public readonly warehouses = new Map<string, StockWarehouseInfo & { tenant_id: string }>();
  public readonly tenantPolicies = new Map<string, "BLOQUE" | "ALERTE" | "AUTORISE">();
  public readonly tenantLockDates = new Map<string, string>();
  public readonly levels = new Map<string, LockedStockLevelRow>();
  public readonly movements: StockMovementRecord[] = [];

  private levelKey(tenantId: string, depotId: string, articleId: string): string {
    return `${tenantId}:${depotId}:${articleId}`;
  }

  async runInTransaction<T>(fn: (tx: StockTx) => Promise<T>): Promise<T> {
    return fn({} as StockTx);
  }

  async findArticleForStock(tenantId: string, articleId: string): Promise<StockArticleInfo | null> {
    const a = this.articles.get(articleId);
    return a && a.tenant_id === tenantId ? a : null;
  }

  async findWarehouseForStock(
    tenantId: string,
    depotId: string
  ): Promise<StockWarehouseInfo | null> {
    const w = this.warehouses.get(depotId);
    return w && w.tenant_id === tenantId ? w : null;
  }

  async findTenantNegativeStockPolicy(
    tenantId: string
  ): Promise<"BLOQUE" | "ALERTE" | "AUTORISE"> {
    return this.tenantPolicies.get(tenantId) ?? "BLOQUE";
  }

  async findTenantStockLockDate(tenantId: string): Promise<string | null> {
    return this.tenantLockDates.get(tenantId) ?? null;
  }

  async findStockMovementById(
    tenantId: string,
    id: string
  ): Promise<StockMovementRecord | null> {
    const found = this.movements.find((m) => m.tenant_id === tenantId && m.id === id);
    if (!found) return null;
    const rev = this.movements.find(
      (m) => m.tenant_id === tenantId && m.mouvement_origine_id === found.id
    );
    return { ...found, reversed_by_movement_id: rev?.id ?? null };
  }

  async findReversalByOriginId(
    tenantId: string,
    originMovementId: string
  ): Promise<StockMovementRecord | null> {
    const found = this.movements.find(
      (m) => m.tenant_id === tenantId && m.mouvement_origine_id === originMovementId
    );
    return found ? { ...found } : null;
  }

  async ensureAndLockStockLevel(
    tenantId: string,
    depotId: string,
    articleId: string
  ): Promise<LockedStockLevelRow> {
    const key = this.levelKey(tenantId, depotId, articleId);
    let row = this.levels.get(key);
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
      this.levels.set(key, row);
    }
    return { ...row };
  }

  async updateStockLevel(
    tenantId: string,
    stockLevelId: string,
    input: UpdateStockLevelRepoInput
  ): Promise<LockedStockLevelRow> {
    for (const [key, row] of this.levels.entries()) {
      if (row.id === stockLevelId && row.tenant_id === tenantId) {
        const updated: LockedStockLevelRow = {
          ...row,
          qte_physique: input.qte_physique,
          qte_reservee: input.qte_reservee,
          qte_disponible: input.qte_disponible,
          cump_tnd: input.cump_tnd,
          derniere_entree_at:
            input.derniere_entree_at !== undefined
              ? input.derniere_entree_at
              : row.derniere_entree_at,
          derniere_sortie_at:
            input.derniere_sortie_at !== undefined
              ? input.derniere_sortie_at
              : row.derniere_sortie_at,
          updated_at: new Date()
        };
        this.levels.set(key, updated);
        return { ...updated };
      }
    }
    throw new Error("Stock level not found");
  }

  async createStockMovement(
    tenantId: string,
    input: CreateStockMovementRepoInput
  ): Promise<StockMovementRecord> {
    const depot = this.warehouses.get(input.depot_id);
    const article = this.articles.get(input.article_id);
    const record: StockMovementRecord = {
      id: crypto.randomUUID(),
      tenant_id: tenantId,
      depot_id: input.depot_id,
      depot: {
        id: input.depot_id,
        code: depot?.code ?? "DEP",
        libelle_fr: depot?.libelle_fr ?? "Dépôt",
        libelle_ar: depot?.libelle_ar ?? null
      },
      article_id: input.article_id,
      article: {
        id: input.article_id,
        code: article?.code ?? "ART",
        designation_fr: article?.designation_fr ?? "Article",
        designation_ar: article?.designation_ar ?? null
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
    this.movements.push(record);
    return record;
  }

  async findStockLevels(
    tenantId: string,
    filter: ListStockLevelsFilter
  ): Promise<StockLevelsQueryResult> {
    const items: StockLevelListRecord[] = [];
    for (const row of this.levels.values()) {
      if (row.tenant_id !== tenantId) continue;
      if (filter.depot_id && row.depot_id !== filter.depot_id) continue;
      if (filter.article_id && row.article_id !== filter.article_id) continue;
      const article = this.articles.get(row.article_id);
      const depot = this.warehouses.get(row.depot_id);
      if (!article || !depot) continue;
      items.push({
        ...row,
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
          mode_gestion_stock: article.mode_gestion_stock,
          politique_stock_negatif: article.politique_stock_negatif,
          seuil_alerte_stock: article.seuil_alerte_stock,
          stock_securite: article.stock_securite,
          unite_code: "UNITE"
        },
        valeur_stock_tnd: calculateValueTnd(row.qte_physique, row.cump_tnd),
        statut_alerte: "OK"
      });
    }
    return {
      items,
      total: items.length,
      total_valeur_stock_tnd: "0.000",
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
    const filtered = this.movements.filter((m) => {
      if (m.tenant_id !== tenantId) return false;
      if (filter.depot_id && m.depot_id !== filter.depot_id) return false;
      if (filter.article_id && m.article_id !== filter.article_id) return false;
      if (filter.type_mouvement && m.type_mouvement !== filter.type_mouvement) return false;
      if (filter.sens && m.sens !== filter.sens) return false;
      return true;
    });
    return { items: filtered, total: filtered.length };
  }

  async findStockLevelsByFiscalYear(): Promise<StockLevelsQueryResult> {
    return {
      items: [],
      total: 0,
      total_valeur_stock_tnd: "0.000",
      kpis: { nb_articles_stockes: 0, nb_sous_seuil: 0, nb_rupture_ou_negatif: 0 }
    };
  }

  async listClosings() {
    return [];
  }

  async findClosingLines() {
    return { items: [], total: 0, summary: null };
  }

  async countClosingsForYear(): Promise<number> {
    return 0;
  }

  async findLatestClosedFiscalYear(): Promise<number | null> {
    return null;
  }

  async countOpenDocumentsUpToDate(): Promise<{
    openTransfers: number;
    openInventories: number;
  }> {
    return { openTransfers: 0, openInventories: 0 };
  }

  async computeClosingSnapshotUpToDate() {
    return [];
  }

  async insertClosingSnapshot(): Promise<void> {
    // no-op
  }

  async upsertTenantStockLockDate(): Promise<void> {
    // no-op
  }
}

describe("Lot 1A — Pure CUMP & Millimes arithmetic", () => {
  it("computes exact CUMP to the millime (entry 1, entry 2, exit, and recovery from negative stock)", () => {
    // Entry 1: 10 units @ 100.000 TND -> CUMP 100.000
    const cump1 = calculateNewCumpTnd({
      stockBefore: "0.000",
      cumpBeforeTnd: "0.000",
      qtyIn: "10.000",
      unitCostInTnd: "100.000"
    });
    expect(cump1).toBe("100.000");

    // Entry 2: 5 units @ 130.000 TND -> (10*100 + 5*130)/15 = 1650/15 = 110.000
    const cump2 = calculateNewCumpTnd({
      stockBefore: "10.000",
      cumpBeforeTnd: cump1,
      qtyIn: "5.000",
      unitCostInTnd: "130.000"
    });
    expect(cump2).toBe("110.000");

    // Exit value for 4 units @ 110.000 -> 440.000
    expect(calculateValueTnd("4.000", cump2)).toBe("440.000");

    // Entry after negative stock (-2.000, then +5.000 @ 120.000) -> max(0, -2) = 0 -> CUMP = 120.000
    const cumpAfterNeg = calculateNewCumpTnd({
      stockBefore: "-2.000",
      cumpBeforeTnd: "110.000",
      qtyIn: "5.000",
      unitCostInTnd: "120.000"
    });
    expect(cumpAfterNeg).toBe("120.000");
  });
});

describe("Lot 1A — StockEngine CUMP, negative stock policy override, ledger invariant & reservations", () => {
  function setupEngine() {
    const repo = new InMemoryInventoryRepository();
    const publisher = new InMemoryCommercialEventPublisher();
    const service = new InventoryService(repo, publisher);
    const depotId = crypto.randomUUID();
    const artInherit = crypto.randomUUID();
    const artAllow = crypto.randomUUID();
    const artBlock = crypto.randomUUID();
    const artAlert = crypto.randomUUID();
    const artNonStocked = crypto.randomUUID();

    repo.warehouses.set(depotId, {
      id: depotId,
      tenant_id: TENANT_A,
      code: "DEP-PRINCIPAL",
      libelle_fr: "Dépôt Principal",
      libelle_ar: null,
      statut: "ACTIF"
    });

    repo.articles.set(artInherit, {
      id: artInherit,
      tenant_id: TENANT_A,
      code: "ART-INH",
      designation_fr: "Article Hérite",
      designation_ar: null,
      mode_gestion_stock: "QUANTITE",
      politique_stock_negatif: "HERITE_TENANT",
      seuil_alerte_stock: "5.000",
      stock_securite: "2.000",
      statut: "ACTIF"
    });
    repo.articles.set(artAllow, {
      id: artAllow,
      tenant_id: TENANT_A,
      code: "ART-ALLOW",
      designation_fr: "Article Autorise",
      designation_ar: null,
      mode_gestion_stock: "QUANTITE",
      politique_stock_negatif: "AUTORISE",
      seuil_alerte_stock: null,
      stock_securite: null,
      statut: "ACTIF"
    });
    repo.articles.set(artBlock, {
      id: artBlock,
      tenant_id: TENANT_A,
      code: "ART-BLOCK",
      designation_fr: "Article Bloque",
      designation_ar: null,
      mode_gestion_stock: "QUANTITE",
      politique_stock_negatif: "BLOQUE",
      seuil_alerte_stock: null,
      stock_securite: null,
      statut: "ACTIF"
    });
    repo.articles.set(artAlert, {
      id: artAlert,
      tenant_id: TENANT_A,
      code: "ART-ALERT",
      designation_fr: "Article Alerte",
      designation_ar: null,
      mode_gestion_stock: "QUANTITE",
      politique_stock_negatif: "ALERTE",
      seuil_alerte_stock: null,
      stock_securite: null,
      statut: "ACTIF"
    });
    repo.articles.set(artNonStocked, {
      id: artNonStocked,
      tenant_id: TENANT_A,
      code: "SRV-01",
      designation_fr: "Prestation Service",
      designation_ar: null,
      mode_gestion_stock: "NON_STOCKE",
      politique_stock_negatif: "HERITE_TENANT",
      seuil_alerte_stock: null,
      stock_securite: null,
      statut: "ACTIF"
    });

    const ctx: InventoryActorContext = {
      tenantId: TENANT_A,
      userId: USER_A,
      correlationId: crypto.randomUUID()
    };

    return { repo, publisher, service, ctx, depotId, artInherit, artAllow, artBlock, artAlert, artNonStocked };
  }

  it("maintains exact CUMP, ledger sum invariant, and skips NON_STOCKE articles", async () => {
    const { repo, service, depotId, artInherit, artNonStocked } = setupEngine();
    const tx = {} as StockTx;

    // NON_STOCKE -> no-op, zero movements
    const skipped = await service.recordEntry(tx, {
      tenantId: TENANT_A,
      userId: USER_A,
      depotId,
      articleId: artNonStocked,
      typeMouvement: "ENTREE_ACHAT",
      quantite: "10.000",
      coutUnitaireTnd: "50.000",
      sourceDocType: "GOODS_RECEIPT"
    });
    expect(skipped.skipped).toBe(true);
    expect(repo.movements).toHaveLength(0);

    // Entry 1: 10 @ 100.000
    const e1 = await service.recordEntry(tx, {
      tenantId: TENANT_A,
      userId: USER_A,
      depotId,
      articleId: artInherit,
      typeMouvement: "ENTREE_ACHAT",
      quantite: "10.000",
      coutUnitaireTnd: "100.000",
      sourceDocType: "GOODS_RECEIPT"
    });
    expect(e1.stockLevel?.cump_tnd).toBe("100.000");
    expect(e1.stockLevel?.qte_physique).toBe("10.000");

    // Entry 2: 5 @ 130.000 -> CUMP 110.000
    const e2 = await service.recordEntry(tx, {
      tenantId: TENANT_A,
      userId: USER_A,
      depotId,
      articleId: artInherit,
      typeMouvement: "ENTREE_ACHAT",
      quantite: "5.000",
      coutUnitaireTnd: "130.000",
      sourceDocType: "GOODS_RECEIPT"
    });
    expect(e2.stockLevel?.cump_tnd).toBe("110.000");
    expect(e2.stockLevel?.qte_physique).toBe("15.000");

    // Exit: 4 -> valued at 110.000, CUMP unchanged, stock 11.000
    const s1 = await service.recordExit(tx, {
      tenantId: TENANT_A,
      userId: USER_A,
      depotId,
      articleId: artInherit,
      typeMouvement: "LIVRAISON",
      quantite: "4.000",
      sourceDocType: "DELIVERY_NOTE"
    });
    expect(s1.movement?.cout_unitaire_tnd).toBe("110.000");
    expect(s1.movement?.valeur_totale_tnd).toBe("440.000");
    expect(s1.stockLevel?.cump_tnd).toBe("110.000");
    expect(s1.stockLevel?.qte_physique).toBe("11.000");

    // Ledger invariant: SUM(ENTREE) - SUM(SORTIE) === qte_physique
    let sumScaled = 0n;
    for (const m of repo.movements.filter((x) => x.article_id === artInherit)) {
      const q = parseScaled3(m.quantite);
      sumScaled += m.sens === "ENTREE" ? q : -q;
    }
    expect(formatScaled3(sumScaled)).toBe(s1.stockLevel?.qte_physique);

    // Reservations
    const res1 = await service.reserveStock(tx, {
      tenantId: TENANT_A,
      depotId,
      articleId: artInherit,
      quantite: "3.000"
    });
    expect(res1.stockLevel?.qte_reservee).toBe("3.000");
    expect(res1.stockLevel?.qte_disponible).toBe("8.000");

    const rel1 = await service.releaseReservation(tx, {
      tenantId: TENANT_A,
      depotId,
      articleId: artInherit,
      quantite: "5.000" // exceeds reserved -> floor at 0.000
    });
    expect(rel1.stockLevel?.qte_reservee).toBe("0.000");
    expect(rel1.stockLevel?.qte_disponible).toBe("11.000");
  });

  it("enforces STOCK_NEGATIF_AUTORISE tenant vs article overrides (BLOQUE, AUTORISE, ALERTE)", async () => {
    const { repo, service, depotId, artInherit, artAllow, artBlock, artAlert } = setupEngine();
    const tx = {} as StockTx;

    // 1. Tenant BLOQUE + Article HERITE_TENANT -> rejected with ERR-STK-INSUFFICIENT-STOCK
    repo.tenantPolicies.set(TENANT_A, "BLOQUE");
    await expect(
      service.recordExit(tx, {
        tenantId: TENANT_A,
        userId: USER_A,
        depotId,
        articleId: artInherit,
        typeMouvement: "LIVRAISON",
        quantite: "2.000",
        sourceDocType: "DELIVERY_NOTE"
      })
    ).rejects.toMatchObject({ statusCode: 409, code: "ERR-STK-INSUFFICIENT-STOCK" });

    // 2. Tenant BLOQUE + Article AUTORISE -> allowed silently, goes to -2.000, then +5.000 @ 120.000 -> CUMP 120.000
    const exitAllowed = await service.recordExit(tx, {
      tenantId: TENANT_A,
      userId: USER_A,
      depotId,
      articleId: artAllow,
      typeMouvement: "LIVRAISON",
      quantite: "2.000",
      sourceDocType: "DELIVERY_NOTE"
    });
    expect(exitAllowed.warnings).toHaveLength(0);
    expect(exitAllowed.stockLevel?.qte_physique).toBe("-2.000");

    const recoveryEntry = await service.recordEntry(tx, {
      tenantId: TENANT_A,
      userId: USER_A,
      depotId,
      articleId: artAllow,
      typeMouvement: "ENTREE_ACHAT",
      quantite: "5.000",
      coutUnitaireTnd: "120.000",
      sourceDocType: "GOODS_RECEIPT"
    });
    expect(recoveryEntry.stockLevel?.qte_physique).toBe("3.000");
    expect(recoveryEntry.stockLevel?.cump_tnd).toBe("120.000");

    // 3. Tenant AUTORISE + Article BLOQUE -> rejected with ERR-STK-INSUFFICIENT-STOCK
    repo.tenantPolicies.set(TENANT_A, "AUTORISE");
    await expect(
      service.recordExit(tx, {
        tenantId: TENANT_A,
        userId: USER_A,
        depotId,
        articleId: artBlock,
        typeMouvement: "LIVRAISON",
        quantite: "1.000",
        sourceDocType: "DELIVERY_NOTE"
      })
    ).rejects.toMatchObject({ statusCode: 409, code: "ERR-STK-INSUFFICIENT-STOCK" });

    // 4. Article ALERTE -> allowed with WARN-STK-NEGATIVE-STOCK warning
    const exitAlert = await service.recordExit(tx, {
      tenantId: TENANT_A,
      userId: USER_A,
      depotId,
      articleId: artAlert,
      typeMouvement: "AJUSTEMENT_SORTIE",
      quantite: "3.000",
      sourceDocType: "MANUAL_ADJUSTMENT",
      motif: "Casse entrepôt"
    });
    expect(exitAlert.stockLevel?.qte_physique).toBe("-3.000");
    expect(exitAlert.warnings).toEqual([
      {
        code: "WARN-STK-NEGATIVE-STOCK",
        article_id: artAlert,
        depot_id: depotId,
        stock_apres: "-3.000"
      }
    ]);
  });
});

describe("Lot 1A — HTTP API: Suppliers, Warehouses & Multi-Tenant Isolation", () => {
  it("handles Supplier CRUD, conditional MF, and cross-tenant 404 isolation", async () => {
    const suppliersRepo = new InMemorySuppliersRepository();
    const app = buildApp({
      suppliersRepository: suppliersRepo,
      eventPublisher: new InMemoryCommercialEventPublisher()
    });

    // LOCAL without MF -> 400 ERR-FRN-TAX-ID-REQUIRED
    const badLocal = await app.inject({
      method: "POST",
      url: "/api/referentials/suppliers",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "frn-01",
        raison_sociale: "Fournisseur Local",
        categorie_fournisseur: "LOCAL",
        regime_tva: "ASSUJETTI"
      }
    });
    expect(badLocal.statusCode).toBe(400);
    expect(badLocal.json().code).toBe("ERR-FRN-TAX-ID-REQUIRED");

    // LOCAL with MF -> 201 with uppercased code
    const createdA = await app.inject({
      method: "POST",
      url: "/api/referentials/suppliers",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "frn-01",
        raison_sociale: "Fournisseur Local SARL",
        categorie_fournisseur: "LOCAL",
        matricule_fiscal: "1456789/B/M/000",
        regime_tva: "ASSUJETTI"
      }
    });
    expect(createdA.statusCode).toBe(201);
    const supA = createdA.json();
    expect(supA.code).toBe("FRN-01");

    // Duplicate code in same tenant -> 409
    const dupA = await app.inject({
      method: "POST",
      url: "/api/referentials/suppliers",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "FRN-01",
        raison_sociale: "Doublon",
        categorie_fournisseur: "ETRANGER",
        regime_tva: "NON_ASSUJETTI"
      }
    });
    expect(dupA.statusCode).toBe(409);
    expect(dupA.json().code).toBe("ERR-FRN-DUPLICATE-CODE");

    // ETRANGER without MF -> 201
    const createdForeign = await app.inject({
      method: "POST",
      url: "/api/referentials/suppliers",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "FRN-EU",
        raison_sociale: "Euro Parts GmbH",
        categorie_fournisseur: "ETRANGER",
        regime_tva: "NON_ASSUJETTI"
      }
    });
    expect(createdForeign.statusCode).toBe(201);

    // Cross-tenant isolation: Tenant B cannot read Tenant A supplier -> 404
    const crossRead = await app.inject({
      method: "GET",
      url: `/api/referentials/suppliers/${supA.id}`,
      headers: headersFor(TENANT_B, USER_B)
    });
    expect(crossRead.statusCode).toBe(404);
  });

  it("enforces single default warehouse per tenant, atomic set-default, and deactivation guards", async () => {
    const warehousesRepo = new InMemoryWarehousesRepository();
    const app = buildApp({
      warehousesRepository: warehousesRepo,
      eventPublisher: new InMemoryCommercialEventPublisher()
    });

    // First warehouse becomes default automatically
    const w1Res = await app.inject({
      method: "POST",
      url: "/api/inventory/warehouses",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "DEP-PRINCIPAL",
        libelle_fr: "Dépôt Principal",
        type_depot: "PRINCIPAL"
      }
    });
    expect(w1Res.statusCode).toBe(201);
    const w1 = w1Res.json();
    expect(w1.est_defaut).toBe(true);

    // Second warehouse non-default
    const w2Res = await app.inject({
      method: "POST",
      url: "/api/inventory/warehouses",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "DEP-SFAX",
        libelle_fr: "Dépôt Sfax",
        type_depot: "SAV",
        est_defaut: false
      }
    });
    expect(w2Res.statusCode).toBe(201);
    const w2 = w2Res.json();
    expect(w2.est_defaut).toBe(false);

    // Cannot deactivate current default warehouse -> 409
    const deactDefault = await app.inject({
      method: "PATCH",
      url: `/api/inventory/warehouses/${w1.id}/status`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { statut: "INACTIF" }
    });
    expect(deactDefault.statusCode).toBe(409);
    expect(deactDefault.json().code).toBe("ERR-STK-CANNOT-DEACTIVATE-DEFAULT-WAREHOUSE");

    // Atomic set-default switches default from w1 to w2
    const switchRes = await app.inject({
      method: "PATCH",
      url: `/api/inventory/warehouses/${w2.id}/set-default`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(switchRes.statusCode).toBe(200);
    expect(switchRes.json().est_defaut).toBe(true);

    const listRes = await app.inject({
      method: "GET",
      url: "/api/inventory/warehouses",
      headers: headersFor(TENANT_A, USER_A)
    });
    const defaults = listRes.json().data.filter((d: { est_defaut: boolean }) => d.est_defaut);
    expect(defaults).toHaveLength(1);
    expect(defaults[0].id).toBe(w2.id);

    // Cannot deactivate warehouse holding non-zero stock -> 409
    warehousesRepo.nonZeroStockDepotIds.add(w1.id);
    const deactWithStock = await app.inject({
      method: "PATCH",
      url: `/api/inventory/warehouses/${w1.id}/status`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { statut: "INACTIF" }
    });
    expect(deactWithStock.statusCode).toBe(409);
    expect(deactWithStock.json().code).toBe("ERR-STK-WAREHOUSE-HAS-STOCK");

    // Cross-tenant isolation: Tenant B cannot access Tenant A warehouse -> 404
    const crossWh = await app.inject({
      method: "GET",
      url: `/api/inventory/warehouses/${w1.id}`,
      headers: headersFor(TENANT_B, USER_B)
    });
    expect(crossWh.statusCode).toBe(404);
  });
});

describe("Lot 1A Delta — Auto vs Manual, INITIALISATION, CONSOMMATION, Reversal & Period Lock (Model A)", () => {
  function setupHttpInventory() {
    const inventoryRepo = new InMemoryInventoryRepository();
    const publisher = new InMemoryCommercialEventPublisher();
    const depotId = crypto.randomUUID();
    const artStocked = crypto.randomUUID();
    const artAlert = crypto.randomUUID();

    inventoryRepo.warehouses.set(depotId, {
      id: depotId,
      tenant_id: TENANT_A,
      code: "DEP-PRINCIPAL",
      libelle_fr: "Dépôt Principal",
      libelle_ar: null,
      statut: "ACTIF"
    });
    inventoryRepo.articles.set(artStocked, {
      id: artStocked,
      tenant_id: TENANT_A,
      code: "ART-DELTA",
      designation_fr: "Article Delta",
      designation_ar: null,
      mode_gestion_stock: "QUANTITE",
      politique_stock_negatif: "HERITE_TENANT",
      seuil_alerte_stock: "5.000",
      stock_securite: "2.000",
      statut: "ACTIF"
    });
    inventoryRepo.articles.set(artAlert, {
      id: artAlert,
      tenant_id: TENANT_A,
      code: "ART-DELTA-ALERT",
      designation_fr: "Article Delta Alerte",
      designation_ar: null,
      mode_gestion_stock: "QUANTITE",
      politique_stock_negatif: "ALERTE",
      seuil_alerte_stock: null,
      stock_securite: null,
      statut: "ACTIF"
    });
    inventoryRepo.tenantPolicies.set(TENANT_A, "BLOQUE");

    const app = buildApp({
      inventoryRepository: inventoryRepo,
      eventPublisher: publisher
    });

    return { app, inventoryRepo, publisher, depotId, artStocked, artAlert };
  }

  it("AC-STK-13: rejects automatic movement types on manual endpoint with ERR-STK-AUTO-MOVEMENT-FORBIDDEN", async () => {
    const { app, inventoryRepo, depotId, artStocked } = setupHttpInventory();

    for (const autoType of ["LIVRAISON", "ENTREE_ACHAT", "RETOUR_CLIENT", "ANNULATION_SORTIE"]) {
      const res = await app.inject({
        method: "POST",
        url: "/api/inventory/movements/manual",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          depot_id: depotId,
          article_id: artStocked,
          type_mouvement: autoType,
          quantite: "5.000",
          cout_unitaire_tnd: "10.000",
          motif: "Tentative manuelle interdite"
        }
      });
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe("ERR-STK-AUTO-MOVEMENT-FORBIDDEN");
    }

    expect(inventoryRepo.movements).toHaveLength(0);
  });

  it("AC-STK-14: INITIALISATION requires cout_unitaire_tnd, sets initial CUMP and updates stk_stock_depot", async () => {
    const { app, inventoryRepo, depotId, artStocked } = setupHttpInventory();

    // Missing unit cost -> 400 ERR-STK-INIT-COST-REQUIRED
    const missingCost = await app.inject({
      method: "POST",
      url: "/api/inventory/movements/manual",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_id: depotId,
        article_id: artStocked,
        type_mouvement: "INITIALISATION",
        quantite: "25.000"
      }
    });
    expect(missingCost.statusCode).toBe(400);
    expect(missingCost.json().code).toBe("ERR-STK-INIT-COST-REQUIRED");

    // Valid INITIALISATION -> 201
    const okRes = await app.inject({
      method: "POST",
      url: "/api/inventory/movements/manual",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_id: depotId,
        article_id: artStocked,
        type_mouvement: "INITIALISATION",
        quantite: "25.000",
        cout_unitaire_tnd: "18.500"
      }
    });
    expect(okRes.statusCode).toBe(201);
    const body = okRes.json();
    expect(body.movement.type_mouvement).toBe("INITIALISATION");
    expect(body.movement.sens).toBe("ENTREE");
    expect(body.movement.source_doc_type).toBe("INITIALIZATION");
    expect(body.movement.cout_unitaire_tnd).toBe("18.500");
    expect(body.movement.valeur_totale_tnd).toBe("462.500");
    expect(body.movement.cump_apres_tnd).toBe("18.500");
    expect(body.movement.stock_apres).toBe("25.000");

    const level = inventoryRepo.levels.get(`${TENANT_A}:${depotId}:${artStocked}`);
    expect(level?.qte_physique).toBe("25.000");
    expect(level?.cump_tnd).toBe("18.500");
  });

  it("AC-STK-15: CONSOMMATION requires motif, exits at current CUMP without altering CUMP, and enforces negative stock policy", async () => {
    const { app, depotId, artStocked, artAlert } = setupHttpInventory();

    // Initialize 10 @ 24.000
    await app.inject({
      method: "POST",
      url: "/api/inventory/movements/manual",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_id: depotId,
        article_id: artStocked,
        type_mouvement: "INITIALISATION",
        quantite: "10.000",
        cout_unitaire_tnd: "24.000"
      }
    });

    // Missing motif -> 400
    const noMotif = await app.inject({
      method: "POST",
      url: "/api/inventory/movements/manual",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_id: depotId,
        article_id: artStocked,
        type_mouvement: "CONSOMMATION",
        quantite: "2.000"
      }
    });
    expect(noMotif.statusCode).toBe(400);

    // Valid consumption with beneficiaire_ref -> 201
    const okRes = await app.inject({
      method: "POST",
      url: "/api/inventory/movements/manual",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_id: depotId,
        article_id: artStocked,
        type_mouvement: "CONSOMMATION",
        quantite: "2.000",
        motif: "Démo client salon informatique",
        beneficiaire_ref: "SALON-2026-STAND-4"
      }
    });
    expect(okRes.statusCode).toBe(201);
    const m = okRes.json().movement;
    expect(m.type_mouvement).toBe("CONSOMMATION");
    expect(m.sens).toBe("SORTIE");
    expect(m.source_doc_type).toBe("CONSUMPTION");
    expect(m.cout_unitaire_tnd).toBe("24.000");
    expect(m.valeur_totale_tnd).toBe("48.000");
    expect(m.cump_apres_tnd).toBe("24.000");
    expect(m.stock_apres).toBe("8.000");
    expect(m.beneficiaire_ref).toBe("SALON-2026-STAND-4");

    // Exceeds stock on BLOQUE -> 409 ERR-STK-INSUFFICIENT-STOCK
    const blocked = await app.inject({
      method: "POST",
      url: "/api/inventory/movements/manual",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_id: depotId,
        article_id: artStocked,
        type_mouvement: "CONSOMMATION",
        quantite: "20.000",
        motif: "Consommation excessive"
      }
    });
    expect(blocked.statusCode).toBe(409);
    expect(blocked.json().code).toBe("ERR-STK-INSUFFICIENT-STOCK");

    // Exceeds stock on ALERTE -> 201 with WARN-STK-NEGATIVE-STOCK
    const warned = await app.inject({
      method: "POST",
      url: "/api/inventory/movements/manual",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_id: depotId,
        article_id: artAlert,
        type_mouvement: "CONSOMMATION",
        quantite: "3.000",
        motif: "Consommation SAV urgente"
      }
    });
    expect(warned.statusCode).toBe(201);
    expect(warned.json().warnings).toEqual([
      {
        code: "WARN-STK-NEGATIVE-STOCK",
        article_id: artAlert,
        depot_id: depotId,
        stock_apres: "-3.000"
      }
    ]);
  });

  it("AC-STK-16: reverses SORTIE at exact original unit cost, reverses ENTREE at current CUMP with RG-STK-01, and blocks double reversal", async () => {
    const { app, depotId, artStocked } = setupHttpInventory();

    // 1. Initialize 10 @ 15.000
    const initRes = await app.inject({
      method: "POST",
      url: "/api/inventory/movements/manual",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_id: depotId,
        article_id: artStocked,
        type_mouvement: "INITIALISATION",
        quantite: "10.000",
        cout_unitaire_tnd: "15.000"
      }
    });
    expect(initRes.statusCode).toBe(201);

    // 2. Exit 4 @ 15.000 (stock -> 6)
    const exitRes = await app.inject({
      method: "POST",
      url: "/api/inventory/movements/manual",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_id: depotId,
        article_id: artStocked,
        type_mouvement: "CONSOMMATION",
        quantite: "4.000",
        motif: "Sortie interne à annuler"
      }
    });
    expect(exitRes.statusCode).toBe(201);
    const exitMvtId = exitRes.json().movement.id as string;

    // 3. Adjustment entry 4 @ 27.500 -> CUMP becomes (6*15 + 4*27.5)/10 = 200/10 = 20.000, stock -> 10
    const entry2Res = await app.inject({
      method: "POST",
      url: "/api/inventory/movements/manual",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_id: depotId,
        article_id: artStocked,
        type_mouvement: "AJUSTEMENT_ENTREE",
        quantite: "4.000",
        cout_unitaire_tnd: "27.500",
        motif: "Correction entrée stock"
      }
    });
    expect(entry2Res.statusCode).toBe(201);
    const entry2Id = entry2Res.json().movement.id as string;
    expect(entry2Res.json().movement.cump_apres_tnd).toBe("20.000");

    // 4. Reverse exitMvtId -> ANNULATION_SORTIE (ENTREE) at exact 15.000 (NOT 20.000)
    const revExitRes = await app.inject({
      method: "POST",
      url: `/api/inventory/movements/${exitMvtId}/reverse`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        motif: "Annulation erreur saisie sortie"
      }
    });
    expect(revExitRes.statusCode).toBe(201);
    const revExit = revExitRes.json().movement;
    expect(revExit.type_mouvement).toBe("ANNULATION_SORTIE");
    expect(revExit.sens).toBe("ENTREE");
    expect(revExit.mouvement_origine_id).toBe(exitMvtId);
    expect(revExit.cout_unitaire_tnd).toBe("15.000");
    expect(revExit.stock_apres).toBe("14.000");

    // 5. Second reversal on exitMvtId -> 409 ERR-STK-MOVEMENT-ALREADY-REVERSED
    const dupRevRes = await app.inject({
      method: "POST",
      url: `/api/inventory/movements/${exitMvtId}/reverse`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        motif: "Tentative double annulation"
      }
    });
    expect(dupRevRes.statusCode).toBe(409);
    expect(dupRevRes.json().code).toBe("ERR-STK-MOVEMENT-ALREADY-REVERSED");

    // 6. Reverse entry2Id -> ANNULATION_ENTREE (SORTIE) at current CUMP
    const revEntryRes = await app.inject({
      method: "POST",
      url: `/api/inventory/movements/${entry2Id}/reverse`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        motif: "Annulation ajustement entrée"
      }
    });
    expect(revEntryRes.statusCode).toBe(201);
    const revEntry = revEntryRes.json().movement;
    expect(revEntry.type_mouvement).toBe("ANNULATION_ENTREE");
    expect(revEntry.sens).toBe("SORTIE");
    expect(revEntry.mouvement_origine_id).toBe(entry2Id);
    expect(revEntry.cout_unitaire_tnd).toBe(revExit.cump_apres_tnd);
    expect(revEntry.stock_apres).toBe("10.000");
  });

  it("AC-STK-17: rejects movements and reversals dated on or before DATE_VERROUILLAGE_STOCK with ERR-STK-PERIOD-LOCKED", async () => {
    const { app, inventoryRepo, depotId, artStocked } = setupHttpInventory();

    inventoryRepo.tenantLockDates.set(TENANT_A, "2025-12-31");

    // Manual movement on locked date -> 409 ERR-STK-PERIOD-LOCKED
    const lockedCreate = await app.inject({
      method: "POST",
      url: "/api/inventory/movements/manual",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_id: depotId,
        article_id: artStocked,
        type_mouvement: "INITIALISATION",
        quantite: "10.000",
        cout_unitaire_tnd: "10.000",
        date_mouvement: "2025-12-31T18:00:00.000Z"
      }
    });
    expect(lockedCreate.statusCode).toBe(409);
    expect(lockedCreate.json().code).toBe("ERR-STK-PERIOD-LOCKED");

    // Manual movement after lock date -> 201
    const openCreate = await app.inject({
      method: "POST",
      url: "/api/inventory/movements/manual",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        depot_id: depotId,
        article_id: artStocked,
        type_mouvement: "INITIALISATION",
        quantite: "10.000",
        cout_unitaire_tnd: "10.000",
        date_mouvement: "2026-01-02T09:00:00.000Z"
      }
    });
    expect(openCreate.statusCode).toBe(201);
    const createdId = openCreate.json().movement.id as string;

    // Reversal dated on locked period -> 409 ERR-STK-PERIOD-LOCKED
    const lockedReverse = await app.inject({
      method: "POST",
      url: `/api/inventory/movements/${createdId}/reverse`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        motif: "Tentative annulation antidatée",
        date_mouvement: "2025-12-30T10:00:00.000Z"
      }
    });
    expect(lockedReverse.statusCode).toBe(409);
    expect(lockedReverse.json().code).toBe("ERR-STK-PERIOD-LOCKED");
  });
});
