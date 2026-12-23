import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import { AppError } from "./lib/errors.js";
import { InMemoryCommercialEventPublisher } from "./lib/kafka.js";
import {
  computeInvoiceWithholdingContribution,
  millimesBigIntToTnd,
  tndToMillimesBigInt,
  type AllocatePaymentAtomicParams,
  type CancelPaymentAtomicParams,
  type CreatePaymentAtomicParams,
  type CustomerPaymentRecord,
  type DeallocatePaymentAtomicParams,
  type ListPaymentsFilter,
  type PaymentAccountSummary,
  type PaymentAllocationRecord,
  type PaymentCustomerSummary,
  type PaymentsKpiSummary,
  type PaymentsRepository,
  type TreasuryRuntimeParameters,
  type UnpaidInvoiceRecord
} from "./modules/payments/payments.repository.js";
import type {
  CreateTreasuryAccountData,
  ListTreasuryAccountsFilter,
  ListTreasuryMovementsFilter,
  TreasuryAccountRecord,
  TreasuryAccountsRepository,
  TreasuryMovementRecord,
  UpdateTreasuryAccountData
} from "./modules/treasury-accounts/treasury-accounts.repository.js";
import type {
  InvoiceRecord,
  InvoicesRepository
} from "./modules/invoices/invoices.repository.js";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const USER_A = "33333333-3333-4333-8333-333333333333";
const USER_B = "44444444-4444-4444-8444-444444444444";

function headersFor(tenantId: string, userId: string) {
  return {
    "x-tenant-id": tenantId,
    "x-user-id": userId,
    "x-correlation-id": crypto.randomUUID()
  };
}

interface SharedTreasuryStore {
  accounts: TreasuryAccountRecord[];
  movements: TreasuryMovementRecord[];
  customers: Map<string, PaymentCustomerSummary & { tenant_id: string }>;
  invoices: Map<
    string,
    {
      id: string;
      tenant_id: string;
      client_id: string;
      reference_facture: string;
      date_facture: Date;
      date_echeance: Date;
      montant_ht: string;
      timbre_fiscal?: string;
      montant_ttc: string;
      net_a_payer_ttc: string;
      montant_avoirs_tnd: string;
      montant_regle_tnd: string;
      reliquat_tnd: string;
      statut_facture: "EN_COURS" | "VALIDEE" | "ANNULEE_PAR_AVOIR";
      statut_reglement: "NON_REGLEE" | "REGLEE_PARTIELLEMENT" | "REGLEE_TOTALEMENT";
      modalite_paiement: UnpaidInvoiceRecord["modalite_paiement"];
      echeancier: UnpaidInvoiceRecord["echeancier"];
    }
  >;
  payments: CustomerPaymentRecord[];
  paramsByTenant: Map<string, TreasuryRuntimeParameters>;
  seqByKey: Map<string, number>;
}

class InMemoryTreasuryAccountsRepository implements TreasuryAccountsRepository {
  constructor(private readonly store: SharedTreasuryStore) {}

  async list(
    tenantId: string,
    filter: ListTreasuryAccountsFilter
  ): Promise<TreasuryAccountRecord[]> {
    return this.store.accounts.filter((a) => {
      if (a.tenant_id !== tenantId) return false;
      if (filter.type_compte && a.type_compte !== filter.type_compte) return false;
      if (filter.statut && a.statut !== filter.statut) return false;
      if (
        filter.gestion_session_requise !== undefined &&
        a.gestion_session_requise !== filter.gestion_session_requise
      ) {
        return false;
      }
      if (filter.search) {
        const q = filter.search.toLowerCase();
        const hay = `${a.code} ${a.libelle_fr} ${a.banque_nom ?? ""} ${a.rib_iban ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  async findById(tenantId: string, id: string): Promise<TreasuryAccountRecord | null> {
    return this.store.accounts.find((a) => a.tenant_id === tenantId && a.id === id) ?? null;
  }

  async findByCode(tenantId: string, code: string): Promise<TreasuryAccountRecord | null> {
    return (
      this.store.accounts.find(
        (a) => a.tenant_id === tenantId && a.code.toLowerCase() === code.toLowerCase()
      ) ?? null
    );
  }

  async hasMovementsOrPayments(tenantId: string, accountId: string): Promise<boolean> {
    return (
      this.store.movements.some(
        (m) => m.tenant_id === tenantId && m.compte_tresorerie_id === accountId
      ) ||
      this.store.payments.some(
        (p) => p.tenant_id === tenantId && p.compte_tresorerie_id === accountId
      )
    );
  }

  async create(data: CreateTreasuryAccountData): Promise<TreasuryAccountRecord> {
    const now = new Date();
    const record: TreasuryAccountRecord = {
      id: crypto.randomUUID(),
      tenant_id: data.tenant_id,
      code: data.code,
      libelle_fr: data.libelle_fr,
      libelle_ar: data.libelle_ar,
      type_compte: data.type_compte,
      devise: data.devise,
      banque_nom: data.banque_nom,
      rib_iban: data.rib_iban,
      agence: data.agence,
      solde_initial_tnd: data.solde_initial_tnd,
      solde_courant_tnd: data.solde_courant_tnd,
      gestion_session_requise: data.gestion_session_requise,
      statut: "ACTIF",
      created_at: now,
      created_by: data.created_by,
      updated_at: now,
      updated_by: data.created_by,
      version_lock: 1
    };
    this.store.accounts.push(record);
    return { ...record };
  }

  async update(
    tenantId: string,
    id: string,
    data: UpdateTreasuryAccountData,
    expectedVersion?: number
  ): Promise<TreasuryAccountRecord | null> {
    const acc = this.store.accounts.find((a) => a.tenant_id === tenantId && a.id === id);
    if (!acc) return null;
    if (expectedVersion !== undefined && acc.version_lock !== expectedVersion) return null;
    Object.assign(acc, data, { updated_at: new Date(), version_lock: acc.version_lock + 1 });
    return { ...acc };
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: "ACTIF" | "INACTIF",
    updatedBy: string,
    expectedVersion?: number
  ): Promise<TreasuryAccountRecord | null> {
    const acc = this.store.accounts.find((a) => a.tenant_id === tenantId && a.id === id);
    if (!acc) return null;
    if (expectedVersion !== undefined && acc.version_lock !== expectedVersion) return null;
    acc.statut = statut;
    acc.updated_by = updatedBy;
    acc.updated_at = new Date();
    acc.version_lock += 1;
    return { ...acc };
  }

  async listMovements(
    tenantId: string,
    accountId: string,
    filter: ListTreasuryMovementsFilter
  ): Promise<{ items: TreasuryMovementRecord[]; total: number }> {
    const filtered = this.store.movements.filter(
      (m) => m.tenant_id === tenantId && m.compte_tresorerie_id === accountId
    );
    const start = (filter.page - 1) * filter.limit;
    return {
      items: filtered.slice(start, start + filter.limit),
      total: filtered.length
    };
  }
}

class InMemoryPaymentsRepository implements PaymentsRepository {
  constructor(private readonly store: SharedTreasuryStore) {}

  async list(
    tenantId: string,
    filter: ListPaymentsFilter
  ): Promise<{ items: CustomerPaymentRecord[]; total: number; kpis: PaymentsKpiSummary }> {
    const tenantItems = this.store.payments.filter((p) => p.tenant_id === tenantId);
    const filtered = tenantItems.filter((p) => {
      if (filter.client_id && p.client_id !== filter.client_id) return false;
      if (filter.mode_reglement && p.mode_reglement !== filter.mode_reglement) return false;
      if (filter.statut && p.statut !== filter.statut) return false;
      if (filter.has_unallocated_balance && tndToMillimesBigInt(p.solde_non_lettre_tnd) <= 0n) {
        return false;
      }
      return true;
    });

    const start = (filter.page - 1) * filter.limit;
    let encaisseMois = 0n;
    let enPortefeuille = 0n;
    let enPortefeuilleCount = 0;
    let avances = 0n;
    let avancesCount = 0;
    let totalRs = 0n;
    let rsEnAttenteCount = 0;

    for (const p of tenantItems) {
      if (p.statut === "ANNULE" || p.statut === "IMPAYE") continue;
      if (p.statut === "ENCAISSE") encaisseMois += tndToMillimesBigInt(p.montant_encaisse_tnd);
      if (p.statut === "EN_PORTEFEUILLE") {
        enPortefeuille += tndToMillimesBigInt(p.montant_encaisse_tnd);
        enPortefeuilleCount += 1;
      }
      if (tndToMillimesBigInt(p.solde_non_lettre_tnd) > 0n) {
        avances += tndToMillimesBigInt(p.solde_non_lettre_tnd);
        avancesCount += 1;
      }
      if (tndToMillimesBigInt(p.montant_rs_tnd) > 0n) {
        totalRs += tndToMillimesBigInt(p.montant_rs_tnd);
        if (p.withholding_tax?.statut_certificat === "EN_ATTENTE") rsEnAttenteCount += 1;
      }
    }

    return {
      items: filtered.slice(start, start + filter.limit),
      total: filtered.length,
      kpis: {
        encaisse_mois_tnd: millimesBigIntToTnd(encaisseMois),
        en_portefeuille_tnd: millimesBigIntToTnd(enPortefeuille),
        en_portefeuille_count: enPortefeuilleCount,
        avances_non_lettrees_tnd: millimesBigIntToTnd(avances),
        avances_non_lettrees_count: avancesCount,
        total_rs_tnd: millimesBigIntToTnd(totalRs),
        rs_en_attente_count: rsEnAttenteCount
      }
    };
  }

  async findById(tenantId: string, id: string): Promise<CustomerPaymentRecord | null> {
    return this.store.payments.find((p) => p.tenant_id === tenantId && p.id === id) ?? null;
  }

  async findCustomer(tenantId: string, customerId: string): Promise<PaymentCustomerSummary | null> {
    const c = this.store.customers.get(customerId);
    if (!c || c.tenant_id !== tenantId) return null;
    return { ...c };
  }

  async findAccount(tenantId: string, accountId: string): Promise<PaymentAccountSummary | null> {
    const a = this.store.accounts.find((x) => x.tenant_id === tenantId && x.id === accountId);
    if (!a) return null;
    return {
      id: a.id,
      code: a.code,
      libelle_fr: a.libelle_fr,
      libelle_ar: a.libelle_ar,
      type_compte: a.type_compte,
      gestion_session_requise: a.gestion_session_requise,
      statut: a.statut,
      solde_courant_tnd: a.solde_courant_tnd
    };
  }

  async getRuntimeParameters(tenantId: string): Promise<TreasuryRuntimeParameters> {
    return (
      this.store.paramsByTenant.get(tenantId) ?? {
        plafond_especes_tnd: "5000.000",
        plafond_especes_mode: "ALERTE",
        rs_taux_defaut_pct: "1.00",
        rs_assiette_defaut: "TTC",
        encours_liberation_cheque_traite: "A_LA_RECEPTION",
        politique_traitement_impaye: "SUIVI_PIECE"
      }
    );
  }

  async getCustomerUnpaidSummary(tenantId: string, customerId: string) {
    const customer = await this.findCustomer(tenantId, customerId);
    if (!customer) return null;
    const params = await this.getRuntimeParameters(tenantId);
    const invoices: UnpaidInvoiceRecord[] = [];
    for (const inv of this.store.invoices.values()) {
      if (
        inv.tenant_id === tenantId &&
        inv.client_id === customerId &&
        inv.statut_facture === "VALIDEE" &&
        tndToMillimesBigInt(inv.reliquat_tnd) > 0n
      ) {
        const timbreStr = inv.timbre_fiscal ?? "0.000";
        const netM = tndToMillimesBigInt(inv.net_a_payer_ttc);
        const timbreM = tndToMillimesBigInt(timbreStr);
        const ttcHorsTimbreM = netM > timbreM ? netM - timbreM : 0n;
        let baseRsDejaRetenueM = 0n;
        let rsDejaRetenuM = 0n;
        for (const p of this.store.payments) {
          if (
            p.tenant_id === tenantId &&
            p.statut !== "ANNULE" &&
            p.withholding_tax &&
            p.withholding_tax.statut_certificat !== "ANNULE" &&
            p.allocations.some((a) => a.facture_id === inv.id && a.statut === "ACTIF")
          ) {
            const contrib = computeInvoiceWithholdingContribution({
              invoiceId: inv.id,
              withholdingAssietteMillimes: tndToMillimesBigInt(
                p.withholding_tax.montant_assiette_tnd
              ),
              withholdingRsMillimes: tndToMillimesBigInt(p.withholding_tax.montant_rs_tnd),
              paymentAllocations: p.allocations.map((a) => ({
                facture_id: a.facture_id,
                statut: a.statut,
                montant_impute_millimes: tndToMillimesBigInt(a.montant_impute_tnd)
              })),
              isRetainedAfterBounce: false
            });
            baseRsDejaRetenueM += contrib.baseRsMillimes;
            rsDejaRetenuM += contrib.rsMillimes;
          }
        }
        invoices.push({
          ...inv,
          timbre_fiscal: timbreStr,
          total_ttc_hors_timbre_tnd: millimesBigIntToTnd(ttcHorsTimbreM),
          base_rs_deja_retenue_tnd: millimesBigIntToTnd(baseRsDejaRetenueM),
          montant_rs_deja_retenu_tnd: millimesBigIntToTnd(rsDejaRetenuM),
          has_retained_withholding_tax: false
        });
      }
    }
    invoices.sort((a, b) => a.date_echeance.getTime() - b.date_echeance.getTime());
    const advances = this.store.payments.filter(
      (p) =>
        p.tenant_id === tenantId &&
        p.client_id === customerId &&
        p.statut !== "ANNULE" &&
        p.statut !== "IMPAYE" &&
        tndToMillimesBigInt(p.solde_non_lettre_tnd) > 0n
    );
    return {
      customer,
      politique_traitement_impaye: params.politique_traitement_impaye,
      invoices,
      bounced_payments: [],
      advances
    };
  }

  private applyAllocations(
    tenantId: string,
    userId: string,
    payment: CustomerPaymentRecord,
    available: bigint,
    allocs: Array<{ facture_id: string; echeance_id: string | null; montant_impute_millimes: bigint }>
  ) {
    const totalReq = allocs.reduce((s, a) => s + a.montant_impute_millimes, 0n);
    if (totalReq > available) {
      throw new AppError(400, "ERR-PAY-ALLOCATION-EXCEEDS-BALANCE", "Solde insuffisant");
    }

    const created: Array<{ allocation_id: string; invoice_id: string; montant_impute_tnd: string }> =
      [];

    for (const a of allocs) {
      const inv = this.store.invoices.get(a.facture_id);
      if (
        !inv ||
        inv.tenant_id !== tenantId ||
        inv.client_id !== payment.client_id ||
        inv.statut_facture !== "VALIDEE"
      ) {
        throw new AppError(400, "ERR-PAY-INVOICE-NOT-ELIGIBLE", "Facture non éligible");
      }
      const rel = tndToMillimesBigInt(inv.reliquat_tnd);
      if (a.montant_impute_millimes > rel) {
        throw new AppError(400, "ERR-PAY-ALLOCATION-EXCEEDS-INVOICE", "Dépasse le reliquat");
      }
    }

    for (const a of allocs) {
      const inv = this.store.invoices.get(a.facture_id)!;
      const nextRegle = tndToMillimesBigInt(inv.montant_regle_tnd) + a.montant_impute_millimes;
      const nextRel =
        tndToMillimesBigInt(inv.net_a_payer_ttc) -
        tndToMillimesBigInt(inv.montant_avoirs_tnd) -
        nextRegle;
      inv.montant_regle_tnd = millimesBigIntToTnd(nextRegle);
      inv.reliquat_tnd = millimesBigIntToTnd(nextRel);
      inv.statut_reglement = nextRel === 0n ? "REGLEE_TOTALEMENT" : "REGLEE_PARTIELLEMENT";

      let rem = a.montant_impute_millimes;
      for (const tr of inv.echeancier) {
        if (rem <= 0n) break;
        const trRem = tndToMillimesBigInt(tr.montant_tnd) - tndToMillimesBigInt(tr.montant_regle_tnd);
        if (trRem <= 0n) continue;
        const take = rem < trRem ? rem : trRem;
        const newTrRegle = tndToMillimesBigInt(tr.montant_regle_tnd) + take;
        tr.montant_regle_tnd = millimesBigIntToTnd(newTrRegle);
        tr.statut =
          newTrRegle >= tndToMillimesBigInt(tr.montant_tnd) ? "REGLEE" : "REGLEE_PARTIELLEMENT";
        rem -= take;
      }

      const allocRec: PaymentAllocationRecord = {
        id: crypto.randomUUID(),
        tenant_id: tenantId,
        reglement_id: payment.id,
        facture_id: inv.id,
        facture_reference: inv.reference_facture,
        facture_date: inv.date_facture,
        facture_echeance: inv.date_echeance,
        facture_net_a_payer_ttc: inv.net_a_payer_ttc,
        facture_reliquat_tnd: inv.reliquat_tnd,
        echeance_id: a.echeance_id,
        montant_impute_tnd: millimesBigIntToTnd(a.montant_impute_millimes),
        date_lettrage: new Date(),
        statut: "ACTIF",
        cancelled_at: null,
        cancelled_by: null,
        motif_annulation: null,
        created_at: new Date(),
        created_by: userId
      };
      payment.allocations.push(allocRec);
      created.push({
        allocation_id: allocRec.id,
        invoice_id: inv.id,
        montant_impute_tnd: allocRec.montant_impute_tnd
      });
    }

    return { totalAllocatedMillimes: totalReq, created };
  }

  private reverseAllocation(
    userId: string,
    alloc: PaymentAllocationRecord,
    motif: string
  ): bigint {
    const amt = tndToMillimesBigInt(alloc.montant_impute_tnd);
    const inv = this.store.invoices.get(alloc.facture_id);
    if (inv) {
      const nextRegle = tndToMillimesBigInt(inv.montant_regle_tnd) - amt;
      const nextRel =
        tndToMillimesBigInt(inv.net_a_payer_ttc) -
        tndToMillimesBigInt(inv.montant_avoirs_tnd) -
        nextRegle;
      inv.montant_regle_tnd = millimesBigIntToTnd(nextRegle < 0n ? 0n : nextRegle);
      inv.reliquat_tnd = millimesBigIntToTnd(nextRel);
      inv.statut_reglement =
        nextRegle <= 0n ? "NON_REGLEE" : nextRel === 0n ? "REGLEE_TOTALEMENT" : "REGLEE_PARTIELLEMENT";

      let rem = amt;
      for (const tr of [...inv.echeancier].reverse()) {
        if (rem <= 0n) break;
        const cur = tndToMillimesBigInt(tr.montant_regle_tnd);
        if (cur <= 0n) continue;
        const ded = rem < cur ? rem : cur;
        const next = cur - ded;
        tr.montant_regle_tnd = millimesBigIntToTnd(next);
        tr.statut = next === 0n ? "EN_ATTENTE" : "REGLEE_PARTIELLEMENT";
        rem -= ded;
      }
    }
    alloc.statut = "ANNULE";
    alloc.cancelled_at = new Date();
    alloc.cancelled_by = userId;
    alloc.motif_annulation = motif;
    return amt;
  }

  async createPaymentAtomic(params: CreatePaymentAtomicParams) {
    const seqKey = `${params.tenantId}:${params.exerciceComptable}`;
    const seq = (this.store.seqByKey.get(seqKey) ?? 0) + 1;
    this.store.seqByKey.set(seqKey, seq);
    const numero = `REG-${String(params.exerciceComptable)}-${String(seq).padStart(5, "0")}`;

    const customer = this.store.customers.get(params.clientId)!;
    const acc = params.compteTresorerieId
      ? this.store.accounts.find((a) => a.id === params.compteTresorerieId) ?? null
      : null;

    const now = new Date();
    const record: CustomerPaymentRecord = {
      id: crypto.randomUUID(),
      tenant_id: params.tenantId,
      numero_reglement: numero,
      exercice_comptable: params.exerciceComptable,
      client_id: params.clientId,
      date_reglement: params.dateReglement,
      mode_reglement: params.modeReglement,
      compte_tresorerie_id: params.compteTresorerieId,
      session_caisse_id: params.sessionCaisseId,
      montant_encaisse_tnd: millimesBigIntToTnd(params.montantEncaisseMillimes),
      montant_rs_tnd: millimesBigIntToTnd(params.montantRsMillimes),
      montant_total_tnd: millimesBigIntToTnd(params.montantTotalMillimes),
      montant_lettre_tnd: "0.000",
      solde_non_lettre_tnd: millimesBigIntToTnd(params.montantTotalMillimes),
      reference_piece: params.referencePiece,
      banque_emettrice: params.banqueEmettrice,
      tireur: params.tireur,
      date_echeance_piece: params.dateEcheancePiece,
      statut: params.statut,
      alerte_plafond_especes: params.alertePlafondEspeces,
      encours_libere_tnd: millimesBigIntToTnd(params.encoursLibereMillimes),
      date_encaissement: params.dateEncaissement,
      politique_impaye_appliquee: null,
      reliquat_impaye_tnd: "0.000",
      nb_rejets: 0,
      motif_rejet_id: null,
      motif_rejet: null,
      date_rejet: null,
      frais_rejet_tnd: "0.000",
      notes: params.notes,
      montant_lettres_fr: params.montantLettresFr,
      montant_lettres_ar: params.montantLettresAr,
      created_at: now,
      created_by: params.userId,
      updated_at: now,
      updated_by: params.userId,
      version_lock: 1,
      client: { ...customer },
      compte: acc
        ? {
            id: acc.id,
            code: acc.code,
            libelle_fr: acc.libelle_fr,
            libelle_ar: acc.libelle_ar,
            type_compte: acc.type_compte,
            gestion_session_requise: acc.gestion_session_requise,
            statut: acc.statut,
            solde_courant_tnd: acc.solde_courant_tnd
          }
        : null,
      withholding_tax: params.withholdingTax
        ? {
            id: crypto.randomUUID(),
            tenant_id: params.tenantId,
            reglement_id: "",
            ...params.withholdingTax,
            cancelled_at: null,
            cancelled_by: null,
            motif_annulation: null,
            created_at: now,
            updated_at: now
          }
        : null,
      allocations: [],
      regularizations_out: [],
      regularizations_in: [],
      remittances_history: []
    };
    if (record.withholding_tax) {
      record.withholding_tax.reglement_id = record.id;
    }

    // Validate & apply allocations first so any error rolls back atomically
    if (params.allocations.length > 0) {
      const { totalAllocatedMillimes } = this.applyAllocations(
        params.tenantId,
        params.userId,
        record,
        params.montantTotalMillimes,
        params.allocations
      );
      record.montant_lettre_tnd = millimesBigIntToTnd(totalAllocatedMillimes);
      record.solde_non_lettre_tnd = millimesBigIntToTnd(
        params.montantTotalMillimes - totalAllocatedMillimes
      );
    }

    if (params.statut === "ENCAISSE" && acc) {
      const before = tndToMillimesBigInt(acc.solde_courant_tnd);
      const after = before + params.montantEncaisseMillimes;
      acc.solde_courant_tnd = millimesBigIntToTnd(after);
      if (record.compte) record.compte.solde_courant_tnd = acc.solde_courant_tnd;
      this.store.movements.push({
        id: crypto.randomUUID(),
        tenant_id: params.tenantId,
        compte_tresorerie_id: acc.id,
        session_caisse_id: null,
        reglement_id: record.id,
        bordereau_id: null,
        type_mouvement: "ENCAISSEMENT",
        sens: "ENTREE",
        montant_tnd: millimesBigIntToTnd(params.montantEncaisseMillimes),
        solde_avant_tnd: millimesBigIntToTnd(before),
        solde_apres_tnd: millimesBigIntToTnd(after),
        date_mouvement: params.dateReglement,
        reference_externe: numero,
        motif: params.notes,
        created_at: now,
        created_by: params.userId
      });
    }

    if (params.encoursLibereMillimes > 0n) {
      const cur = tndToMillimesBigInt(customer.encours_consomme_tnd);
      const next = cur > params.encoursLibereMillimes ? cur - params.encoursLibereMillimes : 0n;
      customer.encours_consomme_tnd = millimesBigIntToTnd(next);
      record.client.encours_consomme_tnd = customer.encours_consomme_tnd;
    }

    this.store.payments.push(record);
    return { payment: record, createdRegularizations: [] };
  }

  async allocatePaymentAtomic(params: AllocatePaymentAtomicParams) {
    const payment = this.store.payments.find(
      (p) => p.tenant_id === params.tenantId && p.id === params.paymentId
    );
    if (!payment) throw new AppError(404, "NOT_FOUND", "Règlement introuvable");
    const avail = tndToMillimesBigInt(payment.solde_non_lettre_tnd);
    const { totalAllocatedMillimes, created } = this.applyAllocations(
      params.tenantId,
      params.userId,
      payment,
      avail,
      params.allocations
    );
    payment.montant_lettre_tnd = millimesBigIntToTnd(
      tndToMillimesBigInt(payment.montant_lettre_tnd) + totalAllocatedMillimes
    );
    payment.solde_non_lettre_tnd = millimesBigIntToTnd(avail - totalAllocatedMillimes);
    return { payment, createdAllocations: created };
  }

  async deallocatePaymentAtomic(params: DeallocatePaymentAtomicParams) {
    const payment = this.store.payments.find(
      (p) => p.tenant_id === params.tenantId && p.id === params.paymentId
    );
    if (!payment) throw new AppError(404, "NOT_FOUND", "Règlement introuvable");
    const alloc = payment.allocations.find(
      (a) => a.id === params.allocationId && a.statut === "ACTIF"
    );
    if (!alloc) throw new AppError(404, "NOT_FOUND", "Ligne introuvable");
    const amt = this.reverseAllocation(params.userId, alloc, params.motif);
    const nextLettre = tndToMillimesBigInt(payment.montant_lettre_tnd) - amt;
    payment.montant_lettre_tnd = millimesBigIntToTnd(nextLettre);
    payment.solde_non_lettre_tnd = millimesBigIntToTnd(
      tndToMillimesBigInt(payment.montant_total_tnd) - nextLettre
    );
    return {
      payment,
      deallocated: {
        allocation_id: alloc.id,
        invoice_id: alloc.facture_id,
        montant_desimpute_tnd: millimesBigIntToTnd(amt)
      }
    };
  }

  async updateWithholdingCertificate(
    tenantId: string,
    paymentId: string,
    _userId: string,
    numeroCertificat: string,
    dateCertificat: Date
  ): Promise<CustomerPaymentRecord> {
    const payment = this.store.payments.find((p) => p.tenant_id === tenantId && p.id === paymentId);
    if (!payment) throw new AppError(404, "NOT_FOUND", "Règlement introuvable");
    if (!payment.withholding_tax) {
      throw new AppError(404, "ERR-PAY-WITHHOLDING-NOT-FOUND", "Aucune RS");
    }
    payment.withholding_tax.numero_certificat_rs = numeroCertificat;
    payment.withholding_tax.date_certificat_rs = dateCertificat;
    payment.withholding_tax.statut_certificat = "RECU";
    return payment;
  }

  async regularizePaymentAtomic(): Promise<never> {
    throw new AppError(501, "NOT_IMPLEMENTED", "Not implemented in Lot 1 mock");
  }

  async cancelWithholdingTaxAtomic(): Promise<never> {
    throw new AppError(501, "NOT_IMPLEMENTED", "Not implemented in Lot 1 mock");
  }

  async clearPaymentAtomic(): Promise<never> {
    throw new AppError(501, "NOT_IMPLEMENTED", "Not implemented in Lot 1 mock");
  }

  async bouncePaymentAtomic(): Promise<never> {
    throw new AppError(501, "NOT_IMPLEMENTED", "Not implemented in Lot 1 mock");
  }

  async cancelPaymentAtomic(params: CancelPaymentAtomicParams): Promise<CustomerPaymentRecord> {
    const payment = this.store.payments.find(
      (p) => p.tenant_id === params.tenantId && p.id === params.paymentId
    );
    if (!payment) throw new AppError(404, "NOT_FOUND", "Règlement introuvable");
    if (payment.statut === "ANNULE" || payment.statut === "REMIS_EN_BANQUE") {
      throw new AppError(409, "ERR-PAY-INVALID-TRANSITION", "Transition interdite");
    }
    for (const a of payment.allocations.filter((x) => x.statut === "ACTIF")) {
      this.reverseAllocation(params.userId, a, params.motif);
    }
    if (payment.statut === "ENCAISSE" && payment.compte_tresorerie_id) {
      const acc = this.store.accounts.find((x) => x.id === payment.compte_tresorerie_id);
      if (acc) {
        const before = tndToMillimesBigInt(acc.solde_courant_tnd);
        const enc = tndToMillimesBigInt(payment.montant_encaisse_tnd);
        const after = before - enc;
        acc.solde_courant_tnd = millimesBigIntToTnd(after);
        this.store.movements.push({
          id: crypto.randomUUID(),
          tenant_id: params.tenantId,
          compte_tresorerie_id: acc.id,
          session_caisse_id: null,
          reglement_id: payment.id,
          bordereau_id: null,
          type_mouvement: "REJET_IMPAYE",
          sens: "SORTIE",
          montant_tnd: millimesBigIntToTnd(enc),
          solde_avant_tnd: millimesBigIntToTnd(before),
          solde_apres_tnd: millimesBigIntToTnd(after),
          date_mouvement: new Date(),
          reference_externe: payment.numero_reglement,
          motif: params.motif,
          created_at: new Date(),
          created_by: params.userId
        });
      }
    }
    const lib = tndToMillimesBigInt(payment.encours_libere_tnd);
    if (lib > 0n) {
      const cust = this.store.customers.get(payment.client_id);
      if (cust) {
        cust.encours_consomme_tnd = millimesBigIntToTnd(
          tndToMillimesBigInt(cust.encours_consomme_tnd) + lib
        );
      }
    }
    payment.statut = "ANNULE";
    payment.montant_lettre_tnd = "0.000";
    payment.solde_non_lettre_tnd = "0.000";
    payment.encours_libere_tnd = "0.000";
    payment.motif_rejet = params.motif;
    return payment;
  }
}

function createTestContext() {
  const customerId = crypto.randomUUID();
  const inv1Id = crypto.randomUUID();
  const inv2Id = crypto.randomUUID();
  const invDraftId = crypto.randomUUID();
  const modalite = {
    id: crypto.randomUUID(),
    code: "MOD-VIR45",
    libelle_fr: "Virement 45j",
    mode_reglement: "VIREMENT" as const,
    taux_rs_defaut: "1.00"
  };

  const store: SharedTreasuryStore = {
    accounts: [],
    movements: [],
    customers: new Map([
      [
        customerId,
        {
          id: customerId,
          tenant_id: TENANT_A,
          code_client: "CL-00001",
          raison_sociale: "Carthage Industries SARL",
          matricule_fiscal: "1234567/A/M/000",
          encours_autorise_tnd: "50000.000",
          encours_consomme_tnd: "2100.000"
        }
      ]
    ]),
    invoices: new Map([
      [
        inv1Id,
        {
          id: inv1Id,
          tenant_id: TENANT_A,
          client_id: customerId,
          reference_facture: "FAC-2026-00010",
          date_facture: new Date("2026-06-01T00:00:00.000Z"),
          date_echeance: new Date("2026-06-15T00:00:00.000Z"),
          montant_ht: "840.336",
          montant_ttc: "1000.000",
          net_a_payer_ttc: "1000.000",
          montant_avoirs_tnd: "0.000",
          montant_regle_tnd: "0.000",
          reliquat_tnd: "1000.000",
          statut_facture: "VALIDEE",
          statut_reglement: "NON_REGLEE",
          modalite_paiement: modalite,
          echeancier: [
            {
              id: crypto.randomUUID(),
              numero_tranche: 1,
              date_echeance: new Date("2026-06-15T00:00:00.000Z"),
              montant_tnd: "600.000",
              montant_regle_tnd: "0.000",
              statut: "EN_ATTENTE"
            },
            {
              id: crypto.randomUUID(),
              numero_tranche: 2,
              date_echeance: new Date("2026-07-15T00:00:00.000Z"),
              montant_tnd: "400.000",
              montant_regle_tnd: "0.000",
              statut: "EN_ATTENTE"
            }
          ]
        }
      ],
      [
        inv2Id,
        {
          id: inv2Id,
          tenant_id: TENANT_A,
          client_id: customerId,
          reference_facture: "FAC-2026-00011",
          date_facture: new Date("2026-06-05T00:00:00.000Z"),
          date_echeance: new Date("2026-07-01T00:00:00.000Z"),
          montant_ht: "924.370",
          montant_ttc: "1100.000",
          net_a_payer_ttc: "1100.000",
          montant_avoirs_tnd: "0.000",
          montant_regle_tnd: "0.000",
          reliquat_tnd: "1100.000",
          statut_facture: "VALIDEE",
          statut_reglement: "NON_REGLEE",
          modalite_paiement: modalite,
          echeancier: [
            {
              id: crypto.randomUUID(),
              numero_tranche: 1,
              date_echeance: new Date("2026-07-01T00:00:00.000Z"),
              montant_tnd: "1100.000",
              montant_regle_tnd: "0.000",
              statut: "EN_ATTENTE"
            }
          ]
        }
      ],
      [
        invDraftId,
        {
          id: invDraftId,
          tenant_id: TENANT_A,
          client_id: customerId,
          reference_facture: "FAC-DRAFT-001",
          date_facture: new Date("2026-06-10T00:00:00.000Z"),
          date_echeance: new Date("2026-07-10T00:00:00.000Z"),
          montant_ht: "500.000",
          montant_ttc: "596.000",
          net_a_payer_ttc: "596.000",
          montant_avoirs_tnd: "0.000",
          montant_regle_tnd: "0.000",
          reliquat_tnd: "596.000",
          statut_facture: "EN_COURS",
          statut_reglement: "NON_REGLEE",
          modalite_paiement: modalite,
          echeancier: []
        }
      ]
    ]),
    payments: [],
    paramsByTenant: new Map(),
    seqByKey: new Map()
  };

  const eventPublisher = new InMemoryCommercialEventPublisher();
  const mockInvoicesRepo: Partial<InvoicesRepository> = {
    async findById(tenantId: string, id: string): Promise<InvoiceRecord | null> {
      const inv = store.invoices.get(id);
      if (!inv || inv.tenant_id !== tenantId) return null;
      return {
        id: inv.id,
        tenant_id: inv.tenant_id,
        reference_facture: inv.reference_facture,
        has_legal_number: true,
        exercice_comptable: 2026,
        devis_id: null,
        commande_id: null,
        valant_bl: false,
        client_id: inv.client_id,
        secteur_zone_id: crypto.randomUUID(),
        modalite_paiement_id: modalite.id,
        formule_penalite_id: null,
        date_facture: inv.date_facture,
        date_echeance: inv.date_echeance,
        nb_jours_retard_penalite: 0,
        penalite_calculee_tnd: "0.000",
        penalite_appliquee_tnd: "0.000",
        penalite_surchargee: false,
        penalite_motif_surcharge: null,
        montant_brut_ht: inv.montant_ht,
        total_remise: "0.000",
        montant_ht: inv.montant_ht,
        montant_fodec: "0.000",
        total_base_tva: inv.montant_ht,
        montant_tva: "159.664",
        total_tva_suspendue: "0.000",
        timbre_fiscal_applique: true,
        timbre_fiscal: "1.000",
        montant_ttc: inv.montant_ttc,
        net_a_payer_ttc: inv.net_a_payer_ttc,
        montant_avoirs_tnd: inv.montant_avoirs_tnd,
        montant_regle_tnd: inv.montant_regle_tnd,
        reliquat_tnd: inv.reliquat_tnd,
        vat_suspension_applied: false,
        vat_suspension_cert_snapshot: null,
        vat_suspension_po_snapshot: null,
        montant_lettres_fr: null,
        montant_lettres_ar: null,
        ventilation_tva_json: [],
        client_snapshot_json: {},
        tenant_snapshot_json: null,
        notes: null,
        statut_facture: inv.statut_facture,
        statut_reglement: inv.statut_reglement,
        validated_by: USER_A,
        validated_at: new Date(),
        motif_annulation_validation: null,
        created_at: new Date(),
        created_by: USER_A,
        updated_at: new Date(),
        updated_by: USER_A,
        version_lock: 1,
        lignes: [],
        echeancier: []
      } as unknown as InvoiceRecord;
    },
    async hasActiveCreditNotes() {
      return false;
    },
    async hasActivePaymentAllocations(tenantId: string, invoiceId: string) {
      return store.payments.some(
        (p) =>
          p.tenant_id === tenantId &&
          p.allocations.some((a) => a.facture_id === invoiceId && a.statut === "ACTIF")
      );
    }
  };

  const app = buildApp({
    eventPublisher,
    treasuryAccountsRepository: new InMemoryTreasuryAccountsRepository(store),
    paymentsRepository: new InMemoryPaymentsRepository(store),
    invoicesRepository: mockInvoicesRepo as InvoicesRepository
  });

  return { app, store, eventPublisher, customerId, inv1Id, inv2Id, invDraftId };
}

describe("04-payments-collections — Lot 1 (Accounts, Payments, RS, Allocations, PDF & Isolation)", () => {
  it("AC-TREAS-01 & AC-TREAS-02: CRUD accounts, uppercase code, bank validation, read-only balance", async () => {
    const { app } = createTestContext();

    // Create CAISSE
    const resCash = await app.inject({
      method: "POST",
      url: "/api/treasury/accounts",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "caisse-p1",
        libelle_fr: "Caisse Principale",
        type_compte: "CAISSE",
        solde_initial_tnd: "500.000",
        gestion_session_requise: false
      }
    });
    expect(resCash.statusCode).toBe(201);
    const cash = resCash.json();
    expect(cash.code).toBe("CAISSE-P1");
    expect(cash.solde_courant_tnd).toBe("500.000");

    // Duplicate code -> 409
    const resDup = await app.inject({
      method: "POST",
      url: "/api/treasury/accounts",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "CAISSE-P1",
        libelle_fr: "Doublon",
        type_compte: "CAISSE"
      }
    });
    expect(resDup.statusCode).toBe(409);
    expect(resDup.json().code).toBe("ERR-TREAS-ACCOUNT-DUPLICATE");

    // Bank with gestion_session_requise=true -> 400 ERR-TREAS-SESSION-CASH-ONLY
    const resBankSession = await app.inject({
      method: "POST",
      url: "/api/treasury/accounts",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "BIAT-01",
        libelle_fr: "BIAT",
        type_compte: "BANQUE",
        banque_nom: "BIAT",
        rib_iban: "08001000123456789012",
        gestion_session_requise: true
      }
    });
    expect(resBankSession.statusCode).toBe(400);
    expect(resBankSession.json().code).toBe("ERR-TREAS-SESSION-CASH-ONLY");

    // Bank without rib_iban -> 400 ERR-TREAS-BANK-FIELDS-REQUIRED
    const resBankMissing = await app.inject({
      method: "POST",
      url: "/api/treasury/accounts",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "BIAT-02",
        libelle_fr: "BIAT",
        type_compte: "BANQUE"
      }
    });
    expect(resBankMissing.statusCode).toBe(400);
    expect(resBankMissing.json().code).toBe("ERR-TREAS-BANK-FIELDS-REQUIRED");

    // PATCH solde_courant_tnd -> 400 (read-only)
    const resPatchBal = await app.inject({
      method: "PATCH",
      url: `/api/treasury/accounts/${cash.id}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { solde_courant_tnd: "99999.000" }
    });
    expect(resPatchBal.statusCode).toBe(400);

    // Cross-tenant read -> 404
    const resCross = await app.inject({
      method: "GET",
      url: `/api/treasury/accounts/${cash.id}`,
      headers: headersFor(TENANT_B, USER_B)
    });
    expect(resCross.statusCode).toBe(404);
  });

  it("AC-PAY-04 & AC-PAY-07 & AC-PAY-08: VIREMENT with RS (990 + 10 = 1000), full settlement, cert update, cancel-validation blocked & receipt PDF", async () => {
    const { app, store, eventPublisher, customerId, inv1Id } = createTestContext();

    // Create BIAT account with 2000.000
    const resBank = await app.inject({
      method: "POST",
      url: "/api/treasury/accounts",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "BIAT-01",
        libelle_fr: "BIAT Principale",
        type_compte: "BANQUE",
        banque_nom: "BIAT",
        rib_iban: "08001000123456789012",
        solde_initial_tnd: "2000.000"
      }
    });
    const bank = resBank.json();

    // Record payment 990.000 + 10.000 RS = 1000.000 allocated to FAC-10
    const resPay = await app.inject({
      method: "POST",
      url: "/api/payments",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: customerId,
        date_reglement: "2026-06-15",
        mode_reglement: "VIREMENT",
        compte_tresorerie_id: bank.id,
        montant_encaisse_tnd: "990.000",
        reference_piece: "VIR-98765",
        withholding_tax: {
          taux_rs_pct: "1.00",
          assiette_type: "TTC",
          montant_assiette_tnd: "1000.000"
        },
        allocations: [{ facture_id: inv1Id, montant_impute_tnd: "1000.000" }]
      }
    });
    expect(resPay.statusCode).toBe(201);
    const payment = resPay.json();
    expect(payment.numero_reglement).toBe("REG-2026-00001");
    expect(payment.statut).toBe("ENCAISSE");
    expect(payment.montant_rs_tnd).toBe("10.000");
    expect(payment.montant_total_tnd).toBe("1000.000");
    expect(payment.montant_lettre_tnd).toBe("1000.000");
    expect(payment.solde_non_lettre_tnd).toBe("0.000");
    expect(payment.withholding_tax.statut_certificat).toBe("EN_ATTENTE");

    // Bank credited by 990.000 only (2990.000)
    const bankAfter = store.accounts.find((a) => a.id === bank.id)!;
    expect(bankAfter.solde_courant_tnd).toBe("2990.000");
    expect(store.movements).toHaveLength(1);
    expect(store.movements[0]?.montant_tnd).toBe("990.000");

    // Invoice settled & schedules paid
    const inv1 = store.invoices.get(inv1Id)!;
    expect(inv1.montant_regle_tnd).toBe("1000.000");
    expect(inv1.reliquat_tnd).toBe("0.000");
    expect(inv1.statut_reglement).toBe("REGLEE_TOTALEMENT");
    expect(inv1.echeancier.every((e) => e.statut === "REGLEE")).toBe(true);

    // Customer encours decremented by 1000.000 (2100 -> 1100)
    expect(store.customers.get(customerId)?.encours_consomme_tnd).toBe("1100.000");

    // Update RS certificate -> RECU
    const resCert = await app.inject({
      method: "PATCH",
      url: `/api/payments/${payment.id}/withholding-certificate`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        numero_certificat_rs: "CERT-RS-2026-44",
        date_certificat_rs: "2026-06-20"
      }
    });
    expect(resCert.statusCode).toBe(200);
    expect(resCert.json().withholding_tax.statut_certificat).toBe("RECU");
    expect(
      eventPublisher.events.some((e) => e.event_type === "commercial.payment.withholding_cert_received")
    ).toBe(true);

    // Invoice cancel-validation must be rejected -> 409 ERR-FAC-IMMUTABLE-USE-CREDIT-NOTE
    const resCancelVal = await app.inject({
      method: "POST",
      url: `/api/sales/invoices/${inv1Id}/cancel-validation`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { motif_annulation_validation: "Tentative annulation apres reglement" }
    });
    expect(resCancelVal.statusCode).toBe(409);
    expect(resCancelVal.json().code).toBe("ERR-FAC-IMMUTABLE-USE-CREDIT-NOTE");

    // Receipt PDF non-empty & valid PDF header
    const resPdf = await app.inject({
      method: "GET",
      url: `/api/payments/${payment.id}/receipt-pdf?lang=fr`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(resPdf.statusCode).toBe(200);
    expect(resPdf.headers["content-type"]).toContain("application/pdf");
    expect(resPdf.rawPayload.subarray(0, 4).toString("utf-8")).toBe("%PDF");
    expect(resPdf.rawPayload.length).toBeGreaterThan(500);
  });

  it("AC-PAY-05 & AC-PAY-06: multi-invoice 1:N, advance -> later match, deallocation & error guards", async () => {
    const { app, store, customerId, inv1Id, inv2Id, invDraftId } = createTestContext();

    const resCash = await app.inject({
      method: "POST",
      url: "/api/treasury/accounts",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "CAISSE-1",
        libelle_fr: "Caisse",
        type_compte: "CAISSE",
        solde_initial_tnd: "100.000"
      }
    });
    const cash = resCash.json();

    // 1. Advance without allocation (400.000)
    const resAdv = await app.inject({
      method: "POST",
      url: "/api/payments",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: customerId,
        date_reglement: "2026-06-15",
        mode_reglement: "ESPECES",
        compte_tresorerie_id: cash.id,
        montant_encaisse_tnd: "400.000",
        allocations: []
      }
    });
    expect(resAdv.statusCode).toBe(201);
    const adv = resAdv.json();
    expect(adv.solde_non_lettre_tnd).toBe("400.000");

    // 2. Match advance onto inv1 (400.000)
    const resMatch = await app.inject({
      method: "POST",
      url: `/api/payments/${adv.id}/allocations`,
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        allocations: [{ facture_id: inv1Id, montant_impute_tnd: "400.000" }]
      }
    });
    expect(resMatch.statusCode).toBe(200);
    expect(resMatch.json().solde_non_lettre_tnd).toBe("0.000");
    expect(store.invoices.get(inv1Id)?.statut_reglement).toBe("REGLEE_PARTIELLEMENT");
    expect(store.invoices.get(inv1Id)?.reliquat_tnd).toBe("600.000");

    // 3. Multi-invoice 1:N payment (800.000 -> 600 on inv1 + 200 on inv2)
    const resMulti = await app.inject({
      method: "POST",
      url: "/api/payments",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: customerId,
        date_reglement: "2026-06-16",
        mode_reglement: "ESPECES",
        compte_tresorerie_id: cash.id,
        montant_encaisse_tnd: "800.000",
        allocations: [
          { facture_id: inv1Id, montant_impute_tnd: "600.000" },
          { facture_id: inv2Id, montant_impute_tnd: "200.000" }
        ]
      }
    });
    expect(resMulti.statusCode).toBe(201);
    const multi = resMulti.json();
    expect(store.invoices.get(inv1Id)?.statut_reglement).toBe("REGLEE_TOTALEMENT");
    expect(store.invoices.get(inv2Id)?.reliquat_tnd).toBe("900.000");

    // 4. Deallocate inv2 allocation -> restores inv2 reliquat to 1100.000 & payment balance to 200.000
    const inv2Alloc = multi.allocations.find((a: { facture_id: string }) => a.facture_id === inv2Id);
    const resUnmatch = await app.inject({
      method: "DELETE",
      url: `/api/payments/${multi.id}/allocations/${inv2Alloc.id}`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { motif: "Erreur d'imputation facture client" }
    });
    expect(resUnmatch.statusCode).toBe(200);
    expect(resUnmatch.json().solde_non_lettre_tnd).toBe("200.000");
    expect(store.invoices.get(inv2Id)?.reliquat_tnd).toBe("1100.000");
    expect(store.invoices.get(inv2Id)?.statut_reglement).toBe("NON_REGLEE");

    // 5. Reject over-allocation and draft invoice
    const resOver = await app.inject({
      method: "POST",
      url: `/api/payments/${multi.id}/allocations`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { allocations: [{ facture_id: inv2Id, montant_impute_tnd: "500.000" }] }
    });
    expect(resOver.statusCode).toBe(400);
    expect(resOver.json().code).toBe("ERR-PAY-ALLOCATION-EXCEEDS-BALANCE");

    const resDraft = await app.inject({
      method: "POST",
      url: `/api/payments/${multi.id}/allocations`,
      headers: headersFor(TENANT_A, USER_A),
      payload: { allocations: [{ facture_id: invDraftId, montant_impute_tnd: "100.000" }] }
    });
    expect(resDraft.statusCode).toBe(400);
    expect(resDraft.json().code).toBe("ERR-PAY-INVOICE-NOT-ELIGIBLE");
  });

  it("AC-PAY-02, AC-PAY-03 & CHEQUE EN_PORTEFEUILLE + cross-tenant isolation", async () => {
    const { app, store, customerId, inv2Id } = createTestContext();

    // Cash account requiring session -> 409 ERR-CASH-NO-OPEN-SESSION
    const resPos = await app.inject({
      method: "POST",
      url: "/api/treasury/accounts",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "CAISSE-POS",
        libelle_fr: "Caisse POS",
        type_compte: "CAISSE",
        gestion_session_requise: true
      }
    });
    const pos = resPos.json();
    const resNoSess = await app.inject({
      method: "POST",
      url: "/api/payments",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: customerId,
        date_reglement: "2026-06-15",
        mode_reglement: "ESPECES",
        compte_tresorerie_id: pos.id,
        montant_encaisse_tnd: "100.000"
      }
    });
    expect(resNoSess.statusCode).toBe(409);
    expect(resNoSess.json().code).toBe("ERR-CASH-NO-OPEN-SESSION");

    // Cash ceiling BLOCAGE
    const resSimple = await app.inject({
      method: "POST",
      url: "/api/treasury/accounts",
      headers: headersFor(TENANT_A, USER_A),
      payload: { code: "CAISSE-S", libelle_fr: "Simple", type_compte: "CAISSE" }
    });
    const simple = resSimple.json();
    store.paramsByTenant.set(TENANT_A, {
      plafond_especes_tnd: "5000.000",
      plafond_especes_mode: "BLOCAGE",
      rs_taux_defaut_pct: "1.00",
      rs_assiette_defaut: "TTC",
      encours_liberation_cheque_traite: "A_LA_RECEPTION",
      politique_traitement_impaye: "SUIVI_PIECE"
    });
    const resBlocked = await app.inject({
      method: "POST",
      url: "/api/payments",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: customerId,
        date_reglement: "2026-06-15",
        mode_reglement: "ESPECES",
        compte_tresorerie_id: simple.id,
        montant_encaisse_tnd: "5500.000"
      }
    });
    expect(resBlocked.statusCode).toBe(400);
    expect(resBlocked.json().code).toBe("ERR-PAY-CASH-LIMIT-EXCEEDED");

    // CHEQUE -> EN_PORTEFEUILLE, no bank credit
    const resChq = await app.inject({
      method: "POST",
      url: "/api/payments",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: customerId,
        date_reglement: "2026-06-15",
        mode_reglement: "CHEQUE",
        reference_piece: "CHQ-10045",
        banque_emettrice: "STB",
        montant_encaisse_tnd: "1100.000",
        allocations: [{ facture_id: inv2Id, montant_impute_tnd: "1100.000" }]
      }
    });
    expect(resChq.statusCode).toBe(201);
    const chq = resChq.json();
    expect(chq.statut).toBe("EN_PORTEFEUILLE");
    expect(chq.compte_tresorerie_id).toBeNull();
    expect(store.movements).toHaveLength(0);

    // Cross-tenant read payment -> 404
    const resCrossPay = await app.inject({
      method: "GET",
      url: `/api/payments/${chq.id}`,
      headers: headersFor(TENANT_B, USER_B)
    });
    expect(resCrossPay.statusCode).toBe(404);
  });

  it("Exposes TTC hors timbre, timbre_fiscal & montant_rs_deja_retenu_tnd and accepts manual RS (0.000 then 11.900)", async () => {
    const { app, store, customerId } = createTestContext();

    const invTypeId = crypto.randomUUID();
    store.invoices.set(invTypeId, {
      id: invTypeId,
      tenant_id: TENANT_A,
      client_id: customerId,
      reference_facture: "FAC-2026-RS01",
      date_facture: new Date("2026-06-10T00:00:00.000Z"),
      date_echeance: new Date("2026-07-10T00:00:00.000Z"),
      montant_ht: "1000.000",
      timbre_fiscal: "1.000",
      montant_ttc: "1191.000",
      net_a_payer_ttc: "1191.000",
      montant_avoirs_tnd: "0.000",
      montant_regle_tnd: "0.000",
      reliquat_tnd: "1191.000",
      statut_facture: "VALIDEE",
      statut_reglement: "NON_REGLEE",
      modalite_paiement: {
        id: crypto.randomUUID(),
        code: "VIR30",
        libelle_fr: "Virement 30j",
        mode_reglement: "VIREMENT",
        taux_rs_defaut: "1.00"
      },
      echeancier: [
        {
          id: crypto.randomUUID(),
          numero_tranche: 1,
          date_echeance: new Date("2026-07-10T00:00:00.000Z"),
          montant_tnd: "1191.000",
          montant_regle_tnd: "0.000",
          statut: "EN_ATTENTE"
        }
      ]
    });

    const resBank = await app.inject({
      method: "POST",
      url: "/api/treasury/accounts",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        code: "BNK-RS",
        libelle_fr: "Banque RS",
        type_compte: "BANQUE",
        banque_nom: "BIAT",
        rib_iban: "08101000123456789012"
      }
    });
    const bank = resBank.json();

    // 1. Check exposed fields on unpaid invoices endpoint
    const resUnpaidBefore = await app.inject({
      method: "GET",
      url: `/api/payments/customers/${customerId}/unpaid-invoices`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(resUnpaidBefore.statusCode).toBe(200);
    const invBefore = resUnpaidBefore
      .json()
      .invoices.find((i: { id: string }) => i.id === invTypeId);
    expect(invBefore).toBeDefined();
    expect(invBefore.montant_ht).toBe("1000.000");
    expect(invBefore.timbre_fiscal).toBe("1.000");
    expect(invBefore.total_ttc_hors_timbre_tnd).toBe("1190.000");
    expect(invBefore.net_a_payer_ttc).toBe("1191.000");
    expect(invBefore.reliquat_tnd).toBe("1191.000");
    expect(invBefore.base_rs_deja_retenue_tnd).toBe("0.000");
    expect(invBefore.montant_rs_deja_retenu_tnd).toBe("0.000");

    // 2. Tranche 1: 500.000 imputed with RS = 0.000 (withholding_tax: null)
    const resT1 = await app.inject({
      method: "POST",
      url: "/api/payments",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: customerId,
        date_reglement: "2026-06-15",
        mode_reglement: "VIREMENT",
        compte_tresorerie_id: bank.id,
        reference_piece: "VIR-RS-T1",
        montant_encaisse_tnd: "500.000",
        withholding_tax: null,
        allocations: [{ facture_id: invTypeId, montant_impute_tnd: "500.000" }]
      }
    });
    expect(resT1.statusCode).toBe(201);
    expect(resT1.json().montant_rs_tnd).toBe("0.000");
    expect(store.invoices.get(invTypeId)?.reliquat_tnd).toBe("691.000");

    // Verify base_rs_deja_retenue_tnd remains 0.000 after first payment without RS
    const resUnpaidAfterT1 = await app.inject({
      method: "GET",
      url: `/api/payments/customers/${customerId}/unpaid-invoices`,
      headers: headersFor(TENANT_A, USER_A)
    });
    expect(resUnpaidAfterT1.statusCode).toBe(200);
    const invAfterT1 = resUnpaidAfterT1
      .json()
      .invoices.find((i: { id: string }) => i.id === invTypeId);
    expect(invAfterT1.reliquat_tnd).toBe("691.000");
    expect(invAfterT1.base_rs_deja_retenue_tnd).toBe("0.000");
    expect(invAfterT1.montant_rs_deja_retenu_tnd).toBe("0.000");

    // 3. Tranche 2: 691.000 balance with full remaining RS base = 1190.000 -> RS = 11.900 (Encaissé = 679.100)
    const resT2 = await app.inject({
      method: "POST",
      url: "/api/payments",
      headers: headersFor(TENANT_A, USER_A),
      payload: {
        client_id: customerId,
        date_reglement: "2026-06-25",
        mode_reglement: "VIREMENT",
        compte_tresorerie_id: bank.id,
        reference_piece: "VIR-RS-T2",
        montant_encaisse_tnd: "679.100",
        withholding_tax: {
          taux_rs_pct: "1.00",
          assiette_type: "TTC",
          montant_assiette_tnd: "1190.000",
          montant_rs_tnd: "11.900"
        },
        allocations: [{ facture_id: invTypeId, montant_impute_tnd: "691.000" }]
      }
    });
    expect(resT2.statusCode).toBe(201);
    const t2 = resT2.json();
    expect(t2.montant_encaisse_tnd).toBe("679.100");
    expect(t2.montant_rs_tnd).toBe("11.900");
    expect(t2.montant_total_tnd).toBe("691.000");
    expect(store.invoices.get(invTypeId)?.reliquat_tnd).toBe("0.000");
    expect(store.invoices.get(invTypeId)?.statut_reglement).toBe("REGLEE_TOTALEMENT");
  });

  it("Computes base_rs_deja_retenue_tnd and montant_rs_deja_retenu_tnd accurately across mono-invoice and multi-invoice RS payments", () => {
    const invA = crypto.randomUUID();
    const invB = crypto.randomUUID();

    // Mono-invoice payment: 100% attributed to invA
    const mono = computeInvoiceWithholdingContribution({
      invoiceId: invA,
      withholdingAssietteMillimes: 1_190_000n,
      withholdingRsMillimes: 11_900n,
      paymentAllocations: [
        { facture_id: invA, statut: "ACTIF", montant_impute_millimes: 500_000n }
      ],
      isRetainedAfterBounce: false
    });
    expect(millimesBigIntToTnd(mono.baseRsMillimes)).toBe("1190.000");
    expect(millimesBigIntToTnd(mono.rsMillimes)).toBe("11.900");

    // Multi-invoice payment (1000.000 on invA + 500.000 on invB, total assiette 1500.000, RS 15.000)
    const allocs = [
      { facture_id: invA, statut: "ACTIF" as const, montant_impute_millimes: 1_000_000n },
      { facture_id: invB, statut: "ACTIF" as const, montant_impute_millimes: 500_000n }
    ];
    const multiA = computeInvoiceWithholdingContribution({
      invoiceId: invA,
      withholdingAssietteMillimes: 1_500_000n,
      withholdingRsMillimes: 15_000n,
      paymentAllocations: allocs,
      isRetainedAfterBounce: false
    });
    const multiB = computeInvoiceWithholdingContribution({
      invoiceId: invB,
      withholdingAssietteMillimes: 1_500_000n,
      withholdingRsMillimes: 15_000n,
      paymentAllocations: allocs,
      isRetainedAfterBounce: false
    });
    expect(millimesBigIntToTnd(multiA.baseRsMillimes)).toBe("1000.000");
    expect(millimesBigIntToTnd(multiA.rsMillimes)).toBe("10.000");
    expect(millimesBigIntToTnd(multiB.baseRsMillimes)).toBe("500.000");
    expect(millimesBigIntToTnd(multiB.rsMillimes)).toBe("5.000");
  });
});
