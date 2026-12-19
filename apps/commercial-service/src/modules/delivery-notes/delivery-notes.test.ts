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
  type DeliveryNoteForInvoicingRecord,
  type InvoiceArticleMeta,
  type InvoiceCustomerSummaryRecord,
  type InvoicePaymentTermRecord,
  type InvoiceRecord,
  type InvoicesRepository,
  type InvoiceTenantSnapshot,
  type ListInvoicesParams,
  type OrderForInvoicingRecord,
  type UpdateInvoiceData,
  type ValidateInvoiceAtomicParams
} from "../invoices/invoices.repository.js";
import {
  computeOrderStatusFromQuantities,
  formatDeliveryNoteNumber,
  type CancelDeliveryNoteAtomicParams,
  type CreateDeliveryNoteData,
  type DeliveryNoteRecord,
  type DeliveryNotesRepository,
  type ListDeliveryNotesParams,
  type OrderForDeliveryRecord,
  type UpdateDeliveryNoteData,
  type ValidateDeliveryNoteAtomicParams
} from "./delivery-notes.repository.js";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const CLIENT_A = "cccccccc-1111-4111-8111-111111111111";
const CLIENT_OTHER = "cccccccc-2222-4222-8222-222222222222";
const CLIENT_BLOCKED = "cccccccc-3333-4333-8333-333333333333";
const SECTOR_A = "dddddddd-1111-4111-8111-111111111111";
const PAYTERM_30J = "eeeeeeee-1111-4111-8111-111111111111";
const TVA_19 = "99999999-1111-4111-8111-111111111111";
const ART_MAT = "77777777-1111-4111-8111-111111111111";
const ORDER_1 = "88888888-1111-4111-8111-111111111111";
const ORDER_LINE_1 = "88888888-aaaa-4aaa-8aaa-111111111111";

function headersFor(tenantId: string, userId: string): Record<string, string> {
  return {
    "x-tenant-id": tenantId,
    "x-user-id": userId,
    "x-correlation-id": crypto.randomUUID()
  };
}

class InMemoryLot5Harness {
  customers = new Map<string, InvoiceCustomerSummaryRecord & { tenant_id: string }>();
  paymentTerms = new Map<string, InvoicePaymentTermRecord & { tenant_id: string }>();
  vatRates = new Map<string, QuoteVatRateRecord & { tenant_id: string }>();
  orders = new Map<string, OrderForDeliveryRecord & { modalite_paiement_id: string; formule_penalite_id: string | null }>();
  deliveryNotes = new Map<string, DeliveryNoteRecord>();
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
      modalite_paiement_id: PAYTERM_30J,
      statut: "ACTIF",
      encours_autorise_tnd: "10000.000",
      encours_consomme_tnd: "1190.000", // Covers ORDER_1 (10 x 100 HT + 19% TVA = 1190.000 TTC)
      exonere_tva: false,
      fodec_exempt: false,
      stamp_duty_exempt: false,
      vat_suspension_cert_number: null,
      vat_suspension_po_ref: null,
      vat_suspension_valid_from: null,
      vat_suspension_valid_until: null
    });

    this.customers.set(CLIENT_OTHER, {
      ...this.customers.get(CLIENT_A)!,
      id: CLIENT_OTHER,
      code_client: "CL-002",
      raison_sociale: "Société Client Beta SA",
      matricule_fiscal: "7654321/B/M/000",
      encours_consomme_tnd: "0.000"
    });

    this.customers.set(CLIENT_BLOCKED, {
      ...this.customers.get(CLIENT_A)!,
      id: CLIENT_BLOCKED,
      code_client: "CL-BLK",
      raison_sociale: "Client Bloqué Recouvrement",
      statut: "BLOQUE_RECOUVREMENT",
      encours_consomme_tnd: "0.000"
    });

    this.paymentTerms.set(PAYTERM_30J, {
      tenant_id: TENANT_A,
      id: PAYTERM_30J,
      code: "NET30",
      libelle_fr: "30 jours net",
      libelle_ar: null,
      nb_jours: 30,
      fin_de_mois: false,
      nb_echeances: 1,
      tranches_json: [{ pct: 100, jours: 30 }]
    });

    this.vatRates.set(TVA_19, {
      tenant_id: TENANT_A,
      id: TVA_19,
      code: "TVA-19",
      taux: "19.00"
    });

    this.orders.set(ORDER_1, {
      id: ORDER_1,
      tenant_id: TENANT_A,
      numero_commande: "CMD-2026-00001",
      client_id: CLIENT_A,
      secteur_zone_id: SECTOR_A,
      modalite_paiement_id: PAYTERM_30J,
      formule_penalite_id: null,
      statut: "EN_COURS",
      lignes: [
        {
          id: ORDER_LINE_1,
          ordre: 1,
          article_id: ART_MAT,
          code_article_snapshot: "MAT-001",
          designation_snapshot_fr: "Serveur Rack Industriel",
          designation_snapshot_ar: null,
          designation_complementaire: null,
          unite_code_snapshot: "UNITE",
          qte_commandee: "10.000",
          qte_livree: "0.000",
          qte_facturee: "0.000",
          qte_soldee: "0.000",
          prix_unitaire_ht: "100.000",
          tarif_source: "TARIF_GLOBAL",
          tarif_source_id: null,
          discount_type: "PERCENT",
          taux_remise_pct: "0.00",
          remise_fixe_tnd: "0.000",
          soumis_fodec: false,
          tva_id: TVA_19,
          tva_code_snapshot: "TVA-19",
          taux_tva_theorique: "19.00",
          taux_tva_effectif: "19.00"
        }
      ]
    });
  }

  recomputeEncours(tenantId: string, clientId: string): void {
    const cust = this.customers.get(clientId);
    if (!cust || cust.tenant_id !== tenantId) return;

    let ordersMilli = 0n;
    for (const ord of this.orders.values()) {
      if (ord.tenant_id !== tenantId || ord.client_id !== clientId) continue;
      if (
        ord.statut !== "EN_COURS" &&
        ord.statut !== "LIVREE_PARTIELLEMENT" &&
        ord.statut !== "LIVREE"
      ) {
        continue;
      }
      for (const l of ord.lignes) {
        const cmd = tndStringToMillimesBigInt(l.qte_commandee);
        const fac = tndStringToMillimesBigInt(l.qte_facturee);
        const sol = tndStringToMillimesBigInt(l.qte_soldee);
        const rem = cmd - fac - sol;
        if (rem > 0n && cmd > 0n) {
          // 10 * 100 * 1.19 = 1190.000 TTC
          const lineTtc = 1_190_000n;
          ordersMilli += (lineTtc * rem * 2n + cmd) / (2n * cmd);
        }
      }
    }

    let directBlMilli = 0n;
    for (const bl of this.deliveryNotes.values()) {
      if (bl.tenant_id !== tenantId || bl.client_id !== clientId || bl.commande_id !== null) {
        continue;
      }
      if (bl.statut !== "VALIDE" && bl.statut !== "FACTURE_PARTIELLEMENT") continue;
      for (const l of bl.lignes) {
        const liv = tndStringToMillimesBigInt(l.qte_livree);
        const fac = tndStringToMillimesBigInt(l.qte_facturee);
        const rem = liv - fac;
        if (rem > 0n && liv > 0n) {
          const lineTtc = tndStringToMillimesBigInt(l.montant_ttc);
          directBlMilli += (lineTtc * rem * 2n + liv) / (2n * liv);
        }
      }
    }

    let invMilli = 0n;
    for (const inv of this.invoices.values()) {
      if (inv.tenant_id !== tenantId || inv.client_id !== clientId) continue;
      if (inv.statut_facture === "VALIDEE") {
        invMilli += tndStringToMillimesBigInt(inv.reliquat_tnd);
      }
    }

    cust.encours_consomme_tnd = millimesBigIntToTndString(ordersMilli + directBlMilli + invMilli);
  }

  createSalesPricingRepository(): SalesPricingRepository {
    return {
      findCustomerForPricing: async (tenantId, customerId) => {
        const c = this.customers.get(customerId);
        if (!c || c.tenant_id !== tenantId) return null;
        return {
          id: c.id,
          tenant_id: c.tenant_id,
          code_client: c.code_client,
          raison_sociale: c.raison_sociale,
          categorie_client_id: c.categorie_client_id,
          secteur_zone_id: c.secteur_zone_id,
          statut: c.statut as "ACTIF",
          exonere_tva: c.exonere_tva,
          fodec_exempt: c.fodec_exempt,
          stamp_duty_exempt: c.stamp_duty_exempt,
          vat_suspension_cert_number: c.vat_suspension_cert_number,
          vat_suspension_po_ref: c.vat_suspension_po_ref,
          vat_suspension_valid_from: c.vat_suspension_valid_from,
          vat_suspension_valid_until: c.vat_suspension_valid_until,
          categorie_client: { id: c.categorie_client_id, remise_max_pct: "15.00" },
          secteur_zone: { id: c.secteur_zone_id, path: `/${SECTOR_A}/` }
        };
      },
      async findArticleForPricing(tenantId, articleId) {
        if (tenantId !== TENANT_A || articleId !== ART_MAT) return null;
        return {
          id: ART_MAT,
          tenant_id: TENANT_A,
          code: "MAT-001",
          designation_fr: "Serveur Rack Industriel",
          designation_ar: null,
          soumis_fodec: false,
          prix_verrouille_facture: false,
          type_entite_indexation_id: null,
          elements_lies_ids: [],
          statut: "ACTIF",
          unite: { code: "UNITE", libelle_fr: "Unité" },
          famille: { tva_defaut: { id: TVA_19, code: "TVA-19", taux: "19.00" } },
          sous_famille: { remise_max_pct: "10.00" }
        };
      },
      async findSectorAncestorsByType() {
        return null;
      },
      async findActivePriceListsForArticle() {
        return [];
      },
      async findActivePricingsForArticle(tenantId, articleId) {
        if (tenantId !== TENANT_A || articleId !== ART_MAT) return [];
        return [
          {
            id: "11111111-aaaa-4aaa-8aaa-111111111111",
            secteur_zone_id: null,
            categorie_client_id: null,
            statut: "ACTIF",
            periods: [
              {
                id: "11111111-bbbb-4bbb-8bbb-111111111111",
                prix_unitaire_ht: "100.000",
                date_debut: new Date("2026-01-01T00:00:00Z"),
                date_fin: null,
                tva: { id: TVA_19, code: "TVA-19", taux: "19.00" }
              }
            ]
          }
        ];
      },
      async findLinkedArticles() {
        return [];
      }
    };
  }

  createDeliveryNotesRepository(): DeliveryNotesRepository {
    const { customers, vatRates, orders, deliveryNotes, sequences } = this;
    const recomputeEncours = this.recomputeEncours.bind(this);
    return {
      async findCustomerById(tenantId, customerId) {
        const c = customers.get(customerId);
        return c && c.tenant_id === tenantId ? { ...c } : null;
      },
      async findVatRateById(tenantId, vatRateId) {
        const v = vatRates.get(vatRateId);
        return v && v.tenant_id === tenantId ? v : null;
      },
      async findOrderForDelivery(tenantId, orderId) {
        const o = orders.get(orderId);
        if (!o || o.tenant_id !== tenantId) return null;
        return {
          ...o,
          lignes: o.lignes.map((l) => ({ ...l }))
        };
      },
      async getFiscalParams() {
        return {
          fodecRateBps: 100,
          stampDutyMillimes: 1000,
          defaultValuedPrint: false,
          deliveryNoteNumberFormat: "BL-{AAAA}-{NNNNN}"
        };
      },
      async getTenantSnapshot(): Promise<InvoiceTenantSnapshot> {
        return {
          company_name: "TraceTech ERP TN",
          tax_id: "1111111/A/M/000",
          rne_number: "B11111111",
          bank_rib: "08001000012345678901",
          address: "Les Berges du Lac, Tunis",
          phone: "+216 71 111 111",
          email: "contact@tracetech.tn"
        };
      },
      async list(params: ListDeliveryNotesParams) {
        const all = Array.from(deliveryNotes.values()).filter(
          (b) => b.tenant_id === params.tenantId
        );
        const filtered = all.filter((b) => {
          if (params.statut && b.statut !== params.statut) return false;
          if (params.typeDocument && b.type_document !== params.typeDocument) return false;
          if (params.clientId && b.client_id !== params.clientId) return false;
          if (params.commandeId && b.commande_id !== params.commandeId) return false;
          if (
            params.nonFacturesUniquement &&
            b.statut !== "VALIDE" &&
            b.statut !== "FACTURE_PARTIELLEMENT"
          ) {
            return false;
          }
          return true;
        });
        return {
          items: filtered,
          total: filtered.length,
          kpis: {
            nb_brouillons: all.filter((b) => b.statut === "BROUILLON").length,
            nb_valides_a_facturer: all.filter(
              (b) => b.statut === "VALIDE" || b.statut === "FACTURE_PARTIELLEMENT"
            ).length,
            nb_factures_partiels: all.filter((b) => b.statut === "FACTURE_PARTIELLEMENT").length,
            nb_factures_mois: all.filter((b) => b.statut === "FACTURE").length,
            nb_pv_reception: all.filter((b) => b.type_document === "PV_RECEPTION").length,
            montant_ht_non_facture_tnd: "0.000",
            montant_ttc_non_facture_tnd: "0.000"
          }
        };
      },
      async findById(tenantId, id) {
        const bl = deliveryNotes.get(id);
        return bl && bl.tenant_id === tenantId ? bl : null;
      },
      async create(data: CreateDeliveryNoteData) {
        const id = crypto.randomUUID();
        const now = new Date();
        const cust = customers.get(data.client_id)!;
        const ord = data.commande_id ? orders.get(data.commande_id) : null;
        const record: DeliveryNoteRecord = {
          id,
          tenant_id: data.tenant_id,
          numero_bl: data.numero_bl,
          has_legal_number: false,
          exercice_comptable: data.exercice_comptable,
          type_document: data.type_document,
          commande_id: data.commande_id,
          client_id: data.client_id,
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
          created_at: now,
          created_by: data.created_by,
          updated_at: now,
          updated_by: data.created_by,
          version_lock: 1,
          commande: ord
            ? { id: ord.id, numero_commande: ord.numero_commande, statut: ord.statut }
            : null,
          client: {
            id: cust.id,
            code_client: cust.code_client,
            raison_sociale: cust.raison_sociale,
            matricule_fiscal: cust.matricule_fiscal,
            registre_rne: cust.registre_rne,
            adresse: cust.adresse,
            telephone: cust.telephone,
            email_facturation: cust.email_facturation,
            statut: cust.statut,
            encours_autorise_tnd: cust.encours_autorise_tnd,
            encours_consomme_tnd: cust.encours_consomme_tnd
          },
          lignes: data.lignes.map((l) => ({
            ...l,
            id: crypto.randomUUID(),
            tenant_id: data.tenant_id,
            bon_livraison_id: id,
            qte_facturee: "0.000"
          })),
          factures_liees: []
        };
        deliveryNotes.set(id, record);
        return record;
      },
      async update(tenantId, id, data: UpdateDeliveryNoteData) {
        const bl = deliveryNotes.get(id)!;
        if (bl.tenant_id !== tenantId) throw new Error("NOT_FOUND");
        if (data.type_document) bl.type_document = data.type_document;
        if (data.observations !== undefined) bl.observations = data.observations;
        bl.version_lock += 1;
        bl.updated_at = new Date();
        return bl;
      },
      async validateAtomic(params: ValidateDeliveryNoteAtomicParams) {
        const bl = deliveryNotes.get(params.deliveryNoteId)!;
        const seqKey = `${params.tenantId}:DELIVERY_NOTE:${params.exercice}`;
        const nextSeq = (sequences.get(seqKey) ?? 0) + 1;
        sequences.set(seqKey, nextSeq);

        if (bl.commande_id) {
          const ord = orders.get(bl.commande_id)!;
          for (const blLine of bl.lignes) {
            const ol = ord.lignes.find((x) => x.id === blLine.commande_ligne_id);
            if (!ol) continue;
            const cmd = tndStringToMillimesBigInt(ol.qte_commandee);
            const cur = tndStringToMillimesBigInt(ol.qte_livree);
            const add = tndStringToMillimesBigInt(blLine.qte_livree);
            if (cur + add > cmd) throw new Error("ERR-BL-EXCEEDS-ORDER");
            ol.qte_livree = millimesBigIntToTndString(cur + add);
          }
          ord.statut = computeOrderStatusFromQuantities(ord.lignes);
          if (bl.commande) bl.commande.statut = ord.statut;
        }

        bl.numero_bl = formatDeliveryNoteNumber(params.numberFormat, params.exercice, nextSeq);
        bl.has_legal_number = true;
        bl.statut = "VALIDE";
        bl.validated_by = params.userId;
        bl.validated_at = params.validatedAt;
        bl.version_lock += 1;

        if (!bl.commande_id) {
          recomputeEncours(params.tenantId, bl.client_id);
        }
        return bl;
      },
      async cancelAtomic(params: CancelDeliveryNoteAtomicParams) {
        const bl = deliveryNotes.get(params.deliveryNoteId)!;
        if (bl.factures_liees.length > 0) throw new Error("ERR-BL-ALREADY-INVOICED");

        if (bl.commande_id) {
          const ord = orders.get(bl.commande_id)!;
          for (const blLine of bl.lignes) {
            const ol = ord.lignes.find((x) => x.id === blLine.commande_ligne_id);
            if (!ol) continue;
            const cur = tndStringToMillimesBigInt(ol.qte_livree);
            const sub = tndStringToMillimesBigInt(blLine.qte_livree);
            ol.qte_livree = millimesBigIntToTndString(cur > sub ? cur - sub : 0n);
          }
          ord.statut = computeOrderStatusFromQuantities(ord.lignes);
        }

        bl.statut = "ANNULE";
        bl.motif_annulation = params.motifAnnulation;
        bl.cancelled_by = params.userId;
        bl.cancelled_at = params.cancelledAt;
        bl.version_lock += 1;

        if (!bl.commande_id) {
          recomputeEncours(params.tenantId, bl.client_id);
        }
        return bl;
      }
    };
  }

  createInvoicesRepository(): InvoicesRepository {
    const { customers, paymentTerms, vatRates, orders, deliveryNotes, invoices, sequences } = this;
    const recomputeEncours = this.recomputeEncours.bind(this);
    return {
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
      },
      async findById(tenantId, id) {
        const inv = invoices.get(id);
        return inv && inv.tenant_id === tenantId ? inv : null;
      },
      async findCustomerById(tenantId, clientId) {
        const c = customers.get(clientId);
        return c && c.tenant_id === tenantId ? { ...c } : null;
      },
      async findPaymentTermById(tenantId, ptId) {
        const pt = paymentTerms.get(ptId);
        return pt && pt.tenant_id === tenantId ? pt : null;
      },
      async findPenaltyFormulaById() {
        return null;
      },
      async findOrderForInvoicing(tenantId, orderId): Promise<OrderForInvoicingRecord | null> {
        const o = orders.get(orderId);
        if (!o || o.tenant_id !== tenantId) return null;
        return {
          id: o.id,
          tenant_id: o.tenant_id,
          numero_commande: o.numero_commande,
          client_id: o.client_id,
          secteur_zone_id: o.secteur_zone_id,
          modalite_paiement_id: o.modalite_paiement_id,
          formule_penalite_id: o.formule_penalite_id,
          statut: o.statut,
          lignes: o.lignes.map((l) => ({
            ...l,
            remise_depasse_plafond: false,
            montant_ttc: "1190.000"
          }))
        };
      },
      async findArticlesMeta(_tenantId, articleIds) {
        const map = new Map<string, InvoiceArticleMeta>();
        for (const id of articleIds) {
          map.set(id, { id, prix_verrouille_facture: false, elements_lies_ids: [] });
        }
        return map;
      },
      async findVatRateById(tenantId, vatId) {
        const v = vatRates.get(vatId);
        return v && v.tenant_id === tenantId ? v : null;
      },
      async getTenantFiscalParams() {
        return { fodecRateBps: 100, stampDutyMillimes: 1000, invoiceNumberFormat: "FAC-{YYYY}-{SEQ5}" };
      },
      async getTenantCompanySnapshot(): Promise<InvoiceTenantSnapshot> {
        return {
          company_name: "TraceTech ERP TN",
          tax_id: "1111111/A/M/000",
          rne_number: "B11111111",
          bank_rib: "08001000012345678901",
          address: "Les Berges du Lac, Tunis",
          phone: "+216 71 111 111",
          email: "contact@tracetech.tn"
        };
      },
      async findDeliveryNotesForInvoicing(
        tenantId: string,
        deliveryNoteIds: string[]
      ): Promise<DeliveryNoteForInvoicingRecord[]> {
        return deliveryNoteIds
          .map((id) => deliveryNotes.get(id))
          .filter((b): b is DeliveryNoteRecord => Boolean(b && b.tenant_id === tenantId))
          .map((b) => ({
            id: b.id,
            tenant_id: b.tenant_id,
            numero_bl: b.numero_bl,
            type_document: b.type_document,
            commande_id: b.commande_id,
            client_id: b.client_id,
            secteur_zone_id: b.secteur_zone_id,
            date_livraison: b.date_livraison,
            statut: b.statut,
            lignes: b.lignes.map((l) => ({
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
          }));
      },
      async getUninvoicedDeliveredQtyByOrderLine(tenantId: string, orderId: string) {
        const result = new Map<string, bigint>();
        for (const bl of deliveryNotes.values()) {
          if (bl.tenant_id !== tenantId || bl.commande_id !== orderId) continue;
          if (bl.statut !== "VALIDE" && bl.statut !== "FACTURE_PARTIELLEMENT") continue;
          for (const l of bl.lignes) {
            if (!l.commande_ligne_id) continue;
            const uninv =
              tndStringToMillimesBigInt(l.qte_livree) - tndStringToMillimesBigInt(l.qte_facturee);
            if (uninv > 0n) {
              result.set(l.commande_ligne_id, (result.get(l.commande_ligne_id) ?? 0n) + uninv);
            }
          }
        }
        return result;
      },
      async create(data: CreateInvoiceData) {
        const id = crypto.randomUUID();
        const now = new Date();
        const linkedBls = (data.deliveryNoteIds ?? [])
          .map((blId) => deliveryNotes.get(blId))
          .filter((b): b is DeliveryNoteRecord => Boolean(b));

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
          lignes: data.lignes.map((l) => ({
            ...l,
            id: crypto.randomUUID(),
            tenant_id: data.tenant_id,
            facture_id: id
          })),
          echeancier: [],
          avoirs: [],
          delivery_notes: linkedBls.map((b) => ({
            bon_livraison_id: b.id,
            numero_bl: b.numero_bl,
            type_document: b.type_document,
            date_livraison: b.date_livraison,
            commande_id: b.commande_id
          }))
        };

        for (const bl of linkedBls) {
          bl.factures_liees.push({
            facture_id: id,
            reference_facture: record.reference_facture,
            date_facture: record.date_facture,
            statut_facture: record.statut_facture,
            net_a_payer_ttc: record.net_a_payer_ttc
          });
        }

        invoices.set(id, record);
        return record;
      },
      async update(_t, id, _d: UpdateInvoiceData) {
        return invoices.get(id)!;
      },
      async updateStatus(_t, id, statut) {
        const inv = invoices.get(id)!;
        inv.statut_facture = statut;
        return inv;
      },
      async validateAtomic(params: ValidateInvoiceAtomicParams) {
        const inv = invoices.get(params.invoiceId)!;
        const seqKey = `${params.tenantId}:INVOICE:${params.exerciceComptable}`;
        const nextSeq = (sequences.get(seqKey) ?? 0) + 1;
        sequences.set(seqKey, nextSeq);

        for (const item of params.orderLineQuantities) {
          for (const ord of orders.values()) {
            const ol = ord.lignes.find((l) => l.id === item.commande_ligne_id);
            if (ol) {
              ol.qte_facturee = millimesBigIntToTndString(
                tndStringToMillimesBigInt(ol.qte_facturee) + item.quantite_milli
              );
            }
          }
        }

        if (params.deliveryNoteLineQuantities) {
          const affectedBlIds = new Set<string>();
          for (const item of params.deliveryNoteLineQuantities) {
            for (const bl of deliveryNotes.values()) {
              const blLine = bl.lignes.find((l) => l.id === item.bl_ligne_id);
              if (blLine) {
                blLine.qte_facturee = millimesBigIntToTndString(
                  tndStringToMillimesBigInt(blLine.qte_facturee) + item.quantite_milli
                );
                affectedBlIds.add(bl.id);
              }
            }
          }
          for (const blId of affectedBlIds) {
            const bl = deliveryNotes.get(blId)!;
            const allInvoiced = bl.lignes.every(
              (l) =>
                tndStringToMillimesBigInt(l.qte_facturee) >=
                tndStringToMillimesBigInt(l.qte_livree)
            );
            bl.statut = allInvoiced ? "FACTURE" : "FACTURE_PARTIELLEMENT";
          }
        }

        inv.reference_facture = formatInvoiceNumber(
          params.numberFormat,
          params.exerciceComptable,
          nextSeq
        );
        inv.has_legal_number = true;
        inv.statut_facture = "VALIDEE";
        inv.net_a_payer_ttc = params.net_a_payer_ttc;
        inv.reliquat_tnd = params.net_a_payer_ttc;
        inv.validated_by = params.userId;
        inv.validated_at = params.validatedAt;

        recomputeEncours(params.tenantId, inv.client_id);
        return inv;
      },
      async cancelValidationAtomic(params: CancelValidationAtomicParams) {
        const inv = invoices.get(params.invoiceId)!;
        inv.statut_facture = "EN_COURS";
        inv.reliquat_tnd = "0.000";
        recomputeEncours(params.tenantId, inv.client_id);
        return inv;
      }
    };
  }
}

describe("Sales Flow Lot 5 — Delivery Notes (BL) & PV de Réception", () => {
  it("supports partial + total delivery from order, gapless BL numbering, 2-BL consolidation into 1 invoice, and exact encours without double counting", async () => {
    const harness = new InMemoryLot5Harness();
    const publisher = new InMemoryCommercialEventPublisher();
    const app = buildApp({
      eventPublisher: publisher,
      salesPricingRepository: harness.createSalesPricingRepository(),
      deliveryNotesRepository: harness.createDeliveryNotesRepository(),
      invoicesRepository: harness.createInvoicesRepository()
    });

    // 1. Over-delivery rejected (11 > 10)
    const overRes = await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/from-order/${ORDER_1}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        date_livraison: "2026-06-10",
        lignes: [{ commande_ligne_id: ORDER_LINE_1, qte_livree: "11.000" }]
      }
    });
    expect(overRes.statusCode).toBe(400);
    expect(overRes.json().code).toBe("ERR-BL-EXCEEDS-ORDER");

    // 2. Partial delivery BL1 (4 / 10) + validate -> BL-2026-00001, order LIVREE_PARTIELLEMENT
    const bl1Create = await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/from-order/${ORDER_1}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        type_document: "BON_LIVRAISON",
        date_livraison: "2026-06-10",
        transporteur: "Express TN",
        immatriculation_vehicule: "210 TU 4512",
        nom_chauffeur: "Karim Ben Ali",
        lignes: [{ commande_ligne_id: ORDER_LINE_1, qte_livree: "4.000", numero_serie_lot: "LOT-01" }]
      }
    });
    expect(bl1Create.statusCode).toBe(201);
    const bl1Id = bl1Create.json().id as string;

    const bl1Val = await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/${bl1Id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(bl1Val.statusCode).toBe(200);
    expect(bl1Val.json().numero_bl).toBe("BL-2026-00001");
    expect(bl1Val.json().statut).toBe("VALIDE");
    expect(harness.orders.get(ORDER_1)!.statut).toBe("LIVREE_PARTIELLEMENT");
    expect(harness.orders.get(ORDER_1)!.lignes[0]!.qte_livree).toBe("4.000");

    // 3. Anti-double invoicing guardrail: direct invoice from order for 7 units (> 10 - 4 = 6) must fail 409
    const dblInvRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/from-order/${ORDER_1}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        lignes: [{ commande_ligne_id: ORDER_LINE_1, quantite: "7.000" }]
      }
    });
    expect(dblInvRes.statusCode).toBe(409);
    expect(dblInvRes.json().code).toBe("ERR-CMD-OVER-INVOICING-WITH-BL");

    // 4. Remaining delivery BL2 (6 / 10) + validate -> BL-2026-00002, order LIVREE
    const bl2Create = await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/from-order/${ORDER_1}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        date_livraison: "2026-06-12",
        lignes: [{ commande_ligne_id: ORDER_LINE_1, qte_livree: "6.000" }]
      }
    });
    expect(bl2Create.statusCode).toBe(201);
    const bl2Id = bl2Create.json().id as string;

    const bl2Val = await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/${bl2Id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(bl2Val.statusCode).toBe(200);
    expect(bl2Val.json().numero_bl).toBe("BL-2026-00002");
    expect(harness.orders.get(ORDER_1)!.statut).toBe("LIVREE");
    expect(harness.orders.get(ORDER_1)!.lignes[0]!.qte_livree).toBe("10.000");

    // 5. Consolidate BL1 + BL2 -> 1 Invoice
    const invCreate = await app.inject({
      method: "POST",
      url: "/api/sales/invoices/from-delivery-notes",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        deliveryNoteIds: [bl1Id, bl2Id],
        dateFacture: "2026-06-15"
      }
    });
    expect(invCreate.statusCode).toBe(201);
    const invBody = invCreate.json();
    expect(invBody.delivery_notes).toHaveLength(2);
    expect(invBody.lignes).toHaveLength(2);

    // 6. Attempt to cancel BL1 now that a draft invoice is linked -> 409 ERR-BL-ALREADY-INVOICED
    const cancelLinkedRes = await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/${bl1Id}/cancel`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { motif_annulation: "Annulation tentée après rattachement facture" }
    });
    expect(cancelLinkedRes.statusCode).toBe(409);
    expect(cancelLinkedRes.json().code).toBe("ERR-BL-ALREADY-INVOICED");

    // 7. Validate consolidated invoice -> BL1 & BL2 become FACTURE, order qte_facturee = 10.000, encours exact (1191.000 with 1 TND stamp, ZERO double count)
    const invVal = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${invBody.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(invVal.statusCode).toBe(200);
    expect(harness.deliveryNotes.get(bl1Id)!.statut).toBe("FACTURE");
    expect(harness.deliveryNotes.get(bl2Id)!.statut).toBe("FACTURE");
    expect(harness.orders.get(ORDER_1)!.lignes[0]!.qte_facturee).toBe("10.000");
    // 10 * 100 HT = 1000.000 HT + 19% TVA = 1190.000 + 1.000 timbre = 1191.000 TND (no double counting!)
    expect(harness.customers.get(CLIENT_A)!.encours_consomme_tnd).toBe("1191.000");

    // 8. PDF checks: BL unvalued, BL valued, and consolidated Invoice PDF
    const pdfUnvalued = await app.inject({
      method: "GET",
      url: `/api/sales/delivery-notes/${bl1Id}/pdf?valued=false`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(pdfUnvalued.statusCode).toBe(200);
    expect(pdfUnvalued.headers["content-type"]).toContain("application/pdf");
    expect(pdfUnvalued.rawPayload.length).toBeGreaterThan(500);

    const pdfValued = await app.inject({
      method: "GET",
      url: `/api/sales/delivery-notes/${bl1Id}/pdf?valued=true`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(pdfValued.statusCode).toBe(200);
    expect(pdfValued.headers["content-type"]).toContain("application/pdf");
    expect(pdfValued.rawPayload.length).toBeGreaterThan(500);

    const invPdf = await app.inject({
      method: "GET",
      url: `/api/sales/invoices/${invBody.id}/pdf`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(invPdf.statusCode).toBe(200);
    expect(invPdf.rawPayload.length).toBeGreaterThan(500);

    // 9. Cross-tenant isolation -> 404
    const crossRead = await app.inject({
      method: "GET",
      url: `/api/sales/delivery-notes/${bl1Id}`,
      headers: headersFor(TENANT_B, USER_B)
    });
    expect(crossRead.statusCode).toBe(404);

    const crossConsolidate = await app.inject({
      method: "POST",
      url: "/api/sales/invoices/from-delivery-notes",
      headers: headersFor(TENANT_B, USER_B),
      payload: { deliveryNoteIds: [bl1Id] }
    });
    expect(crossConsolidate.statusCode).toBe(404);

    await app.close();
  });

  it("blocks direct BL on BLOQUE_RECOUVREMENT client, rejects mixed-client consolidation, supports PV_RECEPTION PDF & valid BL cancellation", async () => {
    const harness = new InMemoryLot5Harness();
    const publisher = new InMemoryCommercialEventPublisher();
    const app = buildApp({
      eventPublisher: publisher,
      salesPricingRepository: harness.createSalesPricingRepository(),
      deliveryNotesRepository: harness.createDeliveryNotesRepository(),
      invoicesRepository: harness.createInvoicesRepository()
    });

    // 1. Blocked client refused on direct BL (403 ERR-BL-CLIENT-BLOCKED)
    const blockedRes = await app.inject({
      method: "POST",
      url: "/api/sales/delivery-notes",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        type_document: "BON_LIVRAISON",
        client_id: CLIENT_BLOCKED,
        date_livraison: "2026-06-15",
        lignes: [{ article_id: ART_MAT, qte_livree: "1.000" }]
      }
    });
    expect(blockedRes.statusCode).toBe(403);
    expect(blockedRes.json().code).toBe("ERR-BL-CLIENT-BLOCKED");

    // 2. Direct PV_RECEPTION for CLIENT_OTHER + validate -> updates encours (2 * 100 * 1.19 = 238.000)
    const pvCreate = await app.inject({
      method: "POST",
      url: "/api/sales/delivery-notes",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        type_document: "PV_RECEPTION",
        client_id: CLIENT_OTHER,
        date_livraison: "2026-06-15",
        lignes: [{ article_id: ART_MAT, qte_livree: "2.000" }]
      }
    });
    expect(pvCreate.statusCode).toBe(201);
    const pvId = pvCreate.json().id as string;

    const pvVal = await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/${pvId}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(pvVal.statusCode).toBe(200);
    expect(harness.customers.get(CLIENT_OTHER)!.encours_consomme_tnd).toBe("238.000");

    // PDF PV_RECEPTION
    const pvPdf = await app.inject({
      method: "GET",
      url: `/api/sales/delivery-notes/${pvId}/pdf?valued=false`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(pvPdf.statusCode).toBe(200);
    expect(pvPdf.rawPayload.length).toBeGreaterThan(500);

    // 3. Create & validate BL from ORDER_1 for CLIENT_A
    const blOrderRes = await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/from-order/${ORDER_1}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        date_livraison: "2026-06-15",
        lignes: [{ commande_ligne_id: ORDER_LINE_1, qte_livree: "3.000" }]
      }
    });
    const blOrderId = blOrderRes.json().id as string;
    await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/${blOrderId}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(harness.orders.get(ORDER_1)!.lignes[0]!.qte_livree).toBe("3.000");
    expect(harness.orders.get(ORDER_1)!.statut).toBe("LIVREE_PARTIELLEMENT");

    // 4. Reject mixed-client consolidation (CLIENT_A + CLIENT_OTHER) -> 400 ERR-FAC-BL-MIXED-CLIENTS
    const mixedRes = await app.inject({
      method: "POST",
      url: "/api/sales/invoices/from-delivery-notes",
      headers: headersFor(TENANT_A, USER_A),
      payload: { deliveryNoteIds: [blOrderId, pvId] }
    });
    expect(mixedRes.statusCode).toBe(400);
    expect(mixedRes.json().code).toBe("ERR-FAC-BL-MIXED-CLIENTS");

    // 5. Cancel uninvoiced BL -> restores order qte_livree to 0.000 and status back to EN_COURS
    const cancelRes = await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/${blOrderId}/cancel`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { motif_annulation: "Retour marchandise avant départ camion" }
    });
    expect(cancelRes.statusCode).toBe(200);
    expect(cancelRes.json().statut).toBe("ANNULE");
    expect(harness.orders.get(ORDER_1)!.lignes[0]!.qte_livree).toBe("0.000");
    expect(harness.orders.get(ORDER_1)!.statut).toBe("EN_COURS");

    // 6. Cancel direct PV_RECEPTION -> releases encours back to 0.000
    const cancelPv = await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/${pvId}/cancel`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { motif_annulation: "Prestation reportée par le client" }
    });
    expect(cancelPv.statusCode).toBe(200);
    expect(harness.customers.get(CLIENT_OTHER)!.encours_consomme_tnd).toBe("0.000");

    await app.close();
  });
});
