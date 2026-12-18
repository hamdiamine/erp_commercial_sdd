import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import { InMemoryCommercialEventPublisher } from "./lib/kafka.js";
import type {
  CreateOrderWriteData,
  DuplicateOrderAlertRecord,
  OrderCloseReasonRecord,
  OrderKpisRecord,
  OrderListFilters,
  OrderRecord,
  OrdersRepository,
  UpdateOrderWriteData
} from "./modules/orders/orders.repository.js";
import type {
  QuoteCustomerSummaryRecord,
  QuoteRecord,
  QuoteVatRateRecord,
  TenantFiscalParamsRecord
} from "./modules/quotes/quotes.repository.js";
import type {
  PricingArticleRecord,
  PricingCustomerRecord,
  PricingPriceListCandidateRecord,
  PricingRuleCandidateRecord,
  PricingSectorNodeRecord,
  SalesPricingRepository
} from "./modules/sales-pricing/sales-pricing.repository.js";
import { decimalToScaledBigInt } from "./modules/sales-pricing/sales-pricing.service.js";
import type { OrderStatus } from "./generated/prisma/index.js";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const USER_1 = "33333333-3333-4333-8333-333333333331";
const USER_2 = "33333333-3333-4333-8333-333333333332";
const USER_B = "44444444-4444-4444-8444-444444444444";

const CAT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const SEC_ID = "cccccccc-cccc-4ccc-8ccc-ccccccccccc1";
const VAT_19_ID = "dddddddd-dddd-4ddd-8ddd-ddddddddddd1";
const ART_1_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1";
const CLIENT_OK_ID = "ffffffff-ffff-4fff-8fff-fffffffffff1";
const CLIENT_BLOCKED_ID = "ffffffff-ffff-4fff-8fff-fffffffffff2";
const PAYMENT_TERM_ID = "12121212-1212-4121-8121-121212121212";
const REASON_SOLDE_ID = "13131313-1313-4131-8131-131313131313";
const QUOTE_VALID_ID = "15151515-1515-4151-8151-151515151511";
const QUOTE_EXPIRED_ID = "15151515-1515-4151-8151-151515151512";

function headersFor(tenantId: string, userId: string): Record<string, string> {
  return {
    "x-tenant-id": tenantId,
    "x-user-id": userId,
    "x-correlation-id": crypto.randomUUID()
  };
}

function bigIntToTnd(m: bigint): string {
  const safe = m < 0n ? 0n : m;
  return `${(safe / 1000n).toString()}.${(safe % 1000n).toString().padStart(3, "0")}`;
}

class InMemoryPricingRepo implements SalesPricingRepository {
  public customers: PricingCustomerRecord[] = [];
  public articles: PricingArticleRecord[] = [];

  async findCustomerForPricing(tenantId: string, clientId: string) {
    return this.customers.find((c) => c.tenant_id === tenantId && c.id === clientId) ?? null;
  }
  async findArticleForPricing(tenantId: string, articleId: string) {
    return this.articles.find((a) => a.tenant_id === tenantId && a.id === articleId) ?? null;
  }
  async findSectorAncestorsByType(): Promise<PricingSectorNodeRecord | null> {
    return null;
  }
  async findActivePriceListsForArticle(): Promise<PricingPriceListCandidateRecord[]> {
    return [];
  }
  async findActivePricingsForArticle(): Promise<PricingRuleCandidateRecord[]> {
    return [];
  }
  async findLinkedArticles(): Promise<PricingArticleRecord[]> {
    return [];
  }
}

class InMemoryOrdersRepo implements OrdersRepository {
  public orders: OrderRecord[] = [];
  public quotes = new Map<string, QuoteRecord>();
  public customers = new Map<string, QuoteCustomerSummaryRecord & { tenant_id: string }>();
  public paymentTerms = new Set<string>();
  public penaltyFormulas = new Set<string>();
  public vatRates = new Map<string, QuoteVatRateRecord & { tenant_id: string }>();
  public closeReasons = new Map<string, OrderCloseReasonRecord & { tenant_id: string }>();
  private seq = 0;

  async list(
    tenantId: string,
    filters: OrderListFilters
  ): Promise<{ rows: OrderRecord[]; total: number; kpis: OrderKpisRecord }> {
    const all = this.orders.filter((o) => o.tenant_id === tenantId);
    const filtered = all.filter((o) => {
      if (filters.statut && o.statut !== filters.statut) return false;
      if (filters.origine === "DEVIS" && o.devis_id === null) return false;
      if (filters.origine === "DIRECTE" && o.devis_id !== null) return false;
      return true;
    });
    return {
      rows: filtered,
      total: filtered.length,
      kpis: {
        total_count: all.length,
        en_cours_count: all.filter((o) => o.statut === "EN_COURS").length,
        bloquees_encours_count: all.filter((o) => o.statut === "BLOQUEE_ENCOURS").length,
        livrees_part_count: all.filter((o) => o.statut === "LIVREE_PARTIELLEMENT").length,
        en_annulation_count: all.filter((o) => o.statut === "EN_ANNULATION").length,
        soldees_annulees_count: all.filter((o) => o.statut === "SOLDEE" || o.statut === "ANNULEE")
          .length,
        montant_en_cours_tnd: "0.000",
        montant_mois_tnd: "0.000"
      }
    };
  }

  async findById(tenantId: string, id: string): Promise<OrderRecord | null> {
    return this.orders.find((o) => o.tenant_id === tenantId && o.id === id) ?? null;
  }

  async findQuoteForConversion(tenantId: string, quoteId: string): Promise<QuoteRecord | null> {
    const q = this.quotes.get(quoteId);
    if (!q || q.tenant_id !== tenantId) return null;
    return q;
  }

  async findCustomer(tenantId: string, clientId: string) {
    const c = this.customers.get(clientId);
    if (!c || c.tenant_id !== tenantId) return null;
    return c;
  }

  async paymentTermExists(tenantId: string, id: string): Promise<boolean> {
    return this.paymentTerms.has(`${tenantId}:${id}`);
  }

  async penaltyFormulaExists(tenantId: string, id: string): Promise<boolean> {
    return this.penaltyFormulas.has(`${tenantId}:${id}`);
  }

  async findVatRateById(tenantId: string, id: string) {
    const v = this.vatRates.get(id);
    if (!v || v.tenant_id !== tenantId) return null;
    return v;
  }

  async findCloseCancelReason(tenantId: string, id: string) {
    const r = this.closeReasons.get(id);
    if (!r || r.tenant_id !== tenantId) return null;
    return r;
  }

  async getTenantFiscalParams(): Promise<TenantFiscalParamsRecord> {
    return { fodec_rate_bps: 100, stamp_duty_millimes: 1000 };
  }

  async findDuplicateOpenOrderLines(
    tenantId: string,
    clientId: string,
    articleIds: readonly string[],
    excludeOrderId?: string
  ): Promise<DuplicateOrderAlertRecord[]> {
    const out: DuplicateOrderAlertRecord[] = [];
    for (const o of this.orders) {
      if (o.tenant_id !== tenantId || o.client_id !== clientId) continue;
      if (excludeOrderId && o.id === excludeOrderId) continue;
      if (o.statut !== "EN_COURS" && o.statut !== "LIVREE_PARTIELLEMENT") continue;
      for (const l of o.lignes) {
        if (!articleIds.includes(l.article_id)) continue;
        const cmd = decimalToScaledBigInt(l.qte_commandee, 3);
        const liv = decimalToScaledBigInt(l.qte_livree, 3);
        if (liv < cmd) {
          out.push({
            commande_id: o.id,
            numero_commande: o.numero_commande,
            article_id: l.article_id,
            code_article: l.code_article_snapshot,
            qte_restante: bigIntToTnd(cmd - liv)
          });
        }
      }
    }
    return out;
  }

  async createWithCreditControl(data: CreateOrderWriteData) {
    const client = this.customers.get(data.client_id)!;
    const autorise = decimalToScaledBigInt(client.encours_autorise_tnd, 3);
    const consomme = decimalToScaledBigInt(client.encours_consomme_tnd, 3);
    const projected = consomme + data.total_ttc_millimes;
    const blocked = projected > autorise;

    if (!blocked) {
      client.encours_consomme_tnd = bigIntToTnd(projected);
    }

    if (data.devis_id) {
      const q = this.quotes.get(data.devis_id);
      if (q) q.statut = "CONVERTI";
    }

    this.seq += 1;
    const numero = `CMD-${String(data.exercice)}-${String(this.seq).padStart(5, "0")}`;
    const id = crypto.randomUUID();
    const now = new Date();
    const quote = data.devis_id ? this.quotes.get(data.devis_id) : null;

    const record: OrderRecord = {
      id,
      tenant_id: data.tenant_id,
      numero_commande: numero,
      devis_id: data.devis_id,
      client_id: data.client_id,
      secteur_zone_id: data.secteur_zone_id,
      date_commande: data.date_commande,
      date_livraison_prevue: data.date_livraison_prevue,
      modalite_paiement_id: data.modalite_paiement_id,
      responsable_suivi_id: data.responsable_suivi_id,
      formule_penalite_id: data.formule_penalite_id,
      statut: blocked ? "BLOQUEE_ENCOURS" : "EN_COURS",
      statut_avant_annulation: null,
      est_bloquee_encours: blocked,
      depassement_encours_tnd: blocked ? bigIntToTnd(projected - autorise) : null,
      debloquee_par_user_id: null,
      debloquee_at: null,
      motif_deblocage: null,
      motif_solde_annul_id: null,
      demandeur_annulation_id: null,
      valideur_annulation_id: null,
      commentaire_cycle: null,
      commandes_doublons_ids: data.commandes_doublons_ids,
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
      created_at: now,
      created_by: data.created_by,
      updated_at: now,
      updated_by: data.updated_by,
      version_lock: 1,
      devis: quote
        ? { id: quote.id, numero_devis: quote.numero_devis, version_num: quote.version_num }
        : null,
      client,
      modalite_paiement: {
        id: data.modalite_paiement_id,
        code: "30J",
        libelle_fr: "30 jours",
        libelle_ar: null
      },
      formule_penalite: null,
      motif_solde_annul: null,
      lignes: data.lignes.map((l) => ({
        ...l,
        id: crypto.randomUUID(),
        tenant_id: data.tenant_id,
        commande_id: id,
        qte_livree: "0.000",
        qte_facturee: "0.000",
        qte_soldee: "0.000"
      }))
    };

    this.orders.push(record);
    return {
      order: record,
      encoursAutoriseTnd: bigIntToTnd(autorise),
      encoursConsommeTnd: client.encours_consomme_tnd
    };
  }

  async updateWithCreditControl(tenantId: string, id: string, data: UpdateOrderWriteData) {
    const o = this.orders.find((item) => item.tenant_id === tenantId && item.id === id)!;
    const client = this.customers.get(o.client_id)!;
    const autorise = decimalToScaledBigInt(client.encours_autorise_tnd, 3);
    const current = decimalToScaledBigInt(client.encours_consomme_tnd, 3);
    const base = current > data.old_total_ttc_millimes ? current - data.old_total_ttc_millimes : 0n;
    const projected = base + data.new_total_ttc_millimes;
    const blocked = projected > autorise;

    client.encours_consomme_tnd = bigIntToTnd(blocked ? base : projected);
    o.statut = blocked ? "BLOQUEE_ENCOURS" : "EN_COURS";
    o.est_bloquee_encours = blocked;
    o.depassement_encours_tnd = blocked ? bigIntToTnd(projected - autorise) : null;
    o.total_ttc = data.total_ttc;
    o.notes = data.notes;
    o.version_lock += 1;
    return {
      order: o,
      encoursAutoriseTnd: bigIntToTnd(autorise),
      encoursConsommeTnd: client.encours_consomme_tnd
    };
  }

  async unblockCredit(params: {
    tenantId: string;
    orderId: string;
    userId: string;
    motifDeblocage: string;
    unblockedAt: Date;
    orderTotalTtcMillimes: bigint;
  }): Promise<OrderRecord> {
    const o = this.orders.find(
      (item) => item.tenant_id === params.tenantId && item.id === params.orderId
    )!;
    const client = this.customers.get(o.client_id)!;
    const consomme = decimalToScaledBigInt(client.encours_consomme_tnd, 3);
    client.encours_consomme_tnd = bigIntToTnd(consomme + params.orderTotalTtcMillimes);

    o.statut = "EN_COURS";
    o.est_bloquee_encours = false;
    o.debloquee_par_user_id = params.userId;
    o.debloquee_at = params.unblockedAt;
    o.motif_deblocage = params.motifDeblocage;
    o.version_lock += 1;
    return o;
  }

  async closeOrder(params: {
    tenantId: string;
    orderId: string;
    motifId: string;
    commentaire: string | null;
    releasedTtcMillimes: bigint;
    updatedBy: string;
  }): Promise<OrderRecord> {
    const o = this.orders.find(
      (item) => item.tenant_id === params.tenantId && item.id === params.orderId
    )!;
    const client = this.customers.get(o.client_id)!;
    const consomme = decimalToScaledBigInt(client.encours_consomme_tnd, 3);
    client.encours_consomme_tnd = bigIntToTnd(
      consomme > params.releasedTtcMillimes ? consomme - params.releasedTtcMillimes : 0n
    );

    for (const l of o.lignes) {
      l.qte_soldee = l.qte_commandee;
    }
    o.statut = "SOLDEE";
    o.motif_solde_annul_id = params.motifId;
    o.commentaire_cycle = params.commentaire;
    o.version_lock += 1;
    return o;
  }

  async requestCancelOrder(params: {
    tenantId: string;
    orderId: string;
    motifId: string;
    commentaire: string | null;
    requestedBy: string;
    previousStatus: OrderStatus;
  }): Promise<OrderRecord> {
    const o = this.orders.find(
      (item) => item.tenant_id === params.tenantId && item.id === params.orderId
    )!;
    o.statut_avant_annulation = params.previousStatus;
    o.statut = "EN_ANNULATION";
    o.motif_solde_annul_id = params.motifId;
    o.demandeur_annulation_id = params.requestedBy;
    o.commentaire_cycle = params.commentaire;
    o.version_lock += 1;
    return o;
  }

  async validateCancelOrder(params: {
    tenantId: string;
    orderId: string;
    decision: "VALIDER" | "REFUSER";
    commentaire: string | null;
    validatedBy: string;
    restoreStatus: OrderStatus;
    releasedTtcMillimes: bigint;
  }): Promise<OrderRecord> {
    const o = this.orders.find(
      (item) => item.tenant_id === params.tenantId && item.id === params.orderId
    )!;
    if (params.decision === "VALIDER" && params.releasedTtcMillimes > 0n) {
      const client = this.customers.get(o.client_id)!;
      const consomme = decimalToScaledBigInt(client.encours_consomme_tnd, 3);
      client.encours_consomme_tnd = bigIntToTnd(
        consomme > params.releasedTtcMillimes ? consomme - params.releasedTtcMillimes : 0n
      );
    }
    o.statut = params.decision === "VALIDER" ? "ANNULEE" : params.restoreStatus;
    o.valideur_annulation_id = params.validatedBy;
    o.version_lock += 1;
    return o;
  }
}

function createFixture() {
  const pricingRepo = new InMemoryPricingRepo();
  const ordersRepo = new InMemoryOrdersRepo();
  const eventPublisher = new InMemoryCommercialEventPublisher();

  const clientOk: QuoteCustomerSummaryRecord & { tenant_id: string } = {
    tenant_id: TENANT_A,
    id: CLIENT_OK_ID,
    code_client: "CL-01",
    raison_sociale: "Alpha SARL",
    type_client: "MORALE",
    matricule_fiscal: "1234567/A/M/000",
    registre_rne: null,
    email_facturation: "compta@alpha.tn",
    telephone: "+21671000000",
    adresse: "Tunis",
    categorie_client_id: CAT_ID,
    niveau_risque: "SOLVABLE",
    secteur_zone_id: SEC_ID,
    modalite_paiement_id: PAYMENT_TERM_ID,
    encours_autorise_tnd: "1000.000",
    encours_consomme_tnd: "600.000",
    exonere_tva: false,
    fodec_exempt: false,
    stamp_duty_exempt: false,
    vat_suspension_cert_number: null,
    vat_suspension_po_ref: null,
    vat_suspension_valid_from: null,
    vat_suspension_valid_until: null,
    statut: "ACTIF",
    categorie_client: { id: CAT_ID, remise_max_pct: "10.00" },
    secteur_zone: { id: SEC_ID, path: `/${SEC_ID}/` }
  };

  const clientBlocked: QuoteCustomerSummaryRecord & { tenant_id: string } = {
    ...clientOk,
    id: CLIENT_BLOCKED_ID,
    code_client: "CL-BLK",
    raison_sociale: "Client Contentieux SA",
    statut: "BLOQUE_RECOUVREMENT"
  };

  pricingRepo.customers.push(clientOk, clientBlocked);
  ordersRepo.customers.set(clientOk.id, clientOk);
  ordersRepo.customers.set(clientBlocked.id, clientBlocked);

  pricingRepo.articles.push({
    id: ART_1_ID,
    tenant_id: TENANT_A,
    code: "ART-01",
    designation_fr: "Routeur Pro",
    designation_ar: null,
    type_entite_indexation_id: null,
    soumis_fodec: false,
    prix_verrouille_facture: true,
    elements_lies_ids: [],
    statut: "ACTIF",
    unite: { code: "U" },
    famille: { tva_defaut: { id: VAT_19_ID, code: "TVA-19", taux: "19.00" } },
    sous_famille: { remise_max_pct: "10.00" }
  });

  ordersRepo.paymentTerms.add(`${TENANT_A}:${PAYMENT_TERM_ID}`);
  ordersRepo.vatRates.set(VAT_19_ID, {
    tenant_id: TENANT_A,
    id: VAT_19_ID,
    code: "TVA-19",
    taux: "19.00"
  });
  ordersRepo.closeReasons.set(REASON_SOLDE_ID, {
    tenant_id: TENANT_A,
    id: REASON_SOLDE_ID,
    code: "SOL-CLIENT",
    libelle_fr: "Annulation demandée par le client",
    libelle_ar: null
  });

  const baseQuote: QuoteRecord = {
    id: QUOTE_VALID_ID,
    tenant_id: TENANT_A,
    numero_devis: "DEV-2026-00001",
    version_num: 1,
    parent_devis_id: null,
    client_id: CLIENT_OK_ID,
    date_devis: new Date("2026-06-01T00:00:00.000Z"),
    duree_validite_jours: 30,
    date_expiration: new Date("2026-07-01T00:00:00.000Z"),
    date_livraison_prevue: new Date("2026-06-15T00:00:00.000Z"),
    modalite_paiement_id: PAYMENT_TERM_ID,
    commercial_user_id: USER_1,
    convertir_fiche_tarif: false,
    fiche_tarif_generee_id: null,
    statut: "VALIDE",
    alerte_encours: false,
    depassement_encours_tnd: null,
    motif_rejet_id: null,
    commentaire_rejet: null,
    validated_by: USER_2,
    validated_at: new Date(),
    notes: "Devis validé",
    total_brut_ht: "200.000",
    total_remise: "0.000",
    total_net_ht: "200.000",
    total_fodec: "0.000",
    total_base_tva: "200.000",
    total_tva: "38.000",
    total_tva_suspendue: "0.000",
    total_ttc: "238.000",
    vat_breakdown_json: [],
    client_snapshot_json: null,
    created_at: new Date(),
    created_by: USER_1,
    updated_at: new Date(),
    updated_by: USER_1,
    version_lock: 1,
    lignes: [
      {
        id: crypto.randomUUID(),
        tenant_id: TENANT_A,
        devis_id: QUOTE_VALID_ID,
        ordre: 1,
        article_id: ART_1_ID,
        code_article_snapshot: "ART-01",
        designation_snapshot_fr: "Routeur Pro",
        designation_snapshot_ar: null,
        designation_complementaire: null,
        unite_code_snapshot: "U",
        quantite: "2.000",
        prix_unitaire_ht: "100.000",
        tarif_source: "MANUEL",
        tarif_source_id: null,
        discount_type: "PERCENT",
        taux_remise_pct: "0.00",
        remise_fixe_tnd: "0.000",
        remise_depasse_plafond: false,
        soumis_fodec: false,
        tva_id: VAT_19_ID,
        tva_code_snapshot: "TVA-19",
        taux_tva_theorique: "19.00",
        taux_tva_effectif: "19.00",
        brut_ht: "200.000",
        montant_remise: "0.000",
        net_ht: "200.000",
        montant_fodec: "0.000",
        base_tva: "200.000",
        montant_tva: "38.000",
        montant_ttc: "238.000"
      }
    ]
  };

  ordersRepo.quotes.set(QUOTE_VALID_ID, baseQuote);
  ordersRepo.quotes.set(QUOTE_EXPIRED_ID, {
    ...baseQuote,
    id: QUOTE_EXPIRED_ID,
    numero_devis: "DEV-2026-00002",
    date_expiration: new Date("2026-05-01T00:00:00.000Z")
  });

  const app = buildApp({
    eventPublisher,
    salesPricingRepository: pricingRepo,
    ordersRepository: ordersRepo
  });

  return { app, ordersRepo, eventPublisher, clientOk };
}

describe("Sales Flow Lot 2 — Orders, Credit Control, Duplicates, Quote Conversion & Cancellation", () => {
  it("converts a valid quote to an order (marks quote CONVERTI) and rejects expired quote with ERR-CMD-002", async () => {
    const { app, ordersRepo, eventPublisher, clientOk } = createFixture();

    // 1. Expired quote -> 400 ERR-CMD-002
    const expiredRes = await app.inject({
      method: "POST",
      url: `/api/sales/orders/from-quote/${QUOTE_EXPIRED_ID}`,
      headers: headersFor(TENANT_A, USER_1),
      payload: { date_commande: "2026-06-10" }
    });
    expect(expiredRes.statusCode).toBe(400);
    expect(expiredRes.json().code).toBe("ERR-CMD-002");

    // 2. Valid quote -> 201 EN_COURS (600 + 238 = 838 <= 1000)
    const convertRes = await app.inject({
      method: "POST",
      url: `/api/sales/orders/from-quote/${QUOTE_VALID_ID}`,
      headers: headersFor(TENANT_A, USER_1),
      payload: { date_commande: "2026-06-10" }
    });
    expect(convertRes.statusCode).toBe(201);
    const order = convertRes.json();
    expect(order.numero_commande).toBe("CMD-2026-00001");
    expect(order.devis_id).toBe(QUOTE_VALID_ID);
    expect(order.statut).toBe("EN_COURS");
    expect(order.total_ttc).toBe("238.000");
    expect(clientOk.encours_consomme_tnd).toBe("838.000");
    expect(ordersRepo.quotes.get(QUOTE_VALID_ID)?.statut).toBe("CONVERTI");

    // 3. Second conversion attempt -> 409 ERR-DEV-ALREADY-CONVERTED
    const secondConvert = await app.inject({
      method: "POST",
      url: `/api/sales/orders/from-quote/${QUOTE_VALID_ID}`,
      headers: headersFor(TENANT_A, USER_1),
      payload: { date_commande: "2026-06-10" }
    });
    expect(secondConvert.statusCode).toBe(409);
    expect(secondConvert.json().code).toBe("ERR-DEV-ALREADY-CONVERTED");

    const types = eventPublisher.events.map((e) => e.event_type);
    expect(types).toContain("commercial.quote.converted");
    expect(types).toContain("commercial.order.created");
  });

  it("refuses order creation for BLOQUE_RECOUVREMENT client with 403 ERR-CMD-001", async () => {
    const { app } = createFixture();
    const res = await app.inject({
      method: "POST",
      url: "/api/sales/orders",
      headers: headersFor(TENANT_A, USER_1),
      payload: {
        client_id: CLIENT_BLOCKED_ID,
        date_commande: "2026-06-10",
        date_livraison_prevue: "2026-06-20",
        modalite_paiement_id: PAYMENT_TERM_ID,
        lignes: [{ article_id: ART_1_ID, quantite: "1.000", prix_unitaire_ht: "100.000" }]
      }
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe("ERR-CMD-001");
  });

  it("blocks order on credit limit breach (BLOQUEE_ENCOURS), detects duplicate articles, unblocks with trace, and supports close/2-step cancel with SoD", async () => {
    const { app, eventPublisher, clientOk } = createFixture();

    // 1. Create first open order of 238.000 (encours: 600 -> 838 <= 1000 -> EN_COURS)
    const o1Res = await app.inject({
      method: "POST",
      url: "/api/sales/orders",
      headers: headersFor(TENANT_A, USER_1),
      payload: {
        client_id: CLIENT_OK_ID,
        date_commande: "2026-06-10",
        date_livraison_prevue: "2026-06-20",
        modalite_paiement_id: PAYMENT_TERM_ID,
        lignes: [{ article_id: ART_1_ID, quantite: "2.000", prix_unitaire_ht: "100.000" }]
      }
    });
    expect(o1Res.statusCode).toBe(201);
    const o1 = o1Res.json();
    expect(o1.statut).toBe("EN_COURS");
    expect(clientOk.encours_consomme_tnd).toBe("838.000");

    // 2. Create second order of 238.000 with same ART_1_ID (838 + 238 = 1076 > 1000 -> BLOQUEE_ENCOURS + duplicate detected!)
    const o2Res = await app.inject({
      method: "POST",
      url: "/api/sales/orders",
      headers: headersFor(TENANT_A, USER_1),
      payload: {
        client_id: CLIENT_OK_ID,
        date_commande: "2026-06-11",
        date_livraison_prevue: "2026-06-22",
        modalite_paiement_id: PAYMENT_TERM_ID,
        lignes: [{ article_id: ART_1_ID, quantite: "2.000", prix_unitaire_ht: "100.000" }]
      }
    });
    expect(o2Res.statusCode).toBe(201);
    const o2 = o2Res.json();
    expect(o2.statut).toBe("BLOQUEE_ENCOURS");
    expect(o2.est_bloquee_encours).toBe(true);
    expect(o2.depassement_encours_tnd).toBe("76.000");
    expect(o2.commandes_doublons).toHaveLength(1);
    expect(o2.commandes_doublons[0].numero_commande).toBe(o1.numero_commande);
    // Blocked order did not increment encours yet
    expect(clientOk.encours_consomme_tnd).toBe("838.000");

    // 3. Unblock o2 with >= 10 chars reason -> EN_COURS & encours updated to 1076.000
    const unblockRes = await app.inject({
      method: "POST",
      url: `/api/sales/orders/${o2.id}/unblock`,
      headers: headersFor(TENANT_A, USER_2),
      payload: { motif_deblocage: "Accord Direction Financière validé par écrit" }
    });
    expect(unblockRes.statusCode).toBe(200);
    expect(unblockRes.json().statut).toBe("EN_COURS");
    expect(unblockRes.json().debloquee_par_user_id).toBe(USER_2);
    expect(clientOk.encours_consomme_tnd).toBe("1076.000");

    // 4. Close o1 manually -> SOLDEE & releases 238.000 (1076 -> 838)
    const closeRes = await app.inject({
      method: "POST",
      url: `/api/sales/orders/${o1.id}/close`,
      headers: headersFor(TENANT_A, USER_2),
      payload: { motif_solde_annul_id: REASON_SOLDE_ID, commentaire: "Reliquat apuré" }
    });
    expect(closeRes.statusCode).toBe(200);
    expect(closeRes.json().statut).toBe("SOLDEE");
    expect(clientOk.encours_consomme_tnd).toBe("838.000");

    // 5. Request cancel on o2 by USER_1 -> EN_ANNULATION
    const reqCancelRes = await app.inject({
      method: "POST",
      url: `/api/sales/orders/${o2.id}/request-cancel`,
      headers: headersFor(TENANT_A, USER_1),
      payload: { motif_solde_annul_id: REASON_SOLDE_ID }
    });
    expect(reqCancelRes.statusCode).toBe(200);
    expect(reqCancelRes.json().statut).toBe("EN_ANNULATION");

    // 6. Self-approval by USER_1 -> 403 ERR-CMD-SELF-APPROVE-FORBIDDEN
    const selfApprove = await app.inject({
      method: "POST",
      url: `/api/sales/orders/${o2.id}/validate-cancel`,
      headers: headersFor(TENANT_A, USER_1),
      payload: { decision: "VALIDER" }
    });
    expect(selfApprove.statusCode).toBe(403);
    expect(selfApprove.json().code).toBe("ERR-CMD-SELF-APPROVE-FORBIDDEN");

    // 7. Supervisor USER_2 refuses -> restores EN_COURS
    const refuseRes = await app.inject({
      method: "POST",
      url: `/api/sales/orders/${o2.id}/validate-cancel`,
      headers: headersFor(TENANT_A, USER_2),
      payload: { decision: "REFUSER" }
    });
    expect(refuseRes.statusCode).toBe(200);
    expect(refuseRes.json().statut).toBe("EN_COURS");
    expect(clientOk.encours_consomme_tnd).toBe("838.000");

    // 8. Re-request cancel by USER_1 and approve by USER_2 -> ANNULEE & releases 238.000 (838 -> 600)
    await app.inject({
      method: "POST",
      url: `/api/sales/orders/${o2.id}/request-cancel`,
      headers: headersFor(TENANT_A, USER_1),
      payload: { motif_solde_annul_id: REASON_SOLDE_ID }
    });
    const approveRes = await app.inject({
      method: "POST",
      url: `/api/sales/orders/${o2.id}/validate-cancel`,
      headers: headersFor(TENANT_A, USER_2),
      payload: { decision: "VALIDER" }
    });
    expect(approveRes.statusCode).toBe(200);
    expect(approveRes.json().statut).toBe("ANNULEE");
    expect(clientOk.encours_consomme_tnd).toBe("600.000");

    // 9. PDF generation returns valid %PDF-
    const pdfRes = await app.inject({
      method: "GET",
      url: `/api/sales/orders/${o2.id}/pdf`,
      headers: headersFor(TENANT_A, USER_1)
    });
    expect(pdfRes.statusCode).toBe(200);
    expect(pdfRes.headers["content-type"]).toContain("application/pdf");
    expect(pdfRes.rawPayload.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    // 10. Cross-tenant isolation (Tenant B -> 404)
    const crossGet = await app.inject({
      method: "GET",
      url: `/api/sales/orders/${o2.id}`,
      headers: headersFor(TENANT_B, USER_B)
    });
    expect(crossGet.statusCode).toBe(404);

    const eventTypes = eventPublisher.events.map((e) => e.event_type);
    expect(eventTypes).toContain("commercial.order.credit_blocked");
    expect(eventTypes).toContain("commercial.order.credit_unblocked");
    expect(eventTypes).toContain("commercial.order.closed");
    expect(eventTypes).toContain("commercial.order.cancelled");
  });
});
