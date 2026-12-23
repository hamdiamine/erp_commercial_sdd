import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildApp } from "../../app.js";
import type {
  DeliveryNoteStatus,
  DeliveryNoteType,
  InvoiceStatus,
  OrderStatus,
  QuoteStatus
} from "../../generated/prisma/index.js";
import { AppError } from "../../lib/errors.js";
import { InMemoryCommercialEventPublisher } from "../../lib/kafka.js";
import {
  formatInvoiceNumber,
  millimesBigIntToTndString,
  tndStringToMillimesBigInt,
  type CancelValidationAtomicParams,
  type CreateInvoiceData,
  type DeliveryNoteForInvoicingRecord,
  type InvoiceArticleMeta,
  type InvoiceCustomerSummaryRecord,
  type InvoicePaymentTermRecord,
  type InvoiceRecord,
  type InvoicesRepository,
  type InvoiceTenantSnapshot,
  type ListInvoicesParams,
  type OrderForInvoicingRecord,
  type OrderLineForInvoicingLookupRecord,
  type QuoteForInvoicingRecord,
  type UninvoicedDeliveryNoteLineForOrderRecord,
  type UpdateInvoiceData,
  type ValidateInvoiceAtomicParams
} from "../invoices/invoices.repository.js";
import type { QuoteVatRateRecord } from "../quotes/quotes.repository.js";
import type { SalesPricingRepository } from "../sales-pricing/sales-pricing.repository.js";
import {
  formatCreditNoteNumber,
  type CreateCreditNoteData,
  type CreditNoteArticleRecord,
  type CreditNoteKpisRecord,
  type CreditNoteListFilter,
  type CreditNoteReasonRecord,
  type CreditNoteRecord,
  type CreditNotesRepository,
  type InvoiceForCreditNoteRecord,
  type ReopenCreditNoteSourcesResult,
  type ReopenSourcesAtomicParams,
  type ReopenSourcesAtomicResult,
  type UpdateCreditNoteData,
  type ValidateCreditNoteAtomicParams,
  type ValidateCreditNoteAtomicResult
} from "./credit-notes.repository.js";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const CLIENT_1 = "33333333-3333-4333-8333-333333333331";
const SECTOR_1 = "44444444-4444-4444-8444-444444444441";
const PAY_TERM_1 = "55555555-5555-4555-8555-555555555551";
const MOTIF_1 = "66666666-6666-4666-8666-666666666661";
const VAT_19 = "77777777-7777-4777-8777-777777777771";
const ART_1 = "88888888-8888-4888-8888-888888888881";
const ART_2 = "88888888-8888-4888-8888-888888888882";

const QUOTE_1 = "91111111-1111-4111-8111-111111111111";
const QUOTE_LINE_1 = "91111111-1111-4111-8111-111111111112";
const QUOTE_2 = "91111111-1111-4111-8111-111111111121";
const QUOTE_LINE_2 = "91111111-1111-4111-8111-111111111122";
const CMD_1 = "92222222-2222-4222-8222-222222222221";
const CMD_2 = "92222222-2222-4222-8222-222222222222";
const CMD_LINE_1 = "93333333-3333-4333-8333-333333333331";
const CMD_LINE_2 = "93333333-3333-4333-8333-333333333332";

interface StoredQuote {
  id: string;
  tenant_id: string;
  numero_devis: string;
  version_num: number;
  client_id: string;
  modalite_paiement_id: string;
  date_expiration: Date;
  expiration_debloquee: boolean;
  statut: QuoteStatus;
  lignes: Array<{
    id: string;
    devis_id: string;
    ordre: number;
    article_id: string;
    code_article_snapshot: string;
    designation_snapshot_fr: string;
    designation_snapshot_ar: string | null;
    designation_complementaire: string | null;
    unite_code_snapshot: string;
    quantite: string;
    qte_commandee: string;
    qte_facturee_directe: string;
    prix_unitaire_ht: string;
    tarif_source: "TARIF_GLOBAL";
    tarif_source_id: string | null;
    discount_type: "PERCENT";
    taux_remise_pct: string;
    remise_fixe_tnd: string;
    remise_depasse_plafond: boolean;
    soumis_fodec: boolean;
    tva_id: string;
    tva_code_snapshot: string;
    taux_tva_theorique: string;
    taux_tva_effectif: string;
  }>;
}

const BL_1 = "94444444-4444-4444-8444-444444444441";
const BL_2 = "94444444-4444-4444-8444-444444444442";
const BL_3 = "94444444-4444-4444-8444-444444444443";
const BL_LINE_1 = "95555555-5555-4555-8555-555555555551";
const BL_LINE_2 = "95555555-5555-4555-8555-555555555552";
const BL_LINE_3 = "95555555-5555-4555-8555-555555555553";

interface StoredOrder {
  id: string;
  tenant_id: string;
  devis_id: string | null;
  numero_commande: string;
  reference_bc_client: string | null;
  client_id: string;
  statut: OrderStatus;
  lignes: Array<{
    id: string;
    commande_id: string;
    article_id: string;
    qte_commandee: string;
    qte_livree: string;
    qte_facturee: string;
    qte_soldee: string;
    montant_ttc: string;
  }>;
}

interface StoredDeliveryNote {
  id: string;
  tenant_id: string;
  numero_bl: string;
  date_livraison: Date;
  type_document: DeliveryNoteType;
  statut: DeliveryNoteStatus;
  commande_id: string | null;
  client_id: string;
  secteur_zone_id: string;
  lignes: Array<{
    id: string;
    bon_livraison_id: string;
    commande_ligne_id: string | null;
    ordre: number;
    article_id: string;
    code_article_snapshot: string;
    designation_snapshot_fr: string;
    designation_snapshot_ar: string | null;
    designation_complementaire: string | null;
    unite_code_snapshot: string;
    qte_livree: string;
    qte_facturee: string;
    prix_unitaire_ht: string;
    tarif_source: "TARIF_GLOBAL";
    tarif_source_id: string | null;
    discount_type: "PERCENT";
    taux_remise_pct: string;
    remise_fixe_tnd: string;
    soumis_fodec: boolean;
    tva_id: string;
    tva_code_snapshot: string;
    taux_tva_theorique: string;
    taux_tva_effectif: string;
    montant_ttc: string;
  }>;
}

/**
 * Shared in-memory store backing both InvoicesRepository and CreditNotesRepository,
 * reproducing the exact SQL invariant formula from spec.md §5.2 & §5.5.
 */
class SharedSalesFlowStore {
  customers = new Map<string, InvoiceCustomerSummaryRecord>();
  paymentTerms = new Map<string, InvoicePaymentTermRecord>();
  vatRates = new Map<string, QuoteVatRateRecord>();
  articles = new Map<string, CreditNoteArticleRecord>();
  reasons = new Map<string, CreditNoteReasonRecord>();
  quotes = new Map<string, StoredQuote>();
  orders = new Map<string, StoredOrder>();
  deliveryNotes = new Map<string, StoredDeliveryNote>();
  invoices = new Map<string, InvoiceRecord>();
  creditNotes = new Map<string, CreditNoteRecord>();
  sequences = new Map<string, number>();

  constructor() {
    this.customers.set(`${TENANT_A}:${CLIENT_1}`, {
      id: CLIENT_1,
      code_client: "CL-01",
      raison_sociale: "Société Atlas Distribution SARL",
      type_client: "MORALE",
      matricule_fiscal: "1234567/A/M/000",
      registre_rne: "B01234562020",
      adresse: "Tunis",
      email_facturation: "compta@atlas.tn",
      telephone: "+21671000000",
      categorie_client_id: "33333333-3333-4333-8333-333333333399",
      secteur_zone_id: SECTOR_1,
      modalite_paiement_id: PAY_TERM_1,
      statut: "ACTIF",
      encours_autorise_tnd: "50000.000",
      encours_consomme_tnd: "0.000",
      exonere_tva: false,
      fodec_exempt: false,
      stamp_duty_exempt: false,
      vat_suspension_cert_number: null,
      vat_suspension_po_ref: null,
      vat_suspension_valid_from: null,
      vat_suspension_valid_until: null
    });

    this.paymentTerms.set(`${TENANT_A}:${PAY_TERM_1}`, {
      id: PAY_TERM_1,
      code: "NET30",
      libelle_fr: "30 jours net",
      libelle_ar: null,
      nb_jours: 30,
      fin_de_mois: false,
      nb_echeances: 1,
      tranches_json: [{ pct: 100, jours: 30 }]
    });

    this.vatRates.set(`${TENANT_A}:${VAT_19}`, {
      id: VAT_19,
      code: "TVA-19",
      taux: "19.00"
    });

    this.articles.set(`${TENANT_A}:${ART_1}`, {
      id: ART_1,
      code: "ART-01",
      designation_fr: "Routeur Industriel",
      designation_ar: "موجه صناعي",
      unite_code: "U",
      soumis_fodec: false
    });

    this.articles.set(`${TENANT_A}:${ART_2}`, {
      id: ART_2,
      code: "ART-02",
      designation_fr: "Switch Manageable 24P",
      designation_ar: "مبدل شبكة",
      unite_code: "U",
      soumis_fodec: false
    });

    this.reasons.set(`${TENANT_A}:${MOTIF_1}`, {
      id: MOTIF_1,
      code: "CORR-REGROUP",
      categorie_usage: "MOTIF_RECLAMATION",
      libelle_fr: "Correction / Regroupement de factures",
      libelle_ar: "تصحيح / تجميع فواتير",
      statut: "ACTIF"
    });
  }

  recomputeEncours(tenantId: string, clientId: string): string {
    let ordersMillimes = 0n;
    for (const order of this.orders.values()) {
      if (order.tenant_id !== tenantId || order.client_id !== clientId) continue;
      if (!["EN_COURS", "LIVREE_PARTIELLEMENT", "LIVREE"].includes(order.statut)) continue;
      for (const line of order.lignes) {
        const cmdMilli = tndStringToMillimesBigInt(line.qte_commandee);
        const facMilli = tndStringToMillimesBigInt(line.qte_facturee);
        const solMilli = tndStringToMillimesBigInt(line.qte_soldee);
        const rem = cmdMilli - facMilli - solMilli;
        if (rem > 0n && cmdMilli > 0n) {
          const lineTtc = tndStringToMillimesBigInt(line.montant_ttc);
          ordersMillimes += (lineTtc * rem * 2n + cmdMilli) / (2n * cmdMilli);
        }
      }
    }

    let directBlMillimes = 0n;
    for (const bl of this.deliveryNotes.values()) {
      if (bl.tenant_id !== tenantId || bl.client_id !== clientId) continue;
      if (!["VALIDE", "FACTURE_PARTIELLEMENT"].includes(bl.statut)) continue;
      for (const line of bl.lignes) {
        if (line.commande_ligne_id !== null) continue;
        const livMilli = tndStringToMillimesBigInt(line.qte_livree);
        const facMilli = tndStringToMillimesBigInt(line.qte_facturee);
        const rem = livMilli - facMilli;
        if (rem > 0n && livMilli > 0n) {
          const lineTtc = tndStringToMillimesBigInt(line.montant_ttc);
          directBlMillimes += (lineTtc * rem * 2n + livMilli) / (2n * livMilli);
        }
      }
    }

    let invoicesMillimes = 0n;
    for (const inv of this.invoices.values()) {
      if (inv.tenant_id !== tenantId || inv.client_id !== clientId) continue;
      if (inv.statut_facture !== "VALIDEE") continue;
      invoicesMillimes += tndStringToMillimesBigInt(inv.reliquat_tnd);
    }

    const total = millimesBigIntToTndString(ordersMillimes + directBlMillimes + invoicesMillimes);
    const customer = this.customers.get(`${tenantId}:${clientId}`);
    if (customer) {
      customer.encours_consomme_tnd = total;
    }
    return total;
  }

  seedTerrainScenario(): void {
    // 1 Quote -> 2 Orders (CMD_1: 10 x 100 HT = 1190 TTC; CMD_2: 5 x 200 HT = 1190 TTC)
    this.orders.set(`${TENANT_A}:${CMD_1}`, {
      id: CMD_1,
      tenant_id: TENANT_A,
      devis_id: QUOTE_1,
      numero_commande: "CMD-2026-00001",
      reference_bc_client: "BC-CLI-001",
      client_id: CLIENT_1,
      statut: "LIVREE",
      lignes: [
        {
          id: CMD_LINE_1,
          commande_id: CMD_1,
          article_id: ART_1,
          qte_commandee: "10.000",
          qte_livree: "10.000",
          qte_facturee: "0.000",
          qte_soldee: "0.000",
          montant_ttc: "1190.000"
        }
      ]
    });

    this.orders.set(`${TENANT_A}:${CMD_2}`, {
      id: CMD_2,
      tenant_id: TENANT_A,
      devis_id: QUOTE_1,
      numero_commande: "CMD-2026-00002",
      reference_bc_client: "BC-CLI-002",
      client_id: CLIENT_1,
      statut: "LIVREE",
      lignes: [
        {
          id: CMD_LINE_2,
          commande_id: CMD_2,
          article_id: ART_2,
          qte_commandee: "5.000",
          qte_livree: "5.000",
          qte_facturee: "0.000",
          qte_soldee: "0.000",
          montant_ttc: "1190.000"
        }
      ]
    });

    // 3 validated BLs delivering 100% of CMD_1 (4 + 6) and CMD_2 (5)
    this.deliveryNotes.set(`${TENANT_A}:${BL_1}`, {
      id: BL_1,
      tenant_id: TENANT_A,
      numero_bl: "BL-2026-00001",
      date_livraison: new Date("2026-06-02T00:00:00.000Z"),
      type_document: "BON_LIVRAISON",
      statut: "VALIDE",
      commande_id: CMD_1,
      client_id: CLIENT_1,
      secteur_zone_id: SECTOR_1,
      lignes: [
        {
          id: BL_LINE_1,
          bon_livraison_id: BL_1,
          commande_ligne_id: CMD_LINE_1,
          ordre: 1,
          article_id: ART_1,
          code_article_snapshot: "ART-01",
          designation_snapshot_fr: "Routeur Industriel",
          designation_snapshot_ar: "موجه صناعي",
          designation_complementaire: null,
          unite_code_snapshot: "U",
          qte_livree: "4.000",
          qte_facturee: "0.000",
          prix_unitaire_ht: "100.000",
          tarif_source: "TARIF_GLOBAL",
          tarif_source_id: null,
          discount_type: "PERCENT",
          taux_remise_pct: "0.00",
          remise_fixe_tnd: "0.000",
          soumis_fodec: false,
          tva_id: VAT_19,
          tva_code_snapshot: "TVA-19",
          taux_tva_theorique: "19.00",
          taux_tva_effectif: "19.00",
          montant_ttc: "476.000"
        }
      ]
    });

    this.deliveryNotes.set(`${TENANT_A}:${BL_2}`, {
      id: BL_2,
      tenant_id: TENANT_A,
      numero_bl: "BL-2026-00002",
      date_livraison: new Date("2026-06-03T00:00:00.000Z"),
      type_document: "BON_LIVRAISON",
      statut: "VALIDE",
      commande_id: CMD_1,
      client_id: CLIENT_1,
      secteur_zone_id: SECTOR_1,
      lignes: [
        {
          id: BL_LINE_2,
          bon_livraison_id: BL_2,
          commande_ligne_id: CMD_LINE_1,
          ordre: 1,
          article_id: ART_1,
          code_article_snapshot: "ART-01",
          designation_snapshot_fr: "Routeur Industriel",
          designation_snapshot_ar: "موجه صناعي",
          designation_complementaire: null,
          unite_code_snapshot: "U",
          qte_livree: "6.000",
          qte_facturee: "0.000",
          prix_unitaire_ht: "100.000",
          tarif_source: "TARIF_GLOBAL",
          tarif_source_id: null,
          discount_type: "PERCENT",
          taux_remise_pct: "0.00",
          remise_fixe_tnd: "0.000",
          soumis_fodec: false,
          tva_id: VAT_19,
          tva_code_snapshot: "TVA-19",
          taux_tva_theorique: "19.00",
          taux_tva_effectif: "19.00",
          montant_ttc: "714.000"
        }
      ]
    });

    this.deliveryNotes.set(`${TENANT_A}:${BL_3}`, {
      id: BL_3,
      tenant_id: TENANT_A,
      numero_bl: "BL-2026-00003",
      date_livraison: new Date("2026-06-04T00:00:00.000Z"),
      type_document: "BON_LIVRAISON",
      statut: "VALIDE",
      commande_id: CMD_2,
      client_id: CLIENT_1,
      secteur_zone_id: SECTOR_1,
      lignes: [
        {
          id: BL_LINE_3,
          bon_livraison_id: BL_3,
          commande_ligne_id: CMD_LINE_2,
          ordre: 1,
          article_id: ART_2,
          code_article_snapshot: "ART-02",
          designation_snapshot_fr: "Switch Manageable 24P",
          designation_snapshot_ar: "مبدل شبكة",
          designation_complementaire: null,
          unite_code_snapshot: "U",
          qte_livree: "5.000",
          qte_facturee: "0.000",
          prix_unitaire_ht: "200.000",
          tarif_source: "TARIF_GLOBAL",
          tarif_source_id: null,
          discount_type: "PERCENT",
          taux_remise_pct: "0.00",
          remise_fixe_tnd: "0.000",
          soumis_fodec: false,
          tva_id: VAT_19,
          tva_code_snapshot: "TVA-19",
          taux_tva_theorique: "19.00",
          taux_tva_effectif: "19.00",
          montant_ttc: "1190.000"
        }
      ]
    });

    this.recomputeEncours(TENANT_A, CLIENT_1);
  }
}

class InMemoryIntegratedInvoicesRepository implements InvoicesRepository {
  constructor(private readonly store: SharedSalesFlowStore) {}

  async list(_params: ListInvoicesParams) {
    return {
      items: [],
      total: 0,
      kpis: {
        en_cours_count: 0,
        en_validation_count: 0,
        ca_valide_mois_ttc: "0.000",
        reliquat_impaye_echu_tnd: "0.000",
        annulees_par_avoir_count: 0
      }
    };
  }
  async findById(tenantId: string, id: string): Promise<InvoiceRecord | null> {
    const found = this.store.invoices.get(id);
    if (!found || found.tenant_id !== tenantId) return null;
    return found;
  }
  async findCustomerById(tenantId: string, customerId: string) {
    return this.store.customers.get(`${tenantId}:${customerId}`) ?? null;
  }
  async findPaymentTermById(tenantId: string, paymentTermId: string) {
    return this.store.paymentTerms.get(`${tenantId}:${paymentTermId}`) ?? null;
  }
  async findPenaltyFormulaById() {
    return null;
  }
  async findOrderForInvoicing(
    tenantId: string,
    orderId: string
  ): Promise<OrderForInvoicingRecord | null> {
    const order = this.store.orders.get(`${tenantId}:${orderId}`);
    if (!order) return null;
    const customer = this.store.customers.get(`${tenantId}:${order.client_id}`)!;
    return {
      id: order.id,
      tenant_id: order.tenant_id,
      numero_commande: order.numero_commande,
      client_id: order.client_id,
      secteur_zone_id: customer.secteur_zone_id,
      modalite_paiement_id: PAY_TERM_1,
      formule_penalite_id: null,
      statut: order.statut,
      lignes: order.lignes.map((l, idx) => {
        const art = this.store.articles.get(`${tenantId}:${l.article_id}`)!;
        return {
          id: l.id,
          ordre: idx + 1,
          article_id: l.article_id,
          code_article_snapshot: art.code,
          designation_snapshot_fr: art.designation_fr,
          designation_snapshot_ar: art.designation_ar,
          designation_complementaire: null,
          unite_code_snapshot: art.unite_code,
          qte_commandee: l.qte_commandee,
          qte_livree: l.qte_livree,
          qte_facturee: l.qte_facturee,
          qte_soldee: l.qte_soldee,
          prix_unitaire_ht: l.article_id === ART_2 ? "200.000" : "100.000",
          tarif_source: "TARIF_GLOBAL",
          tarif_source_id: null,
          discount_type: "PERCENT",
          taux_remise_pct: "0.00",
          remise_fixe_tnd: "0.000",
          remise_depasse_plafond: false,
          soumis_fodec: false,
          tva_id: VAT_19,
          tva_code_snapshot: "TVA-19",
          taux_tva_theorique: "19.00",
          taux_tva_effectif: "19.00",
          montant_ttc: l.montant_ttc
        };
      })
    };
  }
  async findQuoteForInvoicing(
    tenantId: string,
    quoteId: string
  ): Promise<QuoteForInvoicingRecord | null> {
    const q = this.store.quotes.get(`${tenantId}:${quoteId}`);
    if (!q) return null;
    return {
      id: q.id,
      tenant_id: q.tenant_id,
      numero_devis: q.numero_devis,
      version_num: q.version_num,
      client_id: q.client_id,
      modalite_paiement_id: q.modalite_paiement_id,
      date_devis: new Date("2026-06-01T00:00:00.000Z"),
      date_expiration: q.date_expiration,
      expiration_debloquee: q.expiration_debloquee,
      statut: q.statut,
      notes: null,
      lignes: q.lignes.map((l) => ({ ...l }))
    };
  }
  async createFromQuoteAtomic(
    data: CreateInvoiceData,
    quoteId: string
  ): Promise<InvoiceRecord> {
    const q = this.store.quotes.get(`${data.tenant_id}:${quoteId}`)!;
    for (const line of data.lignes) {
      if (!line.devis_ligne_id) continue;
      const ql = q.lignes.find((l) => l.id === line.devis_ligne_id)!;
      const cur = tndStringToMillimesBigInt(ql.qte_facturee_directe);
      const add = tndStringToMillimesBigInt(line.quantite);
      ql.qte_facturee_directe = millimesBigIntToTndString(cur + add);
    }
    const allConverted = q.lignes.every((l) => {
      const qte = tndStringToMillimesBigInt(l.quantite);
      const cmd = tndStringToMillimesBigInt(l.qte_commandee);
      const fac = tndStringToMillimesBigInt(l.qte_facturee_directe);
      return qte - cmd - fac <= 0n;
    });
    q.statut = allConverted ? "CONVERTI" : "CONVERTI_PARTIELLEMENT";
    return this.create(data);
  }
  async findDeliveryNotesForInvoicing(
    tenantId: string,
    deliveryNoteIds: string[]
  ): Promise<DeliveryNoteForInvoicingRecord[]> {
    const result: DeliveryNoteForInvoicingRecord[] = [];
    for (const id of deliveryNoteIds) {
      const bl = this.store.deliveryNotes.get(`${tenantId}:${id}`);
      if (!bl) continue;
      result.push({
        id: bl.id,
        tenant_id: bl.tenant_id,
        numero_bl: bl.numero_bl,
        date_livraison: bl.date_livraison,
        type_document: bl.type_document,
        statut: bl.statut,
        commande_id: bl.commande_id,
        client_id: bl.client_id,
        secteur_zone_id: bl.secteur_zone_id,
        lignes: bl.lignes.map((l) => ({ ...l }))
      });
    }
    return result;
  }
  async findUninvoicedDeliveryNoteLinesForOrder(): Promise<UninvoicedDeliveryNoteLineForOrderRecord[]> {
    return [];
  }
  async findOrderLinesByIds(
    tenantId: string,
    orderLineIds: string[]
  ): Promise<OrderLineForInvoicingLookupRecord[]> {
    const result: OrderLineForInvoicingLookupRecord[] = [];
    for (const order of this.store.orders.values()) {
      if (order.tenant_id !== tenantId) continue;
      for (const l of order.lignes) {
        if (orderLineIds.includes(l.id)) {
          result.push({
            id: l.id,
            commande_id: order.id,
            numero_commande: order.numero_commande,
            reference_bc_client: order.reference_bc_client,
            qte_commandee: l.qte_commandee,
            qte_facturee: l.qte_facturee,
            qte_soldee: l.qte_soldee,
            montant_ttc: l.montant_ttc
          });
        }
      }
    }
    return result;
  }
  async findArticlesMeta(tenantId: string, articleIds: string[]): Promise<Map<string, InvoiceArticleMeta>> {
    const map = new Map<string, InvoiceArticleMeta>();
    for (const id of articleIds) {
      const a = this.store.articles.get(`${tenantId}:${id}`);
      if (a) {
        map.set(id, {
          id: a.id,
          prix_verrouille_facture: false,
          elements_lies_ids: []
        });
      }
    }
    return map;
  }
  async findVatRateById(tenantId: string, vatId: string): Promise<QuoteVatRateRecord | null> {
    return this.store.vatRates.get(`${tenantId}:${vatId}`) ?? null;
  }
  async getTenantFiscalParams() {
    return {
      fodecRateBps: 100,
      stampDutyMillimes: 1000,
      invoiceNumberFormat: "FAC-{AAAA}-{NNNNN}"
    };
  }
  async getTenantCompanySnapshot(): Promise<InvoiceTenantSnapshot> {
    return {
      company_name: "TraceTech Tunisie",
      tax_id: "1234567/A/M/000",
      rne_number: "B123456",
      bank_rib: null,
      address: "Tunis",
      phone: null,
      email: null
    };
  }
  async create(data: CreateInvoiceData): Promise<InvoiceRecord> {
    const id = crypto.randomUUID();
    const now = new Date();
    const customer = this.store.customers.get(`${data.tenant_id}:${data.client_id}`)!;
    const payTerm = this.store.paymentTerms.get(`${data.tenant_id}:${data.modalite_paiement_id}`)!;
    const record: InvoiceRecord = {
      id,
      tenant_id: data.tenant_id,
      reference_facture: data.reference_facture,
      has_legal_number: false,
      exercice_comptable: data.exercice_comptable,
      devis_id: data.devis_id ?? null,
      commande_id: data.commande_id,
      valant_bl: data.valant_bl ?? false,
      client_id: data.client_id,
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
      reliquat_tnd: data.net_a_payer_ttc,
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
      created_at: now,
      created_by: data.user_id,
      updated_at: now,
      updated_by: data.user_id,
      version_lock: 1,
      devis: null,
      commande: null,
      client: customer,
      modalite_paiement: payTerm,
      formule_penalite: null,
      lignes: data.lignes.map((l) => ({
        ...l,
        id: crypto.randomUUID(),
        tenant_id: data.tenant_id,
        facture_id: id,
        devis_ligne_id: l.devis_ligne_id ?? null,
        bl_ligne_id: l.bl_ligne_id ?? null,
        commande_ligne_id: l.commande_ligne_id ?? null
      })),
      echeancier: [],
      delivery_notes: (data.deliveryNoteIds ?? []).map((blId: string) => {
        const bl = this.store.deliveryNotes.get(`${data.tenant_id}:${blId}`)!;
        return {
          bon_livraison_id: bl.id,
          numero_bl: bl.numero_bl,
          date_livraison: bl.date_livraison,
          type_document: bl.type_document,
          commande_id: bl.commande_id
        };
      })
    };
    this.store.invoices.set(id, record);
    return record;
  }
  async update(_tenantId: string, _id: string, _data: UpdateInvoiceData): Promise<InvoiceRecord> {
    throw new Error("Not implemented");
  }
  async updateStatus(
    _tenantId: string,
    _id: string,
    _statut: InvoiceStatus,
    _userId: string
  ): Promise<InvoiceRecord> {
    throw new Error("Not implemented");
  }
  async validateAtomic(params: ValidateInvoiceAtomicParams): Promise<InvoiceRecord> {
    const existing = this.store.invoices.get(params.invoiceId)!;
    const seqKey = `${params.tenantId}:INVOICE:${params.exerciceComptable}`;
    const nextSeq = (this.store.sequences.get(seqKey) ?? 0) + 1;
    this.store.sequences.set(seqKey, nextSeq);

    for (const item of params.orderLineQuantities) {
      for (const order of this.store.orders.values()) {
        if (order.tenant_id !== params.tenantId) continue;
        const line = order.lignes.find((l) => l.id === item.commande_ligne_id);
        if (line) {
          const cur = tndStringToMillimesBigInt(line.qte_facturee);
          line.qte_facturee = millimesBigIntToTndString(cur + item.quantite_milli);
        }
      }
    }

    if (params.deliveryNoteLineQuantities && params.deliveryNoteLineQuantities.length > 0) {
      const affectedBlIds = new Set<string>();
      for (const item of params.deliveryNoteLineQuantities) {
        for (const bl of this.store.deliveryNotes.values()) {
          if (bl.tenant_id !== params.tenantId) continue;
          const line = bl.lignes.find((l) => l.id === item.bl_ligne_id);
          if (line) {
            const cur = tndStringToMillimesBigInt(line.qte_facturee);
            line.qte_facturee = millimesBigIntToTndString(cur + item.quantite_milli);
            affectedBlIds.add(bl.id);
          }
        }
      }
      for (const blId of affectedBlIds) {
        const bl = this.store.deliveryNotes.get(`${params.tenantId}:${blId}`)!;
        const allInvoiced = bl.lignes.every(
          (l) => tndStringToMillimesBigInt(l.qte_facturee) >= tndStringToMillimesBigInt(l.qte_livree)
        );
        bl.statut = allInvoiced ? "FACTURE" : "FACTURE_PARTIELLEMENT";
      }
    }

    // Mirror exact delta logic in PrismaInvoicesRepository.validateAtomic
    const customer = this.store.customers.get(`${params.tenantId}:${existing.client_id}`)!;
    const currentEncours = tndStringToMillimesBigInt(customer.encours_consomme_tnd);
    const rawNextEncours =
      currentEncours +
      params.net_a_payer_millimes -
      params.invoicedOrderTtcMillimes -
      (params.invoicedDirectBlTtcMillimes ?? 0n);
    customer.encours_consomme_tnd = millimesBigIntToTndString(
      rawNextEncours < 0n ? 0n : rawNextEncours
    );

    existing.reference_facture = formatInvoiceNumber(
      params.numberFormat,
      params.exerciceComptable,
      nextSeq
    );
    existing.has_legal_number = true;
    existing.montant_ttc = params.montant_ttc;
    existing.net_a_payer_ttc = params.net_a_payer_ttc;
    existing.reliquat_tnd = params.net_a_payer_ttc;
    existing.statut_facture = "VALIDEE";
    existing.statut_reglement = "NON_REGLEE";
    existing.validated_by = params.userId;
    existing.validated_at = params.validatedAt;
    existing.version_lock += 1;
    return existing;
  }
  async hasActiveCreditNotes() {
    return false;
  }
  async hasActivePaymentAllocations() {
    return false;
  }
  async cancelValidationAtomic(_params: CancelValidationAtomicParams): Promise<InvoiceRecord> {
    throw new Error("Not implemented");
  }
}

class InMemoryIntegratedCreditNotesRepository implements CreditNotesRepository {
  constructor(private readonly store: SharedSalesFlowStore) {}

  async list(filter: CreditNoteListFilter) {
    const all = Array.from(this.store.creditNotes.values()).filter(
      (c) => c.tenant_id === filter.tenantId
    );
    return { items: all, total: all.length };
  }
  async getKpis(): Promise<CreditNoteKpisRecord> {
    return {
      en_cours_count: 0,
      en_validation_count: 0,
      total_valides_mois_tnd: "0.000",
      full_count: 0,
      partial_count: 0
    };
  }
  async findById(tenantId: string, id: string): Promise<CreditNoteRecord | null> {
    const found = this.store.creditNotes.get(id);
    if (!found || found.tenant_id !== tenantId) return null;
    return found;
  }
  async findCustomerById(tenantId: string, customerId: string) {
    return this.store.customers.get(`${tenantId}:${customerId}`) ?? null;
  }
  async findReasonById(tenantId: string, reasonId: string) {
    return this.store.reasons.get(`${tenantId}:${reasonId}`) ?? null;
  }
  async findFiscalParams() {
    return {
      fodecRateBps: 100,
      stampDutyMillimes: 1000,
      creditNoteNumberFormat: "AVO-{AAAA}-{NNNNN}"
    };
  }
  async findTenantSnapshot(): Promise<InvoiceTenantSnapshot> {
    return {
      company_name: "TraceTech Tunisie",
      tax_id: "1234567/A/M/000",
      rne_number: "B123456",
      bank_rib: null,
      address: "Tunis",
      phone: null,
      email: null
    };
  }
  async findVatRatesByIds(tenantId: string, ids: string[]) {
    const map = new Map<string, QuoteVatRateRecord>();
    for (const id of ids) {
      const v = this.store.vatRates.get(`${tenantId}:${id}`);
      if (v) map.set(id, v);
    }
    return map;
  }
  async findArticlesByIds(tenantId: string, ids: string[]) {
    const map = new Map<string, CreditNoteArticleRecord>();
    for (const id of ids) {
      const a = this.store.articles.get(`${tenantId}:${id}`);
      if (a) map.set(id, a);
    }
    return map;
  }
  async findInvoicesByIds(tenantId: string, ids: string[]): Promise<Map<string, InvoiceForCreditNoteRecord>> {
    const map = new Map<string, InvoiceForCreditNoteRecord>();
    for (const id of ids) {
      const inv = this.store.invoices.get(id);
      if (!inv || inv.tenant_id !== tenantId) continue;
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
          facture_id: inv.id,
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
  }
  async sumAllocatedByInvoiceIds(
    tenantId: string,
    invoiceIds: string[],
    excludeCreditNoteId?: string
  ) {
    const map = new Map<string, { sumMillimes: bigint; count: number }>();
    for (const cn of this.store.creditNotes.values()) {
      if (cn.tenant_id !== tenantId || cn.statut === "ANNULEE" || cn.id === excludeCreditNoteId) {
        continue;
      }
      for (const link of cn.factures) {
        if (!invoiceIds.includes(link.facture_id)) continue;
        const cur = map.get(link.facture_id) ?? { sumMillimes: 0n, count: 0 };
        cur.sumMillimes += tndStringToMillimesBigInt(link.montant_impute_tnd);
        cur.count += 1;
        map.set(link.facture_id, cur);
      }
    }
    return map;
  }
  private buildInvoiceLinkMeta(tenantId: string, factureId: string) {
    const inv = this.store.invoices.get(factureId);
    if (!inv || inv.tenant_id !== tenantId) return undefined;
    return {
      id: inv.id,
      reference_facture: inv.reference_facture,
      date_facture: inv.date_facture,
      montant_ttc: inv.montant_ttc,
      net_a_payer_ttc: inv.net_a_payer_ttc,
      reliquat_tnd: inv.reliquat_tnd,
      statut_facture: inv.statut_facture,
      statut_reglement: inv.statut_reglement,
      has_reopenable_source:
        (inv.delivery_notes?.length ?? 0) > 0 ||
        inv.lignes.some(
          (l) =>
            (l.bl_ligne_id ?? null) !== null ||
            l.commande_ligne_id !== null ||
            (l.devis_ligne_id ?? null) !== null
        ),
      delivery_notes: (inv.delivery_notes ?? []).map((dn) => {
        const liveBl = this.store.deliveryNotes.get(`${tenantId}:${dn.bon_livraison_id}`);
        return {
          id: dn.bon_livraison_id,
          numero_bl: dn.numero_bl,
          date_livraison: dn.date_livraison,
          statut: liveBl?.statut ?? "VALIDE",
          type_document: dn.type_document
        };
      }),
      orders: [],
      quotes: []
    };
  }
  async create(data: CreateCreditNoteData): Promise<CreditNoteRecord> {
    const id = crypto.randomUUID();
    const customer = this.store.customers.get(`${data.tenant_id}:${data.client_id}`)!;
    const reason = this.store.reasons.get(`${data.tenant_id}:${data.motif_id}`)!;
    const now = new Date();
    const record: CreditNoteRecord = {
      id,
      tenant_id: data.tenant_id,
      reference_avoir: data.reference_avoir,
      has_legal_number: false,
      exercice_comptable: data.exercice_comptable,
      client_id: data.client_id,
      type_avoir: data.type_avoir,
      nature_avoir: data.nature_avoir,
      date_avoir: data.date_avoir,
      motif_id: data.motif_id,
      commentaire_motif: data.commentaire_motif,
      rembourser_timbre: data.rembourser_timbre,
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
      created_at: now,
      created_by: data.created_by,
      updated_at: now,
      updated_by: data.created_by,
      version_lock: 1,
      client: {
        id: customer.id,
        code_client: customer.code_client,
        raison_sociale: customer.raison_sociale,
        matricule_fiscal: customer.matricule_fiscal,
        encours_autorise_tnd: customer.encours_autorise_tnd,
        encours_consomme_tnd: customer.encours_consomme_tnd
      },
      motif: {
        id: reason.id,
        code: reason.code,
        libelle_fr: reason.libelle_fr,
        libelle_ar: reason.libelle_ar
      },
      lignes: data.lignes.map((l) => ({
        ...l,
        id: crypto.randomUUID(),
        tenant_id: data.tenant_id,
        avoir_id: id
      })),
      factures: data.allocations.map((a) => ({
        id: crypto.randomUUID(),
        tenant_id: data.tenant_id,
        avoir_id: id,
        facture_id: a.facture_id,
        montant_impute_tnd: a.montant_impute_tnd,
        facture: this.buildInvoiceLinkMeta(data.tenant_id, a.facture_id)
      }))
    };
    this.store.creditNotes.set(id, record);
    return record;
  }
  async update(data: UpdateCreditNoteData): Promise<CreditNoteRecord | "CONFLICT" | null> {
    const existing = this.store.creditNotes.get(data.id);
    if (!existing || existing.tenant_id !== data.tenantId) return null;
    const updated: CreditNoteRecord = {
      ...existing,
      type_avoir: data.type_avoir,
      nature_avoir: data.nature_avoir,
      reouvrir_source_pour_refacturation: data.reouvrir_source_pour_refacturation,
      rembourser_timbre: data.rembourser_timbre,
      montant_ttc: data.montant_ttc,
      version_lock: existing.version_lock + 1,
      lignes: data.lignes.map((l) => ({
        ...l,
        id: crypto.randomUUID(),
        tenant_id: data.tenantId,
        avoir_id: existing.id
      })),
      factures: data.allocations.map((a) => ({
        id: crypto.randomUUID(),
        tenant_id: data.tenantId,
        avoir_id: existing.id,
        facture_id: a.facture_id,
        montant_impute_tnd: a.montant_impute_tnd,
        facture: this.buildInvoiceLinkMeta(data.tenantId, a.facture_id)
      }))
    };
    this.store.creditNotes.set(existing.id, updated);
    return updated;
  }
  async submit(tenantId: string, id: string, userId: string): Promise<CreditNoteRecord> {
    const existing = this.store.creditNotes.get(id)!;
    if (existing.tenant_id !== tenantId) throw new AppError(404, "NOT_FOUND", "Not found");
    existing.statut = "EN_VALIDATION";
    existing.updated_by = userId;
    existing.version_lock += 1;
    return existing;
  }
  async validateAtomic(
    params: ValidateCreditNoteAtomicParams
  ): Promise<ValidateCreditNoteAtomicResult> {
    const existing = this.store.creditNotes.get(params.creditNoteId)!;
    const seqKey = `${params.tenantId}:CREDIT_NOTE:${params.exerciceComptable}`;
    const nextSeq = (this.store.sequences.get(seqKey) ?? 0) + 1;
    this.store.sequences.set(seqKey, nextSeq);

    // 1. Update linked invoices
    for (const link of existing.factures) {
      const inv = this.store.invoices.get(link.facture_id)!;
      const nextState = params.computeNextInvoiceState({
        netAPayerTtcMillimes: tndStringToMillimesBigInt(inv.net_a_payer_ttc),
        currentMontantAvoirsMillimes: tndStringToMillimesBigInt(inv.montant_avoirs_tnd),
        currentMontantRegleMillimes: tndStringToMillimesBigInt(inv.montant_regle_tnd),
        montantImputeMillimes: tndStringToMillimesBigInt(link.montant_impute_tnd)
      });
      inv.montant_avoirs_tnd = millimesBigIntToTndString(nextState.montantAvoirsMillimes);
      inv.reliquat_tnd = millimesBigIntToTndString(nextState.reliquatMillimes);
      inv.statut_facture = nextState.statutFacture;
      inv.statut_reglement = nextState.statutReglement;
    }

    // 2. Reopen sources if reouvrir_source_pour_refacturation === true
    let reopenResult: ReopenCreditNoteSourcesResult = {
      reopenedDeliveryNoteIds: [],
      reopenedOrderIds: [],
      reopenedQuoteIds: []
    };
    let sourcesReouvertes = existing.sources_reouvertes;

    if (existing.reouvrir_source_pour_refacturation) {
      reopenResult = this.reopenSourcesInMemory(
        params.tenantId,
        existing,
        params.lignes.map((l) => ({
          facture_ligne_id: l.facture_ligne_id,
          quantite: l.quantite
        })),
        params.userId,
        null
      );
      sourcesReouvertes = true;
    }

    // 3. Recompute customer encours using invariant formula
    const nextEncours = this.store.recomputeEncours(params.tenantId, existing.client_id);
    existing.client.encours_consomme_tnd = nextEncours;

    // 4. Refresh linked invoice metadata
    for (const link of existing.factures) {
      link.facture = this.buildInvoiceLinkMeta(params.tenantId, link.facture_id);
    }

    existing.reference_avoir = formatCreditNoteNumber(
      params.numberFormat,
      params.exerciceComptable,
      nextSeq
    );
    existing.has_legal_number = true;
    existing.statut = "VALIDEE";
    existing.validated_by = params.userId;
    existing.validated_at = new Date();
    existing.montant_ttc = params.montant_ttc;
    existing.version_lock += 1;

    return {
      creditNote: existing,
      sourcesReouvertes,
      reopenedDeliveryNoteIds: reopenResult.reopenedDeliveryNoteIds,
      reopenedOrderIds: reopenResult.reopenedOrderIds,
      reopenedQuoteIds: reopenResult.reopenedQuoteIds
    };
  }

  async reopenSourcesAtomic(
    params: ReopenSourcesAtomicParams
  ): Promise<ReopenSourcesAtomicResult> {
    const existing = this.store.creditNotes.get(params.creditNoteId);
    if (!existing || existing.tenant_id !== params.tenantId) {
      throw new AppError(404, "NOT_FOUND", "Avoir client introuvable");
    }
    if (existing.statut !== "VALIDEE") {
      throw new AppError(409, "ERR-SALES-INVALID-TRANSITION", "Invalid status");
    }

    const reopenResult = this.reopenSourcesInMemory(
      params.tenantId,
      existing,
      existing.lignes.map((l) => ({
        facture_ligne_id: l.facture_ligne_id,
        quantite: l.quantite
      })),
      params.userId,
      params.motif
    );

    const nextEncours = this.store.recomputeEncours(params.tenantId, existing.client_id);
    existing.client.encours_consomme_tnd = nextEncours;
    for (const link of existing.factures) {
      link.facture = this.buildInvoiceLinkMeta(params.tenantId, link.facture_id);
    }

    return {
      creditNote: existing,
      ...reopenResult
    };
  }

  private reopenSourcesInMemory(
    tenantId: string,
    existing: CreditNoteRecord,
    creditNoteLines: Array<{ facture_ligne_id: string | null; quantite: string }>,
    userId: string,
    motif: string | null
  ): ReopenCreditNoteSourcesResult {
    if (existing.sources_reouvertes) {
      throw new AppError(
        409,
        "ERR-AVO-SOURCES-ALREADY-REOPENED",
        "Les documents sources de cet avoir ont déjà été réouverts"
      );
    }

    const blLineDec = new Map<string, bigint>();
    const orderLineDec = new Map<string, bigint>();
    const quoteLineDec = new Map<string, bigint>();

    if (existing.type_avoir === "FULL") {
      for (const link of existing.factures) {
        const inv = this.store.invoices.get(link.facture_id)!;
        for (const fl of inv.lignes) {
          const qtyMilli = tndStringToMillimesBigInt(fl.quantite);
          if (fl.bl_ligne_id) {
            blLineDec.set(fl.bl_ligne_id, (blLineDec.get(fl.bl_ligne_id) ?? 0n) + qtyMilli);
          }
          if (fl.commande_ligne_id) {
            orderLineDec.set(
              fl.commande_ligne_id,
              (orderLineDec.get(fl.commande_ligne_id) ?? 0n) + qtyMilli
            );
          }
          if (fl.devis_ligne_id && fl.commande_ligne_id === null) {
            quoteLineDec.set(
              fl.devis_ligne_id,
              (quoteLineDec.get(fl.devis_ligne_id) ?? 0n) + qtyMilli
            );
          }
        }
      }
    } else {
      const invLinesById = new Map<
        string,
        { bl_ligne_id: string | null; commande_ligne_id: string | null; devis_ligne_id: string | null }
      >();
      for (const link of existing.factures) {
        const inv = this.store.invoices.get(link.facture_id)!;
        for (const fl of inv.lignes) {
          invLinesById.set(fl.id, {
            bl_ligne_id: fl.bl_ligne_id ?? null,
            commande_ligne_id: fl.commande_ligne_id,
            devis_ligne_id: fl.devis_ligne_id ?? null
          });
        }
      }
      for (const al of creditNoteLines) {
        if (!al.facture_ligne_id) continue;
        const orig = invLinesById.get(al.facture_ligne_id);
        if (!orig) continue;
        const qtyMilli = tndStringToMillimesBigInt(al.quantite);
        if (orig.bl_ligne_id) {
          blLineDec.set(orig.bl_ligne_id, (blLineDec.get(orig.bl_ligne_id) ?? 0n) + qtyMilli);
        }
        if (orig.commande_ligne_id) {
          orderLineDec.set(
            orig.commande_ligne_id,
            (orderLineDec.get(orig.commande_ligne_id) ?? 0n) + qtyMilli
          );
        }
        if (orig.devis_ligne_id && orig.commande_ligne_id === null) {
          quoteLineDec.set(
            orig.devis_ligne_id,
            (quoteLineDec.get(orig.devis_ligne_id) ?? 0n) + qtyMilli
          );
        }
      }
    }

    if (blLineDec.size === 0 && orderLineDec.size === 0 && quoteLineDec.size === 0) {
      throw new AppError(400, "ERR-AVO-REOPEN-NO-SOURCE", "Aucune source réouvrable");
    }

    const affectedBlIds = new Set<string>();
    for (const [blLineId, decMilli] of blLineDec.entries()) {
      for (const bl of this.store.deliveryNotes.values()) {
        if (bl.tenant_id !== tenantId) continue;
        const blLine = bl.lignes.find((l) => l.id === blLineId);
        if (blLine) {
          const cur = tndStringToMillimesBigInt(blLine.qte_facturee);
          blLine.qte_facturee = millimesBigIntToTndString(cur > decMilli ? cur - decMilli : 0n);
          affectedBlIds.add(bl.id);
        }
      }
    }

    const affectedOrderIds = new Set<string>();
    for (const [orderLineId, decMilli] of orderLineDec.entries()) {
      for (const order of this.store.orders.values()) {
        if (order.tenant_id !== tenantId) continue;
        const ol = order.lignes.find((l) => l.id === orderLineId);
        if (ol) {
          const cur = tndStringToMillimesBigInt(ol.qte_facturee);
          ol.qte_facturee = millimesBigIntToTndString(cur > decMilli ? cur - decMilli : 0n);
          affectedOrderIds.add(order.id);
        }
      }
    }

    const affectedQuoteIds = new Set<string>();
    for (const [quoteLineId, decMilli] of quoteLineDec.entries()) {
      for (const quote of this.store.quotes.values()) {
        if (quote.tenant_id !== tenantId) continue;
        const ql = quote.lignes.find((l) => l.id === quoteLineId);
        if (ql) {
          const cur = tndStringToMillimesBigInt(ql.qte_facturee_directe);
          ql.qte_facturee_directe = millimesBigIntToTndString(cur > decMilli ? cur - decMilli : 0n);
          affectedQuoteIds.add(quote.id);
        }
      }
    }

    const reopenedDeliveryNoteIds: string[] = [];
    for (const blId of Array.from(affectedBlIds).sort()) {
      const bl = this.store.deliveryNotes.get(`${tenantId}:${blId}`)!;
      const allZero = bl.lignes.every((l) => tndStringToMillimesBigInt(l.qte_facturee) === 0n);
      const allInvoiced = bl.lignes.every(
        (l) => tndStringToMillimesBigInt(l.qte_facturee) >= tndStringToMillimesBigInt(l.qte_livree)
      );
      bl.statut = allZero ? "VALIDE" : allInvoiced ? "FACTURE" : "FACTURE_PARTIELLEMENT";
      reopenedDeliveryNoteIds.push(blId);
    }

    const reopenedQuoteIds: string[] = [];
    for (const quoteId of Array.from(affectedQuoteIds).sort()) {
      const quote = this.store.quotes.get(`${tenantId}:${quoteId}`)!;
      const allZero = quote.lignes.every(
        (l) =>
          tndStringToMillimesBigInt(l.qte_commandee) === 0n &&
          tndStringToMillimesBigInt(l.qte_facturee_directe) === 0n
      );
      const hasRem = quote.lignes.some((l) => {
        const qte = tndStringToMillimesBigInt(l.quantite);
        const cmd = tndStringToMillimesBigInt(l.qte_commandee);
        const facDir = tndStringToMillimesBigInt(l.qte_facturee_directe);
        return qte - cmd - facDir > 0n;
      });
      quote.statut = allZero ? "VALIDE" : hasRem ? "CONVERTI_PARTIELLEMENT" : "CONVERTI";
      reopenedQuoteIds.push(quoteId);
    }

    existing.sources_reouvertes = true;
    existing.sources_reouvertes_at = new Date();
    existing.sources_reouvertes_par = userId;
    existing.motif_reouverture_sources = motif;
    existing.version_lock += 1;

    return {
      reopenedDeliveryNoteIds,
      reopenedOrderIds: Array.from(affectedOrderIds).sort(),
      reopenedQuoteIds
    };
  }
}

function buildSalesPricingRepo(store: SharedSalesFlowStore): SalesPricingRepository {
  return {
    findCustomerForPricing: async (tenantId, clientId) => {
      const c = store.customers.get(`${tenantId}:${clientId}`);
      if (!c) return null;
      return {
        id: c.id,
        tenant_id: tenantId,
        code_client: c.code_client,
        raison_sociale: c.raison_sociale,
        statut: "ACTIF" as const,
        categorie_client_id: c.categorie_client_id,
        secteur_zone_id: c.secteur_zone_id,
        secteur_zone_path: `/${SECTOR_1}/`,
        categorie_client: { id: c.categorie_client_id, remise_max_pct: "10.00" },
        secteur_zone: { id: c.secteur_zone_id, path: `/${SECTOR_1}/` },
        exonere_tva: c.exonere_tva,
        fodec_exempt: c.fodec_exempt,
        stamp_duty_exempt: c.stamp_duty_exempt,
        vat_suspension_cert_number: c.vat_suspension_cert_number,
        vat_suspension_po_ref: c.vat_suspension_po_ref,
        vat_suspension_valid_from: c.vat_suspension_valid_from,
        vat_suspension_valid_until: c.vat_suspension_valid_until
      };
    },
    findArticleForPricing: async (tenantId, articleId) => {
      const a = store.articles.get(`${tenantId}:${articleId}`);
      if (!a) return null;
      return {
        id: a.id,
        tenant_id: tenantId,
        statut: "ACTIF",
        code: a.code,
        designation_fr: a.designation_fr,
        designation_ar: a.designation_ar,
        soumis_fodec: a.soumis_fodec,
        prix_verrouille_facture: false,
        type_entite_indexation_id: null,
        elements_lies_ids: [],
        unite: { id: "11111111-1111-4111-8111-000000000001", code: a.unite_code, libelle_fr: a.unite_code },
        famille: {
          id: "11111111-1111-4111-8111-000000000002",
          tva_defaut: { id: VAT_19, code: "TVA-19", taux: "19.00" }
        },
        sous_famille: {
          id: "11111111-1111-4111-8111-000000000003",
          remise_max_pct: "10.00"
        }
      };
    },
    findSectorAncestorsByType: async () => null,
    findActivePriceListsForArticle: async () => [],
    findActivePricingsForArticle: async (_tenantId, articleId) => [
      {
        id: "11111111-1111-4111-8111-000000000004",
        secteur_zone_id: null,
        categorie_client_id: null,
        statut: "ACTIF",
        periods: [
          {
            id: "11111111-1111-4111-8111-000000000005",
            prix_unitaire_ht: articleId === ART_2 ? "200.000" : "100.000",
            tva: { id: VAT_19, code: "TVA-19", taux: "19.00" },
            date_debut: new Date("2026-01-01T00:00:00.000Z"),
            date_fin: null
          }
        ]
      }
    ],
    findLinkedArticles: async () => []
  };
}

function tenantHeaders(tenantId = TENANT_A, userId = USER_A) {
  return {
    "x-tenant-id": tenantId,
    "x-user-id": userId,
    "x-correlation-id": crypto.randomUUID()
  };
}

describe("Credit Notes — Option reouvrir_source_pour_refacturation (AC-AV-04..07)", () => {
  it("AC-AV-04: 1 Quote -> 2 Orders -> 3 BLs -> 2 Invoices -> 2 FULL Credit Notes (reouvrir=true) -> 3 BLs VALIDE -> 1 Consolidated Invoice with exact encours", async () => {
    const store = new SharedSalesFlowStore();
    store.seedTerrainScenario();
    const events = new InMemoryCommercialEventPublisher();
    const app = buildApp({
      invoicesRepository: new InMemoryIntegratedInvoicesRepository(store),
      creditNotesRepository: new InMemoryIntegratedCreditNotesRepository(store),
      salesPricingRepository: buildSalesPricingRepo(store),
      eventPublisher: events
    });

    // Initial encours after 2 orders (1190 + 1190) = 2380.000
    expect(store.customers.get(`${TENANT_A}:${CLIENT_1}`)!.encours_consomme_tnd).toBe("2380.000");

    // 1. Invoice BL-1 + BL-2 into FAC-1 and validate
    const fac1Create = await app.inject({
      method: "POST",
      url: "/api/sales/invoices/from-delivery-notes",
      headers: tenantHeaders(),
      payload: {
        deliveryNoteIds: [BL_1, BL_2],
        date_facture: "2026-06-10"
      }
    });
    expect(fac1Create.statusCode).toBe(201);
    const fac1Id = fac1Create.json().id as string;

    const fac1Val = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${fac1Id}/validate`,
      headers: tenantHeaders(),
      payload: {}
    });
    expect(fac1Val.statusCode).toBe(200);
    expect(fac1Val.json().net_a_payer_ttc).toBe("1191.000");

    // 2. Invoice BL-3 into FAC-2 and validate
    const fac2Create = await app.inject({
      method: "POST",
      url: "/api/sales/invoices/from-delivery-notes",
      headers: tenantHeaders(),
      payload: {
        deliveryNoteIds: [BL_3],
        date_facture: "2026-06-11"
      }
    });
    expect(fac2Create.statusCode).toBe(201);
    const fac2Id = fac2Create.json().id as string;

    const fac2Val = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${fac2Id}/validate`,
      headers: tenantHeaders(),
      payload: {}
    });
    expect(fac2Val.statusCode).toBe(200);
    expect(fac2Val.json().net_a_payer_ttc).toBe("1191.000");

    // Check BLs are FACTURE and encours = 2382.000 (2380 + 2 stamp duties, zero double counting)
    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_1}`)!.statut).toBe("FACTURE");
    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_2}`)!.statut).toBe("FACTURE");
    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_3}`)!.statut).toBe("FACTURE");
    expect(store.orders.get(`${TENANT_A}:${CMD_1}`)!.lignes[0]!.qte_facturee).toBe("10.000");
    expect(store.orders.get(`${TENANT_A}:${CMD_2}`)!.lignes[0]!.qte_facturee).toBe("5.000");
    expect(store.customers.get(`${TENANT_A}:${CLIENT_1}`)!.encours_consomme_tnd).toBe("2382.000");

    // 3. Create & validate AV-1 (FULL, reouvrirSourcePourRefacturation = true) on FAC-1 via from-invoice
    const av1Create = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/from-invoice/${fac1Id}`,
      headers: tenantHeaders(),
      payload: {
        type_avoir: "FULL",
        nature_avoir: "QUANTITATIF",
        date_avoir: "2026-06-12",
        motif_id: MOTIF_1,
        reouvrirSourcePourRefacturation: true
      }
    });
    expect(av1Create.statusCode).toBe(201);
    expect(av1Create.json().reouvrir_source_pour_refacturation).toBe(true);
    expect(av1Create.json().reouvrirSourcePourRefacturation).toBe(true);
    const av1Id = av1Create.json().id as string;

    const av1Val = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/${av1Id}/validate`,
      headers: tenantHeaders()
    });
    expect(av1Val.statusCode).toBe(200);
    expect(store.invoices.get(fac1Id)!.statut_facture).toBe("ANNULEE_PAR_AVOIR");
    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_1}`)!.statut).toBe("VALIDE");
    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_2}`)!.statut).toBe("VALIDE");
    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_1}`)!.lignes[0]!.qte_facturee).toBe("0.000");
    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_2}`)!.lignes[0]!.qte_facturee).toBe("0.000");
    expect(store.orders.get(`${TENANT_A}:${CMD_1}`)!.lignes[0]!.qte_facturee).toBe("0.000");
    expect(store.customers.get(`${TENANT_A}:${CLIENT_1}`)!.encours_consomme_tnd).toBe("2381.000");

    // 4. Create & validate AV-2 (FULL, reouvrir_source_pour_refacturation = true) on FAC-2 via direct POST
    const av2Create = await app.inject({
      method: "POST",
      url: "/api/sales/credit-notes",
      headers: tenantHeaders(),
      payload: {
        client_id: CLIENT_1,
        date_avoir: "2026-06-12",
        type_avoir: "FULL",
        nature_avoir: "QUANTITATIF",
        motif_id: MOTIF_1,
        reouvrir_source_pour_refacturation: true,
        allocations: [{ facture_id: fac2Id, montant_impute_tnd: "1191.000" }],
        lignes: [
          {
            facture_id: fac2Id,
            article_id: ART_2,
            quantite: "5.000",
            prix_unitaire_ht: "200.000",
            tva_id: VAT_19
          }
        ]
      }
    });
    expect(av2Create.statusCode).toBe(201);
    // Auto-attached facture_ligne_id for FULL credit note
    expect(av2Create.json().lignes[0].facture_ligne_id).toBe(store.invoices.get(fac2Id)!.lignes[0]!.id);
    const av2Id = av2Create.json().id as string;

    const av2Val = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/${av2Id}/validate`,
      headers: tenantHeaders()
    });
    expect(av2Val.statusCode).toBe(200);
    expect(store.invoices.get(fac2Id)!.statut_facture).toBe("ANNULEE_PAR_AVOIR");
    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_3}`)!.statut).toBe("VALIDE");
    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_3}`)!.lignes[0]!.qte_facturee).toBe("0.000");
    expect(store.orders.get(`${TENANT_A}:${CMD_2}`)!.lignes[0]!.qte_facturee).toBe("0.000");
    // Encours must be 2380.000 (exact uninvoiced delivered commitment, zero drift)
    expect(store.customers.get(`${TENANT_A}:${CLIENT_1}`)!.encours_consomme_tnd).toBe("2380.000");

    // Verify Kafka events payload
    const validatedEvents = events.events.filter(
      (e) => e.event_type === "commercial.credit_note.validated"
    );
    expect(validatedEvents).toHaveLength(2);
    expect(validatedEvents[0]!.payload).toMatchObject({
      reouvrirSourcePourRefacturation: true,
      reopenedDeliveryNoteIds: [BL_1, BL_2]
    });
    expect(validatedEvents[1]!.payload).toMatchObject({
      reouvrirSourcePourRefacturation: true,
      reopenedDeliveryNoteIds: [BL_3]
    });

    // 5. Consolidate all 3 reopened BLs into 1 single invoice FAC-CONSO
    const consoCreate = await app.inject({
      method: "POST",
      url: "/api/sales/invoices/from-delivery-notes",
      headers: tenantHeaders(),
      payload: {
        deliveryNoteIds: [BL_1, BL_2, BL_3],
        date_facture: "2026-06-15"
      }
    });
    expect(consoCreate.statusCode).toBe(201);
    const consoId = consoCreate.json().id as string;

    const consoVal = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${consoId}/validate`,
      headers: tenantHeaders(),
      payload: {}
    });
    expect(consoVal.statusCode).toBe(200);
    expect(consoVal.json().net_a_payer_ttc).toBe("2381.000");

    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_1}`)!.statut).toBe("FACTURE");
    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_2}`)!.statut).toBe("FACTURE");
    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_3}`)!.statut).toBe("FACTURE");
    expect(store.orders.get(`${TENANT_A}:${CMD_1}`)!.lignes[0]!.qte_facturee).toBe("10.000");
    expect(store.orders.get(`${TENANT_A}:${CMD_2}`)!.lignes[0]!.qte_facturee).toBe("5.000");
    expect(store.customers.get(`${TENANT_A}:${CLIENT_1}`)!.encours_consomme_tnd).toBe("2381.000");
  });

  it("AC-AV-05: PARTIAL quantitative credit note with reouvrirSourcePourRefacturation = true decrements only credited qty and reopens BL as FACTURE_PARTIELLEMENT", async () => {
    const store = new SharedSalesFlowStore();
    store.seedTerrainScenario();
    const events = new InMemoryCommercialEventPublisher();
    const app = buildApp({
      invoicesRepository: new InMemoryIntegratedInvoicesRepository(store),
      creditNotesRepository: new InMemoryIntegratedCreditNotesRepository(store),
      salesPricingRepository: buildSalesPricingRepo(store),
      eventPublisher: events
    });

    // Invoice BL-2 (qty 6.000 x 100 HT = 714 TTC + 1 timbre = 715.000)
    const facCreate = await app.inject({
      method: "POST",
      url: "/api/sales/invoices/from-delivery-notes",
      headers: tenantHeaders(),
      payload: { deliveryNoteIds: [BL_2], date_facture: "2026-06-10" }
    });
    expect(facCreate.statusCode).toBe(201);
    const facId = facCreate.json().id as string;

    const facVal = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${facId}/validate`,
      headers: tenantHeaders(),
      payload: {}
    });
    expect(facVal.statusCode).toBe(200);
    const facLineId = facVal.json().lignes[0].id as string;
    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_2}`)!.statut).toBe("FACTURE");

    // PARTIAL quantitative credit note for 2.000 units with reouvrirSourcePourRefacturation = true
    const cnCreate = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/from-invoice/${facId}`,
      headers: tenantHeaders(),
      payload: {
        type_avoir: "PARTIAL",
        nature_avoir: "QUANTITATIF",
        date_avoir: "2026-06-12",
        motif_id: MOTIF_1,
        reouvrirSourcePourRefacturation: true,
        lignes: [{ factureLigneId: facLineId, quantite: "2.000" }]
      }
    });
    expect(cnCreate.statusCode).toBe(201);
    const cnId = cnCreate.json().id as string;

    const cnVal = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/${cnId}/validate`,
      headers: tenantHeaders()
    });
    expect(cnVal.statusCode).toBe(200);

    // BL-2 must now be FACTURE_PARTIELLEMENT with qte_facturee = 4.000 (6 - 2)
    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_2}`)!.statut).toBe("FACTURE_PARTIELLEMENT");
    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_2}`)!.lignes[0]!.qte_facturee).toBe("4.000");
    expect(store.orders.get(`${TENANT_A}:${CMD_1}`)!.lignes[0]!.qte_facturee).toBe("4.000");

    const validatedEvent = events.events.find(
      (e) => e.event_type === "commercial.credit_note.validated"
    );
    expect(validatedEvent?.payload).toMatchObject({
      reouvrirSourcePourRefacturation: true,
      reopenedDeliveryNoteIds: [BL_2]
    });

    // Re-invoicing BL-2 picks up exactly the remaining 2.000 units and restores BL-2 to FACTURE
    const reFacCreate = await app.inject({
      method: "POST",
      url: "/api/sales/invoices/from-delivery-notes",
      headers: tenantHeaders(),
      payload: { deliveryNoteIds: [BL_2], date_facture: "2026-06-15" }
    });
    expect(reFacCreate.statusCode).toBe(201);
    expect(reFacCreate.json().lignes[0].quantite).toBe("2.000");

    const reFacVal = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${reFacCreate.json().id}/validate`,
      headers: tenantHeaders(),
      payload: {}
    });
    expect(reFacVal.statusCode).toBe(200);
    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_2}`)!.statut).toBe("FACTURE");
    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_2}`)!.lignes[0]!.qte_facturee).toBe("6.000");
    expect(store.orders.get(`${TENANT_A}:${CMD_1}`)!.lignes[0]!.qte_facturee).toBe("6.000");
  });

  it("AC-AV-06: default reouvrirSourcePourRefacturation = false leaves BLs FACTURE and qte_facturee unchanged", async () => {
    const store = new SharedSalesFlowStore();
    store.seedTerrainScenario();
    const events = new InMemoryCommercialEventPublisher();
    const app = buildApp({
      invoicesRepository: new InMemoryIntegratedInvoicesRepository(store),
      creditNotesRepository: new InMemoryIntegratedCreditNotesRepository(store),
      salesPricingRepository: buildSalesPricingRepo(store),
      eventPublisher: events
    });

    const facCreate = await app.inject({
      method: "POST",
      url: "/api/sales/invoices/from-delivery-notes",
      headers: tenantHeaders(),
      payload: { deliveryNoteIds: [BL_3], date_facture: "2026-06-10" }
    });
    const facId = facCreate.json().id as string;
    await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${facId}/validate`,
      headers: tenantHeaders(),
      payload: {}
    });

    const cnCreate = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/from-invoice/${facId}`,
      headers: tenantHeaders(),
      payload: {
        type_avoir: "FULL",
        nature_avoir: "QUANTITATIF",
        date_avoir: "2026-06-12",
        motif_id: MOTIF_1
      }
    });
    expect(cnCreate.statusCode).toBe(201);
    expect(cnCreate.json().reouvrir_source_pour_refacturation).toBe(false);

    const cnVal = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/${cnCreate.json().id}/validate`,
      headers: tenantHeaders()
    });
    expect(cnVal.statusCode).toBe(200);

    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_3}`)!.statut).toBe("FACTURE");
    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_3}`)!.lignes[0]!.qte_facturee).toBe("5.000");
    expect(store.orders.get(`${TENANT_A}:${CMD_2}`)!.lignes[0]!.qte_facturee).toBe("5.000");
    // CMD_1 (1190) still open, CMD_2 (0 remaining) & FAC-2 (ANNULEE_PAR_AVOIR) => encours = 1190.000
    expect(store.customers.get(`${TENANT_A}:${CLIENT_1}`)!.encours_consomme_tnd).toBe("1190.000");

    const validatedEvent = events.events.find(
      (e) => e.event_type === "commercial.credit_note.validated"
    );
    expect(validatedEvent?.payload).toMatchObject({
      reouvrirSourcePourRefacturation: false,
      reopenedDeliveryNoteIds: []
    });
  });

  it("AC-AV-07 & Tenant isolation: rejects ERR-AVO-REOPEN-NO-SOURCE on direct invoice or pure financial credit note, enforces 409 after validation, and isolates tenants", async () => {
    const store = new SharedSalesFlowStore();
    store.seedTerrainScenario();
    const events = new InMemoryCommercialEventPublisher();
    const app = buildApp({
      invoicesRepository: new InMemoryIntegratedInvoicesRepository(store),
      creditNotesRepository: new InMemoryIntegratedCreditNotesRepository(store),
      salesPricingRepository: buildSalesPricingRepo(store),
      eventPublisher: events
    });

    // Seed a direct validated invoice (no BL, no order)
    const directInvId = crypto.randomUUID();
    const directLineId = crypto.randomUUID();
    const customer = store.customers.get(`${TENANT_A}:${CLIENT_1}`)!;
    const payTerm = store.paymentTerms.get(`${TENANT_A}:${PAY_TERM_1}`)!;
    store.invoices.set(directInvId, {
      id: directInvId,
      tenant_id: TENANT_A,
      reference_facture: "FAC-2026-00099",
      has_legal_number: true,
      exercice_comptable: 2026,
      devis_id: null,
      commande_id: null,
      valant_bl: false,
      client_id: CLIENT_1,
      secteur_zone_id: SECTOR_1,
      modalite_paiement_id: PAY_TERM_1,
      formule_penalite_id: null,
      date_facture: new Date("2026-06-10T00:00:00.000Z"),
      date_echeance: new Date("2026-07-10T00:00:00.000Z"),
      nb_jours_retard_penalite: 0,
      penalite_calculee_tnd: "0.000",
      penalite_appliquee_tnd: "0.000",
      penalite_surchargee: false,
      penalite_motif_surcharge: null,
      montant_brut_ht: "100.000",
      total_remise: "0.000",
      montant_ht: "100.000",
      montant_fodec: "0.000",
      total_base_tva: "100.000",
      montant_tva: "19.000",
      total_tva_suspendue: "0.000",
      timbre_fiscal_applique: true,
      timbre_fiscal: "1.000",
      montant_ttc: "120.000",
      net_a_payer_ttc: "120.000",
      montant_avoirs_tnd: "0.000",
      montant_regle_tnd: "0.000",
      reliquat_tnd: "120.000",
      vat_suspension_applied: false,
      vat_suspension_cert_snapshot: null,
      vat_suspension_po_snapshot: null,
      montant_lettres_fr: null,
      montant_lettres_ar: null,
      ventilation_tva_json: [],
      client_snapshot_json: {},
      tenant_snapshot_json: null,
      notes: null,
      statut_facture: "VALIDEE",
      statut_reglement: "NON_REGLEE",
      validated_by: USER_A,
      validated_at: new Date(),
      motif_annulation_validation: null,
      created_at: new Date(),
      created_by: USER_A,
      updated_at: new Date(),
      updated_by: USER_A,
      version_lock: 1,
      devis: null,
      commande: null,
      client: customer,
      modalite_paiement: payTerm,
      formule_penalite: null,
      lignes: [
        {
          id: directLineId,
          tenant_id: TENANT_A,
          facture_id: directInvId,
          devis_ligne_id: null,
          commande_ligne_id: null,
          bl_ligne_id: null,
          ordre: 1,
          article_id: ART_1,
          code_article_snapshot: "ART-01",
          designation_snapshot_fr: "Prestation directe",
          designation_snapshot_ar: null,
          designation_complementaire: null,
          unite_code_snapshot: "U",
          quantite: "1.000",
          prix_unitaire_ht: "100.000",
          prix_verrouille: false,
          tarif_source: "TARIF_GLOBAL",
          tarif_source_id: null,
          discount_type: "PERCENT",
          taux_remise_pct: "0.00",
          remise_fixe_tnd: "0.000",
          remise_depasse_plafond: false,
          soumis_fodec: false,
          tva_id: VAT_19,
          tva_code_snapshot: "TVA-19",
          taux_tva_theorique: "19.00",
          taux_tva_effectif: "19.00",
          brut_ht: "100.000",
          montant_remise: "0.000",
          net_ht: "100.000",
          montant_fodec: "0.000",
          base_tva: "100.000",
          montant_tva: "19.000",
          montant_ttc: "119.000"
        }
      ],
      echeancier: [],
      delivery_notes: []
    });

    // 1. Direct invoice without BL/order + reouvrirSourcePourRefacturation = true => 400 ERR-AVO-REOPEN-NO-SOURCE
    const directRes = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/from-invoice/${directInvId}`,
      headers: tenantHeaders(),
      payload: {
        type_avoir: "FULL",
        nature_avoir: "QUANTITATIF",
        date_avoir: "2026-06-12",
        motif_id: MOTIF_1,
        reouvrirSourcePourRefacturation: true
      }
    });
    expect(directRes.statusCode).toBe(400);
    expect(directRes.json().code).toBe("ERR-AVO-REOPEN-NO-SOURCE");

    // 2. Pure financial PARTIAL credit note on a BL invoice + reouvrir = true => 400 ERR-AVO-REOPEN-NO-SOURCE
    const blFacCreate = await app.inject({
      method: "POST",
      url: "/api/sales/invoices/from-delivery-notes",
      headers: tenantHeaders(),
      payload: { deliveryNoteIds: [BL_1], date_facture: "2026-06-10" }
    });
    const blFacId = blFacCreate.json().id as string;
    await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${blFacId}/validate`,
      headers: tenantHeaders(),
      payload: {}
    });

    const finRes = await app.inject({
      method: "POST",
      url: "/api/sales/credit-notes",
      headers: tenantHeaders(),
      payload: {
        client_id: CLIENT_1,
        date_avoir: "2026-06-12",
        type_avoir: "PARTIAL",
        nature_avoir: "FINANCIER",
        motif_id: MOTIF_1,
        reouvrirSourcePourRefacturation: true,
        allocations: [{ facture_id: blFacId, montant_impute_tnd: "119.000" }],
        lignes: [
          {
            facture_id: blFacId,
            quantite: "1.000",
            prix_unitaire_ht: "100.000",
            tva_id: VAT_19
          }
        ]
      }
    });
    expect(finRes.statusCode).toBe(400);
    expect(finRes.json().code).toBe("ERR-AVO-REOPEN-NO-SOURCE");

    // 3. Create valid credit note on BL invoice, validate, then PATCH reouvrir => 409 ERR-AVO-IMMUTABLE
    const validCn = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/from-invoice/${blFacId}`,
      headers: tenantHeaders(),
      payload: {
        type_avoir: "FULL",
        nature_avoir: "QUANTITATIF",
        date_avoir: "2026-06-12",
        motif_id: MOTIF_1,
        reouvrirSourcePourRefacturation: true
      }
    });
    expect(validCn.statusCode).toBe(201);
    const validCnId = validCn.json().id as string;

    await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/${validCnId}/validate`,
      headers: tenantHeaders()
    });

    const patchAfterVal = await app.inject({
      method: "PATCH",
      url: `/api/sales/credit-notes/${validCnId}`,
      headers: tenantHeaders(),
      payload: { reouvrirSourcePourRefacturation: false }
    });
    expect(patchAfterVal.statusCode).toBe(409);
    expect(patchAfterVal.json().code).toBe("ERR-AVO-IMMUTABLE");

    // 4. Cross-tenant isolation: Tenant B cannot access or create from Tenant A's invoice/credit note
    const crossGet = await app.inject({
      method: "GET",
      url: `/api/sales/credit-notes/${validCnId}`,
      headers: tenantHeaders(TENANT_B, USER_B)
    });
    expect(crossGet.statusCode).toBe(404);

    const crossFromInv = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/from-invoice/${blFacId}`,
      headers: tenantHeaders(TENANT_B, USER_B),
      payload: {
        type_avoir: "FULL",
        nature_avoir: "QUANTITATIF",
        date_avoir: "2026-06-12",
        motif_id: MOTIF_1,
        reouvrirSourcePourRefacturation: true
      }
    });
    expect(crossFromInv.statusCode).toBe(404);
  });

  it("AC-AV-08 (Parcours 1): Devis -> Facture directe -> Avoir frees qte_facturee_directe, resets Quote status, and allows immediate re-invoicing", async () => {
    const store = new SharedSalesFlowStore();
    store.quotes.set(`${TENANT_A}:${QUOTE_1}`, {
      id: QUOTE_1,
      tenant_id: TENANT_A,
      numero_devis: "DEV-2026-00100",
      version_num: 1,
      client_id: CLIENT_1,
      modalite_paiement_id: PAY_TERM_1,
      date_expiration: new Date("2026-12-31T00:00:00.000Z"),
      expiration_debloquee: false,
      statut: "VALIDE",
      lignes: [
        {
          id: QUOTE_LINE_1,
          devis_id: QUOTE_1,
          ordre: 1,
          article_id: ART_1,
          code_article_snapshot: "ART-01",
          designation_snapshot_fr: "Routeur Industriel",
          designation_snapshot_ar: "موجه صناعي",
          designation_complementaire: null,
          unite_code_snapshot: "U",
          quantite: "10.000",
          qte_commandee: "0.000",
          qte_facturee_directe: "0.000",
          prix_unitaire_ht: "100.000",
          tarif_source: "TARIF_GLOBAL",
          tarif_source_id: null,
          discount_type: "PERCENT",
          taux_remise_pct: "0.00",
          remise_fixe_tnd: "0.000",
          remise_depasse_plafond: false,
          soumis_fodec: false,
          tva_id: VAT_19,
          tva_code_snapshot: "TVA-19",
          taux_tva_theorique: "19.00",
          taux_tva_effectif: "19.00"
        }
      ]
    });

    const events = new InMemoryCommercialEventPublisher();
    const app = buildApp({
      invoicesRepository: new InMemoryIntegratedInvoicesRepository(store),
      creditNotesRepository: new InMemoryIntegratedCreditNotesRepository(store),
      salesPricingRepository: buildSalesPricingRepo(store),
      eventPublisher: events
    });

    // 1. Invoice Quote directly for 10 units -> Quote becomes CONVERTI
    const facRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/from-quote/${QUOTE_1}`,
      headers: tenantHeaders(),
      payload: { date_facture: "2026-06-10" }
    });
    expect(facRes.statusCode).toBe(201);
    const facId = facRes.json().id as string;
    const facLineId = facRes.json().lignes[0].id as string;
    expect(store.quotes.get(`${TENANT_A}:${QUOTE_1}`)!.statut).toBe("CONVERTI");
    expect(store.quotes.get(`${TENANT_A}:${QUOTE_1}`)!.lignes[0]!.qte_facturee_directe).toBe("10.000");

    await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${facId}/validate`,
      headers: tenantHeaders(),
      payload: {}
    });

    // 2. PARTIAL quantitative credit note for 4 units with reouvrirSourcePourRefacturation = true
    const cnPartial = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/from-invoice/${facId}`,
      headers: tenantHeaders(),
      payload: {
        type_avoir: "PARTIAL",
        nature_avoir: "QUANTITATIF",
        date_avoir: "2026-06-12",
        motif_id: MOTIF_1,
        reouvrirSourcePourRefacturation: true,
        lignes: [{ facture_ligne_id: facLineId, quantite: "4.000" }]
      }
    });
    expect(cnPartial.statusCode).toBe(201);
    const cnPartialVal = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/${cnPartial.json().id}/validate`,
      headers: tenantHeaders()
    });
    expect(cnPartialVal.statusCode).toBe(200);
    expect(store.quotes.get(`${TENANT_A}:${QUOTE_1}`)!.lignes[0]!.qte_facturee_directe).toBe("6.000");
    expect(store.quotes.get(`${TENANT_A}:${QUOTE_1}`)!.statut).toBe("CONVERTI_PARTIELLEMENT");

    const valEvent = events.events.find((e) => e.event_type === "commercial.credit_note.validated");
    expect(valEvent?.payload).toMatchObject({
      reouvrirSourcePourRefacturation: true,
      sourcesReouvertes: true,
      reopenedQuoteIds: [QUOTE_1]
    });

    // 3. Re-invoice the freed 4 units immediately from Quote -> Quote returns to CONVERTI
    const reFac = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/from-quote/${QUOTE_1}`,
      headers: tenantHeaders(),
      payload: { date_facture: "2026-06-15" }
    });
    expect(reFac.statusCode).toBe(201);
    expect(reFac.json().lignes[0].quantite).toBe("4.000");
    expect(store.quotes.get(`${TENANT_A}:${QUOTE_1}`)!.statut).toBe("CONVERTI");

    // 4. FULL credit note on a fully direct-invoiced Quote -> Quote resets to VALIDE
    store.quotes.set(`${TENANT_A}:${QUOTE_2}`, {
      id: QUOTE_2,
      tenant_id: TENANT_A,
      numero_devis: "DEV-2026-00101",
      version_num: 1,
      client_id: CLIENT_1,
      modalite_paiement_id: PAY_TERM_1,
      date_expiration: new Date("2026-12-31T00:00:00.000Z"),
      expiration_debloquee: false,
      statut: "VALIDE",
      lignes: [
        {
          id: QUOTE_LINE_2,
          devis_id: QUOTE_2,
          ordre: 1,
          article_id: ART_1,
          code_article_snapshot: "ART-01",
          designation_snapshot_fr: "Routeur Industriel",
          designation_snapshot_ar: "موجه صناعي",
          designation_complementaire: null,
          unite_code_snapshot: "U",
          quantite: "5.000",
          qte_commandee: "0.000",
          qte_facturee_directe: "0.000",
          prix_unitaire_ht: "100.000",
          tarif_source: "TARIF_GLOBAL",
          tarif_source_id: null,
          discount_type: "PERCENT",
          taux_remise_pct: "0.00",
          remise_fixe_tnd: "0.000",
          remise_depasse_plafond: false,
          soumis_fodec: false,
          tva_id: VAT_19,
          tva_code_snapshot: "TVA-19",
          taux_tva_theorique: "19.00",
          taux_tva_effectif: "19.00"
        }
      ]
    });
    const fac2Res = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/from-quote/${QUOTE_2}`,
      headers: tenantHeaders(),
      payload: { date_facture: "2026-06-10" }
    });
    const fac2Id = fac2Res.json().id as string;
    await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${fac2Id}/validate`,
      headers: tenantHeaders(),
      payload: {}
    });
    const cnFull = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/from-invoice/${fac2Id}`,
      headers: tenantHeaders(),
      payload: {
        type_avoir: "FULL",
        nature_avoir: "QUANTITATIF",
        date_avoir: "2026-06-12",
        motif_id: MOTIF_1,
        reouvrirSourcePourRefacturation: true
      }
    });
    await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/${cnFull.json().id}/validate`,
      headers: tenantHeaders()
    });
    expect(store.quotes.get(`${TENANT_A}:${QUOTE_2}`)!.lignes[0]!.qte_facturee_directe).toBe("0.000");
    expect(store.quotes.get(`${TENANT_A}:${QUOTE_2}`)!.statut).toBe("VALIDE");
  });

  it("AC-AV-09 (Parcours 2): BC -> Facture directe (Service) -> Avoir frees order qte_facturee without touching quote qte_commandee", async () => {
    const store = new SharedSalesFlowStore();
    store.quotes.set(`${TENANT_A}:${QUOTE_1}`, {
      id: QUOTE_1,
      tenant_id: TENANT_A,
      numero_devis: "DEV-2026-00200",
      version_num: 1,
      client_id: CLIENT_1,
      modalite_paiement_id: PAY_TERM_1,
      date_expiration: new Date("2026-12-31T00:00:00.000Z"),
      expiration_debloquee: false,
      statut: "CONVERTI",
      lignes: [
        {
          id: QUOTE_LINE_1,
          devis_id: QUOTE_1,
          ordre: 1,
          article_id: ART_1,
          code_article_snapshot: "ART-01",
          designation_snapshot_fr: "Prestation Conseil",
          designation_snapshot_ar: null,
          designation_complementaire: null,
          unite_code_snapshot: "U",
          quantite: "10.000",
          qte_commandee: "10.000",
          qte_facturee_directe: "0.000",
          prix_unitaire_ht: "100.000",
          tarif_source: "TARIF_GLOBAL",
          tarif_source_id: null,
          discount_type: "PERCENT",
          taux_remise_pct: "0.00",
          remise_fixe_tnd: "0.000",
          remise_depasse_plafond: false,
          soumis_fodec: false,
          tva_id: VAT_19,
          tva_code_snapshot: "TVA-19",
          taux_tva_theorique: "19.00",
          taux_tva_effectif: "19.00"
        }
      ]
    });
    store.orders.set(`${TENANT_A}:${CMD_1}`, {
      id: CMD_1,
      tenant_id: TENANT_A,
      devis_id: QUOTE_1,
      numero_commande: "CMD-2026-00200",
      reference_bc_client: "PO-SRV-200",
      client_id: CLIENT_1,
      statut: "EN_COURS",
      lignes: [
        {
          id: CMD_LINE_1,
          commande_id: CMD_1,
          article_id: ART_1,
          qte_commandee: "10.000",
          qte_livree: "0.000",
          qte_facturee: "0.000",
          qte_soldee: "0.000",
          montant_ttc: "1190.000"
        }
      ]
    });
    store.recomputeEncours(TENANT_A, CLIENT_1);

    const events = new InMemoryCommercialEventPublisher();
    const app = buildApp({
      invoicesRepository: new InMemoryIntegratedInvoicesRepository(store),
      creditNotesRepository: new InMemoryIntegratedCreditNotesRepository(store),
      salesPricingRepository: buildSalesPricingRepo(store),
      eventPublisher: events
    });

    // 1. Invoice order directly (no BL -> ORDER_REMAINING) & validate
    const facRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/from-order/${CMD_1}`,
      headers: tenantHeaders(),
      payload: { mode: "ORDER_REMAINING", date_facture: "2026-06-10" }
    });
    expect(facRes.statusCode).toBe(201);
    const facId = facRes.json().id as string;
    await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${facId}/validate`,
      headers: tenantHeaders(),
      payload: {}
    });
    expect(store.orders.get(`${TENANT_A}:${CMD_1}`)!.lignes[0]!.qte_facturee).toBe("10.000");
    expect(store.customers.get(`${TENANT_A}:${CLIENT_1}`)!.encours_consomme_tnd).toBe("1191.000");

    // 2. FULL credit note with reouvrirSourcePourRefacturation = true
    const cnRes = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/from-invoice/${facId}`,
      headers: tenantHeaders(),
      payload: {
        type_avoir: "FULL",
        nature_avoir: "QUANTITATIF",
        date_avoir: "2026-06-12",
        motif_id: MOTIF_1,
        reouvrirSourcePourRefacturation: true
      }
    });
    expect(cnRes.statusCode).toBe(201);
    const cnVal = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/${cnRes.json().id}/validate`,
      headers: tenantHeaders()
    });
    expect(cnVal.statusCode).toBe(200);

    // Order qte_facturee decremented to 0.000, while Quote qte_commandee stays 10.000 (BC still exists)
    expect(store.orders.get(`${TENANT_A}:${CMD_1}`)!.lignes[0]!.qte_facturee).toBe("0.000");
    expect(store.quotes.get(`${TENANT_A}:${QUOTE_1}`)!.lignes[0]!.qte_commandee).toBe("10.000");
    expect(store.quotes.get(`${TENANT_A}:${QUOTE_1}`)!.statut).toBe("CONVERTI");
    expect(store.customers.get(`${TENANT_A}:${CLIENT_1}`)!.encours_consomme_tnd).toBe("1190.000");

    const valEvent = events.events.find((e) => e.event_type === "commercial.credit_note.validated");
    expect(valEvent?.payload).toMatchObject({
      reopenedOrderIds: [CMD_1],
      reopenedQuoteIds: []
    });

    // 3. Re-invoice the order immediately
    const reFac = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/from-order/${CMD_1}`,
      headers: tenantHeaders(),
      payload: { mode: "ORDER_REMAINING", date_facture: "2026-06-15" }
    });
    expect(reFac.statusCode).toBe(201);
  });

  it("AC-AV-10 (Parcours 3): Retroactive POST /reopen-sources on already VALIDEE credit note frees 3 BLs for consolidation and rejects 2nd attempt with 409", async () => {
    const store = new SharedSalesFlowStore();
    store.seedTerrainScenario();
    const events = new InMemoryCommercialEventPublisher();
    const app = buildApp({
      invoicesRepository: new InMemoryIntegratedInvoicesRepository(store),
      creditNotesRepository: new InMemoryIntegratedCreditNotesRepository(store),
      salesPricingRepository: buildSalesPricingRepo(store),
      eventPublisher: events
    });

    // 1. Invoice all 3 BLs into 1 invoice and validate
    const facRes = await app.inject({
      method: "POST",
      url: "/api/sales/invoices/from-delivery-notes",
      headers: tenantHeaders(),
      payload: { deliveryNoteIds: [BL_1, BL_2, BL_3], date_facture: "2026-06-10" }
    });
    const facId = facRes.json().id as string;
    await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${facId}/validate`,
      headers: tenantHeaders(),
      payload: {}
    });

    // 2. Create & validate FULL credit note WITHOUT checking reopen (default false)
    const cnRes = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/from-invoice/${facId}`,
      headers: tenantHeaders(),
      payload: {
        type_avoir: "FULL",
        nature_avoir: "QUANTITATIF",
        date_avoir: "2026-06-12",
        motif_id: MOTIF_1
      }
    });
    const cnId = cnRes.json().id as string;
    const cnVal = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/${cnId}/validate`,
      headers: tenantHeaders()
    });
    expect(cnVal.statusCode).toBe(200);
    expect(cnVal.json().sources_reouvertes).toBe(false);
    expect(cnVal.json().canReopenSources).toBe(true);
    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_1}`)!.statut).toBe("FACTURE");
    expect(store.customers.get(`${TENANT_A}:${CLIENT_1}`)!.encours_consomme_tnd).toBe("0.000");

    // 3. Reject short motif (< 10 chars) with 400
    const shortMotif = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/${cnId}/reopen-sources`,
      headers: tenantHeaders(),
      payload: { motif: "Oubli" }
    });
    expect(shortMotif.statusCode).toBe(400);

    // 4. Cross-tenant isolation -> 404
    const crossReopen = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/${cnId}/reopen-sources`,
      headers: tenantHeaders(TENANT_B, USER_B),
      payload: { motif: "Tentative cross-tenant interdite sur cet avoir" }
    });
    expect(crossReopen.statusCode).toBe(404);

    // 5. Valid retroactive reopen -> frees all 3 BLs + orders + restores encours to 2380.000
    const reopenRes = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/${cnId}/reopen-sources`,
      headers: tenantHeaders(),
      payload: {
        motif: "Oubli de cocher la réouverture lors de la validation — regroupement client"
      }
    });
    expect(reopenRes.statusCode).toBe(200);
    expect(reopenRes.json().sources_reouvertes).toBe(true);
    expect(reopenRes.json().canReopenSources).toBe(false);
    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_1}`)!.statut).toBe("VALIDE");
    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_2}`)!.statut).toBe("VALIDE");
    expect(store.deliveryNotes.get(`${TENANT_A}:${BL_3}`)!.statut).toBe("VALIDE");
    expect(store.customers.get(`${TENANT_A}:${CLIENT_1}`)!.encours_consomme_tnd).toBe("2380.000");

    const reopenEvent = events.events.find(
      (e) => e.event_type === "commercial.credit_note.sources_reopened"
    );
    expect(reopenEvent?.payload).toMatchObject({
      credit_note_id: cnId,
      reopened_delivery_note_ids: [BL_1, BL_2, BL_3],
      reopened_order_ids: [CMD_1, CMD_2],
      reopened_quote_ids: []
    });

    // 6. Second attempt strictly rejected with 409 ERR-AVO-SOURCES-ALREADY-REOPENED
    const secondAttempt = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/${cnId}/reopen-sources`,
      headers: tenantHeaders(),
      payload: { motif: "Seconde tentative qui doit être bloquée en 409" }
    });
    expect(secondAttempt.statusCode).toBe(409);
    expect(secondAttempt.json().code).toBe("ERR-AVO-SOURCES-ALREADY-REOPENED");

    // 7. Consolidate the 3 freed BLs into 1 Invoice and validate -> encours = 2381.000
    const consoRes = await app.inject({
      method: "POST",
      url: "/api/sales/invoices/from-delivery-notes",
      headers: tenantHeaders(),
      payload: { deliveryNoteIds: [BL_1, BL_2, BL_3], date_facture: "2026-06-15" }
    });
    expect(consoRes.statusCode).toBe(201);
    const consoVal = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${consoRes.json().id}/validate`,
      headers: tenantHeaders(),
      payload: {}
    });
    expect(consoVal.statusCode).toBe(200);
    expect(store.customers.get(`${TENANT_A}:${CLIENT_1}`)!.encours_consomme_tnd).toBe("2381.000");
  });

  it("AC-FAC-09 (Parcours 4): Virgin invoice ANNULEE_PAR_AVOIR -> POST /invoices/:id/duplicate creates clean EN_COURS draft with zero residual source links", async () => {
    const store = new SharedSalesFlowStore();
    const events = new InMemoryCommercialEventPublisher();
    const app = buildApp({
      invoicesRepository: new InMemoryIntegratedInvoicesRepository(store),
      creditNotesRepository: new InMemoryIntegratedCreditNotesRepository(store),
      salesPricingRepository: buildSalesPricingRepo(store),
      eventPublisher: events
    });

    // 1. Create & validate virgin direct invoice
    const directRes = await app.inject({
      method: "POST",
      url: "/api/sales/invoices",
      headers: tenantHeaders(),
      payload: {
        client_id: CLIENT_1,
        date_facture: "2026-06-10",
        modalite_paiement_id: PAY_TERM_1,
        valant_bl: true,
        notes: "Prestation annuelle",
        lignes: [{ article_id: ART_1, quantite: "2.000", prix_unitaire_ht: "100.000" }]
      }
    });
    expect(directRes.statusCode).toBe(201);
    const origId = directRes.json().id as string;
    await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${origId}/validate`,
      headers: tenantHeaders(),
      payload: {}
    });

    // 2. Cancel by FULL credit note -> ANNULEE_PAR_AVOIR
    const cnRes = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/from-invoice/${origId}`,
      headers: tenantHeaders(),
      payload: {
        type_avoir: "FULL",
        nature_avoir: "QUANTITATIF",
        date_avoir: "2026-06-12",
        motif_id: MOTIF_1
      }
    });
    await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/${cnRes.json().id}/validate`,
      headers: tenantHeaders()
    });
    expect(store.invoices.get(origId)!.statut_facture).toBe("ANNULEE_PAR_AVOIR");

    // 3. Cross-tenant duplicate -> 404
    const crossDup = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${origId}/duplicate`,
      headers: tenantHeaders(TENANT_B, USER_B)
    });
    expect(crossDup.statusCode).toBe(404);

    // 4. Duplicate invoice -> 201 EN_COURS draft with zero source links & exact fiscal totals
    const dupRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${origId}/duplicate`,
      headers: tenantHeaders()
    });
    expect(dupRes.statusCode).toBe(201);
    const dup = dupRes.json();
    expect(dup.id).not.toBe(origId);
    expect(dup.statut_facture).toBe("EN_COURS");
    expect(dup.reference_facture).toMatch(/^BROUIL-FAC-/);
    expect(dup.devis_id).toBeNull();
    expect(dup.commande_id).toBeNull();
    expect(dup.delivery_notes).toEqual([]);
    expect(dup.valant_bl).toBe(true);
    expect(dup.notes).toBe("Prestation annuelle");
    expect(dup.net_a_payer_ttc).toBe("239.000");
    expect(dup.lignes).toHaveLength(1);
    expect(dup.lignes[0].bl_ligne_id).toBeNull();
    expect(dup.lignes[0].commande_ligne_id).toBeNull();
    expect(dup.lignes[0].devis_ligne_id).toBeNull();

    const dupEvent = events.events.find(
      (e) =>
        e.event_type === "commercial.invoice.created" &&
        (e.payload as Record<string, unknown>).duplicated_from_invoice_id === origId
    );
    expect(dupEvent).toBeDefined();
  });
});
