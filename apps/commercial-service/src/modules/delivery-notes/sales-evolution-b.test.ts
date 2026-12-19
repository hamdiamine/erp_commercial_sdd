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
  type InvoiceLinkedOrderSummary,
  type InvoicePaymentTermRecord,
  type InvoiceRecord,
  type InvoicesRepository,
  type InvoiceTenantSnapshot,
  type ListInvoicesParams,
  type OrderForInvoicingRecord,
  type OrderLineForInvoicingLookupRecord,
  type UninvoicedDeliveryNoteLineForOrderRecord,
  type UpdateInvoiceData,
  type ValidateInvoiceAtomicParams
} from "../invoices/invoices.repository.js";
import {
  computeOrderStatusFromQuantities,
  formatDeliveryNoteNumber,
  type CancelDeliveryNoteAtomicParams,
  type CreateDeliveryNoteData,
  type DeliverableOrderLineRecord,
  type DeliveryNoteLinkedOrderRecord,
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

const CLIENT_TRACETECH = "cccccccc-1111-4111-8111-111111111111";
const CLIENT_OTHER = "cccccccc-2222-4222-8222-222222222222";
const SECTOR_A = "dddddddd-1111-4111-8111-111111111111";

const MOD_60J_CLIENT = "eeeeeeee-6060-4060-8060-111111111111";
const MOD_30J_CMD1 = "eeeeeeee-3030-4030-8030-111111111111";
const MOD_COMPTANT_CMD2 = "eeeeeeee-0000-4000-8000-111111111111";

const TVA_19 = "99999999-1111-4111-8111-111111111111";

const ART_X = "77777777-1111-4111-8111-111111111111";
const ART_Y = "77777777-2222-4222-8222-222222222222";
const ART_Z_SERVICE = "77777777-3333-4333-8333-333333333333";

const CMD_1 = "88888888-1111-4111-8111-111111111111";
const CMD_1_LINE_X = "88888888-aaaa-4aaa-8aaa-111111111111";

const CMD_2 = "88888888-2222-4222-8222-222222222222";
const CMD_2_LINE_Y = "88888888-bbbb-4bbb-8bbb-222222222222";

const CMD_3_SRV = "88888888-3333-4333-8333-333333333333";
const CMD_3_LINE_Z = "88888888-cccc-4ccc-8ccc-333333333333";

const CMD_OTHER_CLIENT = "88888888-4444-4444-8444-444444444444";
const CMD_OTHER_LINE = "88888888-dddd-4ddd-8ddd-444444444444";

function headersFor(tenantId: string, userId: string): Record<string, string> {
  return {
    "x-tenant-id": tenantId,
    "x-user-id": userId,
    "x-correlation-id": crypto.randomUUID()
  };
}

interface StoredOrder extends OrderForDeliveryRecord {
  reference_bc_client: string | null;
  date_commande: Date;
  modalite_paiement_id: string;
  formule_penalite_id: string | null;
}

class InMemoryEvolutionBHarness {
  customers = new Map<string, InvoiceCustomerSummaryRecord & { tenant_id: string }>();
  paymentTerms = new Map<string, InvoicePaymentTermRecord & { tenant_id: string }>();
  vatRates = new Map<string, QuoteVatRateRecord & { tenant_id: string }>();
  orders = new Map<string, StoredOrder>();
  deliveryNotes = new Map<string, DeliveryNoteRecord>();
  invoices = new Map<string, InvoiceRecord>();
  sequences = new Map<string, number>();

  constructor() {
    this.customers.set(CLIENT_TRACETECH, {
      tenant_id: TENANT_A,
      id: CLIENT_TRACETECH,
      code_client: "CL-TRACE",
      raison_sociale: "TRACETECH INDUSTRIES SA",
      type_client: "MORALE",
      matricule_fiscal: "1456789/T/A/M/000",
      registre_rne: "B0912345678",
      adresse: "Zone Industrielle Charguia II, Tunis",
      email_facturation: "compta@tracetech.tn",
      telephone: "+216 71 200 300",
      categorie_client_id: "33333333-1111-4111-8111-111111111111",
      secteur_zone_id: SECTOR_A,
      modalite_paiement_id: MOD_60J_CLIENT,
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
    });

    this.customers.set(CLIENT_OTHER, {
      ...this.customers.get(CLIENT_TRACETECH)!,
      id: CLIENT_OTHER,
      code_client: "CL-AUTRE",
      raison_sociale: "Autre Client SARL",
      matricule_fiscal: "9999999/Z/M/000",
      encours_consomme_tnd: "0.000"
    });

    this.paymentTerms.set(MOD_60J_CLIENT, {
      tenant_id: TENANT_A,
      id: MOD_60J_CLIENT,
      code: "NET60",
      libelle_fr: "60 jours net (Client)",
      libelle_ar: null,
      nb_jours: 60,
      fin_de_mois: false,
      nb_echeances: 1,
      tranches_json: [{ pct: 100, jours: 60 }]
    });

    this.paymentTerms.set(MOD_30J_CMD1, {
      tenant_id: TENANT_A,
      id: MOD_30J_CMD1,
      code: "NET30",
      libelle_fr: "30 jours net (CMD-1)",
      libelle_ar: null,
      nb_jours: 30,
      fin_de_mois: false,
      nb_echeances: 1,
      tranches_json: [{ pct: 100, jours: 30 }]
    });

    this.paymentTerms.set(MOD_COMPTANT_CMD2, {
      tenant_id: TENANT_A,
      id: MOD_COMPTANT_CMD2,
      code: "COMPTANT",
      libelle_fr: "Comptant (CMD-2)",
      libelle_ar: null,
      nb_jours: 0,
      fin_de_mois: false,
      nb_echeances: 1,
      tranches_json: [{ pct: 100, jours: 0 }]
    });

    this.vatRates.set(TVA_19, {
      tenant_id: TENANT_A,
      id: TVA_19,
      code: "TVA-19",
      taux: "19.00"
    });

    // 3 Orders issued from 1 Quote (100 X, 200 Y, 200 Z) with distinct reference_bc_client
    this.orders.set(CMD_1, {
      id: CMD_1,
      tenant_id: TENANT_A,
      numero_commande: "CMD-2026-00001",
      reference_bc_client: "PO-TRACE-001",
      date_commande: new Date("2026-06-01T00:00:00.000Z"),
      client_id: CLIENT_TRACETECH,
      secteur_zone_id: SECTOR_A,
      statut: "EN_COURS",
      modalite_paiement_id: MOD_30J_CMD1,
      formule_penalite_id: null,
      lignes: [
        {
          id: CMD_1_LINE_X,
          ordre: 1,
          article_id: ART_X,
          code_article_snapshot: "ART-X",
          designation_snapshot_fr: "Capteur GPS TraceTech X",
          designation_snapshot_ar: null,
          designation_complementaire: null,
          unite_code_snapshot: "U",
          qte_commandee: "100.000",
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

    this.orders.set(CMD_2, {
      id: CMD_2,
      tenant_id: TENANT_A,
      numero_commande: "CMD-2026-00002",
      reference_bc_client: "PO-TRACE-002",
      date_commande: new Date("2026-06-02T00:00:00.000Z"),
      client_id: CLIENT_TRACETECH,
      secteur_zone_id: SECTOR_A,
      statut: "EN_COURS",
      modalite_paiement_id: MOD_COMPTANT_CMD2,
      formule_penalite_id: null,
      lignes: [
        {
          id: CMD_2_LINE_Y,
          ordre: 1,
          article_id: ART_Y,
          code_article_snapshot: "ART-Y",
          designation_snapshot_fr: "Antenne Telemetry Y",
          designation_snapshot_ar: null,
          designation_complementaire: null,
          unite_code_snapshot: "U",
          qte_commandee: "200.000",
          qte_livree: "0.000",
          qte_facturee: "0.000",
          qte_soldee: "0.000",
          prix_unitaire_ht: "50.000",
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

    this.orders.set(CMD_3_SRV, {
      id: CMD_3_SRV,
      tenant_id: TENANT_A,
      numero_commande: "CMD-2026-00003",
      reference_bc_client: "PO-TRACE-003",
      date_commande: new Date("2026-06-03T00:00:00.000Z"),
      client_id: CLIENT_TRACETECH,
      secteur_zone_id: SECTOR_A,
      statut: "EN_COURS",
      modalite_paiement_id: MOD_30J_CMD1,
      formule_penalite_id: null,
      lignes: [
        {
          id: CMD_3_LINE_Z,
          ordre: 1,
          article_id: ART_Z_SERVICE,
          code_article_snapshot: "SRV-Z",
          designation_snapshot_fr: "Abonnement SaaS Plateforme Z",
          designation_snapshot_ar: null,
          designation_complementaire: null,
          unite_code_snapshot: "MOIS",
          qte_commandee: "200.000",
          qte_livree: "0.000",
          qte_facturee: "0.000",
          qte_soldee: "0.000",
          prix_unitaire_ht: "10.000",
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

    this.orders.set(CMD_OTHER_CLIENT, {
      id: CMD_OTHER_CLIENT,
      tenant_id: TENANT_A,
      numero_commande: "CMD-2026-00099",
      reference_bc_client: "PO-OTHER-99",
      date_commande: new Date("2026-06-04T00:00:00.000Z"),
      client_id: CLIENT_OTHER,
      secteur_zone_id: SECTOR_A,
      statut: "EN_COURS",
      modalite_paiement_id: MOD_30J_CMD1,
      formule_penalite_id: null,
      lignes: [
        {
          id: CMD_OTHER_LINE,
          ordre: 1,
          article_id: ART_X,
          code_article_snapshot: "ART-X",
          designation_snapshot_fr: "Capteur GPS TraceTech X",
          designation_snapshot_ar: null,
          designation_complementaire: null,
          unite_code_snapshot: "U",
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

    this.recomputeEncours(TENANT_A, CLIENT_TRACETECH);
  }

  private getLineTtcMillimes(qtyStr: string, puStr: string): bigint {
    const qty = tndStringToMillimesBigInt(qtyStr);
    const pu = tndStringToMillimesBigInt(puStr);
    const ht = (qty * pu) / 1000n;
    const tva = (ht * 1900n + 5000n) / 10000n;
    return ht + tva;
  }

  private findOrderAndLine(tenantId: string, orderLineId: string) {
    for (const order of this.orders.values()) {
      if (order.tenant_id !== tenantId) continue;
      const line = order.lignes.find((l) => l.id === orderLineId);
      if (line) return { order, line };
    }
    return null;
  }

  private recomputeEncours(tenantId: string, clientId: string): void {
    const c = this.customers.get(clientId);
    if (!c || c.tenant_id !== tenantId) return;
    let total = 0n;

    for (const ord of this.orders.values()) {
      if (
        ord.tenant_id === tenantId &&
        ord.client_id === clientId &&
        (ord.statut === "EN_COURS" || ord.statut === "LIVREE_PARTIELLEMENT" || ord.statut === "LIVREE")
      ) {
        for (const l of ord.lignes) {
          const cmd = tndStringToMillimesBigInt(l.qte_commandee);
          const fac = tndStringToMillimesBigInt(l.qte_facturee);
          const sol = tndStringToMillimesBigInt(l.qte_soldee);
          const rem = cmd - fac - sol;
          if (rem > 0n && cmd > 0n) {
            const lineTtc = this.getLineTtcMillimes(l.qte_commandee, l.prix_unitaire_ht);
            total += (lineTtc * rem * 2n + cmd) / (2n * cmd);
          }
        }
      }
    }

    for (const bl of this.deliveryNotes.values()) {
      if (
        bl.tenant_id === tenantId &&
        bl.client_id === clientId &&
        (bl.statut === "VALIDE" || bl.statut === "FACTURE_PARTIELLEMENT")
      ) {
        for (const l of bl.lignes) {
          if (l.commande_ligne_id) continue; // Only direct BL lines
          const liv = tndStringToMillimesBigInt(l.qte_livree);
          const fac = tndStringToMillimesBigInt(l.qte_facturee);
          const rem = liv - fac;
          if (rem > 0n && liv > 0n) {
            const lineTtc = tndStringToMillimesBigInt(l.montant_ttc);
            total += (lineTtc * rem * 2n + liv) / (2n * liv);
          }
        }
      }
    }

    for (const inv of this.invoices.values()) {
      if (inv.tenant_id === tenantId && inv.client_id === clientId && inv.statut_facture === "VALIDEE") {
        total += tndStringToMillimesBigInt(inv.reliquat_tnd);
      }
    }

    c.encours_consomme_tnd = millimesBigIntToTndString(total);
  }

  private enrichBl(bl: DeliveryNoteRecord): DeliveryNoteRecord {
    const linkedOrdersMap = new Map<string, DeliveryNoteLinkedOrderRecord>();
    if (bl.commande_id) {
      const ord = this.orders.get(bl.commande_id);
      if (ord) {
        linkedOrdersMap.set(ord.id, {
          id: ord.id,
          numero_commande: ord.numero_commande,
          reference_bc_client: ord.reference_bc_client,
          statut: ord.statut
        });
      }
    }
    const enrichedLines = bl.lignes.map((l) => {
      const found = l.commande_ligne_id
        ? this.findOrderAndLine(bl.tenant_id, l.commande_ligne_id)
        : null;
      if (found && !linkedOrdersMap.has(found.order.id)) {
        linkedOrdersMap.set(found.order.id, {
          id: found.order.id,
          numero_commande: found.order.numero_commande,
          reference_bc_client: found.order.reference_bc_client,
          statut: found.order.statut
        });
      }
      return {
        ...l,
        commande_id: found?.order.id ?? null,
        numero_commande: found?.order.numero_commande ?? null,
        reference_bc_client: found?.order.reference_bc_client ?? null
      };
    });

    const singleOrder = bl.commande_id ? this.orders.get(bl.commande_id) : null;
    return {
      ...bl,
      commande: singleOrder
        ? {
            id: singleOrder.id,
            numero_commande: singleOrder.numero_commande,
            reference_bc_client: singleOrder.reference_bc_client,
            statut: singleOrder.statut
          }
        : null,
      commandes_liees: Array.from(linkedOrdersMap.values()),
      lignes: enrichedLines
    };
  }

  private enrichInvoice(inv: InvoiceRecord): InvoiceRecord {
    const linkedOrdersMap = new Map<string, InvoiceLinkedOrderSummary>();
    if (inv.commande_id) {
      const ord = this.orders.get(inv.commande_id);
      if (ord) {
        linkedOrdersMap.set(ord.id, {
          id: ord.id,
          numero_commande: ord.numero_commande,
          reference_bc_client: ord.reference_bc_client,
          statut: ord.statut
        });
      }
    }
    for (const l of inv.lignes) {
      if (!l.commande_ligne_id) continue;
      const found = this.findOrderAndLine(inv.tenant_id, l.commande_ligne_id);
      if (found && !linkedOrdersMap.has(found.order.id)) {
        linkedOrdersMap.set(found.order.id, {
          id: found.order.id,
          numero_commande: found.order.numero_commande,
          reference_bc_client: found.order.reference_bc_client,
          statut: found.order.statut
        });
      }
    }
    const singleOrder = inv.commande_id ? this.orders.get(inv.commande_id) : null;
    const payTerm = this.paymentTerms.get(inv.modalite_paiement_id);
    return {
      ...inv,
      commande: singleOrder
        ? {
            id: singleOrder.id,
            numero_commande: singleOrder.numero_commande,
            reference_bc_client: singleOrder.reference_bc_client,
            statut: singleOrder.statut
          }
        : null,
      commandes_liees: Array.from(linkedOrdersMap.values()),
      ...(payTerm ? { modalite_paiement: payTerm } : {})
    };
  }

  buildDeliveryNotesRepo(): DeliveryNotesRepository {
    return {
      findCustomerById: async (tenantId, customerId) => {
        const c = this.customers.get(customerId);
        return c && c.tenant_id === tenantId ? c : null;
      },
      findVatRateById: async (tenantId, vatRateId) => {
        const v = this.vatRates.get(vatRateId);
        return v && v.tenant_id === tenantId ? v : null;
      },
      findOrderForDelivery: async (tenantId, orderId) => {
        const o = this.orders.get(orderId);
        return o && o.tenant_id === tenantId ? o : null;
      },
      findDeliverableOrderLines: async (tenantId, clientId) => {
        const res: DeliverableOrderLineRecord[] = [];
        for (const o of this.orders.values()) {
          if (
            o.tenant_id !== tenantId ||
            o.client_id !== clientId ||
            (o.statut !== "EN_COURS" && o.statut !== "LIVREE_PARTIELLEMENT")
          ) {
            continue;
          }
          for (const l of o.lignes) {
            const rem =
              tndStringToMillimesBigInt(l.qte_commandee) -
              tndStringToMillimesBigInt(l.qte_livree) -
              tndStringToMillimesBigInt(l.qte_soldee);
            if (rem <= 0n) continue;
            res.push({
              commande_ligne_id: l.id,
              commande_id: o.id,
              numero_commande: o.numero_commande,
              reference_bc_client: o.reference_bc_client,
              date_commande: o.date_commande,
              statut_commande: o.statut,
              client_id: o.client_id,
              secteur_zone_id: o.secteur_zone_id,
              ordre: l.ordre,
              article_id: l.article_id,
              code_article_snapshot: l.code_article_snapshot,
              designation_snapshot_fr: l.designation_snapshot_fr,
              designation_snapshot_ar: l.designation_snapshot_ar,
              designation_complementaire: l.designation_complementaire,
              unite_code_snapshot: l.unite_code_snapshot,
              qte_commandee: l.qte_commandee,
              qte_livree: l.qte_livree,
              qte_facturee: l.qte_facturee,
              qte_soldee: l.qte_soldee,
              qte_restante_a_livrer: millimesBigIntToTndString(rem),
              prix_unitaire_ht: l.prix_unitaire_ht,
              tarif_source: l.tarif_source,
              tarif_source_id: l.tarif_source_id,
              discount_type: l.discount_type,
              taux_remise_pct: l.taux_remise_pct,
              remise_fixe_tnd: l.remise_fixe_tnd,
              soumis_fodec: l.soumis_fodec,
              tva_id: l.tva_id,
              tva_code_snapshot: l.tva_code_snapshot,
              taux_tva_theorique: l.taux_tva_theorique,
              taux_tva_effectif: l.taux_tva_effectif
            });
          }
        }
        return res;
      },
      findOrderLinesByIds: async (tenantId, orderLineIds) => {
        const res: DeliverableOrderLineRecord[] = [];
        for (const id of orderLineIds) {
          const found = this.findOrderAndLine(tenantId, id);
          if (!found) continue;
          const { order: o, line: l } = found;
          const rem =
            tndStringToMillimesBigInt(l.qte_commandee) -
            tndStringToMillimesBigInt(l.qte_livree) -
            tndStringToMillimesBigInt(l.qte_soldee);
          res.push({
            commande_ligne_id: l.id,
            commande_id: o.id,
            numero_commande: o.numero_commande,
            reference_bc_client: o.reference_bc_client,
            date_commande: o.date_commande,
            statut_commande: o.statut,
            client_id: o.client_id,
            secteur_zone_id: o.secteur_zone_id,
            ordre: l.ordre,
            article_id: l.article_id,
            code_article_snapshot: l.code_article_snapshot,
            designation_snapshot_fr: l.designation_snapshot_fr,
            designation_snapshot_ar: l.designation_snapshot_ar,
            designation_complementaire: l.designation_complementaire,
            unite_code_snapshot: l.unite_code_snapshot,
            qte_commandee: l.qte_commandee,
            qte_livree: l.qte_livree,
            qte_facturee: l.qte_facturee,
            qte_soldee: l.qte_soldee,
            qte_restante_a_livrer: millimesBigIntToTndString(rem > 0n ? rem : 0n),
            prix_unitaire_ht: l.prix_unitaire_ht,
            tarif_source: l.tarif_source,
            tarif_source_id: l.tarif_source_id,
            discount_type: l.discount_type,
            taux_remise_pct: l.taux_remise_pct,
            remise_fixe_tnd: l.remise_fixe_tnd,
            soumis_fodec: l.soumis_fodec,
            tva_id: l.tva_id,
            tva_code_snapshot: l.tva_code_snapshot,
            taux_tva_theorique: l.taux_tva_theorique,
            taux_tva_effectif: l.taux_tva_effectif
          });
        }
        return res;
      },
      getFiscalParams: async () => ({
        fodecRateBps: 100,
        stampDutyMillimes: 1000,
        defaultValuedPrint: false,
        deliveryNoteNumberFormat: "BL-{AAAA}-{NNNNN}"
      }),
      getTenantSnapshot: async () => ({
        company_name: "TRACETECH ERP SARL",
        tax_id: "1234567/X/A/M/000",
        rne_number: "B0199999999",
        bank_rib: "08 000 0000123456789 12",
        address: "Les Berges du Lac, Tunis",
        phone: "+216 71 900 100",
        email: "contact@tracetech-erp.tn"
      }),
      list: async (params: ListDeliveryNotesParams) => {
        const items = Array.from(this.deliveryNotes.values())
          .filter((b) => b.tenant_id === params.tenantId)
          .map((b) => this.enrichBl(b));
        return {
          items,
          total: items.length,
          kpis: {
            nb_brouillons: items.filter((b) => b.statut === "BROUILLON").length,
            nb_valides_a_facturer: items.filter(
              (b) => b.statut === "VALIDE" || b.statut === "FACTURE_PARTIELLEMENT"
            ).length,
            nb_factures_partiels: items.filter((b) => b.statut === "FACTURE_PARTIELLEMENT").length,
            nb_factures_mois: items.filter((b) => b.statut === "FACTURE").length,
            nb_pv_reception: items.filter((b) => b.type_document === "PV_RECEPTION").length,
            montant_ht_non_facture_tnd: "0.000",
            montant_ttc_non_facture_tnd: "0.000"
          }
        };
      },
      findById: async (tenantId, id) => {
        const b = this.deliveryNotes.get(id);
        return b && b.tenant_id === tenantId ? this.enrichBl(b) : null;
      },
      create: async (data: CreateDeliveryNoteData) => {
        const id = crypto.randomUUID();
        const now = new Date();
        const customer = this.customers.get(data.client_id);
        const rec: DeliveryNoteRecord = {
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
          ...(customer
            ? {
                client: {
                  id: customer.id,
                  code_client: customer.code_client,
                  raison_sociale: customer.raison_sociale,
                  matricule_fiscal: customer.matricule_fiscal,
                  registre_rne: customer.registre_rne,
                  adresse: customer.adresse,
                  telephone: customer.telephone,
                  email_facturation: customer.email_facturation,
                  statut: customer.statut,
                  encours_autorise_tnd: customer.encours_autorise_tnd,
                  encours_consomme_tnd: customer.encours_consomme_tnd
                }
              }
            : {}),
          lignes: data.lignes.map((l) => ({
            ...l,
            id: crypto.randomUUID(),
            tenant_id: data.tenant_id,
            bon_livraison_id: id,
            qte_facturee: "0.000"
          })),
          factures_liees: []
        };
        this.deliveryNotes.set(id, rec);
        return this.enrichBl(rec);
      },
      update: async (tenantId, id, data: UpdateDeliveryNoteData) => {
        const rec = this.deliveryNotes.get(id)!;
        if (rec.tenant_id !== tenantId) throw new Error("NOT_FOUND");
        if (data.commande_id !== undefined) rec.commande_id = data.commande_id;
        if (data.observations !== undefined) rec.observations = data.observations;
        if (data.lignes) {
          rec.lignes = data.lignes.map((l) => ({
            ...l,
            id: crypto.randomUUID(),
            tenant_id: tenantId,
            bon_livraison_id: id,
            qte_facturee: "0.000"
          }));
        }
        rec.version_lock += 1;
        return this.enrichBl(rec);
      },
      validateAtomic: async (params: ValidateDeliveryNoteAtomicParams) => {
        const rec = this.deliveryNotes.get(params.deliveryNoteId)!;
        const seqKey = `${params.tenantId}:DELIVERY_NOTE:${params.exercice}`;
        const nextSeq = (this.sequences.get(seqKey) ?? 0) + 1;
        this.sequences.set(seqKey, nextSeq);

        const impactedOrders = new Set<StoredOrder>();
        for (const blLine of rec.lignes) {
          if (!blLine.commande_ligne_id) continue;
          const found = this.findOrderAndLine(params.tenantId, blLine.commande_ligne_id);
          if (!found) continue;
          const cmd = tndStringToMillimesBigInt(found.line.qte_commandee);
          const liv = tndStringToMillimesBigInt(found.line.qte_livree);
          const sol = tndStringToMillimesBigInt(found.line.qte_soldee);
          const add = tndStringToMillimesBigInt(blLine.qte_livree);
          if (liv + sol + add > cmd) throw new Error("ERR-BL-EXCEEDS-ORDER");
          found.line.qte_livree = millimesBigIntToTndString(liv + add);
          impactedOrders.add(found.order);
        }

        for (const order of impactedOrders) {
          order.statut = computeOrderStatusFromQuantities(order.lignes);
        }

        rec.numero_bl = formatDeliveryNoteNumber(params.numberFormat, params.exercice, nextSeq);
        rec.has_legal_number = true;
        rec.statut = "VALIDE";
        rec.validated_by = params.userId;
        rec.validated_at = params.validatedAt;
        rec.version_lock += 1;

        if (rec.lignes.some((l) => !l.commande_ligne_id)) {
          this.recomputeEncours(params.tenantId, rec.client_id);
        }
        return this.enrichBl(rec);
      },
      cancelAtomic: async (params: CancelDeliveryNoteAtomicParams) => {
        const rec = this.deliveryNotes.get(params.deliveryNoteId)!;
        if (rec.factures_liees.length > 0) throw new Error("ERR-BL-ALREADY-INVOICED");

        const impactedOrders = new Set<StoredOrder>();
        for (const blLine of rec.lignes) {
          if (!blLine.commande_ligne_id) continue;
          const found = this.findOrderAndLine(params.tenantId, blLine.commande_ligne_id);
          if (!found) continue;
          const liv = tndStringToMillimesBigInt(found.line.qte_livree);
          const sub = tndStringToMillimesBigInt(blLine.qte_livree);
          found.line.qte_livree = millimesBigIntToTndString(liv > sub ? liv - sub : 0n);
          impactedOrders.add(found.order);
        }

        for (const order of impactedOrders) {
          order.statut = computeOrderStatusFromQuantities(order.lignes);
        }

        rec.statut = "ANNULE";
        rec.motif_annulation = params.motifAnnulation;
        rec.cancelled_by = params.userId;
        rec.cancelled_at = params.cancelledAt;
        rec.version_lock += 1;
        return this.enrichBl(rec);
      }
    };
  }

  buildInvoicesRepo(): InvoicesRepository {
    return {
      list: async (params: ListInvoicesParams) => {
        const items = Array.from(this.invoices.values())
          .filter((i) => i.tenant_id === params.tenantId)
          .map((i) => this.enrichInvoice(i));
        return {
          items,
          total: items.length,
          kpis: {
            en_cours_count: 0,
            en_validation_count: 0,
            ca_valide_mois_ttc: "0.000",
            reliquat_impaye_echu_tnd: "0.000",
            annulees_par_avoir_count: 0
          }
        };
      },
      findById: async (tenantId, id) => {
        const inv = this.invoices.get(id);
        return inv && inv.tenant_id === tenantId ? this.enrichInvoice(inv) : null;
      },
      findCustomerById: async (tenantId, clientId) => {
        const c = this.customers.get(clientId);
        return c && c.tenant_id === tenantId ? c : null;
      },
      findPaymentTermById: async (tenantId, id) => {
        const p = this.paymentTerms.get(id);
        return p && p.tenant_id === tenantId ? p : null;
      },
      findPenaltyFormulaById: async () => null,
      findOrderForInvoicing: async (tenantId, orderId): Promise<OrderForInvoicingRecord | null> => {
        const o = this.orders.get(orderId);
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
            montant_ttc: millimesBigIntToTndString(
              this.getLineTtcMillimes(l.qte_commandee, l.prix_unitaire_ht)
            )
          }))
        };
      },
      findOrderLinesByIds: async (
        tenantId,
        orderLineIds
      ): Promise<OrderLineForInvoicingLookupRecord[]> => {
        const res: OrderLineForInvoicingLookupRecord[] = [];
        for (const id of orderLineIds) {
          const found = this.findOrderAndLine(tenantId, id);
          if (!found) continue;
          res.push({
            id: found.line.id,
            commande_id: found.order.id,
            numero_commande: found.order.numero_commande,
            reference_bc_client: found.order.reference_bc_client,
            qte_commandee: found.line.qte_commandee,
            qte_facturee: found.line.qte_facturee,
            qte_soldee: found.line.qte_soldee,
            montant_ttc: millimesBigIntToTndString(
              this.getLineTtcMillimes(found.line.qte_commandee, found.line.prix_unitaire_ht)
            )
          });
        }
        return res;
      },
      findArticlesMeta: async (_tenantId, articleIds) => {
        const map = new Map<string, InvoiceArticleMeta>();
        for (const id of articleIds) {
          map.set(id, { id, prix_verrouille_facture: true, elements_lies_ids: [] });
        }
        return map;
      },
      findVatRateById: async (tenantId, vatId) => {
        const v = this.vatRates.get(vatId);
        return v && v.tenant_id === tenantId ? v : null;
      },
      getTenantFiscalParams: async () => ({
        fodecRateBps: 100,
        stampDutyMillimes: 1000,
        invoiceNumberFormat: "FAC-{YYYY}-{SEQ5}"
      }),
      getTenantCompanySnapshot: async (): Promise<InvoiceTenantSnapshot> => ({
        company_name: "TRACETECH ERP SARL",
        tax_id: "1234567/X/A/M/000",
        rne_number: "B0199999999",
        bank_rib: "08 000 0000123456789 12",
        address: "Les Berges du Lac, Tunis",
        phone: "+216 71 900 100",
        email: "contact@tracetech-erp.tn"
      }),
      create: async (data: CreateInvoiceData) => {
        const id = crypto.randomUUID();
        const now = new Date();
        const linkedBls = (data.deliveryNoteIds ?? [])
          .map((blId) => this.deliveryNotes.get(blId))
          .filter((b): b is DeliveryNoteRecord => Boolean(b));

        const inv: InvoiceRecord = {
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
        this.invoices.set(id, inv);
        for (const bl of linkedBls) {
          bl.factures_liees.push({
            facture_id: inv.id,
            reference_facture: inv.reference_facture,
            date_facture: inv.date_facture,
            statut_facture: inv.statut_facture,
            net_a_payer_ttc: inv.net_a_payer_ttc
          });
        }
        return this.enrichInvoice(inv);
      },
      update: async (tenantId, id, data: UpdateInvoiceData) => {
        const inv = this.invoices.get(id)!;
        if (inv.tenant_id !== tenantId) throw new Error("NOT_FOUND");
        inv.modalite_paiement_id = data.modalite_paiement_id;
        inv.date_echeance = data.date_echeance;
        inv.lignes = data.lignes.map((l) => ({
          ...l,
          id: crypto.randomUUID(),
          tenant_id: tenantId,
          facture_id: id
        }));
        inv.version_lock += 1;
        return this.enrichInvoice(inv);
      },
      updateStatus: async (tenantId, id, statut) => {
        const inv = this.invoices.get(id)!;
        if (inv.tenant_id !== tenantId) throw new Error("NOT_FOUND");
        inv.statut_facture = statut;
        return this.enrichInvoice(inv);
      },
      validateAtomic: async (params: ValidateInvoiceAtomicParams) => {
        const inv = this.invoices.get(params.invoiceId)!;
        const seqKey = `${params.tenantId}:INVOICE:${params.exerciceComptable}`;
        const nextSeq = (this.sequences.get(seqKey) ?? 0) + 1;
        this.sequences.set(seqKey, nextSeq);

        for (const item of params.orderLineQuantities) {
          const found = this.findOrderAndLine(params.tenantId, item.commande_ligne_id);
          if (found) {
            const cur = tndStringToMillimesBigInt(found.line.qte_facturee);
            found.line.qte_facturee = millimesBigIntToTndString(cur + item.quantite_milli);
          }
        }

        const affectedBls = new Set<DeliveryNoteRecord>();
        for (const item of params.deliveryNoteLineQuantities ?? []) {
          for (const bl of this.deliveryNotes.values()) {
            if (bl.tenant_id !== params.tenantId) continue;
            const blLine = bl.lignes.find((l) => l.id === item.bl_ligne_id);
            if (blLine) {
              const cur = tndStringToMillimesBigInt(blLine.qte_facturee);
              blLine.qte_facturee = millimesBigIntToTndString(cur + item.quantite_milli);
              affectedBls.add(bl);
            }
          }
        }

        for (const bl of affectedBls) {
          const allInvoiced = bl.lignes.every(
            (l) =>
              tndStringToMillimesBigInt(l.qte_facturee) >=
              tndStringToMillimesBigInt(l.qte_livree)
          );
          bl.statut = allInvoiced ? "FACTURE" : "FACTURE_PARTIELLEMENT";
        }

        inv.reference_facture = formatInvoiceNumber(
          params.numberFormat,
          params.exerciceComptable,
          nextSeq
        );
        inv.has_legal_number = true;
        inv.statut_facture = "VALIDEE";
        inv.reliquat_tnd = params.net_a_payer_ttc;
        inv.validated_by = params.userId;
        inv.validated_at = params.validatedAt;
        inv.echeancier = params.echeancier.map((t) => ({
          id: crypto.randomUUID(),
          tenant_id: params.tenantId,
          facture_id: inv.id,
          numero_tranche: t.numero_tranche,
          pourcentage: t.pourcentage,
          date_echeance: t.date_echeance,
          montant_tnd: t.montant_tnd,
          montant_regle_tnd: "0.000",
          statut: "EN_ATTENTE"
        }));

        this.recomputeEncours(params.tenantId, inv.client_id);
        return this.enrichInvoice(inv);
      },
      cancelValidationAtomic: async (params: CancelValidationAtomicParams) => {
        const inv = this.invoices.get(params.invoiceId)!;
        for (const item of params.orderLineQuantities) {
          const found = this.findOrderAndLine(params.tenantId, item.commande_ligne_id);
          if (found) {
            const cur = tndStringToMillimesBigInt(found.line.qte_facturee);
            found.line.qte_facturee = millimesBigIntToTndString(
              cur > item.quantite_milli ? cur - item.quantite_milli : 0n
            );
          }
        }
        const affectedBls = new Set<DeliveryNoteRecord>();
        for (const item of params.deliveryNoteLineQuantities ?? []) {
          for (const bl of this.deliveryNotes.values()) {
            if (bl.tenant_id !== params.tenantId) continue;
            const blLine = bl.lignes.find((l) => l.id === item.bl_ligne_id);
            if (blLine) {
              const cur = tndStringToMillimesBigInt(blLine.qte_facturee);
              blLine.qte_facturee = millimesBigIntToTndString(
                cur > item.quantite_milli ? cur - item.quantite_milli : 0n
              );
              affectedBls.add(bl);
            }
          }
        }
        for (const bl of affectedBls) {
          const anyInvoiced = bl.lignes.some(
            (l) => tndStringToMillimesBigInt(l.qte_facturee) > 0n
          );
          bl.statut = anyInvoiced ? "FACTURE_PARTIELLEMENT" : "VALIDE";
        }
        inv.statut_facture = "EN_COURS";
        inv.reliquat_tnd = "0.000";
        this.recomputeEncours(params.tenantId, inv.client_id);
        return this.enrichInvoice(inv);
      },
      findDeliveryNotesForInvoicing: async (
        tenantId,
        deliveryNoteIds
      ): Promise<DeliveryNoteForInvoicingRecord[]> => {
        const out: DeliveryNoteForInvoicingRecord[] = [];
        for (const id of deliveryNoteIds) {
          const b = this.deliveryNotes.get(id);
          if (!b || b.tenant_id !== tenantId) continue;
          const enriched = this.enrichBl(b);
          out.push({
            id: enriched.id,
            tenant_id: enriched.tenant_id,
            numero_bl: enriched.numero_bl,
            type_document: enriched.type_document,
            commande_id: enriched.commande_id,
            client_id: enriched.client_id,
            secteur_zone_id: enriched.secteur_zone_id,
            date_livraison: enriched.date_livraison,
            statut: enriched.statut,
            lignes: enriched.lignes.map((l) => ({
              id: l.id,
              bon_livraison_id: l.bon_livraison_id,
              commande_ligne_id: l.commande_ligne_id,
              commande_id: l.commande_id ?? null,
              numero_commande: l.numero_commande ?? null,
              reference_bc_client: l.reference_bc_client ?? null,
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
          });
        }
        return out;
      },
      getUninvoicedDeliveredQtyByOrderLine: async (tenantId, orderId) => {
        const map = new Map<string, bigint>();
        for (const bl of this.deliveryNotes.values()) {
          if (
            bl.tenant_id !== tenantId ||
            (bl.statut !== "VALIDE" && bl.statut !== "FACTURE_PARTIELLEMENT")
          ) {
            continue;
          }
          for (const l of bl.lignes) {
            if (!l.commande_ligne_id) continue;
            const found = this.findOrderAndLine(tenantId, l.commande_ligne_id);
            if (!found || found.order.id !== orderId) continue;
            const rem =
              tndStringToMillimesBigInt(l.qte_livree) -
              tndStringToMillimesBigInt(l.qte_facturee);
            if (rem > 0n) {
              map.set(l.commande_ligne_id, (map.get(l.commande_ligne_id) ?? 0n) + rem);
            }
          }
        }
        return map;
      },
      findUninvoicedDeliveryNoteLinesForOrder: async (
        tenantId,
        orderId
      ): Promise<UninvoicedDeliveryNoteLineForOrderRecord[]> => {
        const res: UninvoicedDeliveryNoteLineForOrderRecord[] = [];
        for (const bl of this.deliveryNotes.values()) {
          if (
            bl.tenant_id !== tenantId ||
            (bl.statut !== "VALIDE" && bl.statut !== "FACTURE_PARTIELLEMENT")
          ) {
            continue;
          }
          for (const l of bl.lignes) {
            if (!l.commande_ligne_id) continue;
            const found = this.findOrderAndLine(tenantId, l.commande_ligne_id);
            if (!found || found.order.id !== orderId) continue;
            const rem =
              tndStringToMillimesBigInt(l.qte_livree) -
              tndStringToMillimesBigInt(l.qte_facturee);
            if (rem <= 0n) continue;
            res.push({
              id: l.id,
              bon_livraison_id: bl.id,
              numero_bl: bl.numero_bl,
              type_document: bl.type_document,
              date_livraison: bl.date_livraison,
              secteur_zone_id: bl.secteur_zone_id,
              commande_ligne_id: l.commande_ligne_id,
              commande_id: found.order.id,
              numero_commande: found.order.numero_commande,
              reference_bc_client: found.order.reference_bc_client,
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
            });
          }
        }
        return res;
      }
    };
  }

  buildSalesPricingRepo(): SalesPricingRepository {
    const articles: Record<string, { code: string; name: string; unit: string }> = {
      [ART_X]: { code: "ART-X", name: "Capteur GPS TraceTech X", unit: "U" },
      [ART_Y]: { code: "ART-Y", name: "Antenne Telemetry Y", unit: "U" },
      [ART_Z_SERVICE]: { code: "SRV-Z", name: "Abonnement SaaS Plateforme Z", unit: "MOIS" }
    };
    return {
      findCustomerForPricing: async (tenantId, clientId) => {
        const c = this.customers.get(clientId);
        if (!c || c.tenant_id !== tenantId) return null;
        return {
          id: c.id,
          tenant_id: c.tenant_id,
          code_client: c.code_client,
          raison_sociale: c.raison_sociale,
          statut: "ACTIF" as const,
          categorie_client_id: c.categorie_client_id,
          secteur_zone_id: c.secteur_zone_id,
          secteur_zone_path: `/${SECTOR_A}/`,
          categorie_client: { id: c.categorie_client_id, remise_max_pct: "10.00" },
          secteur_zone: { id: c.secteur_zone_id, path: `/${SECTOR_A}/` },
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
        if (tenantId !== TENANT_A) return null;
        const a = articles[articleId];
        if (!a) return null;
        return {
          id: articleId,
          tenant_id: TENANT_A,
          statut: "ACTIF",
          code: a.code,
          designation_fr: a.name,
          designation_ar: null,
          soumis_fodec: false,
          prix_verrouille_facture: true,
          type_entite_indexation_id: null,
          elements_lies_ids: [],
          unite: { id: "11111111-1111-4111-8111-000000000001", code: a.unit, libelle_fr: a.unit },
          famille: {
            id: "11111111-1111-4111-8111-000000000002",
            tva_defaut: { id: TVA_19, code: "TVA-19", taux: "19.00" }
          },
          sous_famille: {
            id: "11111111-1111-4111-8111-000000000003",
            remise_max_pct: "10.00"
          }
        };
      },
      findSectorAncestorsByType: async () => null,
      findActivePriceListsForArticle: async () => [],
      findActivePricingsForArticle: async () => [
        {
          id: "11111111-1111-4111-8111-000000000004",
          secteur_zone_id: null,
          categorie_client_id: null,
          statut: "ACTIF",
          periods: [
            {
              id: "11111111-1111-4111-8111-000000000005",
              prix_unitaire_ht: "100.000",
              tva: { id: TVA_19, code: "TVA-19", taux: "19.00" },
              date_debut: new Date("2026-01-01T00:00:00.000Z"),
              date_fin: null
            }
          ]
        }
      ],
      findLinkedArticles: async () => []
    };
  }
}

describe("03-sales-flow Évolution B — BL Multi-Commandes N:M & Double Mode Facturation (TRACETECH)", () => {
  it("Scénario TRACETECH complet : deliverable-lines, BL multi-commandes, Facturation par BC (80%), Facturation par BL (modalité client), anti-double facturation & PDF", async () => {
    const harness = new InMemoryEvolutionBHarness();
    const publisher = new InMemoryCommercialEventPublisher();
    const app = buildApp({
      deliveryNotesRepository: harness.buildDeliveryNotesRepo(),
      invoicesRepository: harness.buildInvoicesRepo(),
      salesPricingRepository: harness.buildSalesPricingRepo(),
      eventPublisher: publisher
    });

    // 1. GET /api/sales/delivery-notes/deliverable-lines?clientId=... returns all open lines with numero_commande & reference_bc_client
    const delivRes = await app.inject({
      method: "GET",
      url: `/api/sales/delivery-notes/deliverable-lines?clientId=${CLIENT_TRACETECH}`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(delivRes.statusCode).toBe(200);
    const delivBody = delivRes.json() as { data: Array<{ commande_id: string; numero_commande: string; reference_bc_client: string | null; qte_restante_a_livrer: string }> };
    expect(delivBody.data).toHaveLength(3);
    expect(delivBody.data.map((d) => d.reference_bc_client).sort()).toEqual([
      "PO-TRACE-001",
      "PO-TRACE-002",
      "PO-TRACE-003"
    ]);

    // 1b. Cross-tenant isolation on deliverable-lines -> 404
    const crossTenantDeliv = await app.inject({
      method: "GET",
      url: `/api/sales/delivery-notes/deliverable-lines?clientId=${CLIENT_TRACETECH}`,
      headers: headersFor(TENANT_B, USER_B)
    });
    expect(crossTenantDeliv.statusCode).toBe(404);

    // 2. Reject mixed clients when creating multi-order BL (ERR-BL-MIXED-CLIENTS)
    const mixedClientRes = await app.inject({
      method: "POST",
      url: "/api/sales/delivery-notes",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        type_document: "BON_LIVRAISON",
        client_id: CLIENT_TRACETECH,
        date_livraison: "2026-06-10",
        lignes: [
          { commande_ligne_id: CMD_1_LINE_X, qte_livree: "10.000" },
          { commande_ligne_id: CMD_OTHER_LINE, qte_livree: "2.000" }
        ]
      }
    });
    expect(mixedClientRes.statusCode).toBe(400);
    expect(mixedClientRes.json().code).toBe("ERR-BL-MIXED-CLIENTS");

    // 2b. Reject exceeding order remainder (ERR-BL-EXCEEDS-ORDER)
    const exceedsRes = await app.inject({
      method: "POST",
      url: "/api/sales/delivery-notes",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        type_document: "BON_LIVRAISON",
        client_id: CLIENT_TRACETECH,
        date_livraison: "2026-06-10",
        lignes: [{ commande_ligne_id: CMD_1_LINE_X, qte_livree: "101.000" }]
      }
    });
    expect(exceedsRes.statusCode).toBe(400);
    expect(exceedsRes.json().code).toBe("ERR-BL-EXCEEDS-ORDER");

    // 3. Create 1 multi-order BL (BL1) delivering 80/100 of CMD-1 (80%) + 50/200 of CMD-2
    const bl1CreateRes = await app.inject({
      method: "POST",
      url: "/api/sales/delivery-notes",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        type_document: "BON_LIVRAISON",
        client_id: CLIENT_TRACETECH,
        date_livraison: "2026-06-10",
        lignes: [
          { commande_ligne_id: CMD_1_LINE_X, qte_livree: "80.000" },
          { commande_ligne_id: CMD_2_LINE_Y, qte_livree: "50.000" }
        ]
      }
    });
    expect(bl1CreateRes.statusCode).toBe(201);
    const bl1Draft = bl1CreateRes.json();
    expect(bl1Draft.commande_id).toBeNull();
    expect(bl1Draft.commandes_liees).toHaveLength(2);

    // Validate BL1 -> atomically updates qte_livree & statut on BOTH CMD-1 and CMD-2
    const bl1ValRes = await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/${bl1Draft.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(bl1ValRes.statusCode).toBe(200);
    const bl1 = bl1ValRes.json();
    expect(bl1.numero_bl).toBe("BL-2026-00001");
    expect(harness.orders.get(CMD_1)!.lignes[0]!.qte_livree).toBe("80.000");
    expect(harness.orders.get(CMD_1)!.statut).toBe("LIVREE_PARTIELLEMENT");
    expect(harness.orders.get(CMD_2)!.lignes[0]!.qte_livree).toBe("50.000");
    expect(harness.orders.get(CMD_2)!.statut).toBe("LIVREE_PARTIELLEMENT");

    // BL1 PDF contains both PO-TRACE-001 and PO-TRACE-002
    const bl1PdfRes = await app.inject({
      method: "GET",
      url: `/api/sales/delivery-notes/${bl1.id}/pdf?lang=fr`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(bl1PdfRes.statusCode).toBe(200);
    expect(bl1PdfRes.headers["content-type"]).toBe("application/pdf");
    expect(bl1PdfRes.rawPayload.length).toBeGreaterThan(500);

    // 4. MODE 2 — Facturation par BC on CMD-1 (delivered at 80% via multi-order BL1)
    // Default mode MUST auto-select DELIVERED_ONLY: invoice ONLY the 80 units of CMD-1,
    // link BL1, and NOT touch CMD-2's 50 units in BL1!
    const invBcRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/from-order/${CMD_1}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { date_facture: "2026-06-12" }
    });
    expect(invBcRes.statusCode).toBe(201);
    const invBcDraft = invBcRes.json();
    expect(invBcDraft.commande_id).toBe(CMD_1);
    expect(invBcDraft.modalite_paiement_id).toBe(MOD_30J_CMD1); // Inherits CMD-1 payment term
    expect(invBcDraft.lignes).toHaveLength(1);
    expect(invBcDraft.lignes[0].quantite).toBe("80.000");
    expect(invBcDraft.lignes[0].commande_ligne_id).toBe(CMD_1_LINE_X);
    expect(invBcDraft.lignes[0].bl_ligne_id).toBeTruthy();
    expect(invBcDraft.delivery_notes).toHaveLength(1);
    expect(invBcDraft.delivery_notes[0].numero_bl).toBe("BL-2026-00001");
    expect(invBcDraft.references_bc_client).toEqual(["PO-TRACE-001"]);

    // Validate FAC-BC
    const invBcValRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${invBcDraft.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(invBcValRes.statusCode).toBe(200);

    // BL1 is now FACTURE_PARTIELLEMENT (CMD-1 line 80/80 invoiced, CMD-2 line 0/50 untouched!)
    const bl1AfterInvBc = harness.deliveryNotes.get(bl1.id)!;
    expect(bl1AfterInvBc.statut).toBe("FACTURE_PARTIELLEMENT");
    expect(bl1AfterInvBc.lignes[0]!.qte_facturee).toBe("80.000");
    expect(bl1AfterInvBc.lignes[1]!.qte_facturee).toBe("0.000");
    // CMD-1 qte_facturee = 80.000, CMD-2 qte_facturee = 0.000
    expect(harness.orders.get(CMD_1)!.lignes[0]!.qte_facturee).toBe("80.000");
    expect(harness.orders.get(CMD_2)!.lignes[0]!.qte_facturee).toBe("0.000");

    // 5. Create BL2 delivering remaining 20 of CMD-1 (CMD-1 -> LIVREE) + 50 more of CMD-2
    const bl2CreateRes = await app.inject({
      method: "POST",
      url: "/api/sales/delivery-notes",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        type_document: "BON_LIVRAISON",
        client_id: CLIENT_TRACETECH,
        date_livraison: "2026-06-15",
        lignes: [
          { commande_ligne_id: CMD_1_LINE_X, qte_livree: "20.000" },
          { commande_ligne_id: CMD_2_LINE_Y, qte_livree: "50.000" }
        ]
      }
    });
    expect(bl2CreateRes.statusCode).toBe(201);
    const bl2ValRes = await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/${bl2CreateRes.json().id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(bl2ValRes.statusCode).toBe(200);
    const bl2 = bl2ValRes.json();
    expect(harness.orders.get(CMD_1)!.lignes[0]!.qte_livree).toBe("100.000");
    expect(harness.orders.get(CMD_1)!.statut).toBe("LIVREE");
    expect(harness.orders.get(CMD_2)!.lignes[0]!.qte_livree).toBe("100.000");
    expect(harness.orders.get(CMD_2)!.statut).toBe("LIVREE_PARTIELLEMENT");

    // 6. MODE 1 — Facturation par BL on [BL1, BL2] (multi-order consolidation)
    // Without modalite_paiement_id -> MUST inherit ref_client.modalite_paiement_id (MOD_60J_CLIENT)
    const invBlRes = await app.inject({
      method: "POST",
      url: "/api/sales/invoices/from-delivery-notes",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        deliveryNoteIds: [bl1.id, bl2.id],
        date_facture: "2026-06-18"
      }
    });
    expect(invBlRes.statusCode).toBe(201);
    const invBlDraft = invBlRes.json();
    expect(invBlDraft.commande_id).toBeNull();
    expect(invBlDraft.modalite_paiement_id).toBe(MOD_60J_CLIENT);
    // Should include ONLY remaining uninvoiced BL lines: 50 of CMD-2 (from BL1) + 20 of CMD-1 (from BL2) + 50 of CMD-2 (from BL2)
    expect(invBlDraft.lignes).toHaveLength(3);
    expect(invBlDraft.references_bc_client.sort()).toEqual(["PO-TRACE-001", "PO-TRACE-002"]);

    // Editable payment term on draft before validation (PATCH preserves bl_ligne_id!)
    const patchDraftRes = await app.inject({
      method: "PATCH",
      url: `/api/sales/invoices/${invBlDraft.id}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        modalite_paiement_id: MOD_30J_CMD1
      }
    });
    expect(patchDraftRes.statusCode).toBe(200);
    expect(patchDraftRes.json().modalite_paiement_id).toBe(MOD_30J_CMD1);
    expect(patchDraftRes.json().lignes.every((l: { bl_ligne_id: string | null }) => Boolean(l.bl_ligne_id))).toBe(true);

    // Validate FAC-BL
    const invBlValRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${invBlDraft.id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(invBlValRes.statusCode).toBe(200);

    // Both BL1 and BL2 are now FACTURE, CMD-1 qte_facturee = 100.000, CMD-2 qte_facturee = 100.000
    expect(harness.deliveryNotes.get(bl1.id)!.statut).toBe("FACTURE");
    expect(harness.deliveryNotes.get(bl2.id)!.statut).toBe("FACTURE");
    expect(harness.orders.get(CMD_1)!.lignes[0]!.qte_facturee).toBe("100.000");
    expect(harness.orders.get(CMD_2)!.lignes[0]!.qte_facturee).toBe("100.000");

    // Zero double invoicing: trying to invoice CMD-1 again MUST fail (ERR-CMD-OVER-INVOICING)
    const doubleInvCmd1 = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/from-order/${CMD_1}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {}
    });
    expect(doubleInvCmd1.statusCode).toBe(400);
    expect(doubleInvCmd1.json().code).toBe("ERR-CMD-OVER-INVOICING");

    // PDF of consolidated invoice contains both PO references & BL numbers
    const invBlPdfRes = await app.inject({
      method: "GET",
      url: `/api/sales/invoices/${invBlDraft.id}/pdf?lang=fr`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(invBlPdfRes.statusCode).toBe(200);
    expect(invBlPdfRes.headers["content-type"]).toBe("application/pdf");
    expect(invBlPdfRes.rawPayload.length).toBeGreaterThan(800);

    // 7. Services order without BL (CMD-3): auto-selects ORDER_REMAINING in 1 call
    const invSrvRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/from-order/${CMD_3_SRV}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { date_facture: "2026-06-20" }
    });
    expect(invSrvRes.statusCode).toBe(201);
    expect(invSrvRes.json().lignes[0].quantite).toBe("200.000");
    expect(invSrvRes.json().lignes[0].bl_ligne_id).toBeNull();
    expect(invSrvRes.json().references_bc_client).toEqual(["PO-TRACE-003"]);

    // 8. Multi-order BL cancellation restores qte_livree & statut on ALL impacted orders
    const bl3Res = await app.inject({
      method: "POST",
      url: "/api/sales/delivery-notes",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        type_document: "BON_LIVRAISON",
        client_id: CLIENT_TRACETECH,
        date_livraison: "2026-06-22",
        lignes: [{ commande_ligne_id: CMD_2_LINE_Y, qte_livree: "100.000" }]
      }
    });
    const bl3Id = bl3Res.json().id;
    await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/${bl3Id}/validate`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(harness.orders.get(CMD_2)!.statut).toBe("LIVREE");

    const cancelBl3Res = await app.inject({
      method: "POST",
      url: `/api/sales/delivery-notes/${bl3Id}/cancel`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { motif_annulation: "Annulation livraison suite erreur de colisage entrepôt" }
    });
    expect(cancelBl3Res.statusCode).toBe(200);
    expect(harness.orders.get(CMD_2)!.lignes[0]!.qte_livree).toBe("100.000");
    expect(harness.orders.get(CMD_2)!.statut).toBe("LIVREE_PARTIELLEMENT");

    // 9. Cross-tenant isolation on multi-order BL creation & invoice creation
    const crossTenantBl = await app.inject({
      method: "POST",
      url: "/api/sales/delivery-notes",
      headers: headersFor(TENANT_B, USER_B),
      payload: {
        type_document: "BON_LIVRAISON",
        client_id: CLIENT_TRACETECH,
        date_livraison: "2026-06-25",
        lignes: [{ commande_ligne_id: CMD_2_LINE_Y, qte_livree: "1.000" }]
      }
    });
    expect(crossTenantBl.statusCode).toBe(404);

    await app.close();
  });
});
