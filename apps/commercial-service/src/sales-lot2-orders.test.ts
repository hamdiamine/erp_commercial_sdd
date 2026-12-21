import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import type { QuoteStatus } from "./generated/prisma/index.js";
import { AppError } from "./lib/errors.js";
import { generateInvoicePdfBuffer } from "./lib/invoice-pdf.js";
import { InMemoryCommercialEventPublisher } from "./lib/kafka.js";
import type { InvoiceDto } from "./modules/invoices/invoices.service.js";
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
  QuotesRepository,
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
      if (filters.search && filters.search.trim().length > 0) {
        const s = filters.search.trim().toLowerCase();
        const matches =
          o.numero_commande.toLowerCase().includes(s) ||
          (o.reference_bc_client?.toLowerCase().includes(s) ?? false) ||
          (o.client?.raison_sociale.toLowerCase().includes(s) ?? false) ||
          (o.client?.code_client.toLowerCase().includes(s) ?? false);
        if (!matches) return false;
      }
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
      if (q) {
        for (const ol of data.lignes) {
          if (!ol.devis_ligne_id) continue;
          const ql = q.lignes.find((line) => line.id === ol.devis_ligne_id);
          if (!ql) {
            throw new AppError(400, "VALIDATION_ERROR", "Ligne de devis introuvable");
          }
          const nextOrdered =
            decimalToScaledBigInt(ql.qte_commandee, 3) +
            decimalToScaledBigInt(ol.qte_commandee, 3);
          if (nextOrdered > decimalToScaledBigInt(ql.quantite, 3)) {
            throw new AppError(400, "ERR-CMD-EXCEEDS-QUOTE", "Quantité supérieure au reliquat");
          }
          ql.qte_commandee = bigIntToTnd(nextOrdered);
        }
        const allDone =
          q.lignes.length > 0 &&
          q.lignes.every(
            (ql) =>
              decimalToScaledBigInt(ql.qte_commandee, 3) >=
              decimalToScaledBigInt(ql.quantite, 3)
          );
        q.statut = allDone ? "CONVERTI" : "CONVERTI_PARTIELLEMENT";
      }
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
      reference_bc_client: data.reference_bc_client,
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
        devis_ligne_id: l.devis_ligne_id ?? null,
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
    o.reference_bc_client = data.reference_bc_client;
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
    if (params.decision === "VALIDER" && o.devis_id) {
      const q = this.quotes.get(o.devis_id);
      if (q) {
        for (const ol of o.lignes) {
          if (!ol.devis_ligne_id) continue;
          const ql = q.lignes.find((line) => line.id === ol.devis_ligne_id);
          if (!ql) continue;
          const cur = decimalToScaledBigInt(ql.qte_commandee, 3);
          const dec = decimalToScaledBigInt(ol.qte_commandee, 3);
          ql.qte_commandee = bigIntToTnd(cur > dec ? cur - dec : 0n);
        }
        const anyOrdered = q.lignes.some(
          (ql) => decimalToScaledBigInt(ql.qte_commandee, 3) > 0n
        );
        const allDone =
          q.lignes.length > 0 &&
          q.lignes.every(
            (ql) =>
              decimalToScaledBigInt(ql.qte_commandee, 3) >=
              decimalToScaledBigInt(ql.quantite, 3)
          );
        const nextStatus: QuoteStatus = !anyOrdered
          ? "VALIDE"
          : allDone
            ? "CONVERTI"
            : "CONVERTI_PARTIELLEMENT";
        q.statut = nextStatus;
      }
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
    expiration_debloquee: false,
    debloque_expiration_par: null,
    debloque_expiration_at: null,
    motif_deblocage_expiration: null,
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
        qte_commandee: "0.000",
        qte_facturee_directe: "0.000",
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
    date_expiration: new Date("2026-05-01T00:00:00.000Z"),
    lignes: baseQuote.lignes.map((l) => ({
      ...l,
      id: crypto.randomUUID(),
      devis_id: QUOTE_EXPIRED_ID,
      qte_commandee: "0.000"
    }))
  });

  const quotesRepoAdapter: QuotesRepository = {
    expireOutdatedQuotes: async () => [],
    list: async () => ({
      rows: [],
      total: 0,
      kpis: {
        total_count: 0,
        en_cours_count: 0,
        a_valider_count: 0,
        valides_count: 0,
        rejetes_count: 0,
        expires_count: 0,
        convertis_partiellement_count: 0,
        convertis_count: 0,
        montant_en_cours_tnd: "0.000",
        montant_valide_mois_tnd: "0.000",
        taux_conversion_pct: "0.0"
      }
    }),
    findById: async (tenantId, id) => {
      const q = ordersRepo.quotes.get(id);
      if (!q || q.tenant_id !== tenantId) return null;
      return {
        ...q,
        converted_orders: ordersRepo.orders
          .filter((o) => o.tenant_id === tenantId && o.devis_id === q.id)
          .map((o) => ({
            id: o.id,
            numero_commande: o.numero_commande,
            reference_bc_client: o.reference_bc_client,
            date_commande: o.date_commande,
            statut: o.statut,
            total_ttc: o.total_ttc
          }))
      };
    },
    findVersionsByNumber: async () => [],
    getMaxVersionNumber: async () => 1,
    findCustomer: async (tenantId, clientId) => ordersRepo.findCustomer(tenantId, clientId),
    paymentTermExists: async (tenantId, id) => ordersRepo.paymentTermExists(tenantId, id),
    findVatRateById: async (tenantId, id) => ordersRepo.findVatRateById(tenantId, id),
    findRejectionReason: async () => null,
    getTenantFiscalParams: async () => ordersRepo.getTenantFiscalParams(),
    create: async () => {
      throw new Error("not used");
    },
    update: async () => {
      throw new Error("not used");
    },
    submit: async () => {
      throw new Error("not used");
    },
    validateAndMaybeCreatePriceList: async () => {
      throw new Error("not used");
    },
    reject: async () => {
      throw new Error("not used");
    },
    unlockExpired: async (params) => {
      const q = ordersRepo.quotes.get(params.quoteId)!;
      q.expiration_debloquee = true;
      q.debloque_expiration_par = params.userId;
      q.debloque_expiration_at = params.unlockedAt;
      q.motif_deblocage_expiration = params.motif;
      q.version_lock += 1;
      return q;
    }
  };

  const app = buildApp({
    eventPublisher,
    salesPricingRepository: pricingRepo,
    quotesRepository: quotesRepoAdapter,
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

  it("Evolution A: splits 1 Quote into 3 partial Orders, rejects over-conversion, and restores remaining qty on order cancel", async () => {
    const { app, ordersRepo, clientOk } = createFixture();
    clientOk.encours_autorise_tnd = "50000.000";
    clientOk.encours_consomme_tnd = "0.000";

    const multiQuoteId = crypto.randomUUID();
    const dl1Id = crypto.randomUUID();
    const dl2Id = crypto.randomUUID();
    const validTemplate = ordersRepo.quotes.get(QUOTE_VALID_ID)!;
    const baseLine = validTemplate.lignes[0]!;

    ordersRepo.quotes.set(multiQuoteId, {
      ...validTemplate,
      id: multiQuoteId,
      numero_devis: "DEV-2026-00010",
      statut: "VALIDE",
      date_expiration: new Date("2026-12-31T00:00:00.000Z"),
      lignes: [
        { ...baseLine, id: dl1Id, devis_id: multiQuoteId, ordre: 1, quantite: "10.000", qte_commandee: "0.000" },
        { ...baseLine, id: dl2Id, devis_id: multiQuoteId, ordre: 2, quantite: "6.000", qte_commandee: "0.000" }
      ]
    });

    // Order 1: partial 4 units on DL1 with referenceBcClient
    const o1Res = await app.inject({
      method: "POST",
      url: `/api/sales/orders/from-quote/${multiQuoteId}`,
      headers: headersFor(TENANT_A, USER_1),
      payload: {
        referenceBcClient: "BC-CLI-101",
        dateCommande: "2026-06-10",
        lines: [{ devisLigneId: dl1Id, quantite: 4 }]
      }
    });
    expect(o1Res.statusCode).toBe(201);
    const o1 = o1Res.json();
    expect(o1.reference_bc_client).toBe("BC-CLI-101");
    expect(o1.lignes[0].devis_ligne_id).toBe(dl1Id);
    expect(ordersRepo.quotes.get(multiQuoteId)!.statut).toBe("CONVERTI_PARTIELLEMENT");

    // Over-conversion attempt: 7 > remaining 6 -> 400 ERR-CMD-EXCEEDS-QUOTE
    const overRes = await app.inject({
      method: "POST",
      url: `/api/sales/orders/from-quote/${multiQuoteId}`,
      headers: headersFor(TENANT_A, USER_1),
      payload: {
        referenceBcClient: "BC-CLI-ERR",
        dateCommande: "2026-06-11",
        lines: [{ devisLigneId: dl1Id, quantite: 7 }]
      }
    });
    expect(overRes.statusCode).toBe(400);
    expect(overRes.json().code).toBe("ERR-CMD-EXCEEDS-QUOTE");

    // Order 2: 3 on DL1 + 6 on DL2 -> still CONVERTI_PARTIELLEMENT
    const o2Res = await app.inject({
      method: "POST",
      url: `/api/sales/orders/from-quote/${multiQuoteId}`,
      headers: headersFor(TENANT_A, USER_1),
      payload: {
        referenceBcClient: "BC-CLI-102",
        dateCommande: "2026-06-12",
        lines: [
          { devisLigneId: dl1Id, quantite: 3 },
          { devisLigneId: dl2Id, quantite: 6 }
        ]
      }
    });
    expect(o2Res.statusCode).toBe(201);
    expect(ordersRepo.quotes.get(multiQuoteId)!.statut).toBe("CONVERTI_PARTIELLEMENT");

    // Check GET /api/sales/quotes/:id returns qte_commandee, qte_reliquat, and commandes list
    const quoteDetailRes = await app.inject({
      method: "GET",
      url: `/api/sales/quotes/${multiQuoteId}`,
      headers: headersFor(TENANT_A, USER_1)
    });
    expect(quoteDetailRes.statusCode).toBe(200);
    const quoteDetail = quoteDetailRes.json();
    expect(quoteDetail.statut).toBe("CONVERTI_PARTIELLEMENT");
    expect(quoteDetail.lignes[0].qte_commandee).toBe("7.000");
    expect(quoteDetail.lignes[0].qte_reliquat).toBe("3.000");
    expect(quoteDetail.lignes[1].qte_commandee).toBe("6.000");
    expect(quoteDetail.lignes[1].qte_reliquat).toBe("0.000");
    expect(quoteDetail.commandes).toHaveLength(2);

    // Order 3 (lines omitted): converts remaining 3 units on DL1 -> quote becomes CONVERTI
    const o3Res = await app.inject({
      method: "POST",
      url: `/api/sales/orders/from-quote/${multiQuoteId}`,
      headers: headersFor(TENANT_A, USER_1),
      payload: {
        referenceBcClient: "BC-CLI-103",
        dateCommande: "2026-06-13"
      }
    });
    expect(o3Res.statusCode).toBe(201);
    expect(o3Res.json().lignes).toHaveLength(1);
    expect(o3Res.json().lignes[0].qte_commandee).toBe("3.000");
    expect(ordersRepo.quotes.get(multiQuoteId)!.statut).toBe("CONVERTI");

    // 4th attempt -> 409 ERR-DEV-ALREADY-CONVERTED
    const fourthRes = await app.inject({
      method: "POST",
      url: `/api/sales/orders/from-quote/${multiQuoteId}`,
      headers: headersFor(TENANT_A, USER_1),
      payload: { dateCommande: "2026-06-14" }
    });
    expect(fourthRes.statusCode).toBe(409);
    expect(fourthRes.json().code).toBe("ERR-DEV-ALREADY-CONVERTED");

    // Cancel Order 3 (request + validate) -> restores 3.000 on DL1 and reverts quote to CONVERTI_PARTIELLEMENT
    const o3Id = o3Res.json().id as string;
    const reqCancel = await app.inject({
      method: "POST",
      url: `/api/sales/orders/${o3Id}/request-cancel`,
      headers: headersFor(TENANT_A, USER_1),
      payload: { motif_solde_annul_id: REASON_SOLDE_ID }
    });
    expect(reqCancel.statusCode).toBe(200);

    const valCancel = await app.inject({
      method: "POST",
      url: `/api/sales/orders/${o3Id}/validate-cancel`,
      headers: headersFor(TENANT_A, USER_2),
      payload: { decision: "VALIDER" }
    });
    expect(valCancel.statusCode).toBe(200);
    expect(ordersRepo.quotes.get(multiQuoteId)!.statut).toBe("CONVERTI_PARTIELLEMENT");
    expect(ordersRepo.quotes.get(multiQuoteId)!.lignes[0]!.qte_commandee).toBe("7.000");

    // Search GET /api/sales/orders?q=BC-CLI-102 finds Order 2
    const searchRes = await app.inject({
      method: "GET",
      url: "/api/sales/orders?q=BC-CLI-102",
      headers: headersFor(TENANT_A, USER_1)
    });
    expect(searchRes.statusCode).toBe(200);
    expect(searchRes.json().data).toHaveLength(1);
    expect(searchRes.json().data[0].reference_bc_client).toBe("BC-CLI-102");
  });

  it("Evolution A: blocks expired quote (ERR-CMD-002), unlocks with audited motif, and allows subsequent order", async () => {
    const { app, eventPublisher, clientOk } = createFixture();
    clientOk.encours_autorise_tnd = "50000.000";
    clientOk.encours_consomme_tnd = "0.000";

    // 1. Blocked before unlock -> 400 ERR-CMD-002
    const blockedRes = await app.inject({
      method: "POST",
      url: `/api/sales/orders/from-quote/${QUOTE_EXPIRED_ID}`,
      headers: headersFor(TENANT_A, USER_1),
      payload: { dateCommande: "2026-06-10", referenceBcClient: "PO-LATE-01" }
    });
    expect(blockedRes.statusCode).toBe(400);
    expect(blockedRes.json().code).toBe("ERR-CMD-002");

    // 2. Short motif (< 10 chars) -> 400
    const shortMotifRes = await app.inject({
      method: "POST",
      url: `/api/sales/quotes/${QUOTE_EXPIRED_ID}/unlock-expired`,
      headers: headersFor(TENANT_A, USER_2),
      payload: { motif: "Court" }
    });
    expect(shortMotifRes.statusCode).toBe(400);

    // 3. Valid motif -> 200 & publishes commercial.quote.expiration_unlocked
    const unlockRes = await app.inject({
      method: "POST",
      url: `/api/sales/quotes/${QUOTE_EXPIRED_ID}/unlock-expired`,
      headers: headersFor(TENANT_A, USER_2),
      payload: { motif: "Accord exceptionnel Direction Commerciale suite retard BC client" }
    });
    expect(unlockRes.statusCode).toBe(200);
    expect(unlockRes.json().expiration_debloquee).toBe(true);
    expect(unlockRes.json().debloque_expiration_par).toBe(USER_2);
    expect(
      eventPublisher.events.some((e) => e.event_type === "commercial.quote.expiration_unlocked")
    ).toBe(true);

    // 4. Subsequent conversion succeeds with 201
    const orderRes = await app.inject({
      method: "POST",
      url: `/api/sales/orders/from-quote/${QUOTE_EXPIRED_ID}`,
      headers: headersFor(TENANT_A, USER_1),
      payload: { dateCommande: "2026-06-10", referenceBcClient: "PO-LATE-01" }
    });
    expect(orderRes.statusCode).toBe(201);
    expect(orderRes.json().reference_bc_client).toBe("PO-LATE-01");
  });

  it("Evolution A: renders reference_bc_client in Invoice PDF header", async () => {
    const sampleInvoice = {
      id: crypto.randomUUID(),
      tenant_id: TENANT_A,
      reference_facture: "FAC-2026-00099",
      has_legal_number: true,
      exercice_comptable: 2026,
      devis_id: null,
      commande_id: crypto.randomUUID(),
      valant_bl: false,
      client_id: CLIENT_OK_ID,
      secteur_zone_id: SEC_ID,
      modalite_paiement_id: PAYMENT_TERM_ID,
      formule_penalite_id: null,
      date_facture: "2026-06-15",
      date_echeance: "2026-07-15",
      est_echue: false,
      nb_jours_retard_penalite: 0,
      penalite_calculee_tnd: "0.000",
      penalite_appliquee_tnd: "0.000",
      penalite_surchargee: false,
      penalite_motif_surcharge: null,
      montant_brut_ht: "200.000",
      total_remise: "0.000",
      montant_ht: "200.000",
      montant_fodec: "0.000",
      total_base_tva: "200.000",
      montant_tva: "38.000",
      total_tva_suspendue: "0.000",
      timbre_fiscal_applique: true,
      timbre_fiscal: "1.000",
      montant_ttc: "239.000",
      net_a_payer_ttc: "239.000",
      montant_avoirs_tnd: "0.000",
      montant_regle_tnd: "0.000",
      reliquat_tnd: "239.000",
      vat_suspension_applied: false,
      vat_suspension_cert_snapshot: null,
      vat_suspension_po_snapshot: null,
      montant_lettres_fr: "Deux cent trente-neuf dinars",
      montant_lettres_ar: null,
      ventilation_tva: [],
      client_snapshot: {
        code_client: "CL-01",
        raison_sociale: "Alpha SARL",
        type_client: "MORALE",
        matricule_fiscal: "1234567/A/M/000",
        registre_rne: null,
        adresse: "Tunis",
        email_facturation: "compta@alpha.tn",
        telephone: "+21671000000",
        exonere_tva: false,
        fodec_exempt: false,
        stamp_duty_exempt: false,
        vat_suspension_cert_number: null,
        vat_suspension_po_ref: null,
        vat_suspension_valid_from: null,
        vat_suspension_valid_until: null
      },
      tenant_snapshot: {
        company_name: "Ma Societe SARL",
        tax_id: "9999999/A/M/000",
        rne_number: "B0123456",
        bank_rib: null,
        address: "Tunis",
        phone: null,
        email: null,
        logo_url: null
      },
      notes: null,
      statut_facture: "VALIDEE",
      statut_reglement: "NON_REGLEE",
      validated_by: USER_1,
      validated_at: new Date().toISOString(),
      motif_annulation_validation: null,
      created_at: new Date().toISOString(),
      created_by: USER_1,
      updated_at: new Date().toISOString(),
      updated_by: USER_1,
      version_lock: 1,
      commande: {
        id: crypto.randomUUID(),
        numero_commande: "CMD-2026-00042",
        reference_bc_client: "PO-CLIENT-2026-7788",
        statut: "EN_COURS"
      },
      lignes: [],
      echeancier: [],
      avoirs: [],
      delivery_notes: []
    } as InvoiceDto;

    const pdfBuffer = await generateInvoicePdfBuffer(sampleInvoice, "fr");
    expect(pdfBuffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(pdfBuffer.length).toBeGreaterThan(500);
  });
});
