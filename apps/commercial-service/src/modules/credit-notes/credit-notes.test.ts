import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildApp } from "../../app.js";
import { AppError } from "../../lib/errors.js";
import { InMemoryCommercialEventPublisher } from "../../lib/kafka.js";
import type {
  InvoiceCustomerSummaryRecord,
  InvoiceRecord,
  InvoicesRepository,
  InvoiceTenantSnapshot
} from "../invoices/invoices.repository.js";
import type { QuoteVatRateRecord } from "../quotes/quotes.repository.js";
import {
  formatCreditNoteNumber,
  millimesBigIntToTndString,
  tndStringToMillimesBigInt,
  type CreateCreditNoteData,
  type CreditNoteArticleRecord,
  type CreditNoteFiscalParamsRecord,
  type CreditNoteKpisRecord,
  type CreditNoteListFilter,
  type CreditNoteReasonRecord,
  type CreditNoteRecord,
  type CreditNotesRepository,
  type InvoiceForCreditNoteRecord,
  type UpdateCreditNoteData,
  type ValidateCreditNoteAtomicParams,
  type ValidateCreditNoteAtomicResult
} from "./credit-notes.repository.js";
import { computeInvoiceStateAfterCreditNote } from "./credit-notes.service.js";
import type { PaymentScheduleStatus } from "../../generated/prisma/index.js";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const USER_1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CLIENT_1 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const MOTIF_1 = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const VAT_19 = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const ART_1 = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const INV_1 = "10000000-0000-4000-8000-000000000001";
const INV_2 = "10000000-0000-4000-8000-000000000002";
const INV_DRAFT = "10000000-0000-4000-8000-000000000003";
const INV_LINE_1 = "20000000-0000-4000-8000-000000000001";

function headersFor(tenantId = TENANT_A, userId = USER_1) {
  return {
    "x-tenant-id": tenantId,
    "x-user-id": userId,
    "x-correlation-id": crypto.randomUUID()
  };
}

class InMemoryCreditNotesRepository implements CreditNotesRepository {
  public customers = new Map<string, InvoiceCustomerSummaryRecord>();
  public reasons = new Map<string, CreditNoteReasonRecord>();
  public vatRates = new Map<string, QuoteVatRateRecord>();
  public articles = new Map<string, CreditNoteArticleRecord>();
  public invoices = new Map<string, InvoiceForCreditNoteRecord>();
  public schedules = new Map<
    string,
    Array<{ id: string; montant_tnd: string; montant_regle_tnd: string; statut: PaymentScheduleStatus }>
  >();
  public creditNotes = new Map<string, CreditNoteRecord>();
  public sequences = new Map<string, number>();

  constructor() {
    this.customers.set(`${TENANT_A}:${CLIENT_1}`, {
      id: CLIENT_1,
      code_client: "CL-001",
      raison_sociale: "Société Alpha SARL",
      type_client: "MORALE",
      matricule_fiscal: "1234567/A/M/000",
      registre_rne: "B0123456",
      adresse: "Tunis",
      email_facturation: "alpha@example.tn",
      telephone: "71000000",
      categorie_client_id: crypto.randomUUID(),
      secteur_zone_id: crypto.randomUUID(),
      modalite_paiement_id: null,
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

    this.reasons.set(`${TENANT_A}:${MOTIF_1}`, {
      id: MOTIF_1,
      code: "RET-MARCH",
      categorie_usage: "MOTIF_RECLAMATION",
      libelle_fr: "Retour marchandise non conforme",
      libelle_ar: "إرجاع بضاعة غير مطابقة",
      statut: "ACTIF"
    });

    this.vatRates.set(`${TENANT_A}:${VAT_19}`, {
      id: VAT_19,
      code: "TVA-19",
      taux: "19.00"
    });

    this.articles.set(`${TENANT_A}:${ART_1}`, {
      id: ART_1,
      code: "ART-01",
      designation_fr: "Serveur Rack",
      designation_ar: "خادم",
      unite_code: "U",
      soumis_fodec: true
    });

    // Invoice 1: 2 x 100.000 HT, 10% discount => Net HT 180.000, FODEC 1.800, Base TVA 181.800, TVA 19% 34.542, Timbre 1.000 => Total TTC 217.342
    this.invoices.set(`${TENANT_A}:${INV_1}`, {
      id: INV_1,
      tenant_id: TENANT_A,
      reference_facture: "FAC-2026-00001",
      client_id: CLIENT_1,
      date_facture: new Date("2026-06-01T00:00:00.000Z"),
      statut_facture: "VALIDEE",
      statut_reglement: "NON_REGLEE",
      timbre_fiscal_applique: true,
      timbre_fiscal: "1.000",
      montant_ttc: "217.342",
      net_a_payer_ttc: "217.342",
      montant_avoirs_tnd: "0.000",
      montant_regle_tnd: "0.000",
      reliquat_tnd: "217.342",
      lignes: [
        {
          id: INV_LINE_1,
          facture_id: INV_1,
          devis_ligne_id: null,
          bl_ligne_id: null,
          commande_ligne_id: null,
          ordre: 1,
          article_id: ART_1,
          code_article_snapshot: "ART-01",
          designation_snapshot_fr: "Serveur Rack",
          designation_snapshot_ar: "خادم",
          designation_complementaire: null,
          unite_code_snapshot: "U",
          quantite: "2.000",
          prix_unitaire_ht: "100.000",
          discount_type: "PERCENT",
          taux_remise_pct: "10.00",
          remise_fixe_tnd: "0.000",
          soumis_fodec: true,
          tva_id: VAT_19,
          tva_code_snapshot: "TVA-19",
          taux_tva_theorique: "19.00",
          taux_tva_effectif: "19.00",
          montant_ttc: "216.342"
        }
      ]
    });

    // Invoice 2: Validated invoice of 300.000 TTC
    this.invoices.set(`${TENANT_A}:${INV_2}`, {
      id: INV_2,
      tenant_id: TENANT_A,
      reference_facture: "FAC-2026-00002",
      client_id: CLIENT_1,
      date_facture: new Date("2026-06-05T00:00:00.000Z"),
      statut_facture: "VALIDEE",
      statut_reglement: "NON_REGLEE",
      timbre_fiscal_applique: true,
      timbre_fiscal: "1.000",
      montant_ttc: "300.000",
      net_a_payer_ttc: "300.000",
      montant_avoirs_tnd: "0.000",
      montant_regle_tnd: "0.000",
      reliquat_tnd: "300.000",
      lignes: []
    });

    this.schedules.set(`${TENANT_A}:${INV_1}`, [
      { id: crypto.randomUUID(), montant_tnd: "108.671", montant_regle_tnd: "0.000", statut: "EN_ATTENTE" },
      { id: crypto.randomUUID(), montant_tnd: "108.671", montant_regle_tnd: "0.000", statut: "EN_ATTENTE" }
    ]);
    this.schedules.set(`${TENANT_A}:${INV_2}`, [
      { id: crypto.randomUUID(), montant_tnd: "300.000", montant_regle_tnd: "0.000", statut: "EN_ATTENTE" }
    ]);

    // Draft Invoice (not validated)
    this.invoices.set(`${TENANT_A}:${INV_DRAFT}`, {
      id: INV_DRAFT,
      tenant_id: TENANT_A,
      reference_facture: "BROUIL-FAC-001",
      client_id: CLIENT_1,
      date_facture: new Date("2026-06-10T00:00:00.000Z"),
      statut_facture: "EN_COURS",
      statut_reglement: "NON_REGLEE",
      timbre_fiscal_applique: true,
      timbre_fiscal: "1.000",
      montant_ttc: "120.000",
      net_a_payer_ttc: "120.000",
      montant_avoirs_tnd: "0.000",
      montant_regle_tnd: "0.000",
      reliquat_tnd: "120.000",
      lignes: []
    });
  }

  async list(filter: CreditNoteListFilter): Promise<{ items: CreditNoteRecord[]; total: number }> {
    const all = Array.from(this.creditNotes.values()).filter((c) => {
      if (c.tenant_id !== filter.tenantId) return false;
      if (filter.statut && c.statut !== filter.statut) return false;
      if (filter.typeAvoir && c.type_avoir !== filter.typeAvoir) return false;
      if (filter.clientId && c.client_id !== filter.clientId) return false;
      return true;
    });
    const start = (filter.page - 1) * filter.limit;
    return { items: all.slice(start, start + filter.limit), total: all.length };
  }

  async getKpis(tenantId: string): Promise<CreditNoteKpisRecord> {
    const all = Array.from(this.creditNotes.values()).filter((c) => c.tenant_id === tenantId);
    let monthSum = 0n;
    for (const c of all) {
      if (c.statut === "VALIDEE") monthSum += tndStringToMillimesBigInt(c.montant_ttc);
    }
    return {
      en_cours_count: all.filter((c) => c.statut === "EN_COURS").length,
      en_validation_count: all.filter((c) => c.statut === "EN_VALIDATION").length,
      total_valides_mois_tnd: millimesBigIntToTndString(monthSum),
      full_count: all.filter((c) => c.type_avoir === "FULL" && c.statut !== "ANNULEE").length,
      partial_count: all.filter((c) => c.type_avoir === "PARTIAL" && c.statut !== "ANNULEE").length
    };
  }

  async findById(tenantId: string, id: string): Promise<CreditNoteRecord | null> {
    const found = this.creditNotes.get(id);
    if (!found || found.tenant_id !== tenantId) return null;
    return found;
  }

  async findCustomerById(
    tenantId: string,
    customerId: string
  ): Promise<InvoiceCustomerSummaryRecord | null> {
    return this.customers.get(`${tenantId}:${customerId}`) ?? null;
  }

  async findReasonById(tenantId: string, reasonId: string): Promise<CreditNoteReasonRecord | null> {
    return this.reasons.get(`${tenantId}:${reasonId}`) ?? null;
  }

  async findFiscalParams(_tenantId: string): Promise<CreditNoteFiscalParamsRecord> {
    return {
      fodecRateBps: 100,
      stampDutyMillimes: 1000,
      creditNoteNumberFormat: "AVO-{AAAA}-{NNNNN}"
    };
  }

  async findTenantSnapshot(_tenantId: string): Promise<InvoiceTenantSnapshot> {
    return {
      company_name: "TraceTech ERP TN",
      tax_id: "9999999/Z/M/000",
      rne_number: "B999999",
      bank_rib: "TN59 1000 6035 1835 9847 8831",
      address: "Les Berges du Lac, Tunis",
      phone: "71111111",
      email: "facturation@tracetech.tn"
    };
  }

  async findVatRatesByIds(tenantId: string, ids: string[]): Promise<Map<string, QuoteVatRateRecord>> {
    const map = new Map<string, QuoteVatRateRecord>();
    for (const id of ids) {
      const v = this.vatRates.get(`${tenantId}:${id}`);
      if (v) map.set(id, v);
    }
    return map;
  }

  async findArticlesByIds(
    tenantId: string,
    ids: string[]
  ): Promise<Map<string, CreditNoteArticleRecord>> {
    const map = new Map<string, CreditNoteArticleRecord>();
    for (const id of ids) {
      const a = this.articles.get(`${tenantId}:${id}`);
      if (a) map.set(id, a);
    }
    return map;
  }

  async findInvoicesByIds(
    tenantId: string,
    ids: string[]
  ): Promise<Map<string, InvoiceForCreditNoteRecord>> {
    const map = new Map<string, InvoiceForCreditNoteRecord>();
    for (const id of ids) {
      const inv = this.invoices.get(`${tenantId}:${id}`);
      if (inv) map.set(id, inv);
    }
    return map;
  }

  async sumAllocatedByInvoiceIds(
    tenantId: string,
    invoiceIds: string[],
    excludeCreditNoteId?: string
  ): Promise<Map<string, { sumMillimes: bigint; count: number }>> {
    const set = new Set(invoiceIds);
    const map = new Map<string, { sumMillimes: bigint; count: number }>();
    for (const cn of this.creditNotes.values()) {
      if (cn.tenant_id !== tenantId || cn.statut === "ANNULEE") continue;
      if (excludeCreditNoteId && cn.id === excludeCreditNoteId) continue;
      for (const f of cn.factures) {
        if (!set.has(f.facture_id)) continue;
        const cur = map.get(f.facture_id) ?? { sumMillimes: 0n, count: 0 };
        cur.sumMillimes += tndStringToMillimesBigInt(f.montant_impute_tnd);
        cur.count += 1;
        map.set(f.facture_id, cur);
      }
    }
    return map;
  }

  async create(data: CreateCreditNoteData): Promise<CreditNoteRecord> {
    const id = crypto.randomUUID();
    const customer = this.customers.get(`${data.tenant_id}:${data.client_id}`)!;
    const reason = this.reasons.get(`${data.tenant_id}:${data.motif_id}`)!;
    const now = new Date();
    const record: CreditNoteRecord = {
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
      factures: data.allocations.map((a) => {
        const inv = this.invoices.get(`${data.tenant_id}:${a.facture_id}`);
        return {
          id: crypto.randomUUID(),
          tenant_id: data.tenant_id,
          avoir_id: id,
          facture_id: a.facture_id,
          montant_impute_tnd: a.montant_impute_tnd,
          facture: inv
            ? {
                id: inv.id,
                reference_facture: inv.reference_facture,
                date_facture: inv.date_facture,
                montant_ttc: inv.montant_ttc,
                net_a_payer_ttc: inv.net_a_payer_ttc,
                reliquat_tnd: inv.reliquat_tnd,
                statut_facture: inv.statut_facture,
                statut_reglement: inv.statut_reglement
              }
            : undefined
        };
      })
    };
    this.creditNotes.set(id, record);
    return record;
  }

  async update(data: UpdateCreditNoteData): Promise<CreditNoteRecord | "CONFLICT" | null> {
    const existing = this.creditNotes.get(data.id);
    if (!existing || existing.tenant_id !== data.tenantId) return null;
    if (
      data.expectedVersionLock !== undefined &&
      existing.version_lock !== data.expectedVersionLock
    ) {
      return "CONFLICT";
    }
    const updated: CreditNoteRecord = {
      ...existing,
      exercice_comptable: data.exercice_comptable,
      type_avoir: data.type_avoir,
      nature_avoir: data.nature_avoir,
      date_avoir: data.date_avoir,
      motif_id: data.motif_id,
      commentaire_motif: data.commentaire_motif,
      rembourser_timbre: data.rembourser_timbre,
      reouvrir_source_pour_refacturation: data.reouvrir_source_pour_refacturation,
      montant_brut_ht: data.montant_brut_ht,
      total_remise: data.total_remise,
      montant_ht: data.montant_ht,
      montant_fodec: data.montant_fodec,
      total_base_tva: data.total_base_tva,
      montant_tva: data.montant_tva,
      total_tva_suspendue: data.total_tva_suspendue,
      timbre_fiscal: data.timbre_fiscal,
      montant_ttc: data.montant_ttc,
      montant_lettres_fr: data.montant_lettres_fr,
      montant_lettres_ar: data.montant_lettres_ar,
      ventilation_tva_json: data.ventilation_tva_json,
      notes: data.notes,
      updated_by: data.updated_by,
      updated_at: new Date(),
      version_lock: existing.version_lock + 1,
      lignes: data.lignes.map((l) => ({
        ...l,
        id: crypto.randomUUID(),
        tenant_id: data.tenantId,
        avoir_id: existing.id
      })),
      factures: data.allocations.map((a) => {
        const inv = this.invoices.get(`${data.tenantId}:${a.facture_id}`);
        return {
          id: crypto.randomUUID(),
          tenant_id: data.tenantId,
          avoir_id: existing.id,
          facture_id: a.facture_id,
          montant_impute_tnd: a.montant_impute_tnd,
          facture: inv
            ? {
                id: inv.id,
                reference_facture: inv.reference_facture,
                date_facture: inv.date_facture,
                montant_ttc: inv.montant_ttc,
                net_a_payer_ttc: inv.net_a_payer_ttc,
                reliquat_tnd: inv.reliquat_tnd,
                statut_facture: inv.statut_facture,
                statut_reglement: inv.statut_reglement
              }
            : undefined
        };
      })
    };
    this.creditNotes.set(existing.id, updated);
    return updated;
  }

  async submit(tenantId: string, id: string, userId: string): Promise<CreditNoteRecord> {
    const existing = this.creditNotes.get(id)!;
    if (existing.tenant_id !== tenantId) throw new AppError(404, "NOT_FOUND", "Not found");
    existing.statut = "EN_VALIDATION";
    existing.updated_by = userId;
    existing.version_lock += 1;
    return existing;
  }

  async validateAtomic(
    params: ValidateCreditNoteAtomicParams
  ): Promise<ValidateCreditNoteAtomicResult> {
    const existing = this.creditNotes.get(params.creditNoteId)!;
    const seqKey = `${params.tenantId}:CREDIT_NOTE:${params.exerciceComptable}`;
    const nextSeq = (this.sequences.get(seqKey) ?? 0) + 1;
    this.sequences.set(seqKey, nextSeq);

    // Update invoices montant_avoirs_tnd, reliquat_tnd, statut_facture & statut_reglement (strict separation from payments)
    for (const link of existing.factures) {
      const inv = this.invoices.get(`${params.tenantId}:${link.facture_id}`)!;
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

      if (nextState.cancelUnpaidSchedules) {
        const invSchedules = this.schedules.get(`${params.tenantId}:${link.facture_id}`) ?? [];
        for (const tranche of invSchedules) {
          if (tranche.statut !== "REGLEE") {
            tranche.statut = "ANNULEE";
          }
        }
      }

      if (link.facture) {
        link.facture.reliquat_tnd = inv.reliquat_tnd;
        link.facture.statut_facture = inv.statut_facture;
        link.facture.statut_reglement = inv.statut_reglement;
      }
    }

    // Decrement customer encours
    const customer = this.customers.get(`${params.tenantId}:${existing.client_id}`)!;
    const encBefore = tndStringToMillimesBigInt(customer.encours_consomme_tnd);
    const creditMilli = tndStringToMillimesBigInt(params.montant_ttc);
    const encAfter = encBefore > creditMilli ? encBefore - creditMilli : 0n;
    customer.encours_consomme_tnd = millimesBigIntToTndString(encAfter);
    existing.client.encours_consomme_tnd = customer.encours_consomme_tnd;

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
    existing.montant_lettres_fr = params.montant_lettres_fr;
    existing.montant_lettres_ar = params.montant_lettres_ar;
    existing.tenant_snapshot_json = params.tenant_snapshot_json;
    existing.version_lock += 1;

    return {
      creditNote: existing,
      sourcesReouvertes: false,
      reopenedDeliveryNoteIds: [],
      reopenedOrderIds: [],
      reopenedQuoteIds: []
    };
  }

  async reopenSourcesAtomic(): Promise<never> {
    throw new AppError(400, "ERR-AVO-REOPEN-NO-SOURCE", "No sources to reopen");
  }
}

describe("Sales Flow Lot 4 — Credit Notes (Avoirs Clients)", () => {
  it("FULL credit note from validated invoice refunds stamp duty, zeros invoice reliquat, decrements customer encours, and assigns gapless AVO-AAAA-NNNNN", async () => {
    const repo = new InMemoryCreditNotesRepository();
    const events = new InMemoryCommercialEventPublisher();
    const app = buildApp({ creditNotesRepository: repo, eventPublisher: events });

    // Create FULL credit note from INV_1 (217.342 TND including 1.000 TND stamp duty)
    const createRes = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/from-invoice/${INV_1}`,
      headers: headersFor(),
      payload: {
        type_avoir: "FULL",
        nature_avoir: "QUANTITATIF",
        date_avoir: "2026-06-15",
        motif_id: MOTIF_1,
        commentaire_motif: "Annulation totale suite à erreur de livraison"
      }
    });

    expect(createRes.statusCode).toBe(201);
    const created = createRes.json();
    expect(created.type_avoir).toBe("FULL");
    expect(created.rembourser_timbre).toBe(true);
    expect(created.timbre_fiscal).toBe("1.000");
    expect(created.montant_ttc).toBe("217.342"); // Exact symmetry with INV_1!
    expect(created.accounting_sign).toBe(-1);
    expect(created.statut).toBe("EN_COURS");
    expect(created.has_legal_number).toBe(false);

    // Submit then Validate
    const submitRes = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/${created.id}/submit`,
      headers: headersFor()
    });
    expect(submitRes.statusCode).toBe(200);
    expect(submitRes.json().statut).toBe("EN_VALIDATION");

    const validateRes = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/${created.id}/validate`,
      headers: headersFor()
    });
    expect(validateRes.statusCode).toBe(200);
    const validated = validateRes.json();
    expect(validated.statut).toBe("VALIDEE");
    expect(validated.reference_avoir).toBe("AVO-2026-00001");
    expect(validated.has_legal_number).toBe(true);
    expect(validated.montant_lettres_fr).toContain("dinars");

    // Invoice 1 is cancelled by credit note (ANNULEE_PAR_AVOIR, NEVER REGLEE_TOTALEMENT)
    const inv1 = repo.invoices.get(`${TENANT_A}:${INV_1}`)!;
    expect(inv1.statut_facture).toBe("ANNULEE_PAR_AVOIR");
    expect(inv1.statut_reglement).toBe("ANNULEE_PAR_AVOIR");
    expect(inv1.statut_reglement).not.toBe("REGLEE_TOTALEMENT");
    expect(inv1.montant_avoirs_tnd).toBe("217.342");
    expect(inv1.montant_regle_tnd).toBe("0.000");
    expect(inv1.reliquat_tnd).toBe("0.000");

    // Unpaid payment schedule tranches are cancelled (ANNULEE) and never marked REGLEE
    const inv1Schedules = repo.schedules.get(`${TENANT_A}:${INV_1}`)!;
    expect(inv1Schedules).toHaveLength(2);
    for (const tr of inv1Schedules) {
      expect(tr.statut).toBe("ANNULEE");
      expect(tr.montant_regle_tnd).toBe("0.000");
    }

    // Customer encours decreased from 1000.000 by 217.342 => 782.658
    const client = repo.customers.get(`${TENANT_A}:${CLIENT_1}`)!;
    expect(client.encours_consomme_tnd).toBe("782.658");

    // Kafka events published
    expect(events.events.map((e) => e.event_type)).toEqual([
      "commercial.credit_note.created",
      "commercial.credit_note.validated"
    ]);

    // Immutability after validation
    const patchAfterValidate = await app.inject({
      method: "PATCH",
      url: `/api/sales/credit-notes/${created.id}`,
      headers: headersFor(),
      payload: { notes: "Tentative modification" }
    });
    expect(patchAfterValidate.statusCode).toBe(409);
    expect(patchAfterValidate.json().code).toBe("ERR-AVO-IMMUTABLE");

    // PDF generation non-empty
    const pdfRes = await app.inject({
      method: "GET",
      url: `/api/sales/credit-notes/${created.id}/pdf`,
      headers: headersFor()
    });
    expect(pdfRes.statusCode).toBe(200);
    expect(pdfRes.headers["content-type"]).toContain("application/pdf");
    expect(pdfRes.rawPayload.length).toBeGreaterThan(500);
    expect(pdfRes.rawPayload.subarray(0, 5).toString("utf8")).toBe("%PDF-");
  });

  it("PARTIAL multi-invoice credit note does not refund stamp duty by default, updates balances, and rejects exceeding ceiling", async () => {
    const repo = new InMemoryCreditNotesRepository();
    const events = new InMemoryCommercialEventPublisher();
    const app = buildApp({ creditNotesRepository: repo, eventPublisher: events });

    // Create PARTIAL financial credit note of 100.000 HT + 19% TVA = 119.000 TTC
    // Allocated: 70.000 on INV_1 (217.342) and 49.000 on INV_2 (300.000)
    const createRes = await app.inject({
      method: "POST",
      url: "/api/sales/credit-notes",
      headers: headersFor(),
      payload: {
        client_id: CLIENT_1,
        date_avoir: "2026-06-16",
        type_avoir: "PARTIAL",
        nature_avoir: "FINANCIER",
        motif_id: MOTIF_1,
        allocations: [
          { facture_id: INV_1, montant_impute_tnd: "70.000" },
          { facture_id: INV_2, montant_impute_tnd: "49.000" }
        ],
        lignes: [
          {
            designation_snapshot_fr: "Remise commerciale exceptionnelle",
            quantite: "1.000",
            prix_unitaire_ht: "100.000",
            soumis_fodec: false,
            tva_id: VAT_19
          }
        ]
      }
    });

    expect(createRes.statusCode).toBe(201);
    const created = createRes.json();
    expect(created.rembourser_timbre).toBe(false);
    expect(created.timbre_fiscal).toBe("0.000");
    expect(created.montant_ttc).toBe("119.000");

    const valRes = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/${created.id}/validate`,
      headers: headersFor()
    });
    expect(valRes.statusCode).toBe(200);
    expect(valRes.json().reference_avoir).toBe("AVO-2026-00001");

    const inv1 = repo.invoices.get(`${TENANT_A}:${INV_1}`)!;
    const inv2 = repo.invoices.get(`${TENANT_A}:${INV_2}`)!;
    expect(inv1.statut_facture).toBe("VALIDEE");
    expect(inv1.statut_reglement).toBe("NON_REGLEE");
    expect(inv1.montant_avoirs_tnd).toBe("70.000");
    expect(inv1.montant_regle_tnd).toBe("0.000");
    expect(inv1.reliquat_tnd).toBe("147.342");
    expect(inv2.statut_facture).toBe("VALIDEE");
    expect(inv2.statut_reglement).toBe("NON_REGLEE");
    expect(inv2.montant_avoirs_tnd).toBe("49.000");
    expect(inv2.montant_regle_tnd).toBe("0.000");
    expect(inv2.reliquat_tnd).toBe("251.000");

    // Payment schedule tranches remain untouched (EN_ATTENTE, montant_regle_tnd = 0.000)
    for (const tr of repo.schedules.get(`${TENANT_A}:${INV_1}`)!) {
      expect(tr.statut).toBe("EN_ATTENTE");
      expect(tr.montant_regle_tnd).toBe("0.000");
    }

    // Attempt another credit note exceeding remaining balance of INV_1 (147.342)
    // 200.000 HT + 19% TVA = 238.000 TTC > 147.342
    const exceedRes = await app.inject({
      method: "POST",
      url: "/api/sales/credit-notes",
      headers: headersFor(),
      payload: {
        client_id: CLIENT_1,
        date_avoir: "2026-06-17",
        type_avoir: "PARTIAL",
        nature_avoir: "FINANCIER",
        motif_id: MOTIF_1,
        allocations: [{ facture_id: INV_1, montant_impute_tnd: "238.000" }],
        lignes: [
          {
            designation_snapshot_fr: "Geste commercial excessif",
            quantite: "1.000",
            prix_unitaire_ht: "200.000",
            soumis_fodec: false,
            tva_id: VAT_19
          }
        ]
      }
    });
    expect(exceedRes.statusCode).toBe(400);
    expect(exceedRes.json().code).toBe("ERR-AVO-EXCEEDS-INVOICE");
  });

  it("rejects credit note on non-validated invoice and enforces gapless annual numbering & tenant isolation", async () => {
    const repo = new InMemoryCreditNotesRepository();
    const events = new InMemoryCommercialEventPublisher();
    const app = buildApp({ creditNotesRepository: repo, eventPublisher: events });

    // Non-validated invoice rejected
    const badInvRes = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/from-invoice/${INV_DRAFT}`,
      headers: headersFor(),
      payload: {
        type_avoir: "FULL",
        motif_id: MOTIF_1
      }
    });
    expect(badInvRes.statusCode).toBe(400);
    expect(badInvRes.json().code).toBe("ERR-AVO-INVOICE-NOT-VALIDATED");

    // Create draft A (abandoned) and draft B (validated) => B gets AVO-2026-00001
    const draftA = await app.inject({
      method: "POST",
      url: "/api/sales/credit-notes",
      headers: headersFor(),
      payload: {
        client_id: CLIENT_1,
        date_avoir: "2026-06-16",
        type_avoir: "PARTIAL",
        nature_avoir: "FINANCIER",
        motif_id: MOTIF_1,
        allocations: [{ facture_id: INV_2, montant_impute_tnd: "59.500" }],
        lignes: [
          {
            designation_snapshot_fr: "Avoir brouillon A",
            quantite: "1.000",
            prix_unitaire_ht: "50.000",
            tva_id: VAT_19
          }
        ]
      }
    });
    expect(draftA.statusCode).toBe(201);

    const draftB = await app.inject({
      method: "POST",
      url: "/api/sales/credit-notes",
      headers: headersFor(),
      payload: {
        client_id: CLIENT_1,
        date_avoir: "2026-06-17",
        type_avoir: "PARTIAL",
        nature_avoir: "FINANCIER",
        motif_id: MOTIF_1,
        allocations: [{ facture_id: INV_2, montant_impute_tnd: "59.500" }],
        lignes: [
          {
            designation_snapshot_fr: "Avoir B",
            quantite: "1.000",
            prix_unitaire_ht: "50.000",
            tva_id: VAT_19
          }
        ]
      }
    });
    expect(draftB.statusCode).toBe(201);
    const idB = draftB.json().id;

    const valB = await app.inject({
      method: "POST",
      url: `/api/sales/credit-notes/${idB}/validate`,
      headers: headersFor()
    });
    expect(valB.statusCode).toBe(200);
    expect(valB.json().reference_avoir).toBe("AVO-2026-00001");

    // Cross-tenant isolation: Tenant B cannot read or download PDF of Tenant A's credit note
    const crossGet = await app.inject({
      method: "GET",
      url: `/api/sales/credit-notes/${idB}`,
      headers: headersFor(TENANT_B)
    });
    expect(crossGet.statusCode).toBe(404);

    const crossPdf = await app.inject({
      method: "GET",
      url: `/api/sales/credit-notes/${idB}/pdf`,
      headers: headersFor(TENANT_B)
    });
    expect(crossPdf.statusCode).toBe(404);
  });

  it("rejects invoice cancel-validation when an active credit note is linked (ERR-FAC-IMMUTABLE-USE-CREDIT-NOTE)", async () => {
    const fakeInvoice: InvoiceRecord = {
      id: INV_1,
      tenant_id: TENANT_A,
      reference_facture: "FAC-2026-00001",
      has_legal_number: true,
      exercice_comptable: 2026,
      commande_id: null,
      client_id: CLIENT_1,
      secteur_zone_id: crypto.randomUUID(),
      modalite_paiement_id: crypto.randomUUID(),
      formule_penalite_id: null,
      date_facture: new Date("2026-06-01T00:00:00.000Z"),
      date_echeance: new Date("2026-07-01T00:00:00.000Z"),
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
      reliquat_tnd: "120.000", // Even if credit note is still draft (reliquat untouched), cancel-validation must be rejected!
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
      validated_by: USER_1,
      validated_at: new Date(),
      motif_annulation_validation: null,
      created_at: new Date(),
      created_by: USER_1,
      updated_at: new Date(),
      updated_by: USER_1,
      version_lock: 1,
      lignes: [],
      echeancier: []
    };

    const mockInvoicesRepo = {
      findById: async (tenantId: string, id: string) =>
        tenantId === TENANT_A && id === INV_1 ? fakeInvoice : null,
      hasActiveCreditNotes: async (tenantId: string, id: string) =>
        tenantId === TENANT_A && id === INV_1
    } as unknown as InvoicesRepository;

    const app = buildApp({
      invoicesRepository: mockInvoicesRepo,
      eventPublisher: new InMemoryCommercialEventPublisher()
    });

    const cancelRes = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${INV_1}/cancel-validation`,
      headers: headersFor(),
      payload: {
        motif_annulation_validation: "Tentative d'annulation malgré un avoir rattaché"
      }
    });

    expect(cancelRes.statusCode).toBe(409);
    expect(cancelRes.json().code).toBe("ERR-FAC-IMMUTABLE-USE-CREDIT-NOTE");
  });

  it("computeInvoiceStateAfterCreditNote enforces strict separation for partial credit notes combined with real payments", () => {
    // Case A: Partial credit note (100.000) on unpaid invoice (500.000) => VALIDEE + NON_REGLEE
    const caseA = computeInvoiceStateAfterCreditNote({
      netAPayerTtcMillimes: 500_000n,
      currentMontantAvoirsMillimes: 0n,
      currentMontantRegleMillimes: 0n,
      montantImputeMillimes: 100_000n
    });
    expect(caseA).toEqual({
      montantAvoirsMillimes: 100_000n,
      reliquatMillimes: 400_000n,
      statutFacture: "VALIDEE",
      statutReglement: "NON_REGLEE",
      cancelUnpaidSchedules: false
    });

    // Case B: Partial credit note (100.000) on partially paid invoice (150.000 paid, 500.000 total) => VALIDEE + REGLEE_PARTIELLEMENT
    const caseB = computeInvoiceStateAfterCreditNote({
      netAPayerTtcMillimes: 500_000n,
      currentMontantAvoirsMillimes: 0n,
      currentMontantRegleMillimes: 150_000n,
      montantImputeMillimes: 100_000n
    });
    expect(caseB).toEqual({
      montantAvoirsMillimes: 100_000n,
      reliquatMillimes: 250_000n,
      statutFacture: "VALIDEE",
      statutReglement: "REGLEE_PARTIELLEMENT",
      cancelUnpaidSchedules: false
    });

    // Case C: Partial credit note (200.000) completing remaining balance of partially paid invoice (300.000 paid, 500.000 total) => VALIDEE + REGLEE_TOTALEMENT
    const caseC = computeInvoiceStateAfterCreditNote({
      netAPayerTtcMillimes: 500_000n,
      currentMontantAvoirsMillimes: 0n,
      currentMontantRegleMillimes: 300_000n,
      montantImputeMillimes: 200_000n
    });
    expect(caseC).toEqual({
      montantAvoirsMillimes: 200_000n,
      reliquatMillimes: 0n,
      statutFacture: "VALIDEE",
      statutReglement: "REGLEE_TOTALEMENT",
      cancelUnpaidSchedules: false
    });

    // Case D: Cumulative credit notes reaching 100% on unpaid invoice => ANNULEE_PAR_AVOIR + cancelUnpaidSchedules
    const caseD = computeInvoiceStateAfterCreditNote({
      netAPayerTtcMillimes: 500_000n,
      currentMontantAvoirsMillimes: 200_000n,
      currentMontantRegleMillimes: 0n,
      montantImputeMillimes: 300_000n
    });
    expect(caseD).toEqual({
      montantAvoirsMillimes: 500_000n,
      reliquatMillimes: 0n,
      statutFacture: "ANNULEE_PAR_AVOIR",
      statutReglement: "ANNULEE_PAR_AVOIR",
      cancelUnpaidSchedules: true
    });
  });
});
