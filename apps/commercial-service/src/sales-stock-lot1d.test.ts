import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import type {
  CreditNoteStatus,
  InvoiceStatus,
  NegativeStockPolicy,
  Prisma,
  StockManagementMode
} from "./generated/prisma/index.js";
import { createEmptyLinkedDocuments } from "./lib/document-links.js";
import { InMemoryCommercialEventPublisher } from "./lib/kafka.js";
import { formatScaled3, parseScaled3 } from "./lib/stock-cump.js";
import type {
  CreateCreditNoteData,
  CreditNoteArticleRecord,
  CreditNoteKpisRecord,
  CreditNoteListFilter,
  CreditNoteReasonRecord,
  CreditNoteRecord,
  CreditNotesRepository,
  InvoiceForCreditNoteRecord,
  ReopenSourcesAtomicParams,
  ReopenSourcesAtomicResult,
  UpdateCreditNoteData,
  ValidateCreditNoteAtomicParams,
  ValidateCreditNoteAtomicResult
} from "./modules/credit-notes/credit-notes.repository.js";
import type {
  CancelDeliveryNoteAtomicParams,
  CreateDeliveryNoteData,
  DeliveryNoteOrderLinePreState,
  DeliveryNoteRecord,
  DeliveryNotesRepository,
  OrderForDeliveryRecord,
  UpdateDeliveryNoteData,
  ValidateDeliveryNoteAtomicParams
} from "./modules/delivery-notes/delivery-notes.repository.js";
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
  StockLevelsQueryResult,
  StockMovementRecord,
  StockWarehouseInfo,
  UpdateStockLevelRepoInput
} from "./modules/inventory/inventory.repository.js";
import {
  formatInvoiceNumber,
  millimesBigIntToTndString,
  tndStringToMillimesBigInt,
  type CancelValidationAtomicParams,
  type CreateInvoiceData,
  type DeliveryNoteForInvoicingRecord,
  type InvoiceArticleMeta,
  type InvoiceCustomerSummaryRecord,
  type InvoiceOrderLinePreState,
  type InvoicePaymentTermRecord,
  type InvoiceRecord,
  type InvoicesRepository,
  type InvoiceTenantSnapshot,
  type ListInvoicesParams,
  type OrderForInvoicingRecord,
  type UpdateInvoiceData,
  type ValidateInvoiceAtomicParams
} from "./modules/invoices/invoices.repository.js";
import type {
  CreateOrderWriteData,
  OrderCloseReasonRecord,
  OrderListFilters,
  OrderRecord,
  OrdersRepository,
  UpdateOrderWriteData
} from "./modules/orders/orders.repository.js";
import type { QuoteVatRateRecord } from "./modules/quotes/quotes.repository.js";
import type {
  PricingArticleRecord,
  PricingCustomerRecord,
  SalesPricingRepository
} from "./modules/sales-pricing/sales-pricing.repository.js";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const CLIENT_1 = "33333333-3333-4333-8333-333333333331";
const SECTOR_1 = "44444444-4444-4444-8444-444444444441";
const PAY_TERM_1 = "55555555-5555-4555-8555-555555555551";
const MOTIF_CLOSE = "66666666-6666-4666-8666-666666666661";
const MOTIF_AVOIR = "66666666-6666-4666-8666-666666666662";
const VAT_19 = "77777777-7777-4777-8777-777777777771";
const WAREHOUSE_MAIN = "99999999-9999-4999-8999-999999999991";

const ART_STOCK = "88888888-8888-4888-8888-888888888881";
const ART_SERVICE = "88888888-8888-4888-8888-888888888882";
const ART_ALLOW_NEG = "88888888-8888-4888-8888-888888888883";
const ART_ALERT_NEG = "88888888-8888-4888-8888-888888888884";

function headersFor(tenantId = TENANT_A, userId = USER_A): Record<string, string> {
  return {
    "x-tenant-id": tenantId,
    "x-user-id": userId,
    "x-correlation-id": crypto.randomUUID()
  };
}

interface StoredArticle extends StockArticleInfo {
  tenant_id: string;
  unite_code: string;
  soumis_fodec: boolean;
  default_price_ht: string;
}

/**
 * Shared in-memory store with full snapshot rollback on transaction failure so
 * atomicity (`ERR-STK-INSUFFICIENT-STOCK`, `ERR-STK-PERIOD-LOCKED`) is genuinely verified.
 */
class SalesStockTestStore {
  negativeStockPolicy: "BLOQUE" | "ALERTE" | "AUTORISE" = "BLOQUE";
  reservationEnabled = true;
  stockLockDate: string | null = null;

  warehouses = new Map<string, StockWarehouseInfo & { tenant_id: string; est_defaut: boolean }>();
  articles = new Map<string, StoredArticle>();
  levels = new Map<string, LockedStockLevelRow>();
  movements: StockMovementRecord[] = [];
  orders = new Map<string, OrderRecord>();
  deliveryNotes = new Map<string, DeliveryNoteRecord>();
  invoices = new Map<string, InvoiceRecord>();
  creditNotes = new Map<string, CreditNoteRecord>();
  seqCounter = 0;

  customer: InvoiceCustomerSummaryRecord = {
    id: CLIENT_1,
    code_client: "CLI-001",
    raison_sociale: "Client Test SARL",
    type_client: "MORALE",
    matricule_fiscal: "1234567/A/M/000",
    registre_rne: null,
    adresse: "Tunis",
    email_facturation: "fact@client.tn",
    telephone: "+21671000000",
    categorie_client_id: "11111111-1111-4111-8111-111111111199",
    secteur_zone_id: SECTOR_1,
    modalite_paiement_id: PAY_TERM_1,
    statut: "ACTIF",
    encours_autorise_tnd: "500000.000",
    encours_consomme_tnd: "0.000",
    exonere_tva: false,
    fodec_exempt: false,
    stamp_duty_exempt: false,
    vat_suspension_cert_number: null,
    vat_suspension_po_ref: null,
    vat_suspension_valid_from: null,
    vat_suspension_valid_until: null
  };

  paymentTerm: InvoicePaymentTermRecord = {
    id: PAY_TERM_1,
    code: "CPT",
    libelle_fr: "Comptant",
    libelle_ar: "نقداً",
    nb_jours: 0,
    fin_de_mois: false,
    nb_echeances: 1,
    tranches_json: [{ pct: 100, jours: 0 }]
  };

  vatRate: QuoteVatRateRecord = {
    id: VAT_19,
    code: "TVA19",
    taux: "19.00"
  };

  tenantSnapshot: InvoiceTenantSnapshot = {
    company_name: "Alpha SARL",
    tax_id: "1234567/A/M/000",
    rne_number: null,
    bank_rib: null,
    address: "Tunis",
    phone: null,
    email: null
  };

  constructor() {
    this.warehouses.set(WAREHOUSE_MAIN, {
      id: WAREHOUSE_MAIN,
      tenant_id: TENANT_A,
      code: "DEP-PRINCIPAL",
      libelle_fr: "Dépôt Principal",
      libelle_ar: "المستودع الرئيسي",
      statut: "ACTIF",
      est_defaut: true
    });

    this.addArticle(ART_STOCK, "ART-STK-01", "Article Stocké", "QUANTITE", "HERITE_TENANT", "150.000");
    this.addArticle(ART_SERVICE, "ART-SRV-01", "Prestation Service", "NON_STOCKE", "HERITE_TENANT", "200.000");
    this.addArticle(ART_ALLOW_NEG, "ART-ALLOW-01", "Article Autorise Negatif", "QUANTITE", "AUTORISE", "120.000");
    this.addArticle(ART_ALERT_NEG, "ART-ALERT-01", "Article Alerte Negatif", "QUANTITE", "ALERTE", "120.000");
  }

  addArticle(
    id: string,
    code: string,
    designation_fr: string,
    mode_gestion_stock: StockManagementMode,
    politique_stock_negatif: NegativeStockPolicy,
    default_price_ht: string
  ) {
    this.articles.set(id, {
      id,
      tenant_id: TENANT_A,
      code,
      designation_fr,
      designation_ar: null,
      mode_gestion_stock,
      politique_stock_negatif,
      seuil_alerte_stock: null,
      stock_securite: null,
      statut: "ACTIF",
      unite_code: "U",
      soumis_fodec: false,
      default_price_ht
    });
  }

  seedStock(articleId: string, qtePhysique: string, cumpTnd: string, depotId = WAREHOUSE_MAIN) {
    const key = `${TENANT_A}:${depotId}:${articleId}`;
    this.levels.set(key, {
      id: crypto.randomUUID(),
      tenant_id: TENANT_A,
      depot_id: depotId,
      article_id: articleId,
      qte_physique: qtePhysique,
      qte_reservee: "0.000",
      qte_disponible: qtePhysique,
      cump_tnd: cumpTnd,
      derniere_entree_at: new Date(),
      derniere_sortie_at: null,
      updated_at: new Date()
    });
  }

  getLevel(articleId: string, depotId = WAREHOUSE_MAIN): LockedStockLevelRow | undefined {
    return this.levels.get(`${TENANT_A}:${depotId}:${articleId}`);
  }

  async runAtomic<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    const snapLevels = structuredClone(this.levels);
    const snapMovements = structuredClone(this.movements);
    const snapOrders = structuredClone(this.orders);
    const snapBls = structuredClone(this.deliveryNotes);
    const snapInvoices = structuredClone(this.invoices);
    const snapCreditNotes = structuredClone(this.creditNotes);
    const snapSeq = this.seqCounter;

    try {
      return await fn({} as Prisma.TransactionClient);
    } catch (err) {
      this.levels = snapLevels;
      this.movements = snapMovements;
      this.orders = snapOrders;
      this.deliveryNotes = snapBls;
      this.invoices = snapInvoices;
      this.creditNotes = snapCreditNotes;
      this.seqCounter = snapSeq;
      throw err;
    }
  }
}

function buildTestHarness(store: SalesStockTestStore) {
  const inventoryRepo: InventoryRepository = {
    runInTransaction: (fn) => store.runAtomic(fn),
    findArticleForStock: async (tenantId, articleId) => {
      const a = store.articles.get(articleId);
      return a && a.tenant_id === tenantId ? a : null;
    },
    findWarehouseForStock: async (tenantId, depotId) => {
      const w = store.warehouses.get(depotId);
      return w && w.tenant_id === tenantId ? w : null;
    },
    findTenantNegativeStockPolicy: async () => store.negativeStockPolicy,
    findTenantStockLockDate: async () => store.stockLockDate,
    findDefaultActiveWarehouseId: async (tenantId) => {
      for (const w of store.warehouses.values()) {
        if (w.tenant_id === tenantId && w.est_defaut && w.statut === "ACTIF") return w.id;
      }
      return null;
    },
    isOrderReservationEnabled: async () => store.reservationEnabled,
    findStockedArticleIds: async (tenantId, articleIds) => {
      const out = new Set<string>();
      for (const id of articleIds) {
        const a = store.articles.get(id);
        if (a && a.tenant_id === tenantId && a.mode_gestion_stock !== "NON_STOCKE") {
          out.add(id);
        }
      }
      return out;
    },
    findSourceExitMovements: async (tenantId, sourceDocType, sourceDocId) =>
      store.movements
        .filter(
          (m) =>
            m.tenant_id === tenantId &&
            m.source_doc_type === sourceDocType &&
            m.source_doc_id === sourceDocId &&
            m.type_mouvement === "LIVRAISON" &&
            m.sens === "SORTIE"
        )
        .map((m) => ({
          id: m.id,
          article_id: m.article_id,
          depot_id: m.depot_id,
          quantite: m.quantite,
          cout_unitaire_tnd: m.cout_unitaire_tnd
        })),
    findArticleCurrentCump: async (tenantId, depotId, articleId) => {
      const lvl = store.levels.get(`${tenantId}:${depotId}:${articleId}`);
      return lvl?.cump_tnd ?? "0.000";
    },
    findStockMovementById: async (tenantId, id) =>
      store.movements.find((m) => m.tenant_id === tenantId && m.id === id) ?? null,
    findReversalByOriginId: async (tenantId, originId) =>
      store.movements.find(
        (m) => m.tenant_id === tenantId && m.mouvement_origine_id === originId
      ) ?? null,
    ensureAndLockStockLevel: async (tenantId, depotId, articleId) => {
      const key = `${tenantId}:${depotId}:${articleId}`;
      let row = store.levels.get(key);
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
        store.levels.set(key, row);
      }
      return { ...row };
    },
    updateStockLevel: async (tenantId, stockLevelId, input: UpdateStockLevelRepoInput) => {
      for (const [k, v] of store.levels.entries()) {
        if (v.tenant_id === tenantId && v.id === stockLevelId) {
          const updated: LockedStockLevelRow = {
            ...v,
            qte_physique: input.qte_physique,
            qte_reservee: input.qte_reservee,
            qte_disponible: input.qte_disponible,
            cump_tnd: input.cump_tnd,
            derniere_entree_at:
              input.derniere_entree_at !== undefined
                ? input.derniere_entree_at
                : v.derniere_entree_at,
            derniere_sortie_at:
              input.derniere_sortie_at !== undefined
                ? input.derniere_sortie_at
                : v.derniere_sortie_at,
            updated_at: new Date()
          };
          store.levels.set(k, updated);
          return { ...updated };
        }
      }
      throw new Error("StockLevel not found");
    },
    createStockMovement: async (tenantId, input: CreateStockMovementRepoInput) => {
      const w = store.warehouses.get(input.depot_id)!;
      const a = store.articles.get(input.article_id)!;
      const rec: StockMovementRecord = {
        id: crypto.randomUUID(),
        tenant_id: tenantId,
        depot_id: input.depot_id,
        depot: { id: w.id, code: w.code, libelle_fr: w.libelle_fr, libelle_ar: w.libelle_ar },
        article_id: input.article_id,
        article: {
          id: a.id,
          code: a.code,
          designation_fr: a.designation_fr,
          designation_ar: a.designation_ar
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
      if (rec.mouvement_origine_id) {
        const orig = store.movements.find((m) => m.id === rec.mouvement_origine_id);
        if (orig) orig.reversed_by_movement_id = rec.id;
      }
      store.movements.push(rec);
      return rec;
    },
    findStockLevels: async (_tenantId: string, _filter: ListStockLevelsFilter): Promise<StockLevelsQueryResult> => ({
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
    findStockMovements: async (tenantId: string, filter: ListStockMovementsFilter) => {
      const filtered = store.movements.filter((m) => {
        if (m.tenant_id !== tenantId) return false;
        if (filter.article_id && m.article_id !== filter.article_id) return false;
        if (filter.depot_id && m.depot_id !== filter.depot_id) return false;
        if (filter.type_mouvement && m.type_mouvement !== filter.type_mouvement) return false;
        return true;
      });
      return { items: filtered, total: filtered.length };
    },
    listClosings: async (): Promise<StockClosingSummaryRecord[]> => [],
    findClosingLines: async (
      _t: string,
      _e: number,
      _f: ListStockClosingLinesFilter
    ): Promise<{ items: StockClosingLineRecord[]; total: number; summary: StockClosingSummaryRecord | null }> => ({
      items: [],
      total: 0,
      summary: null
    }),
    countClosingsForYear: async () => 0,
    findLatestClosedFiscalYear: async () => null,
    countOpenDocumentsUpToDate: async () => ({ openTransfers: 0, openInventories: 0 }),
    computeClosingSnapshotUpToDate: async (): Promise<ClosingSnapshotRowInput[]> => [],
    insertClosingSnapshot: async () => undefined,
    upsertTenantStockLockDate: async () => undefined
  };

  const salesPricingRepo: SalesPricingRepository = {
    findCustomerForPricing: async (): Promise<PricingCustomerRecord | null> => ({
      id: store.customer.id,
      tenant_id: TENANT_A,
      code_client: store.customer.code_client,
      raison_sociale: store.customer.raison_sociale,
      categorie_client_id: store.customer.categorie_client_id,
      secteur_zone_id: store.customer.secteur_zone_id,
      statut: "ACTIF",
      exonere_tva: false,
      fodec_exempt: false,
      stamp_duty_exempt: false,
      vat_suspension_cert_number: null,
      vat_suspension_po_ref: null,
      vat_suspension_valid_from: null,
      vat_suspension_valid_until: null,
      categorie_client: { id: store.customer.categorie_client_id, remise_max_pct: "10.00" },
      secteur_zone: { id: SECTOR_1, path: `/${SECTOR_1}` }
    }),
    findArticleForPricing: async (tenantId, articleId): Promise<PricingArticleRecord | null> => {
      const a = store.articles.get(articleId);
      if (!a || a.tenant_id !== tenantId) return null;
      return {
        id: a.id,
        tenant_id: a.tenant_id,
        code: a.code,
        designation_fr: a.designation_fr,
        designation_ar: a.designation_ar,
        type_entite_indexation_id: null,
        soumis_fodec: a.soumis_fodec,
        prix_verrouille_facture: false,
        elements_lies_ids: [],
        statut: "ACTIF",
        unite: { code: a.unite_code },
        famille: {
          tva_defaut: { id: VAT_19, code: "TVA19", taux: "19.00" }
        },
        sous_famille: { remise_max_pct: null }
      };
    },
    findSectorAncestorsByType: async () => null,
    findLinkedArticles: async () => [],
    findActivePriceListsForArticle: async () => [],
    findActivePricingsForArticle: async (_tenantId, articleId) => {
      const a = store.articles.get(articleId);
      if (!a) return [];
      return [
        {
          id: crypto.randomUUID(),
          secteur_zone_id: null,
          categorie_client_id: null,
          statut: "ACTIF",
          periods: [
            {
              id: crypto.randomUUID(),
              prix_unitaire_ht: a.default_price_ht,
              date_debut: new Date("2020-01-01T00:00:00.000Z"),
              date_fin: null,
              tva: { id: VAT_19, code: "TVA19", taux: "19.00" }
            }
          ]
        }
      ];
    }
  };

  const ordersRepo: OrdersRepository = {
    list: async (_t: string, _f: OrderListFilters) => ({
      rows: Array.from(store.orders.values()),
      total: store.orders.size,
      kpis: {
        total_count: store.orders.size,
        en_cours_count: 0,
        bloquees_encours_count: 0,
        livrees_part_count: 0,
        en_annulation_count: 0,
        soldees_annulees_count: 0,
        montant_en_cours_tnd: "0.000",
        montant_mois_tnd: "0.000"
      }
    }),
    findById: async (tenantId, id) => {
      const o = store.orders.get(id);
      return o && o.tenant_id === tenantId ? structuredClone(o) : null;
    },
    findQuoteForConversion: async () => null,
    findCustomer: async (tenantId, clientId) =>
      tenantId === TENANT_A && clientId === CLIENT_1
        ? {
            ...store.customer,
            type_client: "MORALE" as const,
            statut: "ACTIF" as const,
            niveau_risque: "SOLVABLE" as const,
            categorie_client: { id: store.customer.categorie_client_id, remise_max_pct: "10.00" },
            secteur_zone: { id: SECTOR_1, path: `/${SECTOR_1}` }
          }
        : null,
    paymentTermExists: async (_t, id) => id === PAY_TERM_1,
    penaltyFormulaExists: async () => false,
    findVatRateById: async (_t, id) => (id === VAT_19 ? store.vatRate : null),
    findCloseCancelReason: async (_t, id): Promise<OrderCloseReasonRecord | null> =>
      id === MOTIF_CLOSE
        ? { id: MOTIF_CLOSE, code: "SOLDE", libelle_fr: "Solde manuel", libelle_ar: null }
        : null,
    getTenantFiscalParams: async () => ({ fodec_rate_bps: 100, stamp_duty_millimes: 1000 }),
    findDuplicateOpenOrderLines: async () => [],
    createWithCreditControl: async (data: CreateOrderWriteData) =>
      store.runAtomic(async (tx) => {
        store.seqCounter += 1;
        const orderId = crypto.randomUUID();
        const order: OrderRecord = {
          id: orderId,
          tenant_id: data.tenant_id,
          numero_commande: `CMD-2026-${String(store.seqCounter).padStart(5, "0")}`,
          reference_bc_client: data.reference_bc_client,
          devis_id: data.devis_id,
          client_id: data.client_id,
          depot_id: data.depot_id ?? null,
          secteur_zone_id: data.secteur_zone_id,
          date_commande: data.date_commande,
          date_livraison_prevue: data.date_livraison_prevue,
          modalite_paiement_id: data.modalite_paiement_id,
          responsable_suivi_id: data.responsable_suivi_id,
          formule_penalite_id: data.formule_penalite_id,
          statut: "EN_COURS",
          statut_avant_annulation: null,
          est_bloquee_encours: false,
          depassement_encours_tnd: null,
          debloquee_par_user_id: null,
          debloquee_at: null,
          motif_deblocage: null,
          motif_solde_annul_id: null,
          demandeur_annulation_id: null,
          valideur_annulation_id: null,
          commentaire_cycle: null,
          commandes_doublons_ids: [],
          notes: data.notes,
          total_brut_ht: data.total_brut_ht,
          total_remise: data.total_remise,
          total_net_ht: data.total_net_ht,
          total_fodec: data.total_fodec,
          total_base_tva: data.total_base_tva,
          total_tva: data.total_tva,
          total_tva_suspendue: data.total_tva_suspendue,
          total_ttc: data.total_ttc,
          vat_breakdown_json: data.vat_breakdown_json,
          client_snapshot_json: data.client_snapshot_json,
          created_at: new Date(),
          created_by: data.created_by,
          updated_at: new Date(),
          updated_by: data.updated_by,
          version_lock: 1,
          lignes: data.lignes.map((l) => ({
            id: crypto.randomUUID(),
            tenant_id: data.tenant_id,
            commande_id: orderId,
            devis_ligne_id: l.devis_ligne_id ?? null,
            ordre: l.ordre,
            article_id: l.article_id,
            code_article_snapshot: l.code_article_snapshot,
            designation_snapshot_fr: l.designation_snapshot_fr,
            designation_snapshot_ar: l.designation_snapshot_ar,
            designation_complementaire: l.designation_complementaire,
            unite_code_snapshot: l.unite_code_snapshot,
            qte_commandee: l.qte_commandee,
            qte_livree: "0.000",
            qte_facturee: "0.000",
            qte_soldee: "0.000",
            prix_unitaire_ht: l.prix_unitaire_ht,
            tarif_source: l.tarif_source,
            tarif_source_id: l.tarif_source_id,
            discount_type: l.discount_type,
            taux_remise_pct: l.taux_remise_pct,
            remise_fixe_tnd: l.remise_fixe_tnd,
            remise_depasse_plafond: l.remise_depasse_plafond,
            soumis_fodec: l.soumis_fodec,
            tva_id: l.tva_id,
            tva_code_snapshot: l.tva_code_snapshot,
            taux_tva_theorique: l.taux_tva_theorique,
            taux_tva_effectif: l.taux_tva_effectif,
            brut_ht: l.brut_ht,
            montant_remise: l.montant_remise,
            net_ht: l.net_ht,
            montant_fodec: l.montant_fodec,
            base_tva: l.base_tva,
            montant_tva: l.montant_tva,
            montant_ttc: l.montant_ttc
          })),
          documentsLies: createEmptyLinkedDocuments()
        };
        store.orders.set(orderId, order);
        if (data.onInTx) await data.onInTx(tx, order);
        return { order: structuredClone(order), encoursAutoriseTnd: "500000.000", encoursConsommeTnd: "0.000" };
      }),
    updateWithCreditControl: async (_t, id, data: UpdateOrderWriteData) =>
      store.runAtomic(async (tx) => {
        const cur = store.orders.get(id)!;
        const updated: OrderRecord = { ...cur, depot_id: data.depot_id ?? cur.depot_id ?? null };
        store.orders.set(id, updated);
        if (data.onInTx) await data.onInTx(tx, updated);
        return { order: structuredClone(updated), encoursAutoriseTnd: "500000.000", encoursConsommeTnd: "0.000" };
      }),
    unblockCredit: async (params) =>
      store.runAtomic(async (tx) => {
        const cur = store.orders.get(params.orderId)!;
        cur.statut = "EN_COURS";
        cur.est_bloquee_encours = false;
        if (params.onInTx) await params.onInTx(tx, cur);
        return structuredClone(cur);
      }),
    closeOrder: async (params) =>
      store.runAtomic(async (tx) => {
        const cur = store.orders.get(params.orderId)!;
        for (const l of cur.lignes) {
          const qCmd = parseScaled3(l.qte_commandee);
          const qFac = parseScaled3(l.qte_facturee);
          l.qte_soldee = formatScaled3(qCmd > qFac ? qCmd - qFac : 0n);
        }
        cur.statut = "SOLDEE";
        if (params.onInTx) await params.onInTx(tx, cur);
        return structuredClone(cur);
      }),
    requestCancelOrder: async (params) => {
      const cur = store.orders.get(params.orderId)!;
      cur.statut_avant_annulation = params.previousStatus;
      cur.statut = "EN_ANNULATION";
      cur.demandeur_annulation_id = params.requestedBy;
      cur.motif_solde_annul_id = params.motifId;
      return structuredClone(cur);
    },
    validateCancelOrder: async (params) =>
      store.runAtomic(async (tx) => {
        const cur = store.orders.get(params.orderId)!;
        cur.statut = params.decision === "VALIDER" ? "ANNULEE" : params.restoreStatus;
        cur.valideur_annulation_id = params.validatedBy;
        if (params.onInTx) await params.onInTx(tx, cur);
        return structuredClone(cur);
      })
  };

  const blRepo: DeliveryNotesRepository = {
    findCustomerById: async (t, cid) => (t === TENANT_A && cid === CLIENT_1 ? store.customer : null),
    findVatRateById: async (_t, id) => (id === VAT_19 ? store.vatRate : null),
    findOrderForDelivery: async (t, orderId): Promise<OrderForDeliveryRecord | null> => {
      const o = store.orders.get(orderId);
      if (!o || o.tenant_id !== t) return null;
      return {
        id: o.id,
        tenant_id: o.tenant_id,
        numero_commande: o.numero_commande,
        client_id: o.client_id,
        depot_id: o.depot_id ?? null,
        secteur_zone_id: o.secteur_zone_id,
        statut: o.statut,
        lignes: o.lignes.map((l) => ({ ...l }))
      };
    },
    getFiscalParams: async () => ({
      fodecRateBps: 100,
      stampDutyMillimes: 1000,
      defaultValuedPrint: false,
      deliveryNoteNumberFormat: "BL-{AAAA}-{NNNNN}"
    }),
    getTenantSnapshot: async () => store.tenantSnapshot,
    list: async () => ({
      items: Array.from(store.deliveryNotes.values()),
      total: store.deliveryNotes.size,
      kpis: {
        nb_brouillons: 0,
        nb_valides_a_facturer: 0,
        nb_factures_partiels: 0,
        nb_factures_mois: 0,
        nb_pv_reception: 0,
        montant_ht_non_facture_tnd: "0.000",
        montant_ttc_non_facture_tnd: "0.000"
      }
    }),
    findById: async (t, id) => {
      const bl = store.deliveryNotes.get(id);
      return bl && bl.tenant_id === t ? structuredClone(bl) : null;
    },
    create: async (data: CreateDeliveryNoteData) => {
      const id = crypto.randomUUID();
      const rec: DeliveryNoteRecord = {
        id,
        tenant_id: data.tenant_id,
        numero_bl: data.numero_bl,
        has_legal_number: false,
        exercice_comptable: data.exercice_comptable,
        type_document: data.type_document,
        commande_id: data.commande_id,
        client_id: data.client_id,
        depot_id: data.depot_id ?? null,
        stock_mouvement_genere: false,
        secteur_zone_id: data.secteur_zone_id,
        date_livraison: data.date_livraison,
        adresse_livraison: data.adresse_livraison,
        transporteur: data.transporteur,
        immatriculation_vehicule: data.immatriculation_vehicule,
        nom_chauffeur: data.nom_chauffeur,
        observations: data.observations,
        imprimer_valorise: data.imprimer_valorise,
        statut: "BROUILLON",
        validated_by: null,
        validated_at: null,
        motif_annulation: null,
        cancelled_by: null,
        cancelled_at: null,
        montant_brut_ht: data.montant_brut_ht,
        total_remise: data.total_remise,
        montant_ht: data.montant_ht,
        montant_fodec: data.montant_fodec,
        total_base_tva: data.total_base_tva,
        montant_tva: data.montant_tva,
        total_tva_suspendue: data.total_tva_suspendue,
        montant_ttc: data.montant_ttc,
        ventilation_tva_json: data.ventilation_tva_json,
        client_snapshot_json: data.client_snapshot_json,
        tenant_snapshot_json: data.tenant_snapshot_json,
        created_at: new Date(),
        created_by: data.created_by,
        updated_at: new Date(),
        updated_by: data.created_by,
        version_lock: 1,
        lignes: data.lignes.map((l) => ({
          id: crypto.randomUUID(),
          tenant_id: data.tenant_id,
          bon_livraison_id: id,
          ...l,
          qte_facturee: "0.000"
        })),
        factures_liees: [],
        documentsLies: createEmptyLinkedDocuments()
      };
      store.deliveryNotes.set(id, rec);
      return structuredClone(rec);
    },
    update: async (_t, id, _d: UpdateDeliveryNoteData) => structuredClone(store.deliveryNotes.get(id)!),
    validateAtomic: async (params: ValidateDeliveryNoteAtomicParams) =>
      store.runAtomic(async (tx) => {
        const cur = store.deliveryNotes.get(params.deliveryNoteId)!;
        store.seqCounter += 1;
        const numeroBl = `BL-2026-${String(store.seqCounter).padStart(5, "0")}`;

        const orderLinePreState = new Map<string, DeliveryNoteOrderLinePreState>();
        for (const blLine of cur.lignes) {
          if (!blLine.commande_ligne_id) continue;
          for (const ord of store.orders.values()) {
            const ol = ord.lignes.find((l) => l.id === blLine.commande_ligne_id);
            if (!ol) continue;
            orderLinePreState.set(ol.id, {
              commande_ligne_id: ol.id,
              order_depot_id: ord.depot_id ?? null,
              qte_commandee: ol.qte_commandee,
              qte_livree_before: ol.qte_livree,
              qte_facturee_before: ol.qte_facturee,
              qte_soldee_before: ol.qte_soldee
            });
            ol.qte_livree = formatScaled3(parseScaled3(ol.qte_livree) + parseScaled3(blLine.qte_livree));
            const allDelivered = ord.lignes.every(
              (x) => parseScaled3(x.qte_livree) + parseScaled3(x.qte_soldee) >= parseScaled3(x.qte_commandee)
            );
            ord.statut = allDelivered ? "LIVREE" : "LIVREE_PARTIELLEMENT";
          }
        }

        let stockMouvementGenere = Boolean(cur.stock_mouvement_genere);
        if (params.onInTx) {
          const hookRes = await params.onInTx(tx, {
            numeroBl,
            depotId: cur.depot_id ?? null,
            stockMouvementGenereBefore: stockMouvementGenere,
            orderLinePreState
          });
          if (hookRes.stockMouvementGenere) stockMouvementGenere = true;
        }

        cur.numero_bl = numeroBl;
        cur.has_legal_number = true;
        cur.statut = "VALIDE";
        cur.stock_mouvement_genere = stockMouvementGenere;
        cur.validated_by = params.userId;
        cur.validated_at = params.validatedAt;
        return structuredClone(cur);
      }),
    cancelAtomic: async (params: CancelDeliveryNoteAtomicParams) =>
      store.runAtomic(async (tx) => {
        const cur = store.deliveryNotes.get(params.deliveryNoteId)!;
        const reopenedOrderReservations: Array<{
          order_depot_id: string | null;
          article_id: string;
          quantite: string;
        }> = [];
        for (const blLine of cur.lignes) {
          if (!blLine.commande_ligne_id) continue;
          for (const ord of store.orders.values()) {
            const ol = ord.lignes.find((l) => l.id === blLine.commande_ligne_id);
            if (!ol) continue;
            const prev = parseScaled3(ol.qte_livree);
            const sub = parseScaled3(blLine.qte_livree);
            ol.qte_livree = formatScaled3(prev > sub ? prev - sub : 0n);
            ord.statut = "EN_COURS";
            reopenedOrderReservations.push({
              order_depot_id: ord.depot_id ?? null,
              article_id: blLine.article_id,
              quantite: blLine.qte_livree
            });
          }
        }
        if (params.onInTx) {
          await params.onInTx(tx, {
            stockMouvementGenere: Boolean(cur.stock_mouvement_genere),
            reopenedOrderReservations
          });
        }
        cur.statut = "ANNULE";
        cur.motif_annulation = params.motifAnnulation;
        cur.cancelled_by = params.userId;
        cur.cancelled_at = params.cancelledAt;
        return structuredClone(cur);
      })
  };

  const invoicesRepo: InvoicesRepository = {
    list: async (_p: ListInvoicesParams) => ({
      items: Array.from(store.invoices.values()),
      total: store.invoices.size,
      kpis: {
        en_cours_count: 0,
        en_validation_count: 0,
        ca_valide_mois_ttc: "0.000",
        reliquat_impaye_echu_tnd: "0.000",
        annulees_par_avoir_count: 0
      }
    }),
    findById: async (t, id) => {
      const inv = store.invoices.get(id);
      return inv && inv.tenant_id === t ? structuredClone(inv) : null;
    },
    findCustomerById: async (t, cid) => (t === TENANT_A && cid === CLIENT_1 ? store.customer : null),
    findPaymentTermById: async (_t, id) => (id === PAY_TERM_1 ? store.paymentTerm : null),
    findDefaultPaymentTerm: async () => store.paymentTerm,
    findPenaltyFormulaById: async () => null,
    findOrderForInvoicing: async (t, orderId): Promise<OrderForInvoicingRecord | null> => {
      const o = store.orders.get(orderId);
      if (!o || o.tenant_id !== t) return null;
      return {
        id: o.id,
        tenant_id: o.tenant_id,
        numero_commande: o.numero_commande,
        client_id: o.client_id,
        depot_id: o.depot_id ?? null,
        secteur_zone_id: o.secteur_zone_id,
        modalite_paiement_id: o.modalite_paiement_id,
        formule_penalite_id: o.formule_penalite_id,
        statut: o.statut,
        lignes: o.lignes.map((l) => ({ ...l }))
      };
    },
    findArticlesMeta: async (_t, ids) => {
      const map = new Map<string, InvoiceArticleMeta>();
      for (const id of ids) {
        map.set(id, { id, prix_verrouille_facture: false, elements_lies_ids: [] });
      }
      return map;
    },
    findVatRateById: async (_t, id) => (id === VAT_19 ? store.vatRate : null),
    getTenantFiscalParams: async () => ({
      fodecRateBps: 100,
      stampDutyMillimes: 1000,
      invoiceNumberFormat: "FAC-{YYYY}-{SEQ5}"
    }),
    getTenantCompanySnapshot: async () => store.tenantSnapshot,
    create: async (data: CreateInvoiceData) => {
      const id = crypto.randomUUID();
      const rec: InvoiceRecord = {
        id,
        tenant_id: data.tenant_id,
        reference_facture: data.reference_facture,
        has_legal_number: false,
        exercice_comptable: data.exercice_comptable,
        devis_id: data.devis_id ?? null,
        commande_id: data.commande_id,
        valant_bl: data.valant_bl ?? false,
        client_id: data.client_id,
        depot_id: data.depot_id ?? null,
        stock_mouvement_genere: false,
        secteur_zone_id: data.secteur_zone_id,
        modalite_paiement_id: data.modalite_paiement_id,
        formule_penalite_id: data.formule_penalite_id,
        date_facture: data.date_facture,
        date_echeance: data.date_echeance,
        nb_jours_retard_penalite: data.nb_jours_retard_penalite,
        penalite_calculee_tnd: data.penalite_calculee_tnd,
        penalite_appliquee_tnd: data.penalite_appliquee_tnd,
        penalite_surchargee: data.penalite_surchargee,
        penalite_motif_surcharge: data.penalite_motif_surcharge,
        montant_brut_ht: data.montant_brut_ht,
        total_remise: data.total_remise,
        montant_ht: data.montant_ht,
        montant_fodec: data.montant_fodec,
        total_base_tva: data.total_base_tva,
        montant_tva: data.montant_tva,
        total_tva_suspendue: data.total_tva_suspendue,
        timbre_fiscal_applique: data.timbre_fiscal_applique,
        timbre_fiscal: data.timbre_fiscal,
        montant_ttc: data.montant_ttc,
        net_a_payer_ttc: data.net_a_payer_ttc,
        montant_avoirs_tnd: "0.000",
        montant_regle_tnd: "0.000",
        reliquat_tnd: "0.000",
        vat_suspension_applied: data.vat_suspension_applied,
        vat_suspension_cert_snapshot: data.vat_suspension_cert_snapshot,
        vat_suspension_po_snapshot: data.vat_suspension_po_snapshot,
        montant_lettres_fr: data.montant_lettres_fr,
        montant_lettres_ar: data.montant_lettres_ar,
        ventilation_tva_json: data.ventilation_tva_json,
        client_snapshot_json: data.client_snapshot_json,
        tenant_snapshot_json: data.tenant_snapshot_json,
        notes: data.notes,
        statut_facture: "EN_COURS",
        statut_reglement: "NON_REGLEE",
        validated_by: null,
        validated_at: null,
        motif_annulation_validation: null,
        created_at: new Date(),
        created_by: data.user_id,
        updated_at: new Date(),
        updated_by: data.user_id,
        version_lock: 1,
        lignes: data.lignes.map((l) => ({
          id: crypto.randomUUID(),
          tenant_id: data.tenant_id,
          facture_id: id,
          ...l
        })),
        echeancier: [],
        delivery_notes: (data.deliveryNoteIds ?? []).map((blId) => {
          const bl = store.deliveryNotes.get(blId)!;
          return {
            bon_livraison_id: bl.id,
            numero_bl: bl.numero_bl,
            type_document: bl.type_document,
            date_livraison: bl.date_livraison,
            commande_id: bl.commande_id
          };
        }),
        documentsLies: createEmptyLinkedDocuments()
      };
      store.invoices.set(id, rec);
      return structuredClone(rec);
    },
    update: async (_t, id, _d: UpdateInvoiceData) => structuredClone(store.invoices.get(id)!),
    updateStatus: async (_t, id, statut: InvoiceStatus) => {
      const inv = store.invoices.get(id)!;
      inv.statut_facture = statut;
      return structuredClone(inv);
    },
    validateAtomic: async (params: ValidateInvoiceAtomicParams) =>
      store.runAtomic(async (tx) => {
        const cur = store.invoices.get(params.invoiceId)!;
        store.seqCounter += 1;
        const ref = formatInvoiceNumber(params.numberFormat, params.exerciceComptable, store.seqCounter);

        const orderLinePreState = new Map<string, InvoiceOrderLinePreState>();
        for (const item of params.orderLineQuantities) {
          for (const ord of store.orders.values()) {
            const ol = ord.lignes.find((l) => l.id === item.commande_ligne_id);
            if (!ol) continue;
            orderLinePreState.set(ol.id, {
              commande_ligne_id: ol.id,
              order_depot_id: ord.depot_id ?? null,
              qte_commandee: ol.qte_commandee,
              qte_livree_before: ol.qte_livree,
              qte_facturee_before: ol.qte_facturee,
              qte_soldee_before: ol.qte_soldee
            });
            ol.qte_facturee = millimesBigIntToTndString(
              tndStringToMillimesBigInt(ol.qte_facturee) + item.quantite_milli
            );
          }
        }

        for (const item of params.deliveryNoteLineQuantities ?? []) {
          for (const bl of store.deliveryNotes.values()) {
            const bll = bl.lignes.find((l) => l.id === item.bl_ligne_id);
            if (!bll) continue;
            bll.qte_facturee = millimesBigIntToTndString(
              tndStringToMillimesBigInt(bll.qte_facturee) + item.quantite_milli
            );
            bl.statut = "FACTURE";
          }
        }

        let stockMouvementGenere = Boolean(cur.stock_mouvement_genere);
        if (params.onInTx) {
          const hookRes = await params.onInTx(tx, {
            referenceFacture: ref,
            depotId: cur.depot_id ?? null,
            stockMouvementGenereBefore: stockMouvementGenere,
            orderLinePreState
          });
          if (hookRes.stockMouvementGenere) stockMouvementGenere = true;
        }

        cur.reference_facture = ref;
        cur.has_legal_number = true;
        cur.statut_facture = "VALIDEE";
        cur.reliquat_tnd = params.net_a_payer_ttc;
        cur.net_a_payer_ttc = params.net_a_payer_ttc;
        cur.stock_mouvement_genere = stockMouvementGenere;
        cur.validated_by = params.userId;
        cur.validated_at = params.validatedAt;
        return structuredClone(cur);
      }),
    cancelValidationAtomic: async (params: CancelValidationAtomicParams) =>
      store.runAtomic(async (tx) => {
        const cur = store.invoices.get(params.invoiceId)!;
        if (params.onInTx) {
          await params.onInTx(tx, {
            stockMouvementGenere: Boolean(cur.stock_mouvement_genere),
            reopenedOrderReservations: []
          });
        }
        cur.statut_facture = "EN_COURS";
        cur.stock_mouvement_genere = false;
        return structuredClone(cur);
      }),
    findDeliveryNotesForInvoicing: async (t, ids): Promise<DeliveryNoteForInvoicingRecord[]> =>
      ids
        .map((id) => store.deliveryNotes.get(id))
        .filter((bl): bl is DeliveryNoteRecord => Boolean(bl && bl.tenant_id === t))
        .map((bl) => ({
          id: bl.id,
          tenant_id: bl.tenant_id,
          numero_bl: bl.numero_bl,
          type_document: bl.type_document,
          commande_id: bl.commande_id,
          client_id: bl.client_id,
          secteur_zone_id: bl.secteur_zone_id,
          date_livraison: bl.date_livraison,
          statut: bl.statut,
          lignes: bl.lignes.map((l) => ({
            id: l.id,
            bon_livraison_id: l.bon_livraison_id,
            commande_ligne_id: l.commande_ligne_id,
            ordre: l.ordre,
            article_id: l.article_id,
            code_article_snapshot: l.code_article_snapshot,
            designation_snapshot_fr: l.designation_snapshot_fr,
            designation_snapshot_ar: l.designation_snapshot_ar,
            designation_complementaire: l.designation_complementaire,
            unite_code_snapshot: l.unite_code_snapshot,
            qte_livree: l.qte_livree,
            qte_facturee: l.qte_facturee,
            prix_unitaire_ht: l.prix_unitaire_ht,
            tarif_source: l.tarif_source,
            tarif_source_id: l.tarif_source_id,
            discount_type: l.discount_type,
            taux_remise_pct: l.taux_remise_pct,
            remise_fixe_tnd: l.remise_fixe_tnd,
            soumis_fodec: l.soumis_fodec,
            tva_id: l.tva_id,
            montant_ttc: l.montant_ttc
          }))
        }))
  };

  const creditNotesRepo: CreditNotesRepository = {
    list: async (_f: CreditNoteListFilter) => ({
      items: Array.from(store.creditNotes.values()),
      total: store.creditNotes.size
    }),
    getKpis: async (): Promise<CreditNoteKpisRecord> => ({
      en_cours_count: 0,
      en_validation_count: 0,
      total_valides_mois_tnd: "0.000",
      full_count: 0,
      partial_count: 0
    }),
    findById: async (t, id) => {
      const cn = store.creditNotes.get(id);
      return cn && cn.tenant_id === t ? structuredClone(cn) : null;
    },
    findCustomerById: async (t, cid) => (t === TENANT_A && cid === CLIENT_1 ? store.customer : null),
    findReasonById: async (_t, id): Promise<CreditNoteReasonRecord | null> =>
      id === MOTIF_AVOIR
        ? {
            id: MOTIF_AVOIR,
            code: "RET",
            categorie_usage: "MOTIF_RECLAMATION",
            libelle_fr: "Retour marchandise",
            libelle_ar: null,
            statut: "ACTIF"
          }
        : null,
    findFiscalParams: async () => ({
      fodecRateBps: 100,
      stampDutyMillimes: 1000,
      creditNoteNumberFormat: "AVO-{AAAA}-{NNNNN}"
    }),
    findTenantSnapshot: async () => store.tenantSnapshot,
    findVatRatesByIds: async () => new Map([[VAT_19, store.vatRate]]),
    findArticlesByIds: async (_t, ids) => {
      const map = new Map<string, CreditNoteArticleRecord>();
      for (const id of ids) {
        const a = store.articles.get(id);
        if (a) {
          map.set(id, {
            id: a.id,
            code: a.code,
            designation_fr: a.designation_fr,
            designation_ar: a.designation_ar,
            unite_code: a.unite_code,
            soumis_fodec: a.soumis_fodec
          });
        }
      }
      return map;
    },
    findInvoicesByIds: async (_t, ids) => {
      const map = new Map<string, InvoiceForCreditNoteRecord>();
      for (const id of ids) {
        const inv = store.invoices.get(id);
        if (!inv) continue;
        map.set(id, {
          id: inv.id,
          tenant_id: inv.tenant_id,
          reference_facture: inv.reference_facture,
          client_id: inv.client_id,
          date_facture: inv.date_facture,
          statut_facture: inv.statut_facture,
          statut_reglement: inv.statut_reglement,
          timbre_fiscal_applique: inv.timbre_fiscal_applique,
          timbre_fiscal: inv.timbre_fiscal,
          montant_ttc: inv.montant_ttc,
          net_a_payer_ttc: inv.net_a_payer_ttc,
          montant_avoirs_tnd: inv.montant_avoirs_tnd,
          montant_regle_tnd: inv.montant_regle_tnd,
          reliquat_tnd: inv.reliquat_tnd,
          lignes: inv.lignes.map((l) => ({
            id: l.id,
            facture_id: l.facture_id,
            devis_ligne_id: l.devis_ligne_id ?? null,
            bl_ligne_id: l.bl_ligne_id ?? null,
            commande_ligne_id: l.commande_ligne_id,
            ordre: l.ordre,
            article_id: l.article_id,
            code_article_snapshot: l.code_article_snapshot,
            designation_snapshot_fr: l.designation_snapshot_fr,
            designation_snapshot_ar: l.designation_snapshot_ar,
            designation_complementaire: l.designation_complementaire,
            unite_code_snapshot: l.unite_code_snapshot,
            quantite: l.quantite,
            prix_unitaire_ht: l.prix_unitaire_ht,
            discount_type: l.discount_type,
            taux_remise_pct: l.taux_remise_pct,
            remise_fixe_tnd: l.remise_fixe_tnd,
            soumis_fodec: l.soumis_fodec,
            tva_id: l.tva_id,
            tva_code_snapshot: l.tva_code_snapshot,
            taux_tva_theorique: l.taux_tva_theorique,
            taux_tva_effectif: l.taux_tva_effectif,
            montant_ttc: l.montant_ttc
          }))
        });
      }
      return map;
    },
    sumAllocatedByInvoiceIds: async () => new Map(),
    create: async (data: CreateCreditNoteData) => {
      const id = crypto.randomUUID();
      const rec: CreditNoteRecord = {
        id,
        tenant_id: data.tenant_id,
        reference_avoir: data.reference_avoir,
        has_legal_number: data.has_legal_number,
        exercice_comptable: data.exercice_comptable,
        client_id: data.client_id,
        type_avoir: data.type_avoir,
        nature_avoir: data.nature_avoir,
        date_avoir: data.date_avoir,
        motif_id: data.motif_id,
        commentaire_motif: data.commentaire_motif,
        rembourser_timbre: data.rembourser_timbre,
        reintegrer_stock: data.reintegrer_stock ?? false,
        depot_id: data.depot_id ?? null,
        stock_mouvement_genere: false,
        reouvrir_source_pour_refacturation: data.reouvrir_source_pour_refacturation,
        sources_reouvertes: false,
        sources_reouvertes_at: null,
        sources_reouvertes_par: null,
        motif_reouverture_sources: null,
        accounting_sign: data.accounting_sign,
        montant_brut_ht: data.montant_brut_ht,
        total_remise: data.total_remise,
        montant_ht: data.montant_ht,
        montant_fodec: data.montant_fodec,
        total_base_tva: data.total_base_tva,
        montant_tva: data.montant_tva,
        total_tva_suspendue: data.total_tva_suspendue,
        timbre_fiscal: data.timbre_fiscal,
        montant_ttc: data.montant_ttc,
        vat_suspension_applied: data.vat_suspension_applied,
        vat_suspension_cert_snapshot: data.vat_suspension_cert_snapshot,
        vat_suspension_po_snapshot: data.vat_suspension_po_snapshot,
        montant_lettres_fr: data.montant_lettres_fr,
        montant_lettres_ar: data.montant_lettres_ar,
        ventilation_tva_json: data.ventilation_tva_json,
        client_snapshot_json: data.client_snapshot_json,
        tenant_snapshot_json: data.tenant_snapshot_json,
        notes: data.notes,
        statut: "EN_COURS",
        validated_by: null,
        validated_at: null,
        created_at: new Date(),
        created_by: data.created_by,
        updated_at: new Date(),
        updated_by: data.created_by,
        version_lock: 1,
        client: {
          id: store.customer.id,
          code_client: store.customer.code_client,
          raison_sociale: store.customer.raison_sociale,
          matricule_fiscal: store.customer.matricule_fiscal,
          encours_autorise_tnd: store.customer.encours_autorise_tnd,
          encours_consomme_tnd: store.customer.encours_consomme_tnd
        },
        motif: { id: MOTIF_AVOIR, code: "RET", libelle_fr: "Retour marchandise", libelle_ar: null },
        lignes: data.lignes.map((l) => ({
          id: crypto.randomUUID(),
          tenant_id: data.tenant_id,
          avoir_id: id,
          ...l
        })),
        factures: data.allocations.map((a) => ({
          id: crypto.randomUUID(),
          tenant_id: data.tenant_id,
          avoir_id: id,
          facture_id: a.facture_id,
          montant_impute_tnd: a.montant_impute_tnd
        })),
        documentsLies: createEmptyLinkedDocuments()
      };
      store.creditNotes.set(id, rec);
      return structuredClone(rec);
    },
    update: async (_d: UpdateCreditNoteData) => null,
    submit: async (_t, id) => {
      const cn = store.creditNotes.get(id)!;
      cn.statut = "EN_VALIDATION";
      return structuredClone(cn);
    },
    validateAtomic: async (
      params: ValidateCreditNoteAtomicParams
    ): Promise<ValidateCreditNoteAtomicResult> =>
      store.runAtomic(async (tx) => {
        const cur = store.creditNotes.get(params.creditNoteId)!;
        store.seqCounter += 1;
        const finalReference = `AVO-2026-${String(store.seqCounter).padStart(5, "0")}`;

        const reopenedDeliveryNoteIds: string[] = [];
        const reopenedOrderIds: string[] = [];
        const invoiceLineSourceMap = new Map<string, { facture_id: string; bl_id: string | null }>();

        for (const f of cur.factures) {
          const inv = store.invoices.get(f.facture_id);
          if (!inv) continue;
          const nextState = params.computeNextInvoiceState({
            netAPayerTtcMillimes: tndStringToMillimesBigInt(inv.net_a_payer_ttc),
            currentMontantAvoirsMillimes: tndStringToMillimesBigInt(inv.montant_avoirs_tnd),
            currentMontantRegleMillimes: tndStringToMillimesBigInt(inv.montant_regle_tnd),
            montantImputeMillimes: tndStringToMillimesBigInt(f.montant_impute_tnd)
          });
          inv.montant_avoirs_tnd = millimesBigIntToTndString(nextState.montantAvoirsMillimes);
          inv.reliquat_tnd = millimesBigIntToTndString(nextState.reliquatMillimes);
          inv.statut_facture = nextState.statutFacture;
          inv.statut_reglement = nextState.statutReglement;

          for (const il of inv.lignes) {
            let blId: string | null = null;
            if (il.bl_ligne_id) {
              for (const bl of store.deliveryNotes.values()) {
                if (bl.lignes.some((bll) => bll.id === il.bl_ligne_id)) {
                  blId = bl.id;
                  break;
                }
              }
            }
            invoiceLineSourceMap.set(il.id, { facture_id: inv.id, bl_id: blId });
          }

          if (cur.reouvrir_source_pour_refacturation) {
            for (const il of inv.lignes) {
              if (il.bl_ligne_id) {
                for (const bl of store.deliveryNotes.values()) {
                  const bll = bl.lignes.find((x) => x.id === il.bl_ligne_id);
                  if (bll) {
                    bll.qte_facturee = "0.000";
                    bl.statut = "VALIDE";
                    if (!reopenedDeliveryNoteIds.includes(bl.id)) reopenedDeliveryNoteIds.push(bl.id);
                  }
                }
              }
              if (il.commande_ligne_id) {
                for (const ord of store.orders.values()) {
                  const ol = ord.lignes.find((x) => x.id === il.commande_ligne_id);
                  if (ol) {
                    ol.qte_facturee = "0.000";
                    if (!reopenedOrderIds.includes(ord.id)) reopenedOrderIds.push(ord.id);
                  }
                }
              }
            }
          }
        }

        let stockMouvementGenere = Boolean(cur.stock_mouvement_genere);
        if (params.onInTx) {
          const hookRes = await params.onInTx(tx, {
            finalReference,
            reintegrerStock: Boolean(cur.reintegrer_stock),
            depotId: cur.depot_id ?? null,
            stockMouvementGenereBefore: stockMouvementGenere,
            invoiceLineSourceMap,
            fallbackInvoiceId: cur.factures[0]?.facture_id ?? null
          });
          if (hookRes.stockMouvementGenere) stockMouvementGenere = true;
        }

        cur.reference_avoir = finalReference;
        cur.has_legal_number = true;
        cur.statut = "VALIDEE" as CreditNoteStatus;
        cur.stock_mouvement_genere = stockMouvementGenere;
        cur.sources_reouvertes = cur.reouvrir_source_pour_refacturation;
        cur.validated_by = params.userId;
        cur.validated_at = new Date();

        return {
          creditNote: structuredClone(cur),
          sourcesReouvertes: cur.sources_reouvertes,
          reopenedDeliveryNoteIds,
          reopenedOrderIds,
          reopenedQuoteIds: []
        };
      }),
    reopenSourcesAtomic: async (
      _p: ReopenSourcesAtomicParams
    ): Promise<ReopenSourcesAtomicResult> => {
      throw new Error("Not used");
    }
  };

  const app = buildApp({
    eventPublisher: new InMemoryCommercialEventPublisher(),
    inventoryRepository: inventoryRepo,
    salesPricingRepository: salesPricingRepo,
    ordersRepository: ordersRepo,
    deliveryNotesRepository: blRepo,
    invoicesRepository: invoicesRepo,
    creditNotesRepository: creditNotesRepo
  });

  return { app };
}

describe("Phase 2 — Lot 1D : Couplage transactionnel Ventes ↔ Stock", () => {
  it("1. Cycle complet BC → BL → Facture : réservation, sortie unique LIVRAISON, zéro double sortie", async () => {
    const store = new SalesStockTestStore();
    store.seedStock(ART_STOCK, "10.000", "100.000");
    const { app } = buildTestHarness(store);

    // 1. Créer BC (4 unités)
    const createOrderRes = await app.inject({
      method: "POST",
      url: "/api/sales/orders",
      headers: headersFor(),
      payload: {
        client_id: CLIENT_1,
        date_commande: "2026-06-01",
        date_livraison_prevue: "2026-06-05",
        modalite_paiement_id: PAY_TERM_1,
        lignes: [{ article_id: ART_STOCK, quantite: "4.000", prix_unitaire_ht: "150.000", tva_id: VAT_19 }]
      }
    });
    expect(createOrderRes.statusCode).toBe(201);
    const order = createOrderRes.json();
    expect(order.depot_id).toBe(WAREHOUSE_MAIN);

    const lvlAfterBc = store.getLevel(ART_STOCK)!;
    expect(lvlAfterBc.qte_physique).toBe("10.000");
    expect(lvlAfterBc.qte_reservee).toBe("4.000");
    expect(lvlAfterBc.qte_disponible).toBe("6.000");

    // 2. Créer & Valider BL depuis le BC
    const createBlRes = await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/from-order/${order.id}`,
      headers: headersFor(),
      payload: { date_livraison: "2026-06-02" }
    });
    expect(createBlRes.statusCode).toBe(201);
    const bl = createBlRes.json();

    const validateBlRes = await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/${bl.id}/validate`,
      headers: headersFor()
    });
    expect(validateBlRes.statusCode).toBe(200);
    const validatedBl = validateBlRes.json();
    expect(validatedBl.stock_mouvement_genere).toBe(true);

    expect(store.movements).toHaveLength(1);
    expect(store.movements[0]).toMatchObject({
      type_mouvement: "LIVRAISON",
      sens: "SORTIE",
      quantite: "4.000",
      cout_unitaire_tnd: "100.000",
      source_doc_type: "DELIVERY_NOTE",
      source_doc_id: bl.id
    });

    const lvlAfterBl = store.getLevel(ART_STOCK)!;
    expect(lvlAfterBl.qte_physique).toBe("6.000");
    expect(lvlAfterBl.qte_reservee).toBe("0.000");
    expect(lvlAfterBl.qte_disponible).toBe("6.000");
    expect(lvlAfterBl.cump_tnd).toBe("100.000");

    // 3. Créer & Valider Facture issue de ce BL → ZERO double sortie
    const createInvRes = await app.inject({
      method: "POST",
      url: "/api/sales/invoices/from-delivery-notes",
      headers: headersFor(),
      payload: { deliveryNoteIds: [bl.id], dateFacture: "2026-06-03" }
    });
    expect(createInvRes.statusCode).toBe(201);
    const inv = createInvRes.json();

    const validateInvRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${inv.id}/validate`,
      headers: headersFor()
    });
    expect(validateInvRes.statusCode).toBe(200);
    expect(validateInvRes.json().stock_mouvement_genere).toBe(false);

    // Still exactly 1 movement (zero double exit!)
    expect(store.movements).toHaveLength(1);
    expect(store.getLevel(ART_STOCK)!.qte_physique).toBe("6.000");

    await app.close();
  });

  it("2. Facture directe sans BL (mixte stocké + service) : 1 seul mouvement LIVRAISON sur l'article stocké", async () => {
    const store = new SalesStockTestStore();
    store.seedStock(ART_STOCK, "10.000", "80.000");
    const { app } = buildTestHarness(store);

    const createInvRes = await app.inject({
      method: "POST",
      url: "/api/sales/invoices",
      headers: headersFor(),
      payload: {
        client_id: CLIENT_1,
        date_facture: "2026-06-05",
        modalite_paiement_id: PAY_TERM_1,
        lignes: [
          { article_id: ART_STOCK, quantite: "2.000", prix_unitaire_ht: "150.000", tva_id: VAT_19 },
          { article_id: ART_SERVICE, quantite: "1.000", prix_unitaire_ht: "200.000", tva_id: VAT_19 }
        ]
      }
    });
    expect(createInvRes.statusCode).toBe(201);
    const inv = createInvRes.json();

    const validateRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${inv.id}/validate`,
      headers: headersFor()
    });
    expect(validateRes.statusCode).toBe(200);
    expect(validateRes.json().stock_mouvement_genere).toBe(true);

    expect(store.movements).toHaveLength(1);
    expect(store.movements[0]).toMatchObject({
      article_id: ART_STOCK,
      type_mouvement: "LIVRAISON",
      quantite: "2.000",
      cout_unitaire_tnd: "80.000",
      source_doc_type: "INVOICE",
      source_doc_id: inv.id
    });
    expect(store.getLevel(ART_STOCK)!.qte_physique).toBe("8.000");
    expect(store.getLevel(ART_SERVICE)).toBeUndefined();

    await app.close();
  });

  it("3. Surcharge politique stock négatif sur BL (BLOQUE rollback, AUTORISE silencieux, ALERTE avec warnings[])", async () => {
    const store = new SalesStockTestStore();
    store.negativeStockPolicy = "BLOQUE";
    store.seedStock(ART_STOCK, "2.000", "50.000");
    store.seedStock(ART_ALLOW_NEG, "2.000", "50.000");
    store.seedStock(ART_ALERT_NEG, "2.000", "50.000");
    const { app } = buildTestHarness(store);

    // 3a. BLOQUE + HERITE_TENANT → 409 ERR-STK-INSUFFICIENT-STOCK & rollback BL en BROUILLON
    const blBlockRes = await app.inject({
      method: "POST",
      url: "/api/sales/delivery-notes",
      headers: headersFor(),
      payload: {
        type_document: "BON_LIVRAISON",
        client_id: CLIENT_1,
        date_livraison: "2026-06-10",
        lignes: [{ article_id: ART_STOCK, qte_livree: "5.000", prix_unitaire_ht: "150.000", tva_id: VAT_19 }]
      }
    });
    const blBlock = blBlockRes.json();

    const valBlockRes = await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/${blBlock.id}/validate`,
      headers: headersFor()
    });
    expect(valBlockRes.statusCode).toBe(409);
    expect(valBlockRes.json().code).toBe("ERR-STK-INSUFFICIENT-STOCK");
    expect(store.deliveryNotes.get(blBlock.id)!.statut).toBe("BROUILLON");
    expect(store.movements).toHaveLength(0);

    // 3b. Tenant BLOQUE + Article AUTORISE → validé, stock passe à -3.000
    const blAllowRes = await app.inject({
      method: "POST",
      url: "/api/sales/delivery-notes",
      headers: headersFor(),
      payload: {
        type_document: "BON_LIVRAISON",
        client_id: CLIENT_1,
        date_livraison: "2026-06-10",
        lignes: [{ article_id: ART_ALLOW_NEG, qte_livree: "5.000", prix_unitaire_ht: "120.000", tva_id: VAT_19 }]
      }
    });
    const valAllowRes = await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/${blAllowRes.json().id}/validate`,
      headers: headersFor()
    });
    expect(valAllowRes.statusCode).toBe(200);
    expect(valAllowRes.json().warnings).toBeUndefined();
    expect(store.getLevel(ART_ALLOW_NEG)!.qte_physique).toBe("-3.000");

    // 3c. Article ALERTE → validé avec warnings[] non vide
    const blAlertRes = await app.inject({
      method: "POST",
      url: "/api/sales/delivery-notes",
      headers: headersFor(),
      payload: {
        type_document: "BON_LIVRAISON",
        client_id: CLIENT_1,
        date_livraison: "2026-06-10",
        lignes: [{ article_id: ART_ALERT_NEG, qte_livree: "5.000", prix_unitaire_ht: "120.000", tva_id: VAT_19 }]
      }
    });
    const valAlertRes = await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/${blAlertRes.json().id}/validate`,
      headers: headersFor()
    });
    expect(valAlertRes.statusCode).toBe(200);
    expect(valAlertRes.json().warnings).toEqual([
      {
        code: "WARN-STK-NEGATIVE-STOCK",
        article_id: ART_ALERT_NEG,
        depot_id: WAREHOUSE_MAIN,
        stock_apres: "-3.000"
      }
    ]);

    await app.close();
  });

  it("4. Avoir Client : reintegrer_stock = false (0 mouvement) vs true (RETOUR_CLIENT) + reouvrir_source_pour_refacturation", async () => {
    const store = new SalesStockTestStore();
    store.seedStock(ART_STOCK, "10.000", "75.000");
    const { app } = buildTestHarness(store);

    // Créer & valider une facture directe de 4 unités → stock = 6.000
    const invRes = await app.inject({
      method: "POST",
      url: "/api/sales/invoices",
      headers: headersFor(),
      payload: {
        client_id: CLIENT_1,
        date_facture: "2026-06-12",
        modalite_paiement_id: PAY_TERM_1,
        lignes: [{ article_id: ART_STOCK, quantite: "4.000", prix_unitaire_ht: "150.000", tva_id: VAT_19 }]
      }
    });
    const inv = invRes.json();
    await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${inv.id}/validate`,
      headers: headersFor()
    });
    expect(store.getLevel(ART_STOCK)!.qte_physique).toBe("6.000");

    // 4a. Avoir financier (reintegrer_stock = false par défaut) → 0 mouvement
    const cnFinRes = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/from-invoice/${inv.id}`,
      headers: headersFor(),
      payload: {
        type_avoir: "PARTIAL",
        nature_avoir: "QUANTITATIF",
        date_avoir: "2026-06-13",
        motif_id: MOTIF_AVOIR,
        lignes: [{ facture_ligne_id: inv.lignes[0].id, quantite: "1.000" }]
      }
    });
    expect(cnFinRes.statusCode).toBe(201);
    expect(cnFinRes.json().reintegrer_stock).toBe(false);

    const valCnFin = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/${cnFinRes.json().id}/validate`,
      headers: headersFor()
    });
    expect(valCnFin.statusCode).toBe(200);
    expect(store.getLevel(ART_STOCK)!.qte_physique).toBe("6.000");
    expect(store.movements).toHaveLength(1);

    // 4b. Avoir retour matériel (reintegrer_stock = true) → RETOUR_CLIENT au CUMP exact de sortie (75.000)
    const cnRetRes = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/from-invoice/${inv.id}`,
      headers: headersFor(),
      payload: {
        type_avoir: "PARTIAL",
        nature_avoir: "QUANTITATIF",
        date_avoir: "2026-06-14",
        motif_id: MOTIF_AVOIR,
        reintegrer_stock: true,
        depot_id: WAREHOUSE_MAIN,
        lignes: [{ facture_ligne_id: inv.lignes[0].id, quantite: "2.000" }]
      }
    });
    expect(cnRetRes.statusCode).toBe(201);

    const valCnRet = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/${cnRetRes.json().id}/validate`,
      headers: headersFor()
    });
    expect(valCnRet.statusCode).toBe(200);
    expect(valCnRet.json().stock_mouvement_genere).toBe(true);
    expect(store.getLevel(ART_STOCK)!.qte_physique).toBe("8.000");
    expect(store.movements[1]).toMatchObject({
      type_mouvement: "RETOUR_CLIENT",
      sens: "ENTREE",
      quantite: "2.000",
      cout_unitaire_tnd: "75.000",
      source_doc_type: "CREDIT_NOTE"
    });

    // 4c. Compatibilité reintegrer_stock = true + reouvrir_source_pour_refacturation = true sur facture issue de BL
    const blRes = await app.inject({
      method: "POST",
      url: "/api/sales/delivery-notes",
      headers: headersFor(),
      payload: {
        type_document: "BON_LIVRAISON",
        client_id: CLIENT_1,
        date_livraison: "2026-06-15",
        lignes: [{ article_id: ART_STOCK, qte_livree: "3.000", prix_unitaire_ht: "150.000", tva_id: VAT_19 }]
      }
    });
    const bl = blRes.json();
    await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/${bl.id}/validate`,
      headers: headersFor()
    });
    expect(store.getLevel(ART_STOCK)!.qte_physique).toBe("5.000");

    const invFromBlRes = await app.inject({
      method: "POST",
      url: "/api/sales/invoices/from-delivery-notes",
      headers: headersFor(),
      payload: { deliveryNoteIds: [bl.id], dateFacture: "2026-06-16" }
    });
    const invFromBl = invFromBlRes.json();
    await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${invFromBl.id}/validate`,
      headers: headersFor()
    });

    const cnReopenRes = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/from-invoice/${invFromBl.id}`,
      headers: headersFor(),
      payload: {
        type_avoir: "FULL",
        nature_avoir: "QUANTITATIF",
        date_avoir: "2026-06-17",
        motif_id: MOTIF_AVOIR,
        reintegrer_stock: true,
        reouvrir_source_pour_refacturation: true
      }
    });
    expect(cnReopenRes.statusCode).toBe(201);
    const valReopenRes = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/${cnReopenRes.json().id}/validate`,
      headers: headersFor()
    });
    expect(valReopenRes.statusCode).toBe(200);
    expect(valReopenRes.json().sources_reouvertes).toBe(true);
    expect(valReopenRes.json().stock_mouvement_genere).toBe(true);
    expect(store.getLevel(ART_STOCK)!.qte_physique).toBe("8.000");
    expect(store.deliveryNotes.get(bl.id)!.statut).toBe("VALIDE");

    await app.close();
  });

  it("5. Clôture / Annulation de BC libère qte_reservee sans jamais passer en négatif + Annulation BL contre-passe LIVRAISON", async () => {
    const store = new SalesStockTestStore();
    store.seedStock(ART_STOCK, "10.000", "100.000");
    const { app } = buildTestHarness(store);

    // 5a. BC 1 : 6 unités → clôture manuelle (SOLDEE) → libère les 6 unités
    const bc1 = (
      await app.inject({
        method: "POST",
        url: "/api/sales/orders",
        headers: headersFor(),
        payload: {
          client_id: CLIENT_1,
          date_commande: "2026-06-01",
          date_livraison_prevue: "2026-06-05",
          modalite_paiement_id: PAY_TERM_1,
          lignes: [{ article_id: ART_STOCK, quantite: "6.000", prix_unitaire_ht: "150.000", tva_id: VAT_19 }]
        }
      })
    ).json();
    expect(store.getLevel(ART_STOCK)!.qte_reservee).toBe("6.000");

    const closeRes = await app.inject({
      method: "POST",
      url: `/api/sales/orders/${bc1.id}/close`,
      headers: headersFor(),
      payload: { motif_solde_annul_id: MOTIF_CLOSE, commentaire: "Reliquat annulé" }
    });
    expect(closeRes.statusCode).toBe(200);
    expect(store.getLevel(ART_STOCK)!.qte_reservee).toBe("0.000");
    expect(store.getLevel(ART_STOCK)!.qte_disponible).toBe("10.000");

    // 5b. BC 2 : 4 unités → demande + validation annulation par USER_B → libère les 4 unités
    const bc2 = (
      await app.inject({
        method: "POST",
        url: "/api/sales/orders",
        headers: headersFor(),
        payload: {
          client_id: CLIENT_1,
          date_commande: "2026-06-01",
          date_livraison_prevue: "2026-06-05",
          modalite_paiement_id: PAY_TERM_1,
          lignes: [{ article_id: ART_STOCK, quantite: "4.000", prix_unitaire_ht: "150.000", tva_id: VAT_19 }]
        }
      })
    ).json();
    expect(store.getLevel(ART_STOCK)!.qte_reservee).toBe("4.000");

    await app.inject({
      method: "POST",
      url: `/api/sales/orders/${bc2.id}/request-cancel`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { motif_solde_annul_id: MOTIF_CLOSE }
    });
    const valCancelRes = await app.inject({
      method: "POST",
      url: `/api/sales/orders/${bc2.id}/validate-cancel`,
      headers: headersFor(TENANT_A, USER_B),
      payload: { decision: "VALIDER" }
    });
    expect(valCancelRes.statusCode).toBe(200);
    expect(store.getLevel(ART_STOCK)!.qte_reservee).toBe("0.000");

    // 5c. BL validé puis annulé → contre-passation ANNULATION_SORTIE au coût exact
    const bl = (
      await app.inject({
        method: "POST",
        url: "/api/sales/delivery-notes",
        headers: headersFor(),
        payload: {
          type_document: "BON_LIVRAISON",
          client_id: CLIENT_1,
          date_livraison: "2026-06-02",
          lignes: [{ article_id: ART_STOCK, qte_livree: "3.000", prix_unitaire_ht: "150.000", tva_id: VAT_19 }]
        }
      })
    ).json();
    await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/${bl.id}/validate`,
      headers: headersFor()
    });
    expect(store.getLevel(ART_STOCK)!.qte_physique).toBe("7.000");

    const cancelBlRes = await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/${bl.id}/cancel`,
      headers: headersFor(),
      payload: { motif_annulation: "Erreur d'expédition sur ce BL" }
    });
    expect(cancelBlRes.statusCode).toBe(200);
    expect(store.getLevel(ART_STOCK)!.qte_physique).toBe("10.000");
    expect(store.movements[1]).toMatchObject({
      type_mouvement: "ANNULATION_SORTIE",
      sens: "ENTREE",
      quantite: "3.000",
      cout_unitaire_tnd: "100.000"
    });

    await app.close();
  });

  it("6. Verrou de période (Modèle A) : BL, Facture directe et Avoir retour stock <= date_verrouillage_stock rejetés avec ERR-STK-PERIOD-LOCKED + rollback", async () => {
    const store = new SalesStockTestStore();
    store.seedStock(ART_STOCK, "10.000", "100.000");
    store.stockLockDate = "2025-12-31";
    const { app } = buildTestHarness(store);

    // 6a. BL daté 2025-12-31 → 409 ERR-STK-PERIOD-LOCKED, BL reste BROUILLON
    const blLocked = (
      await app.inject({
        method: "POST",
        url: "/api/sales/delivery-notes",
        headers: headersFor(),
        payload: {
          type_document: "BON_LIVRAISON",
          client_id: CLIENT_1,
          date_livraison: "2025-12-31",
          lignes: [{ article_id: ART_STOCK, qte_livree: "2.000", prix_unitaire_ht: "150.000", tva_id: VAT_19 }]
        }
      })
    ).json();
    const valBlLocked = await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/${blLocked.id}/validate`,
      headers: headersFor()
    });
    expect(valBlLocked.statusCode).toBe(409);
    expect(valBlLocked.json().code).toBe("ERR-STK-PERIOD-LOCKED");
    expect(store.deliveryNotes.get(blLocked.id)!.statut).toBe("BROUILLON");

    // 6b. Facture directe datée 2025-12-15 → 409 ERR-STK-PERIOD-LOCKED, Facture reste EN_COURS
    const invLocked = (
      await app.inject({
        method: "POST",
        url: "/api/sales/invoices",
        headers: headersFor(),
        payload: {
          client_id: CLIENT_1,
          date_facture: "2025-12-15",
          modalite_paiement_id: PAY_TERM_1,
          lignes: [{ article_id: ART_STOCK, quantite: "2.000", prix_unitaire_ht: "150.000", tva_id: VAT_19 }]
        }
      })
    ).json();
    const valInvLocked = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${invLocked.id}/validate`,
      headers: headersFor()
    });
    expect(valInvLocked.statusCode).toBe(409);
    expect(valInvLocked.json().code).toBe("ERR-STK-PERIOD-LOCKED");
    expect(store.invoices.get(invLocked.id)!.statut_facture).toBe("EN_COURS");

    // 6c. Facture directe valide en 2026, puis Avoir retour stock daté 2025-12-31 → 409 ERR-STK-PERIOD-LOCKED, Avoir reste EN_COURS
    const inv2026 = (
      await app.inject({
        method: "POST",
        url: "/api/sales/invoices",
        headers: headersFor(),
        payload: {
          client_id: CLIENT_1,
          date_facture: "2026-01-05",
          modalite_paiement_id: PAY_TERM_1,
          lignes: [{ article_id: ART_STOCK, quantite: "2.000", prix_unitaire_ht: "150.000", tva_id: VAT_19 }]
        }
      })
    ).json();
    expect(
      (
        await app.inject({
          method: "POST",
          url: `/api/sales/invoices/${inv2026.id}/validate`,
          headers: headersFor()
        })
      ).statusCode
    ).toBe(200);

    const cnLocked = (
      await app.inject({
        method: "POST",
        url: `/api/sales/credit-notes/from-invoice/${inv2026.id}`,
        headers: headersFor(),
        payload: {
          type_avoir: "FULL",
          nature_avoir: "QUANTITATIF",
          date_avoir: "2025-12-31",
          motif_id: MOTIF_AVOIR,
          reintegrer_stock: true
        }
      })
    ).json();
    const valCnLocked = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/${cnLocked.id}/validate`,
      headers: headersFor()
    });
    expect(valCnLocked.statusCode).toBe(409);
    expect(valCnLocked.json().code).toBe("ERR-STK-PERIOD-LOCKED");
    expect(store.creditNotes.get(cnLocked.id)!.statut).toBe("EN_COURS");
    expect(store.getLevel(ART_STOCK)!.qte_physique).toBe("8.000");

    await app.close();
  });
});
