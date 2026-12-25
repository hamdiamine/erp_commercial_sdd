import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import { createEmptyLinkedDocuments } from "./lib/document-links.js";
import { InMemoryCommercialEventPublisher } from "./lib/kafka.js";
import {
  DEFAULT_PURCHASING_FISCAL_PARAMS,
  formatIsoDateOnlyStrict
} from "./lib/purchasing-fiscal.js";
import { formatScaled3, parseScaled3 } from "./lib/stock-cump.js";
import type {
  CreateGoodsReceiptRepoInput,
  GoodsReceiptRecord,
  GoodsReceiptsRepository,
  ListGoodsReceiptsFilter,
  PoForReceiptRecord,
  UpdateGoodsReceiptRepoInput
} from "./modules/goods-receipts/goods-receipts.repository.js";
import type {
  ClosingSnapshotRowInput,
  CreateStockMovementRepoInput,
  InventoryRepository,
  ListStockClosingLinesFilter,
  ListStockMovementsFilter,
  LockedStockLevelRow,
  StockArticleInfo,
  StockClosingLineRecord,
  StockClosingSummaryRecord,
  StockLevelsQueryResult,
  StockMovementRecord,
  StockTx,
  StockWarehouseInfo,
  UpdateStockLevelRepoInput
} from "./modules/inventory/inventory.repository.js";
import type {
  CreatePurchaseOrderRepoInput,
  ListPurchaseOrdersFilter,
  PurchaseOrderRecord,
  PurchaseOrdersRepository,
  PurchasingArticleInfo,
  PurchasingSupplierInfo,
  PurchasingVatRateInfo,
  PurchasingWarehouseInfo,
  UpdatePurchaseOrderRepoInput
} from "./modules/purchase-orders/purchase-orders.repository.js";
import type {
  CreateSupplierCreditNoteRepoInput,
  InvoiceForCreditNoteRecord,
  ListSupplierCreditNotesFilter,
  SupplierCreditNoteRecord,
  SupplierCreditNotesRepository,
  UpdateSupplierCreditNoteRepoInput
} from "./modules/supplier-credit-notes/supplier-credit-notes.repository.js";
import type {
  BrLineForInvoicing,
  CreateSupplierInvoiceRepoInput,
  ListSupplierInvoicesFilter,
  SupplierInvoiceRecord,
  SupplierInvoicesRepository,
  UpdateSupplierInvoiceRepoInput
} from "./modules/supplier-invoices/supplier-invoices.repository.js";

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

class InMemoryPurchasingStore {
  suppliers = new Map<string, PurchasingSupplierInfo & { tenant_id: string }>();
  warehouses = new Map<string, PurchasingWarehouseInfo & { tenant_id: string }>();
  articles = new Map<
    string,
    PurchasingArticleInfo & StockArticleInfo & { tenant_id: string }
  >();
  vatRates = new Map<string, PurchasingVatRateInfo & { tenant_id: string }>();
  levels = new Map<string, LockedStockLevelRow>();
  movements: StockMovementRecord[] = [];
  purchaseOrders = new Map<string, PurchaseOrderRecord>();
  goodsReceipts = new Map<string, GoodsReceiptRecord>();
  supplierInvoices = new Map<string, SupplierInvoiceRecord>();
  supplierCreditNotes = new Map<string, SupplierCreditNoteRecord>();
  invoiceReceiptLinks: Array<{ tenant_id: string; facture_id: string; bon_reception_id: string }> =
    [];
  tenantPolicy = new Map<string, "BLOQUE" | "ALERTE" | "AUTORISE">();
  tenantLockDate = new Map<string, string | null>();
  sequences = new Map<string, number>();

  levelKey(tenantId: string, depotId: string, articleId: string): string {
    return `${tenantId}:${depotId}:${articleId}`;
  }

  async runInTransaction<T>(fn: (tx: StockTx) => Promise<T>): Promise<T> {
    const snap = {
      levels: structuredClone(this.levels),
      movements: structuredClone(this.movements),
      purchaseOrders: structuredClone(this.purchaseOrders),
      goodsReceipts: structuredClone(this.goodsReceipts),
      supplierInvoices: structuredClone(this.supplierInvoices),
      supplierCreditNotes: structuredClone(this.supplierCreditNotes),
      invoiceReceiptLinks: structuredClone(this.invoiceReceiptLinks),
      sequences: structuredClone(this.sequences)
    };
    try {
      return await fn({} as StockTx);
    } catch (err) {
      this.levels = snap.levels;
      this.movements = snap.movements;
      this.purchaseOrders = snap.purchaseOrders;
      this.goodsReceipts = snap.goodsReceipts;
      this.supplierInvoices = snap.supplierInvoices;
      this.supplierCreditNotes = snap.supplierCreditNotes;
      this.invoiceReceiptLinks = snap.invoiceReceiptLinks;
      this.sequences = snap.sequences;
      throw err;
    }
  }

  nextSequence(tenantId: string, docType: string, exercice: number): number {
    const key = `${tenantId}:${docType}:${exercice}`;
    const next = (this.sequences.get(key) ?? 0) + 1;
    this.sequences.set(key, next);
    return next;
  }

  seedSupplier(
    tenantId: string,
    code: string,
    regimeTva: "ASSUJETTI" | "NON_ASSUJETTI" | "SUSPENSION" = "ASSUJETTI"
  ): string {
    const id = crypto.randomUUID();
    this.suppliers.set(id, {
      id,
      tenant_id: tenantId,
      code,
      raison_sociale: `Fournisseur ${code}`,
      matricule_fiscal: "1456789/B/M/000",
      registre_rne: null,
      categorie_fournisseur: "LOCAL",
      regime_tva: regimeTva,
      delai_paiement_jours: 30,
      devise_defaut: "TND",
      email: null,
      telephone: null,
      adresse: "Tunis",
      statut: "ACTIF"
    });
    return id;
  }

  seedWarehouse(tenantId: string, code: string, estDefaut = true): string {
    const id = crypto.randomUUID();
    this.warehouses.set(id, {
      id,
      tenant_id: tenantId,
      code,
      libelle_fr: `Dépôt ${code}`,
      libelle_ar: null,
      est_defaut: estDefaut,
      statut: "ACTIF"
    });
    return id;
  }

  seedVat(tenantId: string, code: string, taux: string): string {
    const id = crypto.randomUUID();
    this.vatRates.set(id, { id, tenant_id: tenantId, code, taux, statut: "ACTIF" });
    return id;
  }

  seedArticle(
    tenantId: string,
    code: string,
    tvaId: string,
    opts?: {
      mode?: "NON_STOCKE" | "QUANTITE";
      soumisFodec?: boolean;
      policy?: "HERITE_TENANT" | "BLOQUE" | "ALERTE" | "AUTORISE";
    }
  ): string {
    const id = crypto.randomUUID();
    this.articles.set(id, {
      id,
      tenant_id: tenantId,
      code,
      designation_fr: `Article ${code}`,
      designation_ar: null,
      unite_code: "U",
      soumis_fodec: opts?.soumisFodec ?? false,
      mode_gestion_stock: opts?.mode ?? "QUANTITE",
      politique_stock_negatif: opts?.policy ?? "HERITE_TENANT",
      seuil_alerte_stock: null,
      stock_securite: null,
      tva_defaut_id: tvaId,
      statut: "ACTIF"
    });
    return id;
  }

  // Hydrate bidirectional documentsLies dynamically from store state
  hydratePoLinks(po: PurchaseOrderRecord): PurchaseOrderRecord {
    const docs = createEmptyLinkedDocuments();
    docs.tiers.push({
      docType: "SUPPLIER",
      id: po.fournisseur.id,
      numero: po.fournisseur.raison_sociale,
      extra: { codeTiers: po.fournisseur.code }
    });
    for (const br of this.goodsReceipts.values()) {
      if (br.tenant_id === po.tenant_id && br.commande_id === po.id) {
        docs.aval.push({
          docType: "GOODS_RECEIPT",
          id: br.id,
          numero: br.numero_br,
          date: br.date_reception,
          statut: br.statut,
          montantTnd: br.total_ttc
        });
      }
    }
    for (const inv of this.supplierInvoices.values()) {
      if (inv.tenant_id === po.tenant_id && inv.commande_id === po.id) {
        docs.aval.push({
          docType: "SUPPLIER_INVOICE",
          id: inv.id,
          numero: inv.numero_interne,
          date: inv.date_facture,
          statut: inv.statut,
          montantTnd: inv.net_a_payer_ttc,
          extra: { numeroPiece: inv.numero_facture_fournisseur }
        });
      }
    }
    return { ...po, documentsLies: docs };
  }

  hydrateBrLinks(br: GoodsReceiptRecord): GoodsReceiptRecord {
    const docs = createEmptyLinkedDocuments();
    docs.tiers.push({
      docType: "SUPPLIER",
      id: br.fournisseur.id,
      numero: br.fournisseur.raison_sociale,
      extra: { codeTiers: br.fournisseur.code }
    });
    if (br.commande_id) {
      const po = this.purchaseOrders.get(br.commande_id);
      if (po) {
        docs.amont.push({
          docType: "PURCHASE_ORDER",
          id: po.id,
          numero: po.numero_commande,
          statut: po.statut
        });
      }
    }
    for (const link of this.invoiceReceiptLinks) {
      if (link.tenant_id === br.tenant_id && link.bon_reception_id === br.id) {
        const inv = this.supplierInvoices.get(link.facture_id);
        if (inv) {
          docs.aval.push({
            docType: "SUPPLIER_INVOICE",
            id: inv.id,
            numero: inv.numero_interne,
            date: inv.date_facture,
            statut: inv.statut,
            montantTnd: inv.net_a_payer_ttc,
            extra: { numeroPiece: inv.numero_facture_fournisseur }
          });
        }
      }
    }
    return { ...br, documentsLies: docs };
  }

  hydrateInvoiceLinks(inv: SupplierInvoiceRecord): SupplierInvoiceRecord {
    const docs = createEmptyLinkedDocuments();
    docs.tiers.push({
      docType: "SUPPLIER",
      id: inv.fournisseur.id,
      numero: inv.fournisseur.raison_sociale,
      extra: { codeTiers: inv.fournisseur.code }
    });
    if (inv.commande_id) {
      const po = this.purchaseOrders.get(inv.commande_id);
      if (po) {
        docs.amont.push({
          docType: "PURCHASE_ORDER",
          id: po.id,
          numero: po.numero_commande,
          statut: po.statut
        });
      }
    }
    for (const link of this.invoiceReceiptLinks) {
      if (link.tenant_id === inv.tenant_id && link.facture_id === inv.id) {
        const br = this.goodsReceipts.get(link.bon_reception_id);
        if (br) {
          docs.amont.push({
            docType: "GOODS_RECEIPT",
            id: br.id,
            numero: br.numero_br,
            date: br.date_reception,
            statut: br.statut,
            montantTnd: br.total_ttc
          });
        }
      }
    }
    for (const cn of this.supplierCreditNotes.values()) {
      if (cn.tenant_id === inv.tenant_id && cn.facture_origine_id === inv.id) {
        docs.aval.push({
          docType: "SUPPLIER_CREDIT_NOTE",
          id: cn.id,
          numero: cn.numero_interne,
          date: cn.date_avoir,
          statut: cn.statut,
          montantTnd: cn.montant_ttc
        });
      }
    }
    return { ...inv, documentsLies: docs };
  }

  hydrateCreditNoteLinks(cn: SupplierCreditNoteRecord): SupplierCreditNoteRecord {
    const docs = createEmptyLinkedDocuments();
    docs.tiers.push({
      docType: "SUPPLIER",
      id: cn.fournisseur.id,
      numero: cn.fournisseur.raison_sociale,
      extra: { codeTiers: cn.fournisseur.code }
    });
    if (cn.facture_origine_id) {
      const inv = this.supplierInvoices.get(cn.facture_origine_id);
      if (inv) {
        docs.amont.push({
          docType: "SUPPLIER_INVOICE",
          id: inv.id,
          numero: inv.numero_interne,
          date: inv.date_facture,
          statut: inv.statut,
          montantTnd: inv.net_a_payer_ttc,
          extra: { numeroPiece: inv.numero_facture_fournisseur }
        });
      }
    }
    return { ...cn, documentsLies: docs };
  }

  createInventoryRepo(): InventoryRepository {
    return {
      runInTransaction: (fn) => this.runInTransaction(fn),
      findArticleForStock: async (tenantId, articleId) => {
        const a = this.articles.get(articleId);
        return a && a.tenant_id === tenantId ? a : null;
      },
      findWarehouseForStock: async (tenantId, depotId) => {
        const w = this.warehouses.get(depotId);
        return w && w.tenant_id === tenantId ? (w as StockWarehouseInfo) : null;
      },
      findTenantNegativeStockPolicy: async (tenantId) =>
        this.tenantPolicy.get(tenantId) ?? "BLOQUE",
      findTenantStockLockDate: async (tenantId) => this.tenantLockDate.get(tenantId) ?? null,
      ensureAndLockStockLevel: async (tenantId, depotId, articleId) => {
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
        return structuredClone(row);
      },
      updateStockLevel: async (tenantId, levelId, data: UpdateStockLevelRepoInput) => {
        for (const [k, row] of this.levels.entries()) {
          if (row.id === levelId && row.tenant_id === tenantId) {
            const updated: LockedStockLevelRow = {
              ...row,
              qte_physique: data.qte_physique,
              qte_reservee: data.qte_reservee,
              qte_disponible: data.qte_disponible,
              cump_tnd: data.cump_tnd,
              derniere_entree_at:
                data.derniere_entree_at !== undefined
                  ? data.derniere_entree_at
                  : row.derniere_entree_at,
              derniere_sortie_at:
                data.derniere_sortie_at !== undefined
                  ? data.derniere_sortie_at
                  : row.derniere_sortie_at,
              updated_at: new Date()
            };
            this.levels.set(k, updated);
            return structuredClone(updated);
          }
        }
        throw new Error("Stock level not found");
      },
      createStockMovement: async (tenantId, data: CreateStockMovementRepoInput) => {
        const w = this.warehouses.get(data.depot_id)!;
        const a = this.articles.get(data.article_id)!;
        const rec: StockMovementRecord = {
          id: crypto.randomUUID(),
          tenant_id: tenantId,
          depot_id: data.depot_id,
          depot: { id: w.id, code: w.code, libelle_fr: w.libelle_fr, libelle_ar: w.libelle_ar },
          article_id: data.article_id,
          article: {
            id: a.id,
            code: a.code,
            designation_fr: a.designation_fr,
            designation_ar: a.designation_ar
          },
          type_mouvement: data.type_mouvement,
          sens: data.sens,
          quantite: data.quantite,
          cout_unitaire_tnd: data.cout_unitaire_tnd,
          valeur_totale_tnd: data.valeur_totale_tnd,
          cump_apres_tnd: data.cump_apres_tnd,
          stock_apres: data.stock_apres,
          source_doc_type: data.source_doc_type,
          source_doc_id: data.source_doc_id,
          source_doc_numero: data.source_doc_numero,
          mouvement_origine_id: data.mouvement_origine_id ?? null,
          beneficiaire_ref: data.beneficiaire_ref ?? null,
          reversed_by_movement_id: null,
          motif: data.motif,
          date_mouvement: data.date_mouvement,
          created_at: new Date(),
          created_by: data.created_by
        };
        this.movements.push(rec);
        return structuredClone(rec);
      },
      findStockMovementById: async (tenantId: string, id: string) =>
        this.movements.find((m) => m.tenant_id === tenantId && m.id === id) ?? null,
      findReversalByOriginId: async (tenantId: string, originId: string) =>
        this.movements.find(
          (m) => m.tenant_id === tenantId && m.mouvement_origine_id === originId
        ) ?? null,
      findStockLevels: async (): Promise<StockLevelsQueryResult> => ({
        items: [],
        total: 0,
        total_valeur_stock_tnd: "0.000",
        kpis: { nb_articles_stockes: 0, nb_sous_seuil: 0, nb_rupture_ou_negatif: 0 }
      }),
      findStockLevelsByFiscalYear: async (): Promise<StockLevelsQueryResult> => ({
        items: [],
        total: 0,
        total_valeur_stock_tnd: "0.000",
        kpis: { nb_articles_stockes: 0, nb_sous_seuil: 0, nb_rupture_ou_negatif: 0 }
      }),
      findStockMovements: async (
        tenantId: string,
        filter: ListStockMovementsFilter
      ): Promise<{ items: StockMovementRecord[]; total: number }> => {
        const items = this.movements.filter(
          (m) =>
            m.tenant_id === tenantId &&
            (!filter.depot_id || m.depot_id === filter.depot_id) &&
            (!filter.article_id || m.article_id === filter.article_id) &&
            (!filter.type_mouvement || m.type_mouvement === filter.type_mouvement)
        );
        return { items, total: items.length };
      },
      listClosings: async (): Promise<StockClosingSummaryRecord[]> => [],
      findClosingLines: async (
        _tenantId: string,
        _exercice: number,
        _filter: ListStockClosingLinesFilter
      ): Promise<{
        items: StockClosingLineRecord[];
        total: number;
        summary: StockClosingSummaryRecord | null;
      }> => ({
        items: [],
        total: 0,
        summary: null
      }),
      countClosingsForYear: async () => 0,
      findLatestClosedFiscalYear: async () => null,
      countOpenDocumentsUpToDate: async () => ({ openTransfers: 0, openInventories: 0 }),
      computeClosingSnapshotUpToDate: async (): Promise<ClosingSnapshotRowInput[]> => [],
      insertClosingSnapshot: async () => undefined,
      upsertTenantStockLockDate: async (tenantId: string, dateIso: string) => {
        this.tenantLockDate.set(tenantId, dateIso);
      }
    };
  }

  createPurchaseOrdersRepo(): PurchaseOrdersRepository {
    return {
      runInTransaction: (fn) => this.runInTransaction(fn),
      findFiscalParams: async () => DEFAULT_PURCHASING_FISCAL_PARAMS,
      findSupplierById: async (tenantId, id) => {
        const s = this.suppliers.get(id);
        return s && s.tenant_id === tenantId ? s : null;
      },
      findWarehouseById: async (tenantId, id) => {
        const w = this.warehouses.get(id);
        return w && w.tenant_id === tenantId ? w : null;
      },
      findDefaultWarehouse: async (tenantId) =>
        Array.from(this.warehouses.values()).find(
          (w) => w.tenant_id === tenantId && w.est_defaut && w.statut === "ACTIF"
        ) ?? null,
      findArticlesByIds: async (tenantId, ids) =>
        ids
          .map((id) => this.articles.get(id))
          .filter((a): a is NonNullable<typeof a> => Boolean(a && a.tenant_id === tenantId)),
      findVatRatesByIds: async (tenantId, ids) =>
        ids
          .map((id) => this.vatRates.get(id))
          .filter((v): v is NonNullable<typeof v> => Boolean(v && v.tenant_id === tenantId)),
      allocateNextOrderNumber: async (_tx, tenantId, exercice) => {
        const seq = this.nextSequence(tenantId, "PURCHASE_ORDER", exercice);
        return `BCF-${exercice}-${String(seq).padStart(5, "0")}`;
      },
      findAll: async (tenantId, filter: ListPurchaseOrdersFilter) => {
        const all = Array.from(this.purchaseOrders.values())
          .filter(
            (p) =>
              p.tenant_id === tenantId &&
              (!filter.fournisseur_id || p.fournisseur_id === filter.fournisseur_id) &&
              (!filter.statut || p.statut === filter.statut)
          )
          .map((p) => this.hydratePoLinks(p));
        return { items: all, total: all.length };
      },
      findById: async (tenantId, id) => {
        const po = this.purchaseOrders.get(id);
        return po && po.tenant_id === tenantId ? this.hydratePoLinks(po) : null;
      },
      countNonCancelledLinkedInvoices: async (tenantId, orderId) =>
        Array.from(this.supplierInvoices.values()).filter(
          (i) => i.tenant_id === tenantId && i.commande_id === orderId && i.statut !== "ANNULEE"
        ).length,
      create: async (tenantId, input: CreatePurchaseOrderRepoInput) => {
        const id = crypto.randomUUID();
        const s = this.suppliers.get(input.fournisseur_id)!;
        const w = input.depot_id ? this.warehouses.get(input.depot_id) ?? null : null;
        const rec: PurchaseOrderRecord = {
          id,
          tenant_id: tenantId,
          numero_commande: input.numero_commande,
          exercice_comptable: input.exercice_comptable,
          fournisseur_id: s.id,
          fournisseur: {
            id: s.id,
            code: s.code,
            raison_sociale: s.raison_sociale,
            regime_tva: s.regime_tva
          },
          depot_id: w?.id ?? null,
          depot: w
            ? { id: w.id, code: w.code, libelle_fr: w.libelle_fr, libelle_ar: w.libelle_ar }
            : null,
          date_commande: formatIsoDateOnlyStrict(input.date_commande),
          date_livraison_prevue: input.date_livraison_prevue
            ? formatIsoDateOnlyStrict(input.date_livraison_prevue)
            : null,
          reference_devis_fournisseur: input.reference_devis_fournisseur,
          vat_suspension_applied: input.vat_suspension_applied,
          vat_suspension_cert_number: input.vat_suspension_cert_number,
          vat_suspension_po_ref: input.vat_suspension_po_ref,
          statut: "BROUILLON",
          total_brut_ht: input.total_brut_ht,
          total_remise: input.total_remise,
          total_net_ht: input.total_net_ht,
          total_fodec: input.total_fodec,
          total_base_tva: input.total_base_tva,
          total_tva: input.total_tva,
          total_tva_suspendue: input.total_tva_suspendue,
          total_ttc: input.total_ttc,
          vat_breakdown_json: input.vat_breakdown_json,
          fournisseur_snapshot_json: input.fournisseur_snapshot_json,
          notes: input.notes,
          validated_by: null,
          validated_at: null,
          motif_cloture_annul: null,
          created_at: new Date(),
          created_by: input.created_by,
          updated_at: new Date(),
          updated_by: input.created_by,
          version_lock: 1,
          lignes: input.lignes.map((l) => ({
            ...l,
            id: crypto.randomUUID(),
            commande_id: id,
            qte_recue: "0.000",
            qte_restante_a_recevoir: l.qte_commandee,
            qte_facturee: "0.000"
          })),
          documentsLies: createEmptyLinkedDocuments()
        };
        this.purchaseOrders.set(id, rec);
        return this.hydratePoLinks(rec);
      },
      updateDraft: async (tenantId, id, input: UpdatePurchaseOrderRepoInput) => {
        const existing = this.purchaseOrders.get(id)!;
        const updated: PurchaseOrderRecord = {
          ...existing,
          notes: input.notes,
          total_ttc: input.total_ttc,
          version_lock: existing.version_lock + 1,
          updated_by: input.updated_by,
          updated_at: new Date()
        };
        this.purchaseOrders.set(id, updated);
        return this.hydratePoLinks(updated);
      },
      markValidated: async (_tenantId, id, userId, validatedAt) => {
        const existing = this.purchaseOrders.get(id)!;
        const updated: PurchaseOrderRecord = {
          ...existing,
          statut: "VALIDE",
          validated_by: userId,
          validated_at: validatedAt,
          version_lock: existing.version_lock + 1
        };
        this.purchaseOrders.set(id, updated);
        return this.hydratePoLinks(updated);
      },
      markClosed: async (_tenantId, id, userId, motif) => {
        const existing = this.purchaseOrders.get(id)!;
        const updated: PurchaseOrderRecord = {
          ...existing,
          statut: "SOLDEE",
          motif_cloture_annul: motif,
          updated_by: userId,
          version_lock: existing.version_lock + 1
        };
        this.purchaseOrders.set(id, updated);
        return this.hydratePoLinks(updated);
      },
      markCancelled: async (_tenantId, id, userId, motif) => {
        const existing = this.purchaseOrders.get(id)!;
        const updated: PurchaseOrderRecord = {
          ...existing,
          statut: "ANNULEE",
          motif_cloture_annul: motif,
          updated_by: userId,
          version_lock: existing.version_lock + 1
        };
        this.purchaseOrders.set(id, updated);
        return this.hydratePoLinks(updated);
      }
    };
  }

  createGoodsReceiptsRepo(): GoodsReceiptsRepository {
    return {
      runInTransaction: (fn) => this.runInTransaction(fn),
      findFiscalParams: async () => DEFAULT_PURCHASING_FISCAL_PARAMS,
      findSupplierById: async (tenantId, id) => {
        const s = this.suppliers.get(id);
        return s && s.tenant_id === tenantId ? s : null;
      },
      findWarehouseById: async (tenantId, id) => {
        const w = this.warehouses.get(id);
        return w && w.tenant_id === tenantId ? w : null;
      },
      findDefaultWarehouse: async (tenantId) =>
        Array.from(this.warehouses.values()).find(
          (w) => w.tenant_id === tenantId && w.est_defaut && w.statut === "ACTIF"
        ) ?? null,
      findArticlesByIds: async (tenantId, ids) =>
        ids
          .map((id) => this.articles.get(id))
          .filter((a): a is NonNullable<typeof a> => Boolean(a && a.tenant_id === tenantId)),
      findVatRatesByIds: async (tenantId, ids) =>
        ids
          .map((id) => this.vatRates.get(id))
          .filter((v): v is NonNullable<typeof v> => Boolean(v && v.tenant_id === tenantId)),
      findPurchaseOrderForReceipt: async (tenantId, orderId): Promise<PoForReceiptRecord | null> => {
        const po = this.purchaseOrders.get(orderId);
        if (!po || po.tenant_id !== tenantId) return null;
        return {
          id: po.id,
          numero_commande: po.numero_commande,
          fournisseur_id: po.fournisseur_id,
          depot_id: po.depot_id,
          statut: po.statut,
          vat_suspension_applied: po.vat_suspension_applied,
          vat_suspension_cert_number: po.vat_suspension_cert_number,
          vat_suspension_po_ref: po.vat_suspension_po_ref,
          lignes: po.lignes.map((l) => ({
            id: l.id,
            commande_id: l.commande_id,
            article_id: l.article_id,
            code_article_snapshot: l.code_article_snapshot,
            designation_snapshot_fr: l.designation_snapshot_fr,
            designation_snapshot_ar: l.designation_snapshot_ar,
            unite_code_snapshot: l.unite_code_snapshot,
            qte_commandee: l.qte_commandee,
            qte_recue: l.qte_recue,
            prix_unitaire_ht: l.prix_unitaire_ht,
            discount_type: l.discount_type,
            taux_remise_pct: l.taux_remise_pct,
            remise_fixe_tnd: l.remise_fixe_tnd,
            soumis_fodec: l.soumis_fodec,
            tva_id: l.tva_id
          }))
        };
      },
      findAll: async (tenantId, filter: ListGoodsReceiptsFilter) => {
        const all = Array.from(this.goodsReceipts.values())
          .filter(
            (b) =>
              b.tenant_id === tenantId &&
              (!filter.fournisseur_id || b.fournisseur_id === filter.fournisseur_id) &&
              (!filter.statut || b.statut === filter.statut)
          )
          .map((b) => this.hydrateBrLinks(b));
        return { items: all, total: all.length };
      },
      findById: async (tenantId, id) => {
        const br = this.goodsReceipts.get(id);
        return br && br.tenant_id === tenantId ? this.hydrateBrLinks(br) : null;
      },
      createDraft: async (tenantId, input: CreateGoodsReceiptRepoInput) => {
        const id = crypto.randomUUID();
        const s = this.suppliers.get(input.fournisseur_id)!;
        const w = this.warehouses.get(input.depot_id)!;
        const po = input.commande_id ? this.purchaseOrders.get(input.commande_id) ?? null : null;
        const rec: GoodsReceiptRecord = {
          id,
          tenant_id: tenantId,
          numero_br: input.numero_br,
          has_legal_number: false,
          exercice_comptable: input.exercice_comptable,
          commande_id: po?.id ?? null,
          commande: po
            ? { id: po.id, numero_commande: po.numero_commande, statut: po.statut }
            : null,
          fournisseur_id: s.id,
          fournisseur: {
            id: s.id,
            code: s.code,
            raison_sociale: s.raison_sociale,
            regime_tva: s.regime_tva
          },
          depot_id: w.id,
          depot: { id: w.id, code: w.code, libelle_fr: w.libelle_fr, libelle_ar: w.libelle_ar },
          date_reception: formatIsoDateOnlyStrict(input.date_reception),
          reference_bl_fournisseur: input.reference_bl_fournisseur,
          vat_suspension_applied: input.vat_suspension_applied,
          vat_suspension_cert_number: input.vat_suspension_cert_number,
          vat_suspension_po_ref: input.vat_suspension_po_ref,
          statut: "BROUILLON",
          stock_mouvement_genere: false,
          total_brut_ht: input.total_brut_ht,
          total_remise: input.total_remise,
          total_net_ht: input.total_net_ht,
          total_fodec: input.total_fodec,
          total_base_tva: input.total_base_tva,
          total_tva: input.total_tva,
          total_tva_suspendue: input.total_tva_suspendue,
          total_ttc: input.total_ttc,
          vat_breakdown_json: input.vat_breakdown_json,
          fournisseur_snapshot_json: input.fournisseur_snapshot_json,
          notes: input.notes,
          validated_by: null,
          validated_at: null,
          created_at: new Date(),
          created_by: input.created_by,
          updated_at: new Date(),
          updated_by: input.created_by,
          version_lock: 1,
          lignes: input.lignes.map((l) => ({
            ...l,
            id: crypto.randomUUID(),
            bon_reception_id: id,
            qte_facturee: "0.000",
            qte_restante_a_facturer: l.qte_recue
          })),
          documentsLies: createEmptyLinkedDocuments()
        };
        this.goodsReceipts.set(id, rec);
        return this.hydrateBrLinks(rec);
      },
      updateDraft: async (_tenantId, id, input: UpdateGoodsReceiptRepoInput) => {
        const existing = this.goodsReceipts.get(id)!;
        const updated: GoodsReceiptRecord = {
          ...existing,
          notes: input.notes,
          version_lock: existing.version_lock + 1
        };
        this.goodsReceipts.set(id, updated);
        return this.hydrateBrLinks(updated);
      },
      cancelDraft: async (_tenantId, id, userId) => {
        const existing = this.goodsReceipts.get(id)!;
        const updated: GoodsReceiptRecord = {
          ...existing,
          statut: "ANNULE",
          updated_by: userId,
          version_lock: existing.version_lock + 1
        };
        this.goodsReceipts.set(id, updated);
        return this.hydrateBrLinks(updated);
      },
      allocateNextLegalNumber: async (_tx, tenantId, exercice) => {
        const seq = this.nextSequence(tenantId, "GOODS_RECEIPT", exercice);
        return `BR-${exercice}-${String(seq).padStart(5, "0")}`;
      },
      incrementPoReceivedQuantitiesAndSyncStatus: async (_tx, _tenantId, orderId, increments) => {
        const po = this.purchaseOrders.get(orderId)!;
        const incMap = new Map<string, bigint>();
        for (const inc of increments) {
          incMap.set(
            inc.commandeLigneId,
            (incMap.get(inc.commandeLigneId) ?? 0n) + parseScaled3(inc.qteRecue)
          );
        }
        let allRec = true;
        let anyRec = false;
        const newLines = po.lignes.map((l) => {
          const nextRec = parseScaled3(l.qte_recue) + (incMap.get(l.id) ?? 0n);
          const cmd = parseScaled3(l.qte_commandee);
          if (nextRec > 0n) anyRec = true;
          if (nextRec < cmd) allRec = false;
          return {
            ...l,
            qte_recue: formatScaled3(nextRec),
            qte_restante_a_recevoir: formatScaled3(cmd > nextRec ? cmd - nextRec : 0n)
          };
        });
        this.purchaseOrders.set(orderId, {
          ...po,
          statut: allRec ? "RECUE" : anyRec ? "RECUE_PARTIELLEMENT" : "VALIDE",
          lignes: newLines
        });
      },
      markValidated: async (_tx, _tenantId, id, params) => {
        const existing = this.goodsReceipts.get(id)!;
        const updated: GoodsReceiptRecord = {
          ...existing,
          numero_br: params.numero_br,
          has_legal_number: true,
          statut: "VALIDE",
          stock_mouvement_genere: params.stock_mouvement_genere,
          validated_by: params.validated_by,
          validated_at: params.validated_at,
          version_lock: existing.version_lock + 1
        };
        this.goodsReceipts.set(id, updated);
        return this.hydrateBrLinks(updated);
      }
    };
  }

  createSupplierInvoicesRepo(): SupplierInvoicesRepository {
    return {
      runInTransaction: (fn) => this.runInTransaction(fn),
      findFiscalParams: async () => DEFAULT_PURCHASING_FISCAL_PARAMS,
      findSupplierById: async (tenantId, id) => {
        const s = this.suppliers.get(id);
        return s && s.tenant_id === tenantId ? s : null;
      },
      findWarehouseById: async (tenantId, id) => {
        const w = this.warehouses.get(id);
        return w && w.tenant_id === tenantId ? w : null;
      },
      findDefaultWarehouse: async (tenantId) =>
        Array.from(this.warehouses.values()).find(
          (w) => w.tenant_id === tenantId && w.est_defaut && w.statut === "ACTIF"
        ) ?? null,
      findArticlesByIds: async (tenantId, ids) =>
        ids
          .map((id) => this.articles.get(id))
          .filter((a): a is NonNullable<typeof a> => Boolean(a && a.tenant_id === tenantId)),
      findVatRatesByIds: async (tenantId, ids) =>
        ids
          .map((id) => this.vatRates.get(id))
          .filter((v): v is NonNullable<typeof v> => Boolean(v && v.tenant_id === tenantId)),
      findBrLinesByIds: async (tenantId, ids): Promise<BrLineForInvoicing[]> => {
        const results: BrLineForInvoicing[] = [];
        for (const br of this.goodsReceipts.values()) {
          if (br.tenant_id !== tenantId) continue;
          for (const l of br.lignes) {
            if (ids.includes(l.id)) {
              results.push({
                id: l.id,
                bon_reception_id: br.id,
                numero_br: br.numero_br,
                br_statut: br.statut,
                fournisseur_id: br.fournisseur_id,
                commande_id: br.commande_id,
                commande_ligne_id: l.commande_ligne_id,
                article_id: l.article_id,
                code_article_snapshot: l.code_article_snapshot,
                designation_snapshot_fr: l.designation_snapshot_fr,
                designation_snapshot_ar: l.designation_snapshot_ar,
                unite_code_snapshot: l.unite_code_snapshot,
                qte_recue: l.qte_recue,
                qte_facturee: l.qte_facturee,
                prix_unitaire_ht: l.prix_unitaire_ht,
                discount_type: l.discount_type,
                taux_remise_pct: l.taux_remise_pct,
                remise_fixe_tnd: l.remise_fixe_tnd,
                soumis_fodec: l.soumis_fodec,
                tva_id: l.tva_id
              });
            }
          }
        }
        return results;
      },
      existsActiveSupplierInvoiceNumber: async (tenantId, supplierId, num, excludeId) =>
        Array.from(this.supplierInvoices.values()).some(
          (i) =>
            i.tenant_id === tenantId &&
            i.fournisseur_id === supplierId &&
            i.numero_facture_fournisseur === num &&
            i.statut !== "ANNULEE" &&
            i.id !== excludeId
        ),
      findAll: async (tenantId, filter: ListSupplierInvoicesFilter) => {
        const all = Array.from(this.supplierInvoices.values())
          .filter(
            (i) =>
              i.tenant_id === tenantId &&
              (!filter.fournisseur_id || i.fournisseur_id === filter.fournisseur_id) &&
              (!filter.statut || i.statut === filter.statut)
          )
          .map((i) => this.hydrateInvoiceLinks(i));
        return { items: all, total: all.length };
      },
      findById: async (tenantId, id) => {
        const inv = this.supplierInvoices.get(id);
        return inv && inv.tenant_id === tenantId ? this.hydrateInvoiceLinks(inv) : null;
      },
      createDraft: async (tenantId, input: CreateSupplierInvoiceRepoInput) => {
        const id = crypto.randomUUID();
        const s = this.suppliers.get(input.fournisseur_id)!;
        const w = input.depot_id ? this.warehouses.get(input.depot_id) ?? null : null;
        const po = input.commande_id ? this.purchaseOrders.get(input.commande_id) ?? null : null;
        for (const brId of input.receiptIds) {
          this.invoiceReceiptLinks.push({
            tenant_id: tenantId,
            facture_id: id,
            bon_reception_id: brId
          });
        }
        const rec: SupplierInvoiceRecord = {
          id,
          tenant_id: tenantId,
          numero_interne: input.numero_interne,
          has_legal_number: false,
          numero_facture_fournisseur: input.numero_facture_fournisseur,
          exercice_comptable: input.exercice_comptable,
          commande_id: po?.id ?? null,
          commande: po
            ? { id: po.id, numero_commande: po.numero_commande, statut: po.statut }
            : null,
          fournisseur_id: s.id,
          fournisseur: {
            id: s.id,
            code: s.code,
            raison_sociale: s.raison_sociale,
            regime_tva: s.regime_tva
          },
          depot_id: w?.id ?? null,
          depot: w
            ? { id: w.id, code: w.code, libelle_fr: w.libelle_fr, libelle_ar: w.libelle_ar }
            : null,
          date_facture: formatIsoDateOnlyStrict(input.date_facture),
          date_echeance: formatIsoDateOnlyStrict(input.date_echeance),
          statut: "BROUILLON",
          stock_mouvement_genere: false,
          vat_suspension_applied: input.vat_suspension_applied,
          vat_suspension_cert_number: input.vat_suspension_cert_number,
          vat_suspension_po_ref: input.vat_suspension_po_ref,
          timbre_fiscal_applique: input.timbre_fiscal_applique,
          timbre_fiscal: input.timbre_fiscal,
          montant_brut_ht: input.montant_brut_ht,
          total_remise: input.total_remise,
          montant_ht: input.montant_ht,
          montant_fodec: input.montant_fodec,
          total_base_tva: input.total_base_tva,
          montant_tva: input.montant_tva,
          total_tva_suspendue: input.total_tva_suspendue,
          montant_ttc: input.montant_ttc,
          net_a_payer_ttc: input.net_a_payer_ttc,
          reliquat_tnd: "0.000",
          devise: input.devise,
          ventilation_tva_json: input.ventilation_tva_json,
          fournisseur_snapshot_json: input.fournisseur_snapshot_json,
          notes: input.notes,
          validated_by: null,
          validated_at: null,
          created_at: new Date(),
          created_by: input.created_by,
          updated_at: new Date(),
          updated_by: input.created_by,
          version_lock: 1,
          lignes: input.lignes.map((l) => ({
            ...l,
            id: crypto.randomUUID(),
            facture_id: id
          })),
          documentsLies: createEmptyLinkedDocuments()
        };
        this.supplierInvoices.set(id, rec);
        return this.hydrateInvoiceLinks(rec);
      },
      updateDraft: async (_tenantId, id, input: UpdateSupplierInvoiceRepoInput) => {
        const existing = this.supplierInvoices.get(id)!;
        const updated: SupplierInvoiceRecord = {
          ...existing,
          notes: input.notes,
          version_lock: existing.version_lock + 1
        };
        this.supplierInvoices.set(id, updated);
        return this.hydrateInvoiceLinks(updated);
      },
      cancelDraft: async (_tenantId, id, userId) => {
        const existing = this.supplierInvoices.get(id)!;
        const updated: SupplierInvoiceRecord = {
          ...existing,
          statut: "ANNULEE",
          updated_by: userId,
          version_lock: existing.version_lock + 1
        };
        this.supplierInvoices.set(id, updated);
        return this.hydrateInvoiceLinks(updated);
      },
      allocateNextLegalNumber: async (_tx, tenantId, exercice) => {
        const seq = this.nextSequence(tenantId, "SUPPLIER_INVOICE", exercice);
        return `FA-${exercice}-${String(seq).padStart(5, "0")}`;
      },
      incrementInvoicedQuantitiesAndSyncReceipts: async (
        _tx,
        tenantId,
        brIncrements,
        poIncrements
      ) => {
        const brIncMap = new Map<string, bigint>();
        for (const item of brIncrements) {
          brIncMap.set(
            item.brLigneId,
            (brIncMap.get(item.brLigneId) ?? 0n) + parseScaled3(item.quantite)
          );
        }
        for (const [brId, br] of this.goodsReceipts.entries()) {
          if (br.tenant_id !== tenantId) continue;
          let touched = false;
          let allInv = true;
          let anyInv = false;
          const nextLines = br.lignes.map((l) => {
            const add = brIncMap.get(l.id) ?? 0n;
            if (add > 0n) touched = true;
            const nextInv = parseScaled3(l.qte_facturee) + add;
            const rec = parseScaled3(l.qte_recue);
            if (nextInv > 0n) anyInv = true;
            if (nextInv < rec) allInv = false;
            return {
              ...l,
              qte_facturee: formatScaled3(nextInv),
              qte_restante_a_facturer: formatScaled3(rec > nextInv ? rec - nextInv : 0n)
            };
          });
          if (touched) {
            this.goodsReceipts.set(brId, {
              ...br,
              statut: allInv ? "FACTURE" : anyInv ? "FACTURE_PARTIELLEMENT" : "VALIDE",
              lignes: nextLines
            });
          }
        }

        const poIncMap = new Map<string, bigint>();
        for (const item of poIncrements) {
          poIncMap.set(
            item.commandeLigneId,
            (poIncMap.get(item.commandeLigneId) ?? 0n) + parseScaled3(item.quantite)
          );
        }
        for (const [poId, po] of this.purchaseOrders.entries()) {
          if (po.tenant_id !== tenantId) continue;
          const nextLines = po.lignes.map((l) => {
            const add = poIncMap.get(l.id) ?? 0n;
            if (add === 0n) return l;
            return {
              ...l,
              qte_facturee: formatScaled3(parseScaled3(l.qte_facturee) + add)
            };
          });
          this.purchaseOrders.set(poId, { ...po, lignes: nextLines });
        }
      },
      markValidated: async (_tx, _tenantId, id, params) => {
        const existing = this.supplierInvoices.get(id)!;
        const updated: SupplierInvoiceRecord = {
          ...existing,
          numero_interne: params.numero_interne,
          has_legal_number: true,
          depot_id: params.depot_id,
          statut: "VALIDEE",
          stock_mouvement_genere: params.stock_mouvement_genere,
          reliquat_tnd: params.reliquat_tnd,
          validated_by: params.validated_by,
          validated_at: params.validated_at,
          version_lock: existing.version_lock + 1
        };
        this.supplierInvoices.set(id, updated);
        return this.hydrateInvoiceLinks(updated);
      }
    };
  }

  createSupplierCreditNotesRepo(): SupplierCreditNotesRepository {
    return {
      runInTransaction: (fn) => this.runInTransaction(fn),
      findFiscalParams: async () => DEFAULT_PURCHASING_FISCAL_PARAMS,
      findSupplierById: async (tenantId, id) => {
        const s = this.suppliers.get(id);
        return s && s.tenant_id === tenantId ? s : null;
      },
      findWarehouseById: async (tenantId, id) => {
        const w = this.warehouses.get(id);
        return w && w.tenant_id === tenantId ? w : null;
      },
      findArticlesByIds: async (tenantId, ids) =>
        ids
          .map((id) => this.articles.get(id))
          .filter((a): a is NonNullable<typeof a> => Boolean(a && a.tenant_id === tenantId)),
      findVatRatesByIds: async (tenantId, ids) =>
        ids
          .map((id) => this.vatRates.get(id))
          .filter((v): v is NonNullable<typeof v> => Boolean(v && v.tenant_id === tenantId)),
      findInvoiceForCreditNote: async (
        tenantId,
        invoiceId
      ): Promise<InvoiceForCreditNoteRecord | null> => {
        const inv = this.supplierInvoices.get(invoiceId);
        if (!inv || inv.tenant_id !== tenantId) return null;
        return {
          id: inv.id,
          numero_interne: inv.numero_interne,
          numero_facture_fournisseur: inv.numero_facture_fournisseur,
          fournisseur_id: inv.fournisseur_id,
          depot_id: inv.depot_id,
          statut: inv.statut,
          net_a_payer_ttc: inv.net_a_payer_ttc,
          reliquat_tnd: inv.reliquat_tnd,
          vat_suspension_applied: inv.vat_suspension_applied,
          vat_suspension_cert_number: inv.vat_suspension_cert_number,
          vat_suspension_po_ref: inv.vat_suspension_po_ref,
          lignes: inv.lignes.map((l) => ({
            id: l.id,
            article_id: l.article_id,
            code_article_snapshot: l.code_article_snapshot,
            designation_snapshot_fr: l.designation_snapshot_fr,
            designation_snapshot_ar: l.designation_snapshot_ar,
            unite_code_snapshot: l.unite_code_snapshot,
            quantite: l.quantite,
            prix_unitaire_ht: l.prix_unitaire_ht,
            discount_type: l.discount_type,
            taux_remise_pct: l.taux_remise_pct,
            remise_fixe_tnd: l.remise_fixe_tnd,
            soumis_fodec: l.soumis_fodec,
            tva_id: l.tva_id
          }))
        };
      },
      sumValidatedCreditNotesForInvoice: async (tenantId, invoiceId) => {
        let total = 0n;
        for (const cn of this.supplierCreditNotes.values()) {
          if (
            cn.tenant_id === tenantId &&
            cn.facture_origine_id === invoiceId &&
            cn.statut === "VALIDEE"
          ) {
            total += parseScaled3(cn.montant_ttc);
          }
        }
        return formatScaled3(total);
      },
      existsActiveSupplierCreditNoteNumber: async (tenantId, supplierId, num, excludeId) =>
        Array.from(this.supplierCreditNotes.values()).some(
          (c) =>
            c.tenant_id === tenantId &&
            c.fournisseur_id === supplierId &&
            c.numero_avoir_fournisseur === num &&
            c.statut !== "ANNULEE" &&
            c.id !== excludeId
        ),
      findAll: async (tenantId, filter: ListSupplierCreditNotesFilter) => {
        const all = Array.from(this.supplierCreditNotes.values())
          .filter(
            (c) =>
              c.tenant_id === tenantId &&
              (!filter.fournisseur_id || c.fournisseur_id === filter.fournisseur_id) &&
              (!filter.statut || c.statut === filter.statut)
          )
          .map((c) => this.hydrateCreditNoteLinks(c));
        return { items: all, total: all.length };
      },
      findById: async (tenantId, id) => {
        const cn = this.supplierCreditNotes.get(id);
        return cn && cn.tenant_id === tenantId ? this.hydrateCreditNoteLinks(cn) : null;
      },
      createDraft: async (tenantId, input: CreateSupplierCreditNoteRepoInput) => {
        const id = crypto.randomUUID();
        const s = this.suppliers.get(input.fournisseur_id)!;
        const w = input.depot_id ? this.warehouses.get(input.depot_id) ?? null : null;
        const inv = input.facture_origine_id
          ? this.supplierInvoices.get(input.facture_origine_id) ?? null
          : null;
        const rec: SupplierCreditNoteRecord = {
          id,
          tenant_id: tenantId,
          numero_interne: input.numero_interne,
          has_legal_number: false,
          numero_avoir_fournisseur: input.numero_avoir_fournisseur,
          exercice_comptable: input.exercice_comptable,
          fournisseur_id: s.id,
          fournisseur: {
            id: s.id,
            code: s.code,
            raison_sociale: s.raison_sociale,
            regime_tva: s.regime_tva
          },
          facture_origine_id: inv?.id ?? null,
          facture_origine: inv
            ? {
                id: inv.id,
                numero_interne: inv.numero_interne,
                numero_facture_fournisseur: inv.numero_facture_fournisseur,
                date_facture: inv.date_facture,
                statut: inv.statut,
                net_a_payer_ttc: inv.net_a_payer_ttc
              }
            : null,
          date_avoir: formatIsoDateOnlyStrict(input.date_avoir),
          motif: input.motif,
          retour_stock: input.retour_stock,
          depot_id: w?.id ?? null,
          depot: w
            ? { id: w.id, code: w.code, libelle_fr: w.libelle_fr, libelle_ar: w.libelle_ar }
            : null,
          stock_mouvement_genere: false,
          rembourser_timbre: input.rembourser_timbre,
          accounting_sign: -1,
          vat_suspension_applied: input.vat_suspension_applied,
          vat_suspension_cert_number: input.vat_suspension_cert_number,
          vat_suspension_po_ref: input.vat_suspension_po_ref,
          montant_brut_ht: input.montant_brut_ht,
          total_remise: input.total_remise,
          montant_ht: input.montant_ht,
          montant_fodec: input.montant_fodec,
          total_base_tva: input.total_base_tva,
          montant_tva: input.montant_tva,
          total_tva_suspendue: input.total_tva_suspendue,
          timbre_fiscal: input.timbre_fiscal,
          montant_ttc: input.montant_ttc,
          ventilation_tva_json: input.ventilation_tva_json,
          fournisseur_snapshot_json: input.fournisseur_snapshot_json,
          statut: "BROUILLON",
          validated_by: null,
          validated_at: null,
          created_at: new Date(),
          created_by: input.created_by,
          updated_at: new Date(),
          updated_by: input.created_by,
          version_lock: 1,
          lignes: input.lignes.map((l) => ({
            ...l,
            id: crypto.randomUUID(),
            avoir_id: id
          })),
          documentsLies: createEmptyLinkedDocuments()
        };
        this.supplierCreditNotes.set(id, rec);
        return this.hydrateCreditNoteLinks(rec);
      },
      updateDraft: async (_tenantId, id, input: UpdateSupplierCreditNoteRepoInput) => {
        const existing = this.supplierCreditNotes.get(id)!;
        const updated: SupplierCreditNoteRecord = {
          ...existing,
          motif: input.motif,
          version_lock: existing.version_lock + 1
        };
        this.supplierCreditNotes.set(id, updated);
        return this.hydrateCreditNoteLinks(updated);
      },
      cancelDraft: async (_tenantId, id, userId) => {
        const existing = this.supplierCreditNotes.get(id)!;
        const updated: SupplierCreditNoteRecord = {
          ...existing,
          statut: "ANNULEE",
          updated_by: userId,
          version_lock: existing.version_lock + 1
        };
        this.supplierCreditNotes.set(id, updated);
        return this.hydrateCreditNoteLinks(updated);
      },
      allocateNextLegalNumber: async (_tx, tenantId, exercice) => {
        const seq = this.nextSequence(tenantId, "SUPPLIER_CREDIT_NOTE", exercice);
        return `AVF-${exercice}-${String(seq).padStart(5, "0")}`;
      },
      applyCreditNoteToInvoiceBalance: async (_tx, _tenantId, invoiceId, creditNoteTtc) => {
        const inv = this.supplierInvoices.get(invoiceId);
        if (!inv) return;
        const cur = parseScaled3(inv.reliquat_tnd);
        const ded = parseScaled3(creditNoteTtc);
        const next = cur > ded ? cur - ded : 0n;
        this.supplierInvoices.set(invoiceId, {
          ...inv,
          reliquat_tnd: formatScaled3(next),
          statut:
            next === 0n
              ? "REGLEE"
              : next < parseScaled3(inv.net_a_payer_ttc)
                ? "PARTIELLEMENT_REGLEE"
                : inv.statut
        });
      },
      markValidated: async (_tx, _tenantId, id, params) => {
        const existing = this.supplierCreditNotes.get(id)!;
        const updated: SupplierCreditNoteRecord = {
          ...existing,
          numero_interne: params.numero_interne,
          has_legal_number: true,
          statut: "VALIDEE",
          stock_mouvement_genere: params.stock_mouvement_genere,
          validated_by: params.validated_by,
          validated_at: params.validated_at,
          version_lock: existing.version_lock + 1
        };
        this.supplierCreditNotes.set(id, updated);
        return this.hydrateCreditNoteLinks(updated);
      }
    };
  }
}

function createTestContext() {
  const store = new InMemoryPurchasingStore();
  const eventPublisher = new InMemoryCommercialEventPublisher();
  const app = buildApp({
    eventPublisher,
    inventoryRepository: store.createInventoryRepo(),
    purchaseOrdersRepository: store.createPurchaseOrdersRepo(),
    goodsReceiptsRepository: store.createGoodsReceiptsRepo(),
    supplierInvoicesRepository: store.createSupplierInvoicesRepo(),
    supplierCreditNotesRepository: store.createSupplierCreditNotesRepo()
  });
  return { store, eventPublisher, app };
}

describe("Purchasing Lot 1C — Full Local Purchasing Chain & StockEngine Integration", () => {
  it("1. Complete chain: BC (10) -> BR1 (4 @ 100) + BR2 (6 @ 120) -> CUMP=112.000 -> Multi-BR Invoice (0 double stock entry) + bidirectional documentsLies", async () => {
    const { store, app } = createTestContext();
    const supplierId = store.seedSupplier(TENANT_A, "FRN-01", "ASSUJETTI");
    const depotId = store.seedWarehouse(TENANT_A, "DEP-PRINCIPAL", true);
    const vat19Id = store.seedVat(TENANT_A, "TVA19", "19.00");
    const artId = store.seedArticle(TENANT_A, "ART-01", vat19Id, { mode: "QUANTITE" });

    // Create & validate BC (10 units)
    const poCreateRes = await app.inject({
      method: "POST",
      url: "/api/purchasing/orders",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        fournisseur_id: supplierId,
        depot_id: depotId,
        date_commande: "2026-03-01",
        lignes: [
          {
            article_id: artId,
            qte_commandee: "10.000",
            prix_unitaire_ht: "100.000",
            tva_id: vat19Id
          }
        ]
      }
    });
    expect(poCreateRes.statusCode).toBe(201);
    const po = poCreateRes.json();
    expect(po.numero_commande).toBe("BCF-2026-00001");
    const poLineId = po.lignes[0].id;

    const poValRes = await app.inject({
      method: "POST",
      url: `/api/purchasing/orders/${po.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(poValRes.statusCode).toBe(200);
    expect(poValRes.json().statut).toBe("VALIDE");

    // BR1: 4 units @ 100.000
    const br1Create = await app.inject({
      method: "POST",
      url: "/api/purchasing/receipts",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        fournisseur_id: supplierId,
        commande_id: po.id,
        depot_id: depotId,
        date_reception: "2026-03-05",
        reference_bl_fournisseur: "BL-FRN-01",
        lignes: [
          {
            commande_ligne_id: poLineId,
            article_id: artId,
            qte_recue: "4.000",
            prix_unitaire_ht: "100.000",
            tva_id: vat19Id
          }
        ]
      }
    });
    expect(br1Create.statusCode).toBe(201);
    const br1 = br1Create.json();

    const br1Val = await app.inject({
      method: "POST",
      url: `/api/purchasing/receipts/${br1.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(br1Val.statusCode).toBe(200);
    expect(br1Val.json().numero_br).toBe("BR-2026-00001");
    expect(br1Val.json().stock_mouvement_genere).toBe(true);

    // Check PO status is RECUE_PARTIELLEMENT
    const poAfterBr1 = (
      await app.inject({
        method: "GET",
        url: `/api/purchasing/orders/${po.id}`,
        headers: headersFor(TENANT_A, USER_A)
      })
    ).json();
    expect(poAfterBr1.statut).toBe("RECUE_PARTIELLEMENT");
    expect(poAfterBr1.lignes[0].qte_recue).toBe("4.000");

    // Over-receipt rejected with ERR-ACH-RECEIPT-EXCEEDS-PO
    const overBrRes = await app.inject({
      method: "POST",
      url: "/api/purchasing/receipts",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        fournisseur_id: supplierId,
        commande_id: po.id,
        depot_id: depotId,
        date_reception: "2026-03-06",
        lignes: [
          {
            commande_ligne_id: poLineId,
            article_id: artId,
            qte_recue: "7.000",
            prix_unitaire_ht: "120.000",
            tva_id: vat19Id
          }
        ]
      }
    });
    expect(overBrRes.statusCode).toBe(400);
    expect(overBrRes.json().code).toBe("ERR-ACH-RECEIPT-EXCEEDS-PO");

    // BR2: 6 units @ 120.000
    const br2Create = await app.inject({
      method: "POST",
      url: "/api/purchasing/receipts",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        fournisseur_id: supplierId,
        commande_id: po.id,
        depot_id: depotId,
        date_reception: "2026-03-10",
        reference_bl_fournisseur: "BL-FRN-02",
        lignes: [
          {
            commande_ligne_id: poLineId,
            article_id: artId,
            qte_recue: "6.000",
            prix_unitaire_ht: "120.000",
            tva_id: vat19Id
          }
        ]
      }
    });
    expect(br2Create.statusCode).toBe(201);
    const br2 = br2Create.json();

    const br2Val = await app.inject({
      method: "POST",
      url: `/api/purchasing/receipts/${br2.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(br2Val.statusCode).toBe(200);
    expect(br2Val.json().numero_br).toBe("BR-2026-00002");

    // Verify stock = 10.000, CUMP = (4*100 + 6*120)/10 = 112.000
    const level = store.levels.get(store.levelKey(TENANT_A, depotId, artId))!;
    expect(level.qte_physique).toBe("10.000");
    expect(level.cump_tnd).toBe("112.000");
    expect(store.movements.length).toBe(2);

    // Check PO status is RECUE
    const poAfterBr2 = (
      await app.inject({
        method: "GET",
        url: `/api/purchasing/orders/${po.id}`,
        headers: headersFor(TENANT_A, USER_A)
      })
    ).json();
    expect(poAfterBr2.statut).toBe("RECUE");

    // Multi-BR Supplier Invoice consolidating BR1 + BR2
    const invCreate = await app.inject({
      method: "POST",
      url: "/api/purchasing/invoices",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        fournisseur_id: supplierId,
        numero_facture_fournisseur: "FF-2026-889",
        date_facture: "2026-03-12",
        timbre_fiscal_applique: true,
        lignes: [
          { br_ligne_id: br1.lignes[0].id, quantite: "4.000" },
          { br_ligne_id: br2.lignes[0].id, quantite: "6.000" }
        ]
      }
    });
    expect(invCreate.statusCode).toBe(201);
    const inv = invCreate.json();

    const invVal = await app.inject({
      method: "POST",
      url: `/api/purchasing/invoices/${inv.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(invVal.statusCode).toBe(200);
    const invData = invVal.json();
    expect(invData.numero_interne).toBe("FA-2026-00001");
    expect(invData.statut).toBe("VALIDEE");
    expect(invData.stock_mouvement_genere).toBe(false);
    // HT = 400 + 720 = 1120.000, TVA 19% = 212.800, Timbre = 1.000, Net TTC = 1333.800
    expect(invData.montant_ht).toBe("1120.000");
    expect(invData.montant_tva).toBe("212.800");
    expect(invData.timbre_fiscal).toBe("1.000");
    expect(invData.net_a_payer_ttc).toBe("1333.800");
    expect(invData.reliquat_tnd).toBe("1333.800");

    // ZERO double stock entry! Still 2 movements, stock still 10.000
    expect(store.movements.length).toBe(2);
    expect(store.levels.get(store.levelKey(TENANT_A, depotId, artId))!.qte_physique).toBe(
      "10.000"
    );

    // BR1 & BR2 statuses are FACTURE
    expect(store.goodsReceipts.get(br1.id)!.statut).toBe("FACTURE");
    expect(store.goodsReceipts.get(br2.id)!.statut).toBe("FACTURE");

    // Bidirectional documentsLies check
    expect(invData.documentsLies.tiers.some((d: { docType: string }) => d.docType === "SUPPLIER")).toBe(true);
    expect(
      invData.documentsLies.amont.filter((d: { docType: string }) => d.docType === "GOODS_RECEIPT")
        .length
    ).toBe(2);
    expect(
      invData.documentsLies.amont.some((d: { docType: string }) => d.docType === "PURCHASE_ORDER")
    ).toBe(true);
  });

  it("2. Direct BR & Direct Supplier Invoice (1 stocked + 1 non-stocked -> exactly 1 ENTREE_ACHAT)", async () => {
    const { store, app } = createTestContext();
    const supplierId = store.seedSupplier(TENANT_A, "FRN-02");
    const depotId = store.seedWarehouse(TENANT_A, "DEP-PRINCIPAL", true);
    const vat19Id = store.seedVat(TENANT_A, "TVA19", "19.00");
    const artStocked = store.seedArticle(TENANT_A, "ART-MAT", vat19Id, { mode: "QUANTITE" });
    const artService = store.seedArticle(TENANT_A, "SRV-MAINT", vat19Id, { mode: "NON_STOCKE" });

    // Direct BR without PO
    const brRes = await app.inject({
      method: "POST",
      url: "/api/purchasing/receipts",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        fournisseur_id: supplierId,
        depot_id: depotId,
        date_reception: "2026-04-01",
        lignes: [
          {
            article_id: artStocked,
            qte_recue: "5.000",
            prix_unitaire_ht: "40.000",
            tva_id: vat19Id
          }
        ]
      }
    });
    expect(brRes.statusCode).toBe(201);
    const brVal = await app.inject({
      method: "POST",
      url: `/api/purchasing/receipts/${brRes.json().id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(brVal.statusCode).toBe(200);
    expect(store.movements.length).toBe(1);
    expect(store.movements[0]!.source_doc_type).toBe("GOODS_RECEIPT");

    // Direct Supplier Invoice (1 stocked + 1 service)
    const invRes = await app.inject({
      method: "POST",
      url: "/api/purchasing/invoices",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        fournisseur_id: supplierId,
        numero_facture_fournisseur: "FF-DIRECT-01",
        depot_id: depotId,
        date_facture: "2026-04-02",
        timbre_fiscal_applique: true,
        lignes: [
          {
            article_id: artService,
            quantite: "1.000",
            prix_unitaire_ht: "250.000",
            tva_id: vat19Id
          },
          {
            article_id: artStocked,
            quantite: "3.000",
            prix_unitaire_ht: "50.000",
            tva_id: vat19Id
          }
        ]
      }
    });
    expect(invRes.statusCode).toBe(201);
    const invVal = await app.inject({
      method: "POST",
      url: `/api/purchasing/invoices/${invRes.json().id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(invVal.statusCode).toBe(200);
    expect(invVal.json().stock_mouvement_genere).toBe(true);

    // Exactly 1 new movement (for artStocked only, NOT artService)
    expect(store.movements.length).toBe(2);
    expect(store.movements[1]!.source_doc_type).toBe("SUPPLIER_INVOICE");
    expect(store.movements[1]!.article_id).toBe(artStocked);
    expect(store.movements[1]!.quantite).toBe("3.000");
    // Total stock = 5 + 3 = 8.000
    expect(store.levels.get(store.levelKey(TENANT_A, depotId, artStocked))!.qte_physique).toBe(
      "8.000"
    );
  });

  it("3. Tunisian fiscal (FODEC + TVA + Timbre), VAT suspension, duplicate invoice number & immutability", async () => {
    const { store, app } = createTestContext();
    const frn1 = store.seedSupplier(TENANT_A, "FRN-FODEC", "ASSUJETTI");
    const frn2 = store.seedSupplier(TENANT_A, "FRN-OTHER", "ASSUJETTI");
    const frnSusp = store.seedSupplier(TENANT_A, "FRN-SUSP", "SUSPENSION");
    const vat19Id = store.seedVat(TENANT_A, "TVA19", "19.00");
    const artFodec = store.seedArticle(TENANT_A, "ART-FODEC", vat19Id, {
      mode: "NON_STOCKE",
      soumisFodec: true
    });

    // FODEC 1% on 1000.000 -> FODEC = 10.000, Base TVA = 1010.000, TVA 19% = 191.900, Timbre = 1.000, TTC = 1202.900
    const inv1Res = await app.inject({
      method: "POST",
      url: "/api/purchasing/invoices",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        fournisseur_id: frn1,
        numero_facture_fournisseur: "  ff-2026-999 ",
        date_facture: "2026-05-01",
        timbre_fiscal_applique: true,
        lignes: [
          {
            article_id: artFodec,
            quantite: "10.000",
            prix_unitaire_ht: "100.000",
            soumis_fodec: true,
            tva_id: vat19Id
          }
        ]
      }
    });
    expect(inv1Res.statusCode).toBe(201);
    const inv1 = inv1Res.json();
    expect(inv1.numero_facture_fournisseur).toBe("FF-2026-999");
    expect(inv1.montant_fodec).toBe("10.000");
    expect(inv1.total_base_tva).toBe("1010.000");
    expect(inv1.montant_tva).toBe("191.900");
    expect(inv1.timbre_fiscal).toBe("1.000");
    expect(inv1.net_a_payer_ttc).toBe("1202.900");

    // Duplicate invoice number for same supplier -> 409 ERR-ACH-DUPLICATE-SUPPLIER-INVOICE
    const dupRes = await app.inject({
      method: "POST",
      url: "/api/purchasing/invoices",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        fournisseur_id: frn1,
        numero_facture_fournisseur: "FF-2026-999",
        date_facture: "2026-05-02",
        lignes: [
          { article_id: artFodec, quantite: "1.000", prix_unitaire_ht: "10.000", tva_id: vat19Id }
        ]
      }
    });
    expect(dupRes.statusCode).toBe(409);
    expect(dupRes.json().code).toBe("ERR-ACH-DUPLICATE-SUPPLIER-INVOICE");

    // Same number for DIFFERENT supplier -> 201 Created
    const diffSupplierRes = await app.inject({
      method: "POST",
      url: "/api/purchasing/invoices",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        fournisseur_id: frn2,
        numero_facture_fournisseur: "FF-2026-999",
        date_facture: "2026-05-02",
        lignes: [
          { article_id: artFodec, quantite: "1.000", prix_unitaire_ht: "10.000", tva_id: vat19Id }
        ]
      }
    });
    expect(diffSupplierRes.statusCode).toBe(201);

    // Validate inv1 then verify immutability on PATCH and CANCEL
    expect(
      (
        await app.inject({
          method: "POST",
          url: `/api/purchasing/invoices/${inv1.id}/validate`,
          headers: headersFor(TENANT_A, USER_A)
        })
      ).statusCode
    ).toBe(200);

    const patchValidated = await app.inject({
      method: "PATCH",
      url: `/api/purchasing/invoices/${inv1.id}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        fournisseur_id: frn1,
        numero_facture_fournisseur: "FF-2026-999",
        date_facture: "2026-05-01",
        lignes: [
          { article_id: artFodec, quantite: "1.000", prix_unitaire_ht: "10.000", tva_id: vat19Id }
        ]
      }
    });
    expect(patchValidated.statusCode).toBe(409);
    expect(patchValidated.json().code).toBe("ERR-ACH-INVOICE-IMMUTABLE");

    const cancelValidated = await app.inject({
      method: "POST",
      url: `/api/purchasing/invoices/${inv1.id}/cancel`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(cancelValidated.statusCode).toBe(409);
    expect(cancelValidated.json().code).toBe("ERR-ACH-INVOICE-IMMUTABLE");

    // VAT Suspension: missing cert -> 400 ERR-ACH-VAT-SUSPENSION-REFS-REQUIRED
    const suspDraft = (
      await app.inject({
        method: "POST",
        url: "/api/purchasing/invoices",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          fournisseur_id: frnSusp,
          numero_facture_fournisseur: "FF-SUSP-01",
          date_facture: "2026-05-03",
          vat_suspension_applied: true,
          timbre_fiscal_applique: false,
          lignes: [
            {
              article_id: artFodec,
              quantite: "1.000",
              prix_unitaire_ht: "500.000",
              soumis_fodec: false,
              tva_id: vat19Id
            }
          ]
        }
      })
    ).json();

    const suspFail = await app.inject({
      method: "POST",
      url: `/api/purchasing/invoices/${suspDraft.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(suspFail.statusCode).toBe(400);
    expect(suspFail.json().code).toBe("ERR-ACH-VAT-SUSPENSION-REFS-REQUIRED");

    // VAT Suspension with valid cert -> 0% effective VAT, 95.000 suspended VAT
    const suspValid = (
      await app.inject({
        method: "POST",
        url: "/api/purchasing/invoices",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          fournisseur_id: frnSusp,
          numero_facture_fournisseur: "FF-SUSP-02",
          date_facture: "2026-05-03",
          vat_suspension_applied: true,
          vat_suspension_cert_number: "ATT-2026-12",
          vat_suspension_po_ref: "BCV-2026-09",
          timbre_fiscal_applique: false,
          lignes: [
            {
              article_id: artFodec,
              quantite: "1.000",
              prix_unitaire_ht: "500.000",
              soumis_fodec: false,
              tva_id: vat19Id
            }
          ]
        }
      })
    ).json();
    expect(suspValid.montant_tva).toBe("0.000");
    expect(suspValid.total_tva_suspendue).toBe("95.000");
    expect(suspValid.net_a_payer_ttc).toBe("500.000");
    expect(suspValid.lignes[0].taux_tva_effectif).toBe("0.00");
  });

  it("4. Supplier Credit Note with and without retour_stock (RETOUR_FOURNISSEUR, BLOQUE policy, reliquat_tnd)", async () => {
    const { store, app } = createTestContext();
    store.tenantPolicy.set(TENANT_A, "BLOQUE");
    const supplierId = store.seedSupplier(TENANT_A, "FRN-CN");
    const depotId = store.seedWarehouse(TENANT_A, "DEP-PRINCIPAL", true);
    const vat19Id = store.seedVat(TENANT_A, "TVA19", "19.00");
    const artId = store.seedArticle(TENANT_A, "ART-CN", vat19Id, { mode: "QUANTITE" });

    // Direct invoice for 10 units @ 100.000 HT (TTC = 1190.000 without stamp)
    const inv = (
      await app.inject({
        method: "POST",
        url: "/api/purchasing/invoices",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          fournisseur_id: supplierId,
          numero_facture_fournisseur: "FF-CN-01",
          depot_id: depotId,
          date_facture: "2026-06-01",
          timbre_fiscal_applique: false,
          lignes: [
            { article_id: artId, quantite: "10.000", prix_unitaire_ht: "100.000", tva_id: vat19Id }
          ]
        }
      })
    ).json();

    await app.inject({
      method: "POST",
      url: `/api/purchasing/invoices/${inv.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(store.levels.get(store.levelKey(TENANT_A, depotId, artId))!.qte_physique).toBe(
      "10.000"
    );

    // 4a. Financial credit note (retour_stock = false): 50.000 HT -> 59.500 TTC, 0 stock movement
    const cnFin = (
      await app.inject({
        method: "POST",
        url: "/api/purchasing/credit-notes",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          fournisseur_id: supplierId,
          facture_origine_id: inv.id,
          date_avoir: "2026-06-05",
          motif: "Remise commerciale exceptionnelle",
          retour_stock: false,
          lignes: [
            { article_id: artId, quantite: "1.000", prix_unitaire_ht: "50.000", tva_id: vat19Id }
          ]
        }
      })
    ).json();

    const cnFinVal = await app.inject({
      method: "POST",
      url: `/api/purchasing/credit-notes/${cnFin.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(cnFinVal.statusCode).toBe(200);
    expect(cnFinVal.json().credit_note.numero_interne).toBe("AVF-2026-00001");
    expect(cnFinVal.json().credit_note.stock_mouvement_genere).toBe(false);
    expect(store.levels.get(store.levelKey(TENANT_A, depotId, artId))!.qte_physique).toBe(
      "10.000"
    );
    // Reliquat reduced: 1190.000 - 59.500 = 1130.500
    expect(store.supplierInvoices.get(inv.id)!.reliquat_tnd).toBe("1130.500");

    // 4b. Stock return credit note (retour_stock = true): 3 units -> RETOUR_FOURNISSEUR @ CUMP 100.000
    const cnRet = (
      await app.inject({
        method: "POST",
        url: "/api/purchasing/credit-notes",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          fournisseur_id: supplierId,
          facture_origine_id: inv.id,
          date_avoir: "2026-06-06",
          motif: "Retour matériel défectueux",
          retour_stock: true,
          depot_id: depotId,
          lignes: [
            { article_id: artId, quantite: "3.000", prix_unitaire_ht: "100.000", tva_id: vat19Id }
          ]
        }
      })
    ).json();

    const cnRetVal = await app.inject({
      method: "POST",
      url: `/api/purchasing/credit-notes/${cnRet.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(cnRetVal.statusCode).toBe(200);
    expect(cnRetVal.json().credit_note.stock_mouvement_genere).toBe(true);
    expect(store.levels.get(store.levelKey(TENANT_A, depotId, artId))!.qte_physique).toBe(
      "7.000"
    );
    const lastMvt = store.movements[store.movements.length - 1]!;
    expect(lastMvt.type_mouvement).toBe("RETOUR_FOURNISSEUR");
    expect(lastMvt.cout_unitaire_tnd).toBe("100.000");

    // 4c. Excess return (12 units > 7 available) -> 409 ERR-STK-INSUFFICIENT-STOCK
    const cnExcess = (
      await app.inject({
        method: "POST",
        url: "/api/purchasing/credit-notes",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          fournisseur_id: supplierId,
          date_avoir: "2026-06-07",
          motif: "Retour excessif",
          retour_stock: true,
          depot_id: depotId,
          lignes: [
            { article_id: artId, quantite: "12.000", prix_unitaire_ht: "100.000", tva_id: vat19Id }
          ]
        }
      })
    ).json();

    const cnExcessVal = await app.inject({
      method: "POST",
      url: `/api/purchasing/credit-notes/${cnExcess.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(cnExcessVal.statusCode).toBe(409);
    expect(cnExcessVal.json().code).toBe("ERR-STK-INSUFFICIENT-STOCK");
  });

  it("5. Model A period lock: BR, Direct Invoice, and Stock Return Credit Note dated <= lock date fail with ERR-STK-PERIOD-LOCKED", async () => {
    const { store, app } = createTestContext();
    store.tenantLockDate.set(TENANT_A, "2026-12-31");
    const supplierId = store.seedSupplier(TENANT_A, "FRN-LOCK");
    const depotId = store.seedWarehouse(TENANT_A, "DEP-PRINCIPAL", true);
    const vat19Id = store.seedVat(TENANT_A, "TVA19", "19.00");
    const artId = store.seedArticle(TENANT_A, "ART-LOCK", vat19Id, { mode: "QUANTITE" });

    // BR dated 2026-12-31 -> ERR-STK-PERIOD-LOCKED
    const br = (
      await app.inject({
        method: "POST",
        url: "/api/purchasing/receipts",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          fournisseur_id: supplierId,
          depot_id: depotId,
          date_reception: "2026-12-31",
          lignes: [
            { article_id: artId, qte_recue: "2.000", prix_unitaire_ht: "50.000", tva_id: vat19Id }
          ]
        }
      })
    ).json();
    const brVal = await app.inject({
      method: "POST",
      url: `/api/purchasing/receipts/${br.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(brVal.statusCode).toBe(409);
    expect(brVal.json().code).toBe("ERR-STK-PERIOD-LOCKED");

    // Direct stocked invoice dated 2026-12-15 -> ERR-STK-PERIOD-LOCKED
    const inv = (
      await app.inject({
        method: "POST",
        url: "/api/purchasing/invoices",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          fournisseur_id: supplierId,
          numero_facture_fournisseur: "FF-LOCK-01",
          depot_id: depotId,
          date_facture: "2026-12-15",
          lignes: [
            { article_id: artId, quantite: "2.000", prix_unitaire_ht: "50.000", tva_id: vat19Id }
          ]
        }
      })
    ).json();
    const invVal = await app.inject({
      method: "POST",
      url: `/api/purchasing/invoices/${inv.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(invVal.statusCode).toBe(409);
    expect(invVal.json().code).toBe("ERR-STK-PERIOD-LOCKED");

    // Credit note with retour_stock dated 2026-12-20 -> ERR-STK-PERIOD-LOCKED
    const cn = (
      await app.inject({
        method: "POST",
        url: "/api/purchasing/credit-notes",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          fournisseur_id: supplierId,
          date_avoir: "2026-12-20",
          motif: "Retour période verrouillée",
          retour_stock: true,
          depot_id: depotId,
          lignes: [
            { article_id: artId, quantite: "1.000", prix_unitaire_ht: "50.000", tva_id: vat19Id }
          ]
        }
      })
    ).json();
    const cnVal = await app.inject({
      method: "POST",
      url: `/api/purchasing/credit-notes/${cn.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(cnVal.statusCode).toBe(409);
    expect(cnVal.json().code).toBe("ERR-STK-PERIOD-LOCKED");
  });

  it("6. Multi-tenant isolation: cross-tenant access returns 404 on all purchasing endpoints", async () => {
    const { store, app } = createTestContext();
    const frnB = store.seedSupplier(TENANT_B, "FRN-B");
    const depotB = store.seedWarehouse(TENANT_B, "DEP-B", true);
    const vatB = store.seedVat(TENANT_B, "TVA19", "19.00");
    const artB = store.seedArticle(TENANT_B, "ART-B", vatB);

    const poB = (
      await app.inject({
        method: "POST",
        url: "/api/purchasing/orders",
        headers: headersFor(TENANT_B, USER_B),
        payload: {
          fournisseur_id: frnB,
          date_commande: "2026-07-01",
          lignes: [
            { article_id: artB, qte_commandee: "2.000", prix_unitaire_ht: "10.000", tva_id: vatB }
          ]
        }
      })
    ).json();

    const brB = (
      await app.inject({
        method: "POST",
        url: "/api/purchasing/receipts",
        headers: headersFor(TENANT_B, USER_B),
        payload: {
          fournisseur_id: frnB,
          depot_id: depotB,
          date_reception: "2026-07-01",
          lignes: [
            { article_id: artB, qte_recue: "2.000", prix_unitaire_ht: "10.000", tva_id: vatB }
          ]
        }
      })
    ).json();

    const invB = (
      await app.inject({
        method: "POST",
        url: "/api/purchasing/invoices",
        headers: headersFor(TENANT_B, USER_B),
        payload: {
          fournisseur_id: frnB,
          numero_facture_fournisseur: "FF-B-01",
          date_facture: "2026-07-01",
          lignes: [
            { article_id: artB, quantite: "2.000", prix_unitaire_ht: "10.000", tva_id: vatB }
          ]
        }
      })
    ).json();

    const cnB = (
      await app.inject({
        method: "POST",
        url: "/api/purchasing/credit-notes",
        headers: headersFor(TENANT_B, USER_B),
        payload: {
          fournisseur_id: frnB,
          date_avoir: "2026-07-01",
          motif: "Avoir tenant B",
          retour_stock: false,
          lignes: [
            { article_id: artB, quantite: "1.000", prix_unitaire_ht: "10.000", tva_id: vatB }
          ]
        }
      })
    ).json();

    // Tenant A tries to access Tenant B's documents -> 404 on every endpoint
    expect(
      (
        await app.inject({
          method: "GET",
          url: `/api/purchasing/orders/${poB.id}`,
          headers: headersFor(TENANT_A, USER_A)
        })
      ).statusCode
    ).toBe(404);
    expect(
      (
        await app.inject({
          method: "GET",
          url: `/api/purchasing/receipts/${brB.id}`,
          headers: headersFor(TENANT_A, USER_A)
        })
      ).statusCode
    ).toBe(404);
    expect(
      (
        await app.inject({
          method: "GET",
          url: `/api/purchasing/invoices/${invB.id}`,
          headers: headersFor(TENANT_A, USER_A)
        })
      ).statusCode
    ).toBe(404);
    expect(
      (
        await app.inject({
          method: "GET",
          url: `/api/purchasing/credit-notes/${cnB.id}`,
          headers: headersFor(TENANT_A, USER_A)
        })
      ).statusCode
    ).toBe(404);
  });
});
