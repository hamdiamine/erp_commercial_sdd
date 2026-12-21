import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import { AppError } from "./lib/errors.js";
import { InMemoryCommercialEventPublisher } from "./lib/kafka.js";
import { generateInvoicePdfBuffer } from "./lib/invoice-pdf.js";
import type { QuoteRecord, QuotesRepository } from "./modules/quotes/quotes.repository.js";
import type {
  CreateOrderWriteData,
  OrderRecord,
  OrdersRepository
} from "./modules/orders/orders.repository.js";
import {
  millimesBigIntToTndString,
  tndStringToMillimesBigInt,
  type CreateInvoiceData,
  type InvoiceCustomerSummaryRecord,
  type InvoicePaymentTermRecord,
  type InvoiceRecord,
  type InvoicesRepository,
  type QuoteForInvoicingRecord,
  type UpdateInvoiceData
} from "./modules/invoices/invoices.repository.js";
import type { InvoiceDto } from "./modules/invoices/invoices.service.js";
import type {
  PricingArticleRecord,
  PricingCustomerRecord,
  SalesPricingRepository
} from "./modules/sales-pricing/sales-pricing.repository.js";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const USER_1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CLIENT_A = "33333333-3333-4333-8333-333333333333";
const SEC_A = "44444444-4444-4444-8444-444444444444";
const PAY_TERM_A = "55555555-5555-4555-8555-555555555555";
const TVA_19 = "66666666-6666-4666-8666-666666666666";
const ART_GOODS = "77777777-7777-4777-8777-777777777777";
const ART_SERVICE = "88888888-8888-4888-8888-888888888888";
const QUOTE_VALID_ID = "99999999-9999-4999-8999-999999999991";
const QUOTE_LINE_ID = "99999999-9999-4999-8999-999999999992";
const QUOTE_EXPIRED_ID = "99999999-9999-4999-8999-999999999993";
const QUOTE_EXPIRED_LINE_ID = "99999999-9999-4999-8999-999999999994";
const BL_LINKED_ID = "99999999-9999-4999-8999-999999999995";
const BL_LINE_ID = "99999999-9999-4999-8999-999999999996";

function headersFor(tenantId: string, userId = USER_1) {
  return {
    "x-tenant-id": tenantId,
    "x-user-id": userId,
    "x-correlation-id": crypto.randomUUID()
  };
}

class SharedEvolutionBStore {
  quotes = new Map<string, QuoteRecord>();
  orders = new Map<string, OrderRecord>();
  invoices = new Map<string, InvoiceRecord>();

  customer: InvoiceCustomerSummaryRecord = {
    id: CLIENT_A,
    code_client: "CL-001",
    raison_sociale: "Société Carthage SARL",
    type_client: "MORALE",
    matricule_fiscal: "1234567A/A/M/000",
    registre_rne: "B0123452020",
    adresse: "10 Rue de Tunis",
    email_facturation: "facturation@carthage.tn",
    telephone: "+21671111222",
    categorie_client_id: "cat-1",
    secteur_zone_id: SEC_A,
    modalite_paiement_id: PAY_TERM_A,
    statut: "ACTIF",
    encours_autorise_tnd: "100000.000",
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
    id: PAY_TERM_A,
    code: "30J",
    libelle_fr: "30 jours net",
    libelle_ar: "30 يوماً",
    nb_jours: 30,
    fin_de_mois: false,
    nb_echeances: 1,
    tranches_json: [{ pct: 100, jours: 30 }]
  };

  constructor() {
    this.quotes.set(QUOTE_VALID_ID, {
      id: QUOTE_VALID_ID,
      tenant_id: TENANT_A,
      numero_devis: "DEV-2026-00050",
      version_num: 1,
      parent_devis_id: null,
      client_id: CLIENT_A,
      date_devis: new Date("2026-06-01T00:00:00.000Z"),
      duree_validite_jours: 60,
      date_expiration: new Date("2026-08-31T00:00:00.000Z"),
      date_livraison_prevue: new Date("2026-06-20T00:00:00.000Z"),
      modalite_paiement_id: PAY_TERM_A,
      commercial_user_id: USER_1,
      convertir_fiche_tarif: false,
      fiche_tarif_generee_id: null,
      statut: "VALIDE",
      alerte_encours: false,
      depassement_encours_tnd: null,
      motif_rejet_id: null,
      commentaire_rejet: null,
      validated_by: USER_1,
      validated_at: new Date("2026-06-02T00:00:00.000Z"),
      expiration_debloquee: false,
      debloque_expiration_par: null,
      debloque_expiration_at: null,
      motif_deblocage_expiration: null,
      notes: "Devis matériel",
      total_brut_ht: "10000.000",
      total_remise: "0.000",
      total_net_ht: "10000.000",
      total_fodec: "0.000",
      total_base_tva: "10000.000",
      total_tva: "1900.000",
      total_tva_suspendue: "0.000",
      total_ttc: "11900.000",
      vat_breakdown_json: [],
      client_snapshot_json: null,
      created_at: new Date(),
      created_by: USER_1,
      updated_at: new Date(),
      updated_by: USER_1,
      version_lock: 1,
      lignes: [
        {
          id: QUOTE_LINE_ID,
          tenant_id: TENANT_A,
          devis_id: QUOTE_VALID_ID,
          ordre: 1,
          article_id: ART_GOODS,
          code_article_snapshot: "MAT-01",
          designation_snapshot_fr: "Switch 24 Ports",
          designation_snapshot_ar: null,
          designation_complementaire: null,
          unite_code_snapshot: "U",
          quantite: "100.000",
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
          tva_id: TVA_19,
          tva_code_snapshot: "TVA19",
          taux_tva_theorique: "19.00",
          taux_tva_effectif: "19.00",
          brut_ht: "10000.000",
          montant_remise: "0.000",
          net_ht: "10000.000",
          montant_fodec: "0.000",
          base_tva: "10000.000",
          montant_tva: "1900.000",
          montant_ttc: "11900.000"
        }
      ],
      converted_orders: []
    });

    this.quotes.set(QUOTE_EXPIRED_ID, {
      ...this.quotes.get(QUOTE_VALID_ID)!,
      id: QUOTE_EXPIRED_ID,
      numero_devis: "DEV-2026-00051",
      date_expiration: new Date("2026-04-01T00:00:00.000Z"),
      statut: "EXPIRE",
      lignes: [
        {
          ...this.quotes.get(QUOTE_VALID_ID)!.lignes[0]!,
          id: QUOTE_EXPIRED_LINE_ID,
          devis_id: QUOTE_EXPIRED_ID,
          article_id: ART_SERVICE,
          code_article_snapshot: "SRV-01",
          designation_snapshot_fr: "Prestation Conseil",
          quantite: "10.000",
          qte_commandee: "0.000",
          qte_facturee_directe: "0.000"
        }
      ]
    });
  }
}

function buildTestHarness() {
  const store = new SharedEvolutionBStore();
  const publisher = new InMemoryCommercialEventPublisher();

  const pricingRepo: SalesPricingRepository = {
    findCustomerForPricing: async (tenantId, clientId): Promise<PricingCustomerRecord | null> => {
      if (tenantId !== TENANT_A || clientId !== CLIENT_A) return null;
      return {
        id: CLIENT_A,
        tenant_id: TENANT_A,
        code_client: "CL-001",
        raison_sociale: "Société Carthage SARL",
        categorie_client_id: "cat-1",
        secteur_zone_id: SEC_A,
        categorie_client: { id: "cat-1", remise_max_pct: "20.00" },
        secteur_zone: { id: SEC_A, path: `/${SEC_A}/` },
        statut: "ACTIF",
        exonere_tva: false,
        fodec_exempt: false,
        stamp_duty_exempt: false,
        vat_suspension_cert_number: null,
        vat_suspension_po_ref: null,
        vat_suspension_valid_from: null,
        vat_suspension_valid_until: null
      };
    },
    findArticleForPricing: async (tenantId, articleId): Promise<PricingArticleRecord | null> => {
      if (tenantId !== TENANT_A) return null;
      if (articleId === ART_GOODS) {
        return {
          id: ART_GOODS,
          tenant_id: TENANT_A,
          code: "MAT-01",
          designation_fr: "Switch 24 Ports",
          designation_ar: null,
          soumis_fodec: false,
          prix_verrouille_facture: false,
          type_entite_indexation_id: null,
          elements_lies_ids: [],
          statut: "ACTIF",
          unite: { code: "U" },
          famille: { tva_defaut: { id: TVA_19, code: "TVA19", taux: "19.00" } },
          sous_famille: { remise_max_pct: "20.00" }
        };
      }
      if (articleId === ART_SERVICE) {
        return {
          id: ART_SERVICE,
          tenant_id: TENANT_A,
          code: "SRV-01",
          designation_fr: "Prestation Conseil",
          designation_ar: null,
          soumis_fodec: false,
          prix_verrouille_facture: false,
          type_entite_indexation_id: null,
          elements_lies_ids: [],
          statut: "ACTIF",
          unite: { code: "J" },
          famille: { tva_defaut: { id: TVA_19, code: "TVA19", taux: "19.00" } },
          sous_famille: { remise_max_pct: "20.00" }
        };
      }
      return null;
    },
    findSectorAncestorsByType: async () => null,
    findActivePriceListsForArticle: async () => [],
    findActivePricingsForArticle: async () => [],
    findLinkedArticles: async () => []
  };

  const quotesRepo = {
    expireOutdatedQuotes: async () => [],
    list: async (tenantId: string, filters: { convertiblesOnly?: boolean; clientId?: string; search?: string }) => {
      let rows = Array.from(store.quotes.values()).filter((q) => q.tenant_id === tenantId);
      if (filters.clientId) rows = rows.filter((q) => q.client_id === filters.clientId);
      if (filters.search) {
        const s = filters.search.toLowerCase();
        rows = rows.filter((q) => q.numero_devis.toLowerCase().includes(s));
      }
      if (filters.convertiblesOnly) {
        rows = rows.filter(
          (q) =>
            (q.statut === "VALIDE" ||
              q.statut === "CONVERTI_PARTIELLEMENT" ||
              (q.statut === "EXPIRE" && q.expiration_debloquee)) &&
            q.lignes.some(
              (l) =>
                tndStringToMillimesBigInt(l.quantite) >
                tndStringToMillimesBigInt(l.qte_commandee) +
                  tndStringToMillimesBigInt(l.qte_facturee_directe)
            )
        );
      }
      return {
        rows,
        total: rows.length,
        kpis: {
          total_count: rows.length,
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
      };
    },
    findById: async (tenantId: string, id: string) => {
      const q = store.quotes.get(id);
      return q && q.tenant_id === tenantId ? q : null;
    },
    findVersionsByNumber: async () => [],
    unlockExpired: async (params: {
      tenantId: string;
      quoteId: string;
      userId: string;
      unlockedAt: Date;
      motif: string;
    }) => {
      const q = store.quotes.get(params.quoteId);
      if (!q || q.tenant_id !== params.tenantId) {
        throw new AppError(404, "NOT_FOUND", "Not found");
      }
      q.expiration_debloquee = true;
      q.debloque_expiration_par = params.userId;
      q.debloque_expiration_at = params.unlockedAt;
      q.motif_deblocage_expiration = params.motif;
      return q;
    }
  } as unknown as QuotesRepository;

  const ordersRepo = {
    findQuoteForConversion: async (tenantId: string, quoteId: string) => {
      const q = store.quotes.get(quoteId);
      return q && q.tenant_id === tenantId ? q : null;
    },
    findCustomer: async (tenantId: string, clientId: string) =>
      tenantId === TENANT_A && clientId === CLIENT_A
        ? {
            ...store.customer,
            niveau_risque: "SOLVABLE",
            categorie_client: { remise_max_pct: "20.00" },
            secteur_zone: { id: SEC_A, path: `/${SEC_A}/` }
          }
        : null,
    findVatRateById: async (tenantId: string, vatId: string) =>
      tenantId === TENANT_A && vatId === TVA_19
        ? { id: TVA_19, code: "TVA19", taux: "19.00" }
        : null,
    getFodecRateBps: async () => 100,
    getTenantFiscalParams: async () => ({ fodec_rate_bps: 100, stamp_duty_millimes: 1000 }),
    findDuplicateOpenOrderLines: async () => [],
    createWithCreditControl: async (data: CreateOrderWriteData) => {
      if (data.devis_id) {
        const q = store.quotes.get(data.devis_id)!;
        for (const ol of data.lignes) {
          const ql = q.lignes.find((l) => l.id === ol.devis_ligne_id)!;
          const nextCmd =
            tndStringToMillimesBigInt(ql.qte_commandee) +
            tndStringToMillimesBigInt(ol.qte_commandee);
          const directInv = tndStringToMillimesBigInt(ql.qte_facturee_directe);
          if (nextCmd + directInv > tndStringToMillimesBigInt(ql.quantite)) {
            throw new AppError(400, "ERR-CMD-EXCEEDS-QUOTE", "Dépassement reliquat devis");
          }
          ql.qte_commandee = millimesBigIntToTndString(nextCmd);
        }
        const allDone = q.lignes.every(
          (l) =>
            tndStringToMillimesBigInt(l.qte_commandee) +
              tndStringToMillimesBigInt(l.qte_facturee_directe) >=
            tndStringToMillimesBigInt(l.quantite)
        );
        q.statut = allDone ? "CONVERTI" : "CONVERTI_PARTIELLEMENT";
      }

      const id = crypto.randomUUID();
      const order: OrderRecord = {
        id,
        tenant_id: data.tenant_id,
        numero_commande: `CMD-2026-${String(store.orders.size + 1).padStart(5, "0")}`,
        reference_bc_client: data.reference_bc_client ?? null,
        devis_id: data.devis_id,
        client_id: data.client_id,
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
      store.orders.set(id, order);
      return {
        order,
        encoursAutoriseTnd: store.customer.encours_autorise_tnd,
        encoursConsommeTnd: store.customer.encours_consomme_tnd
      };
    }
  } as unknown as OrdersRepository;

  const invoicesRepo: InvoicesRepository = {
    list: async () => ({
      items: [],
      total: 0,
      kpis: {
        en_cours_count: 0,
        en_validation_count: 0,
        ca_valide_mois_ttc: "0.000",
        reliquat_impaye_echu_tnd: "0.000",
        annulees_par_avoir_count: 0
      }
    }),
    findById: async (tenantId, id) => {
      const inv = store.invoices.get(id);
      return inv && inv.tenant_id === tenantId ? inv : null;
    },
    findCustomerById: async (tenantId, clientId) =>
      tenantId === TENANT_A && clientId === CLIENT_A ? store.customer : null,
    findPaymentTermById: async (tenantId, paymentTermId) =>
      tenantId === TENANT_A && paymentTermId === PAY_TERM_A ? store.paymentTerm : null,
    findPenaltyFormulaById: async () => null,
    findOrderForInvoicing: async () => null,
    findArticlesMeta: async (_tenantId, ids) =>
      new Map(
        ids.map((id) => [
          id,
          { id, prix_verrouille_facture: false, elements_lies_ids: [] }
        ])
      ),
    findVatRateById: async (tenantId, vatId) =>
      tenantId === TENANT_A && vatId === TVA_19
        ? { id: TVA_19, code: "TVA19", taux: "19.00" }
        : null,
    getTenantFiscalParams: async () => ({
      fodecRateBps: 100,
      stampDutyMillimes: 1000,
      invoiceNumberFormat: "FAC-{YYYY}-{SEQ5}"
    }),
    getTenantCompanySnapshot: async () => ({
      company_name: "Ma Société TN SARL",
      tax_id: "9999999X/A/M/000",
      rne_number: "B1111112021",
      bank_rib: "08001000123456789012",
      address: "Les Berges du Lac, Tunis",
      phone: "+21671000000",
      email: "contact@masociete.tn"
    }),
    isBlRequiredForGoods: async () => false,
    findGoodsArticleIds: async (_tenantId, articleIds) =>
      new Set(articleIds.filter((id) => id === ART_GOODS)),
    findDeliveryNotesForInvoicing: async (tenantId, ids) => {
      if (tenantId !== TENANT_A || !ids.includes(BL_LINKED_ID)) return [];
      return [
        {
          id: BL_LINKED_ID,
          tenant_id: TENANT_A,
          numero_bl: "BL-2026-00001",
          type_document: "BON_LIVRAISON",
          commande_id: null,
          client_id: CLIENT_A,
          secteur_zone_id: SEC_A,
          date_livraison: new Date("2026-06-10T00:00:00.000Z"),
          statut: "VALIDE",
          lignes: [
            {
              id: BL_LINE_ID,
              bon_livraison_id: BL_LINKED_ID,
              commande_ligne_id: null,
              ordre: 1,
              article_id: ART_GOODS,
              code_article_snapshot: "MAT-01",
              designation_snapshot_fr: "Switch 24 Ports",
              designation_snapshot_ar: null,
              designation_complementaire: null,
              unite_code_snapshot: "U",
              qte_livree: "5.000",
              qte_facturee: "0.000",
              prix_unitaire_ht: "100.000",
              tarif_source: "TARIF_GLOBAL",
              tarif_source_id: null,
              discount_type: "PERCENT",
              taux_remise_pct: "0.00",
              remise_fixe_tnd: "0.000",
              soumis_fodec: false,
              tva_id: TVA_19,
              montant_ttc: "595.000"
            }
          ]
        }
      ];
    },
    findQuoteForInvoicing: async (tenantId, quoteId): Promise<QuoteForInvoicingRecord | null> => {
      const q = store.quotes.get(quoteId);
      if (!q || q.tenant_id !== tenantId) return null;
      return {
        id: q.id,
        tenant_id: q.tenant_id,
        numero_devis: q.numero_devis,
        version_num: q.version_num,
        client_id: q.client_id,
        date_devis: q.date_devis,
        date_expiration: q.date_expiration,
        expiration_debloquee: q.expiration_debloquee,
        modalite_paiement_id: q.modalite_paiement_id,
        statut: q.statut,
        notes: q.notes,
        lignes: q.lignes.map((l) => ({
          id: l.id,
          ordre: l.ordre,
          article_id: l.article_id,
          code_article_snapshot: l.code_article_snapshot,
          designation_snapshot_fr: l.designation_snapshot_fr,
          designation_snapshot_ar: l.designation_snapshot_ar,
          designation_complementaire: l.designation_complementaire,
          unite_code_snapshot: l.unite_code_snapshot,
          quantite: l.quantite,
          qte_commandee: l.qte_commandee,
          qte_facturee_directe: l.qte_facturee_directe,
          prix_unitaire_ht: l.prix_unitaire_ht,
          tarif_source: l.tarif_source,
          tarif_source_id: l.tarif_source_id,
          discount_type: l.discount_type,
          taux_remise_pct: l.taux_remise_pct,
          remise_fixe_tnd: l.remise_fixe_tnd,
          remise_depasse_plafond: l.remise_depasse_plafond,
          soumis_fodec: l.soumis_fodec,
          tva_id: l.tva_id
        }))
      };
    },
    create: async (data: CreateInvoiceData): Promise<InvoiceRecord> => {
      const id = crypto.randomUUID();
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
        devis: data.devis_id
          ? {
              id: data.devis_id,
              numero_devis: store.quotes.get(data.devis_id)!.numero_devis,
              version_num: store.quotes.get(data.devis_id)!.version_num
            }
          : null,
        modalite_paiement: store.paymentTerm,
        lignes: data.lignes.map((l) => ({
          ...l,
          id: crypto.randomUUID(),
          tenant_id: data.tenant_id,
          facture_id: id
        })),
        echeancier: [],
        delivery_notes: (data.deliveryNoteIds ?? []).map((blId) => ({
          bon_livraison_id: blId,
          numero_bl: "BL-2026-00001",
          type_document: "BON_LIVRAISON",
          date_livraison: new Date("2026-06-10T00:00:00.000Z"),
          commande_id: null
        }))
      };
      store.invoices.set(id, record);
      return record;
    },
    createFromQuoteAtomic: async (data: CreateInvoiceData, quoteId: string) => {
      const q = store.quotes.get(quoteId)!;
      for (const fl of data.lignes) {
        if (!fl.devis_ligne_id) continue;
        const ql = q.lignes.find((l) => l.id === fl.devis_ligne_id)!;
        const nextInv =
          tndStringToMillimesBigInt(ql.qte_facturee_directe) +
          tndStringToMillimesBigInt(fl.quantite);
        const cmdQty = tndStringToMillimesBigInt(ql.qte_commandee);
        if (nextInv + cmdQty > tndStringToMillimesBigInt(ql.quantite)) {
          throw new AppError(400, "ERR-FAC-EXCEEDS-QUOTE", "Dépassement reliquat devis");
        }
        ql.qte_facturee_directe = millimesBigIntToTndString(nextInv);
      }
      const allDone = q.lignes.every(
        (l) =>
          tndStringToMillimesBigInt(l.qte_commandee) +
            tndStringToMillimesBigInt(l.qte_facturee_directe) >=
          tndStringToMillimesBigInt(l.quantite)
      );
      q.statut = allDone ? "CONVERTI" : "CONVERTI_PARTIELLEMENT";
      return invoicesRepo.create({ ...data, devis_id: quoteId });
    },
    update: async (tenantId: string, id: string, data: UpdateInvoiceData) => {
      const inv = store.invoices.get(id);
      if (!inv || inv.tenant_id !== tenantId) throw new AppError(404, "NOT_FOUND", "Not found");
      if (data.valant_bl !== undefined) inv.valant_bl = data.valant_bl;
      inv.notes = data.notes;
      inv.version_lock += 1;
      return inv;
    },
    updateStatus: async () => {
      throw new Error("not used");
    },
    validateAtomic: async () => {
      throw new Error("not used");
    },
    cancelValidationAtomic: async () => {
      throw new Error("not used");
    }
  };

  const app = buildApp({
    salesPricingRepository: pricingRepo,
    quotesRepository: quotesRepo,
    ordersRepository: ordersRepo,
    invoicesRepository: invoicesRepo,
    eventPublisher: publisher
  });

  return { app, store, events: publisher.events };
}

describe("03-sales-flow — Evolution B (Devis → Facture, reliquat_devis, valant_bl & PDF)", () => {
  it("handles partial Devis → Facture (40/100) then Devis → Commande (60/100) and rejects over-conversion", async () => {
    const { app, store } = buildTestHarness();

    // 1. Devis → Facture partielle : 40 sur 100
    const facRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/from-quote/${QUOTE_VALID_ID}`,
      headers: headersFor(TENANT_A),
      payload: {
        date_facture: "2026-06-15",
        lignes: [{ devis_ligne_id: QUOTE_LINE_ID, quantite: "40.000" }]
      }
    });
    expect(facRes.statusCode).toBe(201);
    const fac = facRes.json() as InvoiceDto;
    expect(fac.devis_id).toBe(QUOTE_VALID_ID);
    expect(fac.devis?.numero_devis).toBe("DEV-2026-00050");
    // Auto-detected valant_bl = true because ART_GOODS is a material article
    expect(fac.valant_bl).toBe(true);
    expect(fac.lignes[0]?.devis_ligne_id).toBe(QUOTE_LINE_ID);
    expect(fac.lignes[0]?.quantite).toBe("40.000");

    // Quote should now be CONVERTI_PARTIELLEMENT with reliquat = 60.000
    const quoteAfterFac = store.quotes.get(QUOTE_VALID_ID)!;
    expect(quoteAfterFac.statut).toBe("CONVERTI_PARTIELLEMENT");
    expect(quoteAfterFac.lignes[0]?.qte_facturee_directe).toBe("40.000");

    // Check convertiblesOnly=true returns the quote with qte_reliquat = 60.000
    const listRes = await app.inject({
      method: "GET",
      url: `/api/sales/quotes?convertiblesOnly=true&clientId=${CLIENT_A}`,
      headers: headersFor(TENANT_A)
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().data).toHaveLength(1);
    expect(listRes.json().data[0].lignes[0].qte_reliquat).toBe("60.000");

    // 2. Attempt to exceed remaining 60 via Facture → ERR-FAC-EXCEEDS-QUOTE
    const overFacRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/from-quote/${QUOTE_VALID_ID}`,
      headers: headersFor(TENANT_A),
      payload: {
        date_facture: "2026-06-15",
        lignes: [{ devis_ligne_id: QUOTE_LINE_ID, quantite: "61.000" }]
      }
    });
    expect(overFacRes.statusCode).toBe(400);
    expect(overFacRes.json().code).toBe("ERR-FAC-EXCEEDS-QUOTE");

    // 3. Attempt to exceed remaining 60 via Commande → ERR-CMD-EXCEEDS-QUOTE
    const overCmdRes = await app.inject({
      method: "POST",
      url: `/api/sales/orders/from-quote/${QUOTE_VALID_ID}`,
      headers: headersFor(TENANT_A),
      payload: {
        date_commande: "2026-06-15",
        lignes: [{ devis_ligne_id: QUOTE_LINE_ID, quantite: "61.000" }]
      }
    });
    expect(overCmdRes.statusCode).toBe(400);
    expect(overCmdRes.json().code).toBe("ERR-CMD-EXCEEDS-QUOTE");

    // 4. Convert exact remaining 60 via Commande → Quote becomes CONVERTI
    const cmdRes = await app.inject({
      method: "POST",
      url: `/api/sales/orders/from-quote/${QUOTE_VALID_ID}`,
      headers: headersFor(TENANT_A),
      payload: {
        date_commande: "2026-06-15",
        reference_bc_client: "BC-CLI-2026-60",
        lignes: [{ devis_ligne_id: QUOTE_LINE_ID, quantite: "60.000" }]
      }
    });
    expect(cmdRes.statusCode, JSON.stringify(cmdRes.json())).toBe(201);
    expect(store.quotes.get(QUOTE_VALID_ID)!.statut).toBe("CONVERTI");

    // Quote no longer appears in convertiblesOnly=true
    const listAfterRes = await app.inject({
      method: "GET",
      url: `/api/sales/quotes?convertiblesOnly=true`,
      headers: headersFor(TENANT_A)
    });
    expect(listAfterRes.statusCode).toBe(200);
    expect(listAfterRes.json().data).toHaveLength(0);
  });

  it("rejects Devis → Facture on expired quote (ERR-CMD-002) and accepts after unlock-expired", async () => {
    const { app } = buildTestHarness();

    const blockedRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/from-quote/${QUOTE_EXPIRED_ID}`,
      headers: headersFor(TENANT_A),
      payload: { date_facture: "2026-06-15" }
    });
    expect(blockedRes.statusCode).toBe(409);
    expect(blockedRes.json().code).toBe("ERR-CMD-002");

    // Unlock expired quote
    const unlockRes = await app.inject({
      method: "POST",
      url: `/api/sales/quotes/${QUOTE_EXPIRED_ID}/unlock-expired`,
      headers: headersFor(TENANT_A),
      payload: { motif: "Accord exceptionnel de la direction commerciale" }
    });
    expect(unlockRes.statusCode).toBe(200);

    // Retry Devis → Facture (service-only quote => valant_bl auto-false)
    const okRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/from-quote/${QUOTE_EXPIRED_ID}`,
      headers: headersFor(TENANT_A),
      payload: { date_facture: "2026-06-15" }
    });
    expect(okRes.statusCode).toBe(201);
    expect(okRes.json().valant_bl).toBe(false);
  });

  it("enforces valant_bl rules: allowed on direct invoice, rejected with ERR-FAC-VALANT-BL-CONFLICT when linked to BL", async () => {
    const { app } = buildTestHarness();

    // 1. Direct invoice with service → explicit valant_bl=true allowed
    const directRes = await app.inject({
      method: "POST",
      url: "/api/sales/invoices",
      headers: headersFor(TENANT_A),
      payload: {
        client_id: CLIENT_A,
        date_facture: "2026-06-15",
        modalite_paiement_id: PAY_TERM_A,
        valant_bl: true,
        lignes: [
          {
            article_id: ART_SERVICE,
            quantite: "2.000",
            prix_unitaire_ht: "150.000",
            discount_type: "PERCENT",
            taux_remise_pct: 0,
            tva_id: TVA_19
          }
        ]
      }
    });
    expect(directRes.statusCode).toBe(201);
    expect(directRes.json().valant_bl).toBe(true);

    // 2. Invoice from delivery notes forces valant_bl = false and rejects PATCH valant_bl = true
    const blInvRes = await app.inject({
      method: "POST",
      url: "/api/sales/invoices/from-delivery-notes",
      headers: headersFor(TENANT_A),
      payload: {
        deliveryNoteIds: [BL_LINKED_ID],
        date_facture: "2026-06-15"
      }
    });
    expect(blInvRes.statusCode).toBe(201);
    const blInv = blInvRes.json() as InvoiceDto;
    expect(blInv.valant_bl).toBe(false);

    const patchConflictRes = await app.inject({
      method: "PATCH",
      url: `/api/sales/invoices/${blInv.id}`,
      headers: headersFor(TENANT_A),
      payload: { valant_bl: true }
    });
    expect(patchConflictRes.statusCode).toBe(400);
    expect(patchConflictRes.json().code).toBe("ERR-FAC-VALANT-BL-CONFLICT");
  });

  it("renders 'FACTURE / BON DE LIVRAISON' + client receipt block in PDF when valant_bl=true vs 'FACTURE' when false", async () => {
    const baseInvoice: InvoiceDto = {
      id: crypto.randomUUID(),
      tenant_id: TENANT_A,
      reference_facture: "FAC-2026-00123",
      has_legal_number: true,
      exercice_comptable: 2026,
      devis_id: QUOTE_VALID_ID,
      commande_id: null,
      valant_bl: true,
      client_id: CLIENT_A,
      secteur_zone_id: SEC_A,
      modalite_paiement_id: PAY_TERM_A,
      formule_penalite_id: null,
      date_facture: "2026-06-15",
      date_echeance: "2026-07-15",
      est_echue: false,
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
      montant_lettres_fr: "Cent vingt dinars",
      montant_lettres_ar: null,
      ventilation_tva: [],
      client_snapshot: {
        code_client: "CL-001",
        raison_sociale: "Société Carthage SARL",
        type_client: "MORALE",
        matricule_fiscal: "1234567A/A/M/000",
        registre_rne: "B0123452020",
        adresse: "10 Rue de Tunis",
        email_facturation: "facturation@carthage.tn",
        telephone: "+21671111222",
        exonere_tva: false,
        fodec_exempt: false,
        stamp_duty_exempt: false,
        vat_suspension_cert_number: null,
        vat_suspension_po_ref: null,
        vat_suspension_valid_from: null,
        vat_suspension_valid_until: null
      },
      tenant_snapshot: {
        company_name: "Ma Société TN SARL",
        tax_id: "9999999X/A/M/000",
        rne_number: "B1111112021",
        bank_rib: null,
        address: "Tunis",
        phone: null,
        email: null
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
      devis: { id: QUOTE_VALID_ID, numero_devis: "DEV-2026-00050", version_num: 1 },
      lignes: [],
      echeancier: [],
      avoirs: [],
      delivery_notes: []
    };

    const pdfValantBl = await generateInvoicePdfBuffer({ ...baseInvoice, valant_bl: true }, "fr");
    expect(pdfValantBl.byteLength).toBeGreaterThan(500);
    // Decompress/inspect PDF text streams or check raw buffer contains uncompressed or valid PDF
    const { inflateSync } = await import("node:zlib");
    const extractPdfText = (buf: Buffer): string => {
      const latin = buf.toString("latin1");
      const streams: string[] = [];
      const regex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(latin)) !== null) {
        const raw = Buffer.from(match[1]!, "latin1");
        let content: string;
        try {
          content = inflateSync(raw).toString("latin1");
        } catch {
          content = match[1]!;
        }
        // Decode PDFKit hex strings inside TJ arrays: [<464143> 20 <54555245>] TJ
        const tjRegex = /\[([\s\S]*?)\]\s*TJ/g;
        let tjMatch: RegExpExecArray | null;
        while ((tjMatch = tjRegex.exec(content)) !== null) {
          const hexParts = tjMatch[1]!.match(/<([0-9a-fA-F]+)>/g) ?? [];
          const decoded = hexParts
            .map((h) => Buffer.from(h.slice(1, -1), "hex").toString("latin1"))
            .join("");
          streams.push(decoded);
        }
      }
      return streams.join("\n");
    };

    const textTrue = extractPdfText(pdfValantBl);
    expect(textTrue).toContain("FACTURE / BON DE LIVRAISON");
    expect(textTrue).toContain("DECHARGE / RECEPTION CLIENT");

    const pdfStandard = await generateInvoicePdfBuffer({ ...baseInvoice, valant_bl: false }, "fr");
    const textFalse = extractPdfText(pdfStandard);
    expect(textFalse).toContain("FACTURE");
    expect(textFalse).not.toContain("FACTURE / BON DE LIVRAISON");
    expect(textFalse).not.toContain("DECHARGE / RECEPTION CLIENT");
  });

  it("enforces strict tenant_id isolation on Devis → Facture", async () => {
    const { app } = buildTestHarness();

    const crossTenantRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/from-quote/${QUOTE_VALID_ID}`,
      headers: headersFor(TENANT_B),
      payload: { date_facture: "2026-06-15" }
    });
    expect(crossTenantRes.statusCode).toBe(404);
  });
});
