import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildApp } from "../../app.js";
import { InMemoryCommercialEventPublisher } from "../../lib/kafka.js";
import type { QuoteVatRateRecord } from "../quotes/quotes.repository.js";
import type { SalesPricingRepository } from "../sales-pricing/sales-pricing.repository.js";
import {
  formatInvoiceNumber,
  millimesBigIntToTndString,
  tndStringToMillimesBigInt,
  type CancelValidationAtomicParams,
  type CreateInvoiceData,
  type InvoiceArticleMeta,
  type InvoiceCustomerSummaryRecord,
  type InvoicePaymentTermRecord,
  type InvoicePenaltyFormulaRecord,
  type InvoiceRecord,
  type InvoicesRepository,
  type InvoiceTenantSnapshot,
  type ListInvoicesParams,
  type OrderForInvoicingRecord,
  type UpdateInvoiceData,
  type ValidateInvoiceAtomicParams
} from "./invoices.repository.js";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const CLIENT_A = "cccccccc-1111-4111-8111-111111111111";
const SECTOR_A = "dddddddd-1111-4111-8111-111111111111";
const PAYTERM_3X = "eeeeeeee-1111-4111-8111-111111111111";
const FORMULA_MODIFIABLE = "ffffffff-1111-4111-8111-111111111111";
const FORMULA_LOCKED = "ffffffff-2222-4222-8222-222222222222";
const TVA_19 = "99999999-1111-4111-8111-111111111111";
const ART_LOCKED = "77777777-1111-4111-8111-111111111111";
const ART_UNLOCKED = "77777777-2222-4222-8222-222222222222";
const ORDER_A = "88888888-1111-4111-8111-111111111111";
const ORDER_LINE_1 = "88888888-aaaa-4aaa-8aaa-111111111111";
const ORDER_BLOCKED = "88888888-2222-4222-8222-222222222222";

class InMemoryInvoicesTestHarness {
  customers = new Map<string, InvoiceCustomerSummaryRecord & { tenant_id: string }>();
  paymentTerms = new Map<string, InvoicePaymentTermRecord & { tenant_id: string }>();
  formulas = new Map<string, InvoicePenaltyFormulaRecord & { tenant_id: string }>();
  vatRates = new Map<string, QuoteVatRateRecord & { tenant_id: string }>();
  articles = new Map<
    string,
    {
      tenant_id: string;
      id: string;
      code: string;
      designation_fr: string;
      designation_ar: string | null;
      unite_code: string;
      soumis_fodec: boolean;
      prix_verrouille_facture: boolean;
      price_ht: string;
      elements_lies_ids: string[];
    }
  >();
  orders = new Map<string, OrderForInvoicingRecord>();
  invoices = new Map<string, InvoiceRecord>();
  sequences = new Map<string, number>();

  constructor() {
    this.customers.set(CLIENT_A, {
      tenant_id: TENANT_A,
      id: CLIENT_A,
      code_client: "CL-001",
      raison_sociale: "Société Client Alpha SARL",
      type_client: "MORALE",
      matricule_fiscal: "1234567/A/M/000",
      registre_rne: "B0123456789",
      adresse: "15 Avenue Habib Bourguiba, Tunis",
      email_facturation: "facturation@client-alpha.tn",
      telephone: "+216 71 000 000",
      categorie_client_id: "33333333-1111-4111-8111-111111111111",
      secteur_zone_id: SECTOR_A,
      modalite_paiement_id: PAYTERM_3X,
      statut: "ACTIF",
      encours_autorise_tnd: "5000.000",
      encours_consomme_tnd: "1000.000",
      exonere_tva: false,
      fodec_exempt: false,
      stamp_duty_exempt: false,
      vat_suspension_cert_number: null,
      vat_suspension_po_ref: null,
      vat_suspension_valid_from: null,
      vat_suspension_valid_until: null
    });

    this.paymentTerms.set(PAYTERM_3X, {
      tenant_id: TENANT_A,
      id: PAYTERM_3X,
      code: "3X-FDM",
      libelle_fr: "3 tranches fin de mois",
      libelle_ar: "3 أقساط نهاية الشهر",
      nb_jours: 60,
      fin_de_mois: true,
      nb_echeances: 3,
      tranches_json: [
        { pct: 33.33, jours: 0 },
        { pct: 33.33, jours: 30 },
        { pct: 33.34, jours: 60 }
      ]
    });

    this.formulas.set(FORMULA_MODIFIABLE, {
      tenant_id: TENANT_A,
      id: FORMULA_MODIFIABLE,
      code: "PEN-STD",
      intitule: "Pénalité standard modifiable",
      expression:
        "MIN(MONTANT_TTC * TAUX_FIXE / 100 * NB_JOURS_RETARD, MONTANT_TTC * PLAFOND_PCT / 100)",
      taux_fixe_pct: "0.5000",
      plafond_pct: "10.00",
      jours_franchise: 5,
      modifiable_facture: true
    });

    this.formulas.set(FORMULA_LOCKED, {
      tenant_id: TENANT_A,
      id: FORMULA_LOCKED,
      code: "PEN-LOCK",
      intitule: "Pénalité verrouillée",
      expression: "MONTANT_TTC * TAUX_FIXE / 100 * NB_JOURS_RETARD",
      taux_fixe_pct: "0.2000",
      plafond_pct: "5.00",
      jours_franchise: 0,
      modifiable_facture: false
    });

    this.vatRates.set(TVA_19, {
      tenant_id: TENANT_A,
      id: TVA_19,
      code: "TVA-19",
      taux: "19.00"
    });

    this.articles.set(ART_LOCKED, {
      tenant_id: TENANT_A,
      id: ART_LOCKED,
      code: "ART-LOCK-01",
      designation_fr: "Serveur Rack Pro",
      designation_ar: "خادم احترافي",
      unite_code: "U",
      soumis_fodec: true,
      prix_verrouille_facture: true,
      price_ht: "100.000",
      elements_lies_ids: []
    });

    this.articles.set(ART_UNLOCKED, {
      tenant_id: TENANT_A,
      id: ART_UNLOCKED,
      code: "ART-FREE-01",
      designation_fr: "Prestation Conseil",
      designation_ar: "استشارة",
      unite_code: "J",
      soumis_fodec: false,
      prix_verrouille_facture: false,
      price_ht: "250.000",
      elements_lies_ids: []
    });

    // Active Order: 10 units * 100.000 HT + FODEC 1% (10.000) + TVA 19% (191.900) = 1201.900 TTC
    this.orders.set(ORDER_A, {
      id: ORDER_A,
      tenant_id: TENANT_A,
      numero_commande: "CMD-2026-00001",
      client_id: CLIENT_A,
      secteur_zone_id: SECTOR_A,
      modalite_paiement_id: PAYTERM_3X,
      formule_penalite_id: FORMULA_MODIFIABLE,
      statut: "EN_COURS",
      lignes: [
        {
          id: ORDER_LINE_1,
          ordre: 1,
          article_id: ART_LOCKED,
          code_article_snapshot: "ART-LOCK-01",
          designation_snapshot_fr: "Serveur Rack Pro",
          designation_snapshot_ar: "خادم احترافي",
          designation_complementaire: null,
          unite_code_snapshot: "U",
          qte_commandee: "10.000",
          qte_facturee: "0.000",
          qte_soldee: "0.000",
          prix_unitaire_ht: "100.000",
          tarif_source: "TARIF_GLOBAL",
          tarif_source_id: null,
          discount_type: "PERCENT",
          taux_remise_pct: "0.00",
          remise_fixe_tnd: "0.000",
          remise_depasse_plafond: false,
          soumis_fodec: true,
          tva_id: TVA_19,
          montant_ttc: "1201.900"
        }
      ]
    });

    // Client initial encours already includes ORDER_A (1201.900)
    this.customers.get(CLIENT_A)!.encours_consomme_tnd = "1201.900";

    this.orders.set(ORDER_BLOCKED, {
      ...this.orders.get(ORDER_A)!,
      id: ORDER_BLOCKED,
      numero_commande: "CMD-2026-00002",
      statut: "BLOQUEE_ENCOURS"
    });
  }

  createSalesPricingRepo(): SalesPricingRepository {
    return {
      findCustomerForPricing: async (tenantId, clientId) => {
        const c = this.customers.get(clientId);
        if (!c || c.tenant_id !== tenantId) return null;
        return {
          id: c.id,
          tenant_id: c.tenant_id,
          code_client: c.code_client,
          raison_sociale: c.raison_sociale,
          categorie_client_id: c.categorie_client_id,
          secteur_zone_id: c.secteur_zone_id,
          statut: "ACTIF",
          exonere_tva: c.exonere_tva,
          fodec_exempt: c.fodec_exempt,
          stamp_duty_exempt: c.stamp_duty_exempt,
          vat_suspension_cert_number: c.vat_suspension_cert_number,
          vat_suspension_po_ref: c.vat_suspension_po_ref,
          vat_suspension_valid_from: c.vat_suspension_valid_from,
          vat_suspension_valid_until: c.vat_suspension_valid_until,
          categorie_client: {
            id: c.categorie_client_id,
            remise_max_pct: "15.00"
          },
          secteur_zone: {
            id: c.secteur_zone_id,
            path: `/${c.secteur_zone_id}/`
          }
        };
      },
      findArticleForPricing: async (tenantId, articleId) => {
        const a = this.articles.get(articleId);
        if (!a || a.tenant_id !== tenantId) return null;
        return {
          id: a.id,
          tenant_id: a.tenant_id,
          code: a.code,
          designation_fr: a.designation_fr,
          designation_ar: a.designation_ar,
          type_entite_indexation_id: null,
          soumis_fodec: a.soumis_fodec,
          prix_verrouille_facture: a.prix_verrouille_facture,
          elements_lies_ids: a.elements_lies_ids,
          statut: "ACTIF",
          unite: { code: a.unite_code },
          famille: {
            tva_defaut: {
              id: TVA_19,
              code: "TVA-19",
              taux: "19.00"
            }
          },
          sous_famille: {
            remise_max_pct: "10.00"
          }
        };
      },
      findSectorAncestorsByType: async () => null,
      findActivePriceListsForArticle: async () => [],
      findActivePricingsForArticle: async (tenantId, articleId) => {
        const a = this.articles.get(articleId);
        if (!a || a.tenant_id !== tenantId) return [];
        return [
          {
            id: "55555555-1111-4111-8111-111111111111",
            secteur_zone_id: null,
            categorie_client_id: null,
            statut: "ACTIF",
            periods: [
              {
                id: "55555555-2222-4222-8222-222222222222",
                prix_unitaire_ht: a.price_ht,
                date_debut: new Date("2025-01-01T00:00:00.000Z"),
                date_fin: null,
                tva: {
                  id: TVA_19,
                  code: "TVA-19",
                  taux: "19.00"
                }
              }
            ]
          }
        ];
      },
      findLinkedArticles: async () => []
    };
  }

  createInvoicesRepo(): InvoicesRepository {
    return {
      list: async (params: ListInvoicesParams) => {
        const all = Array.from(this.invoices.values()).filter(
          (inv) => inv.tenant_id === params.tenantId
        );
        let filtered = all;
        if (params.statutFacture) {
          filtered = filtered.filter((inv) => inv.statut_facture === params.statutFacture);
        }
        if (params.statutReglement) {
          filtered = filtered.filter((inv) => inv.statut_reglement === params.statutReglement);
          if (params.statutReglement !== "ANNULEE_PAR_AVOIR" && !params.statutFacture) {
            filtered = filtered.filter((inv) => inv.statut_facture !== "ANNULEE_PAR_AVOIR");
          }
        }
        if (params.echuesUniquement) {
          filtered = filtered.filter(
            (inv) =>
              inv.statut_facture === "VALIDEE" &&
              (inv.statut_reglement === "NON_REGLEE" ||
                inv.statut_reglement === "REGLEE_PARTIELLEMENT") &&
              tndStringToMillimesBigInt(inv.reliquat_tnd) > 0n &&
              inv.date_echeance.toISOString().slice(0, 10) < params.todayIso
          );
        }
        if (params.clientId) {
          filtered = filtered.filter((inv) => inv.client_id === params.clientId);
        }
        if (params.search) {
          const q = params.search.toLowerCase();
          filtered = filtered.filter((inv) =>
            inv.reference_facture.toLowerCase().includes(q)
          );
        }
        const enCoursCount = all.filter((i) => i.statut_facture === "EN_COURS").length;
        const enValidationCount = all.filter((i) => i.statut_facture === "EN_VALIDATION").length;
        const annuleesParAvoirCount = all.filter(
          (i) => i.statut_facture === "ANNULEE_PAR_AVOIR"
        ).length;
        const caValide = all
          .filter((i) => i.statut_facture === "VALIDEE")
          .reduce((acc, i) => acc + tndStringToMillimesBigInt(i.net_a_payer_ttc), 0n);
        const impayeEchu = all
          .filter(
            (i) =>
              i.statut_facture === "VALIDEE" &&
              (i.statut_reglement === "NON_REGLEE" ||
                i.statut_reglement === "REGLEE_PARTIELLEMENT") &&
              tndStringToMillimesBigInt(i.reliquat_tnd) > 0n &&
              i.date_echeance.toISOString().slice(0, 10) < params.todayIso
          )
          .reduce((acc, i) => acc + tndStringToMillimesBigInt(i.reliquat_tnd), 0n);

        return {
          items: filtered.slice((params.page - 1) * params.limit, params.page * params.limit),
          total: filtered.length,
          kpis: {
            en_cours_count: enCoursCount,
            en_validation_count: enValidationCount,
            ca_valide_mois_ttc: millimesBigIntToTndString(caValide),
            reliquat_impaye_echu_tnd: millimesBigIntToTndString(impayeEchu),
            annulees_par_avoir_count: annuleesParAvoirCount
          }
        };
      },
      findById: async (tenantId, id) => {
        const inv = this.invoices.get(id);
        if (!inv || inv.tenant_id !== tenantId) return null;
        return inv;
      },
      findCustomerById: async (tenantId, clientId) => {
        const c = this.customers.get(clientId);
        if (!c || c.tenant_id !== tenantId) return null;
        return c;
      },
      findPaymentTermById: async (tenantId, paymentTermId) => {
        const pt = this.paymentTerms.get(paymentTermId);
        if (!pt || pt.tenant_id !== tenantId) return null;
        return pt;
      },
      findPenaltyFormulaById: async (tenantId, formulaId) => {
        const f = this.formulas.get(formulaId);
        if (!f || f.tenant_id !== tenantId) return null;
        return f;
      },
      findOrderForInvoicing: async (tenantId, orderId) => {
        const o = this.orders.get(orderId);
        if (!o || o.tenant_id !== tenantId) return null;
        return o;
      },
      findArticlesMeta: async (tenantId, articleIds) => {
        const map = new Map<string, InvoiceArticleMeta>();
        for (const id of articleIds) {
          const a = this.articles.get(id);
          if (a && a.tenant_id === tenantId) {
            map.set(id, {
              id: a.id,
              prix_verrouille_facture: a.prix_verrouille_facture,
              elements_lies_ids: a.elements_lies_ids
            });
          }
        }
        return map;
      },
      findVatRateById: async (tenantId, vatId) => {
        const v = this.vatRates.get(vatId);
        if (!v || v.tenant_id !== tenantId) return null;
        return v;
      },
      getTenantFiscalParams: async () => ({
        fodecRateBps: 100,
        stampDutyMillimes: 1000,
        invoiceNumberFormat: "FAC-{YYYY}-{SEQ5}"
      }),
      getTenantCompanySnapshot: async (): Promise<InvoiceTenantSnapshot> => ({
        company_name: "Alpha ERP SARL",
        tax_id: "1234567/A/M/000",
        rne_number: "B11223344",
        bank_rib: "08001000123456789012",
        address: "Les Berges du Lac, Tunis",
        phone: "+216 71 111 222",
        email: "contact@alpha.tn"
      }),
      create: async (data: CreateInvoiceData) => {
        const id = crypto.randomUUID();
        const now = new Date();
        const customer = this.customers.get(data.client_id);
        const pt = this.paymentTerms.get(data.modalite_paiement_id);
        const formula = data.formule_penalite_id
          ? this.formulas.get(data.formule_penalite_id) ?? null
          : null;
        const order = data.commande_id ? this.orders.get(data.commande_id) ?? null : null;

        const record: InvoiceRecord = {
          id,
          tenant_id: data.tenant_id,
          reference_facture: data.reference_facture,
          has_legal_number: false,
          exercice_comptable: data.exercice_comptable,
          commande_id: data.commande_id,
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
          created_at: now,
          created_by: data.user_id,
          updated_at: now,
          updated_by: data.user_id,
          version_lock: 1,
          commande: order
            ? { id: order.id, numero_commande: order.numero_commande, statut: order.statut }
            : null,
          ...(customer ? { client: customer } : {}),
          ...(pt ? { modalite_paiement: pt } : {}),
          formule_penalite: formula,
          lignes: data.lignes.map((l) => ({
            ...l,
            id: crypto.randomUUID(),
            tenant_id: data.tenant_id,
            facture_id: id
          })),
          echeancier: []
        };
        this.invoices.set(id, record);
        return record;
      },
      update: async (tenantId, id, data: UpdateInvoiceData) => {
        const existing = this.invoices.get(id)!;
        const updated: InvoiceRecord = {
          ...existing,
          exercice_comptable: data.exercice_comptable,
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
          montant_lettres_fr: data.montant_lettres_fr,
          montant_lettres_ar: data.montant_lettres_ar,
          ventilation_tva_json: data.ventilation_tva_json,
          notes: data.notes,
          updated_at: new Date(),
          updated_by: data.user_id,
          version_lock: existing.version_lock + 1,
          lignes: data.lignes.map((l) => ({
            ...l,
            id: crypto.randomUUID(),
            tenant_id: tenantId,
            facture_id: id
          }))
        };
        this.invoices.set(id, updated);
        return updated;
      },
      updateStatus: async (_tenantId, id, statut, userId) => {
        const existing = this.invoices.get(id)!;
        const updated: InvoiceRecord = {
          ...existing,
          statut_facture: statut,
          updated_at: new Date(),
          updated_by: userId,
          version_lock: existing.version_lock + 1
        };
        this.invoices.set(id, updated);
        return updated;
      },
      validateAtomic: async (params: ValidateInvoiceAtomicParams) => {
        const existing = this.invoices.get(params.invoiceId)!;
        let reference = existing.reference_facture;
        if (!existing.has_legal_number) {
          const key = `${params.tenantId}:${params.exerciceComptable}`;
          const next = (this.sequences.get(key) ?? 0) + 1;
          this.sequences.set(key, next);
          reference = formatInvoiceNumber(params.numberFormat, params.exerciceComptable, next);
        }

        // Update order lines qte_facturee
        if (existing.commande_id) {
          const order = this.orders.get(existing.commande_id);
          if (order) {
            for (const q of params.orderLineQuantities) {
              const oLine = order.lignes.find((l) => l.id === q.commande_ligne_id);
              if (oLine) {
                const nextQty =
                  tndStringToMillimesBigInt(oLine.qte_facturee) + q.quantite_milli;
                oLine.qte_facturee = millimesBigIntToTndString(nextQty);
              }
            }
          }
        }

        // Update customer encours without double counting
        const customer = this.customers.get(existing.client_id)!;
        const curEncours = tndStringToMillimesBigInt(customer.encours_consomme_tnd);
        const nextEncours =
          curEncours + params.net_a_payer_millimes - params.invoicedOrderTtcMillimes;
        customer.encours_consomme_tnd = millimesBigIntToTndString(
          nextEncours < 0n ? 0n : nextEncours
        );

        const updated: InvoiceRecord = {
          ...existing,
          reference_facture: reference,
          has_legal_number: true,
          date_echeance: params.date_echeance,
          montant_brut_ht: params.montant_brut_ht,
          total_remise: params.total_remise,
          montant_ht: params.montant_ht,
          montant_fodec: params.montant_fodec,
          total_base_tva: params.total_base_tva,
          montant_tva: params.montant_tva,
          total_tva_suspendue: params.total_tva_suspendue,
          timbre_fiscal_applique: params.timbre_fiscal_applique,
          timbre_fiscal: params.timbre_fiscal,
          montant_ttc: params.montant_ttc,
          net_a_payer_ttc: params.net_a_payer_ttc,
          reliquat_tnd: params.net_a_payer_ttc,
          montant_lettres_fr: params.montant_lettres_fr,
          montant_lettres_ar: params.montant_lettres_ar,
          ventilation_tva_json: params.ventilation_tva_json,
          client_snapshot_json: params.client_snapshot_json,
          tenant_snapshot_json: params.tenant_snapshot_json,
          statut_facture: "VALIDEE",
          statut_reglement: "NON_REGLEE",
          validated_by: params.userId,
          validated_at: params.validatedAt,
          motif_annulation_validation: null,
          updated_at: params.validatedAt,
          updated_by: params.userId,
          version_lock: existing.version_lock + 1,
          echeancier: params.echeancier.map((e) => ({
            id: crypto.randomUUID(),
            tenant_id: params.tenantId,
            facture_id: params.invoiceId,
            numero_tranche: e.numero_tranche,
            pourcentage: e.pourcentage,
            date_echeance: e.date_echeance,
            montant_tnd: e.montant_tnd,
            montant_regle_tnd: "0.000",
            statut: "EN_ATTENTE"
          }))
        };
        this.invoices.set(params.invoiceId, updated);
        return updated;
      },
      cancelValidationAtomic: async (params: CancelValidationAtomicParams) => {
        const existing = this.invoices.get(params.invoiceId)!;
        if (existing.commande_id) {
          const order = this.orders.get(existing.commande_id);
          if (order) {
            for (const q of params.orderLineQuantities) {
              const oLine = order.lignes.find((l) => l.id === q.commande_ligne_id);
              if (oLine) {
                const cur = tndStringToMillimesBigInt(oLine.qte_facturee);
                const nextQty = cur > q.quantite_milli ? cur - q.quantite_milli : 0n;
                oLine.qte_facturee = millimesBigIntToTndString(nextQty);
              }
            }
          }
        }

        const customer = this.customers.get(existing.client_id)!;
        const curEncours = tndStringToMillimesBigInt(customer.encours_consomme_tnd);
        const nextEncours =
          curEncours - params.net_a_payer_millimes + params.invoicedOrderTtcMillimes;
        customer.encours_consomme_tnd = millimesBigIntToTndString(
          nextEncours < 0n ? 0n : nextEncours
        );

        const updated: InvoiceRecord = {
          ...existing,
          statut_facture: "EN_COURS",
          statut_reglement: "NON_REGLEE",
          reliquat_tnd: "0.000",
          validated_by: null,
          validated_at: null,
          motif_annulation_validation: params.motif,
          updated_at: new Date(),
          updated_by: params.userId,
          version_lock: existing.version_lock + 1,
          echeancier: []
        };
        this.invoices.set(params.invoiceId, updated);
        return updated;
      }
    };
  }
}

function headersFor(tenantId: string, userId: string) {
  return {
    "x-tenant-id": tenantId,
    "x-user-id": userId,
    "x-correlation-id": crypto.randomUUID()
  };
}

describe("Sales Flow Lot 3 — Invoices (com_facture, com_echeancier_paiement, PDF)", () => {
  it("enforces gap-free annual sequential numbering and resets on new fiscal year", async () => {
    const harness = new InMemoryInvoicesTestHarness();
    const publisher = new InMemoryCommercialEventPublisher();
    const app = buildApp({
      eventPublisher: publisher,
      salesPricingRepository: harness.createSalesPricingRepo(),
      invoicesRepository: harness.createInvoicesRepo()
    });

    const createPayload = (date: string) => ({
      client_id: CLIENT_A,
      date_facture: date,
      modalite_paiement_id: PAYTERM_3X,
      lignes: [{ article_id: ART_LOCKED, quantite: "1.000" }]
    });

    // Draft F1 (abandoned) + Draft F2 (validated first) + Draft F3 (validated second)
    const r1 = await app.inject({
      method: "POST",
      url: "/api/sales/invoices",
      headers: headersFor(TENANT_A, USER_A),
      payload: createPayload("2026-06-15")
    });
    expect(r1.statusCode).toBe(201);
    const f1 = r1.json();
    expect(f1.reference_facture).toMatch(/^BROUIL-FAC-/);

    const r2 = await app.inject({
      method: "POST",
      url: "/api/sales/invoices",
      headers: headersFor(TENANT_A, USER_A),
      payload: createPayload("2026-06-16")
    });
    const f2 = r2.json();

    const v2 = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${f2.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(v2.statusCode).toBe(200);
    expect(v2.json().reference_facture).toBe("FAC-2026-00001");

    const r3 = await app.inject({
      method: "POST",
      url: "/api/sales/invoices",
      headers: headersFor(TENANT_A, USER_A),
      payload: createPayload("2026-06-20")
    });
    const f3 = r3.json();

    const v3 = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${f3.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(v3.statusCode).toBe(200);
    expect(v3.json().reference_facture).toBe("FAC-2026-00002");

    // New fiscal year 2027 resets sequence to 00001
    const r2027 = await app.inject({
      method: "POST",
      url: "/api/sales/invoices",
      headers: headersFor(TENANT_A, USER_A),
      payload: createPayload("2027-01-10")
    });
    const v2027 = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${r2027.json().id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(v2027.statusCode).toBe(200);
    expect(v2027.json().reference_facture).toBe("FAC-2027-00001");

    await app.close();
  });

  it("handles partial & full invoicing from order, rejects over-invoicing & credit-blocked orders, and updates qte_facturee + encours without double counting", async () => {
    const harness = new InMemoryInvoicesTestHarness();
    const app = buildApp({
      eventPublisher: new InMemoryCommercialEventPublisher(),
      salesPricingRepository: harness.createSalesPricingRepo(),
      invoicesRepository: harness.createInvoicesRepo()
    });

    // Credit-blocked order rejected with 409 ERR-CMD-CREDIT-BLOCKED
    const blockedRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/from-order/${ORDER_BLOCKED}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {}
    });
    expect(blockedRes.statusCode).toBe(409);
    expect(blockedRes.json().code).toBe("ERR-CMD-CREDIT-BLOCKED");

    // Over-invoicing rejected with 400 ERR-CMD-OVER-INVOICING
    const overRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/from-order/${ORDER_A}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        lignes: [{ commande_ligne_id: ORDER_LINE_1, quantite: "11.000" }]
      }
    });
    expect(overRes.statusCode).toBe(400);
    expect(overRes.json().code).toBe("ERR-CMD-OVER-INVOICING");

    // Partial invoice: 4 out of 10 units
    const partRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/from-order/${ORDER_A}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        date_facture: "2026-06-15",
        lignes: [{ commande_ligne_id: ORDER_LINE_1, quantite: "4.000" }]
      }
    });
    expect(partRes.statusCode).toBe(201);
    const invPart = partRes.json();
    expect(invPart.commande_id).toBe(ORDER_A);

    // Validate partial invoice
    const valPart = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${invPart.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(valPart.statusCode).toBe(200);

    // Order line qte_facturee must now be 4.000
    expect(harness.orders.get(ORDER_A)!.lignes[0]!.qte_facturee).toBe("4.000");

    // Client encours was 1201.900 (entire order). Invoicing 4 units adds ONLY the 1.000 TND stamp duty -> 1202.900 (NO double counting!)
    expect(harness.customers.get(CLIENT_A)!.encours_consomme_tnd).toBe("1202.900");

    // Remaining 6 units can be invoiced via OpenAPI alias /api/sales/orders/:id/create-invoice
    const restRes = await app.inject({
      method: "POST",
      url: `/api/sales/orders/${ORDER_A}/create-invoice`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { date_facture: "2026-06-20" }
    });
    expect(restRes.statusCode).toBe(201);
    expect(restRes.json().lignes[0].quantite).toBe("6.000");

    await app.close();
  });

  it("enforces strict unit price locking (ERR-FAC-PRICE-LOCKED) when prix_verrouille_facture = true", async () => {
    const harness = new InMemoryInvoicesTestHarness();
    const app = buildApp({
      eventPublisher: new InMemoryCommercialEventPublisher(),
      salesPricingRepository: harness.createSalesPricingRepo(),
      invoicesRepository: harness.createInvoicesRepo()
    });

    const lockedRes = await app.inject({
      method: "POST",
      url: "/api/sales/invoices",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: CLIENT_A,
        date_facture: "2026-06-15",
        modalite_paiement_id: PAYTERM_3X,
        lignes: [
          {
            article_id: ART_LOCKED,
            quantite: "2.000",
            prix_unitaire_ht: "80.000" // Attempt to tamper from 100.000
          }
        ]
      }
    });
    expect(lockedRes.statusCode).toBe(400);
    expect(lockedRes.json().code).toBe("ERR-FAC-PRICE-LOCKED");

    // Unlocked article allows custom price
    const unlockedRes = await app.inject({
      method: "POST",
      url: "/api/sales/invoices",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: CLIENT_A,
        date_facture: "2026-06-15",
        modalite_paiement_id: PAYTERM_3X,
        lignes: [
          {
            article_id: ART_UNLOCKED,
            quantite: "1.000",
            prix_unitaire_ht: "220.000"
          }
        ]
      }
    });
    expect(unlockedRes.statusCode).toBe(201);
    expect(unlockedRes.json().lignes[0].prix_unitaire_ht).toBe("220.000");

    await app.close();
  });

  it("evaluates AST penalty formula, tracks manual override when allowed, and rejects override when locked", async () => {
    const harness = new InMemoryInvoicesTestHarness();
    const app = buildApp({
      eventPublisher: new InMemoryCommercialEventPublisher(),
      salesPricingRepository: harness.createSalesPricingRepo(),
      invoicesRepository: harness.createInvoicesRepo()
    });

    // Modifiable formula with 15 days delay (franchise 5 -> 10 effective days) + manual override
    const resMod = await app.inject({
      method: "POST",
      url: "/api/sales/invoices",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: CLIENT_A,
        date_facture: "2026-06-15",
        modalite_paiement_id: PAYTERM_3X,
        formule_penalite_id: FORMULA_MODIFIABLE,
        nb_jours_retard_penalite: 15,
        penalite_appliquee_tnd: "5.000",
        penalite_motif_surcharge: "Geste commercial validé par la direction",
        lignes: [{ article_id: ART_LOCKED, quantite: "2.000" }]
      }
    });
    expect(resMod.statusCode).toBe(201);
    const inv = resMod.json();
    expect(Number(inv.penalite_calculee_tnd)).toBeGreaterThan(0);
    expect(inv.penalite_appliquee_tnd).toBe("5.000");
    expect(inv.penalite_surchargee).toBe(true);
    expect(inv.penalite_motif_surcharge).toBe("Geste commercial validé par la direction");
    expect(
      tndStringToMillimesBigInt(inv.net_a_payer_ttc) - tndStringToMillimesBigInt(inv.montant_ttc)
    ).toBe(5000n);

    // Locked formula rejects override with 403 ERR-FAC-PENALTY-LOCKED
    const resLock = await app.inject({
      method: "POST",
      url: "/api/sales/invoices",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: CLIENT_A,
        date_facture: "2026-06-15",
        modalite_paiement_id: PAYTERM_3X,
        formule_penalite_id: FORMULA_LOCKED,
        nb_jours_retard_penalite: 10,
        penalite_appliquee_tnd: "1.000",
        penalite_motif_surcharge: "Tentative non autorisée",
        lignes: [{ article_id: ART_LOCKED, quantite: "2.000" }]
      }
    });
    expect(resLock.statusCode).toBe(403);
    expect(resLock.json().code).toBe("ERR-FAC-PENALTY-LOCKED");

    await app.close();
  });

  it("generates exact payment schedule summing to net_a_payer_ttc, enforces immutability, handles cancel-validation rules, generates PDF, and enforces tenant isolation", async () => {
    const harness = new InMemoryInvoicesTestHarness();
    const publisher = new InMemoryCommercialEventPublisher();
    const app = buildApp({
      eventPublisher: publisher,
      salesPricingRepository: harness.createSalesPricingRepo(),
      invoicesRepository: harness.createInvoicesRepo()
    });

    const createRes = await app.inject({
      method: "POST",
      url: "/api/sales/invoices",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: CLIENT_A,
        date_facture: "2026-06-15",
        modalite_paiement_id: PAYTERM_3X,
        lignes: [{ article_id: ART_LOCKED, quantite: "2.000", taux_remise_pct: 10 }]
      }
    });
    expect(createRes.statusCode).toBe(201);
    const draft = createRes.json();

    // Submit -> EN_VALIDATION
    const submitRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${draft.id}/submit`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(submitRes.statusCode).toBe(200);
    expect(submitRes.json().statut_facture).toBe("EN_VALIDATION");

    // Validate -> VALIDEE + 3 payment schedule tranches
    const valRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${draft.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(valRes.statusCode).toBe(200);
    const validated = valRes.json();
    expect(validated.statut_facture).toBe("VALIDEE");
    expect(validated.montant_ttc).toBe("217.342"); // Matches AC-FISC-01 exact vector!
    expect(validated.reliquat_tnd).toBe("217.342");
    expect(validated.montant_lettres_fr).toContain("Deux cent dix-sept dinars");
    expect(validated.montant_lettres_ar).toContain("دينار");
    expect(validated.echeancier).toHaveLength(3);

    // Exact millime sum check on com_echeancier_paiement
    const scheduleSum = validated.echeancier.reduce(
      (acc: bigint, tr: { montant_tnd: string }) => acc + tndStringToMillimesBigInt(tr.montant_tnd),
      0n
    );
    expect(scheduleSum).toBe(tndStringToMillimesBigInt(validated.net_a_payer_ttc));

    // End-of-month alignment check (2026-06-15 + 0d/30d/60d fin_de_mois = 2026-06-30, 2026-07-31, 2026-08-31)
    expect(validated.echeancier[0].date_echeance).toBe("2026-06-30");
    expect(validated.echeancier[1].date_echeance).toBe("2026-07-31");
    expect(validated.echeancier[2].date_echeance).toBe("2026-08-31");

    // Immutability check: PATCH after validation -> 409 ERR-FAC-IMMUTABLE
    const patchRes = await app.inject({
      method: "PATCH",
      url: `/api/sales/invoices/${draft.id}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { notes: "Tentative modification" }
    });
    expect(patchRes.statusCode).toBe(409);
    expect(patchRes.json().code).toBe("ERR-FAC-IMMUTABLE");

    // Legal PDF generation check
    const pdfRes = await app.inject({
      method: "GET",
      url: `/api/sales/invoices/${draft.id}/pdf`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(pdfRes.statusCode).toBe(200);
    expect(pdfRes.headers["content-type"]).toContain("application/pdf");
    expect(pdfRes.rawPayload.length).toBeGreaterThan(500);

    // Cross-tenant isolation check -> 404
    const crossTenantGet = await app.inject({
      method: "GET",
      url: `/api/sales/invoices/${draft.id}`,
      headers: headersFor(TENANT_B, USER_B)
    });
    expect(crossTenantGet.statusCode).toBe(404);

    // Cancel validation allowed when NON_REGLEE
    const cancelRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${draft.id}/cancel-validation`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        motif_annulation_validation: "Erreur de saisie sur la remise commerciale"
      }
    });
    expect(cancelRes.statusCode).toBe(200);
    expect(cancelRes.json().statut_facture).toBe("EN_COURS");
    expect(cancelRes.json().echeancier).toHaveLength(0);
    expect(cancelRes.json().reference_facture).toBe("FAC-2026-00001"); // Keeps legal number (zero gap)

    // Re-validate keeps same number without gap
    const revalRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${draft.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(revalRes.statusCode).toBe(200);
    expect(revalRes.json().reference_facture).toBe("FAC-2026-00001");

    // Simulate partial settlement -> cancel-validation must be rejected with 409 ERR-FAC-IMMUTABLE-USE-CREDIT-NOTE
    harness.invoices.get(draft.id)!.statut_reglement = "REGLEE_PARTIELLEMENT";
    harness.invoices.get(draft.id)!.reliquat_tnd = "100.000";

    const cancelAfterPay = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${draft.id}/cancel-validation`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        motif_annulation_validation: "Tentative annulation après règlement partiel"
      }
    });
    expect(cancelAfterPay.statusCode).toBe(409);
    expect(cancelAfterPay.json().code).toBe("ERR-FAC-IMMUTABLE-USE-CREDIT-NOTE");

    // Kafka audit events published
    const eventTypes = publisher.events.map((e) => e.event_type);
    expect(eventTypes).toContain("commercial.invoice.created");
    expect(eventTypes).toContain("commercial.invoice.validated");
    expect(eventTypes).toContain("commercial.invoice.validation_cancelled");

    await app.close();
  });

  it("excludes ANNULEE_PAR_AVOIR invoices from overdue/paid filters and KPIs, and exposes them in dedicated filter", async () => {
    const harness = new InMemoryInvoicesTestHarness();
    const publisher = new InMemoryCommercialEventPublisher();
    const app = buildApp({
      eventPublisher: publisher,
      salesPricingRepository: harness.createSalesPricingRepo(),
      invoicesRepository: harness.createInvoicesRepo()
    });

    // Create & validate 2 invoices with past due date
    const createInv = async (dateFacture: string) => {
      const res = await app.inject({
        method: "POST",
        url: "/api/sales/invoices",
        headers: headersFor(TENANT_A, USER_A),
        payload: {
          client_id: CLIENT_A,
          date_facture: dateFacture,
          modalite_paiement_id: PAYTERM_3X,
          lignes: [{ article_id: ART_LOCKED, quantite: "1.000" }]
        }
      });
      expect(res.statusCode).toBe(201);
      const val = await app.inject({
        method: "POST",
        url: `/api/sales/invoices/${res.json().id}/validate`,
        headers: headersFor(TENANT_A, USER_A)
      });
      expect(val.statusCode).toBe(200);
      return val.json();
    };

    const invCancelled = await createInv("2025-01-10");
    const invOverdue = await createInv("2025-01-15");

    // Mark invCancelled as ANNULEE_PAR_AVOIR (simulating FULL credit note)
    const cancelledRec = harness.invoices.get(invCancelled.id)!;
    cancelledRec.statut_facture = "ANNULEE_PAR_AVOIR";
    cancelledRec.statut_reglement = "ANNULEE_PAR_AVOIR";
    cancelledRec.montant_avoirs_tnd = cancelledRec.net_a_payer_ttc;
    cancelledRec.montant_regle_tnd = "0.000";
    cancelledRec.reliquat_tnd = "0.000";

    // List all -> KPIs must exclude invCancelled from ca_valide_mois_ttc & reliquat_impaye_echu_tnd
    const allRes = await app.inject({
      method: "GET",
      url: "/api/sales/invoices",
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(allRes.statusCode).toBe(200);
    const allBody = allRes.json();
    expect(allBody.kpis.annulees_par_avoir_count).toBe(1);
    expect(allBody.kpis.ca_valide_mois_ttc).toBe(invOverdue.net_a_payer_ttc);
    expect(allBody.kpis.reliquat_impaye_echu_tnd).toBe(invOverdue.reliquat_tnd);

    // Paid filter (statutReglement=REGLEE_TOTALEMENT) must NOT include invCancelled
    const paidRes = await app.inject({
      method: "GET",
      url: "/api/sales/invoices?statutReglement=REGLEE_TOTALEMENT",
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(paidRes.statusCode).toBe(200);
    expect(paidRes.json().data).toHaveLength(0);

    // Overdue filter (echuesUniquement=true) must NOT include invCancelled
    const overdueRes = await app.inject({
      method: "GET",
      url: "/api/sales/invoices?echuesUniquement=true",
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(overdueRes.statusCode).toBe(200);
    expect(overdueRes.json().data.map((d: { id: string }) => d.id)).toEqual([invOverdue.id]);

    // Dedicated ANNULEE_PAR_AVOIR filter returns invCancelled with est_echue = false
    const cancelledFilterRes = await app.inject({
      method: "GET",
      url: "/api/sales/invoices?statutFacture=ANNULEE_PAR_AVOIR",
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(cancelledFilterRes.statusCode).toBe(200);
    expect(cancelledFilterRes.json().data).toHaveLength(1);
    expect(cancelledFilterRes.json().data[0].id).toBe(invCancelled.id);
    expect(cancelledFilterRes.json().data[0].est_echue).toBe(false);

    await app.close();
  });
});
