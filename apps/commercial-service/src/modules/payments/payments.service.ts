import crypto from "node:crypto";
import { amountToWordsTnd, halfUpDiv } from "@repo/domain";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import { generatePaymentReceiptPdfBuffer } from "../../lib/payment-receipt-pdf.js";
import type { TenantContext } from "../../middlewares/tenantContext.js";
import {
  millimesBigIntToTnd,
  percentStringToBpsBigInt,
  tndToMillimesBigInt,
  type CustomerPaymentRecord,
  type PaymentsKpiSummary,
  type PaymentsRepository,
  type UnpaidInvoiceRecord
} from "./payments.repository.js";
import type {
  AllocatePaymentBody,
  CancelPaymentBody,
  CreatePaymentBody,
  DeallocatePaymentBody,
  ListPaymentsQuery,
  UpdateWithholdingCertificateBody
} from "./payments.schema.js";

function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseIsoDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export interface CustomerPaymentDto {
  id: string;
  tenant_id: string;
  numero_reglement: string;
  exercice_comptable: number;
  client_id: string;
  client: CustomerPaymentRecord["client"];
  date_reglement: string;
  mode_reglement: CustomerPaymentRecord["mode_reglement"];
  compte_tresorerie_id: string | null;
  compte: CustomerPaymentRecord["compte"];
  session_caisse_id: string | null;
  montant_encaisse_tnd: string;
  montant_rs_tnd: string;
  montant_total_tnd: string;
  montant_lettre_tnd: string;
  solde_non_lettre_tnd: string;
  reference_piece: string | null;
  banque_emettrice: string | null;
  tireur: string | null;
  date_echeance_piece: string | null;
  statut: CustomerPaymentRecord["statut"];
  alerte_plafond_especes: boolean;
  encours_libere_tnd: string;
  date_encaissement: string | null;
  motif_rejet_id: string | null;
  motif_rejet: string | null;
  date_rejet: string | null;
  frais_rejet_tnd: string | null;
  notes: string | null;
  montant_lettres_fr: string | null;
  montant_lettres_ar: string | null;
  withholding_tax: {
    id: string;
    taux_rs_pct: string;
    assiette_type: "TTC" | "HT";
    montant_assiette_tnd: string;
    montant_rs_tnd: string;
    numero_certificat_rs: string | null;
    date_certificat_rs: string | null;
    statut_certificat: "EN_ATTENTE" | "RECU";
  } | null;
  allocations: Array<{
    id: string;
    facture_id: string;
    facture_reference: string;
    facture_date: string;
    facture_echeance: string;
    facture_net_a_payer_ttc: string;
    facture_reliquat_tnd: string;
    echeance_id: string | null;
    montant_impute_tnd: string;
    date_lettrage: string;
    statut: "ACTIF" | "ANNULE";
    cancelled_at: string | null;
    cancelled_by: string | null;
    motif_annulation: string | null;
  }>;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  version_lock: number;
}

export interface PaginatedPaymentsResult {
  data: CustomerPaymentDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
  kpis: PaymentsKpiSummary;
}

export interface CustomerUnpaidSummaryDto {
  customer: CustomerPaymentRecord["client"];
  invoices: Array<{
    id: string;
    reference_facture: string;
    date_facture: string;
    date_echeance: string;
    echue: boolean;
    jours_retard: number;
    montant_ht: string;
    montant_ttc: string;
    net_a_payer_ttc: string;
    montant_avoirs_tnd: string;
    montant_regle_tnd: string;
    reliquat_tnd: string;
    statut_reglement: UnpaidInvoiceRecord["statut_reglement"];
    modalite_paiement: UnpaidInvoiceRecord["modalite_paiement"];
    echeancier: Array<{
      id: string;
      numero_tranche: number;
      date_echeance: string;
      montant_tnd: string;
      montant_regle_tnd: string;
      statut: string;
    }>;
  }>;
  advances: CustomerPaymentDto[];
  total_unpaid_tnd: string;
  total_overdue_tnd: string;
  total_advances_tnd: string;
}

function toPaymentDto(record: CustomerPaymentRecord): CustomerPaymentDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    numero_reglement: record.numero_reglement,
    exercice_comptable: record.exercice_comptable,
    client_id: record.client_id,
    client: record.client,
    date_reglement: formatIsoDate(record.date_reglement),
    mode_reglement: record.mode_reglement,
    compte_tresorerie_id: record.compte_tresorerie_id,
    compte: record.compte,
    session_caisse_id: record.session_caisse_id,
    montant_encaisse_tnd: record.montant_encaisse_tnd,
    montant_rs_tnd: record.montant_rs_tnd,
    montant_total_tnd: record.montant_total_tnd,
    montant_lettre_tnd: record.montant_lettre_tnd,
    solde_non_lettre_tnd: record.solde_non_lettre_tnd,
    reference_piece: record.reference_piece,
    banque_emettrice: record.banque_emettrice,
    tireur: record.tireur,
    date_echeance_piece: record.date_echeance_piece
      ? formatIsoDate(record.date_echeance_piece)
      : null,
    statut: record.statut,
    alerte_plafond_especes: record.alerte_plafond_especes,
    encours_libere_tnd: record.encours_libere_tnd,
    date_encaissement: record.date_encaissement ? formatIsoDate(record.date_encaissement) : null,
    motif_rejet_id: record.motif_rejet_id,
    motif_rejet: record.motif_rejet,
    date_rejet: record.date_rejet ? formatIsoDate(record.date_rejet) : null,
    frais_rejet_tnd: record.frais_rejet_tnd,
    notes: record.notes,
    montant_lettres_fr: record.montant_lettres_fr,
    montant_lettres_ar: record.montant_lettres_ar,
    withholding_tax: record.withholding_tax
      ? {
          id: record.withholding_tax.id,
          taux_rs_pct: record.withholding_tax.taux_rs_pct,
          assiette_type: record.withholding_tax.assiette_type,
          montant_assiette_tnd: record.withholding_tax.montant_assiette_tnd,
          montant_rs_tnd: record.withholding_tax.montant_rs_tnd,
          numero_certificat_rs: record.withholding_tax.numero_certificat_rs,
          date_certificat_rs: record.withholding_tax.date_certificat_rs
            ? formatIsoDate(record.withholding_tax.date_certificat_rs)
            : null,
          statut_certificat: record.withholding_tax.statut_certificat
        }
      : null,
    allocations: record.allocations.map((al) => ({
      id: al.id,
      facture_id: al.facture_id,
      facture_reference: al.facture_reference,
      facture_date: formatIsoDate(al.facture_date),
      facture_echeance: formatIsoDate(al.facture_echeance),
      facture_net_a_payer_ttc: al.facture_net_a_payer_ttc,
      facture_reliquat_tnd: al.facture_reliquat_tnd,
      echeance_id: al.echeance_id,
      montant_impute_tnd: al.montant_impute_tnd,
      date_lettrage: al.date_lettrage.toISOString(),
      statut: al.statut,
      cancelled_at: al.cancelled_at ? al.cancelled_at.toISOString() : null,
      cancelled_by: al.cancelled_by,
      motif_annulation: al.motif_annulation
    })),
    created_at: record.created_at.toISOString(),
    created_by: record.created_by,
    updated_at: record.updated_at.toISOString(),
    updated_by: record.updated_by,
    version_lock: record.version_lock
  };
}

export class PaymentsService {
  constructor(
    private readonly repository: PaymentsRepository,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  async list(ctx: TenantContext, query: ListPaymentsQuery): Promise<PaginatedPaymentsResult> {
    const search = query.search ?? query.q;
    const { items, total, kpis } = await this.repository.list(ctx.tenantId, {
      page: query.page,
      limit: query.limit,
      ...(search !== undefined ? { search } : {}),
      ...(query.client_id !== undefined ? { client_id: query.client_id } : {}),
      ...(query.compte_tresorerie_id !== undefined
        ? { compte_tresorerie_id: query.compte_tresorerie_id }
        : {}),
      ...(query.mode_reglement !== undefined ? { mode_reglement: query.mode_reglement } : {}),
      ...(query.statut !== undefined ? { statut: query.statut } : {}),
      ...(query.has_unallocated_balance !== undefined
        ? { has_unallocated_balance: query.has_unallocated_balance }
        : {}),
      ...(query.withholding_cert_status !== undefined
        ? { withholding_cert_status: query.withholding_cert_status }
        : {}),
      ...(query.date_debut !== undefined ? { date_debut: query.date_debut } : {}),
      ...(query.date_fin !== undefined ? { date_fin: query.date_fin } : {})
    });

    return {
      data: items.map(toPaymentDto),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.limit))
      },
      kpis
    };
  }

  async getById(ctx: TenantContext, id: string): Promise<CustomerPaymentDto> {
    const record = await this.repository.findById(ctx.tenantId, id);
    if (!record) {
      throw new AppError(404, "NOT_FOUND", "Règlement introuvable");
    }
    return toPaymentDto(record);
  }

  async getCustomerUnpaidInvoices(
    ctx: TenantContext,
    customerId: string
  ): Promise<CustomerUnpaidSummaryDto> {
    const summary = await this.repository.getCustomerUnpaidSummary(ctx.tenantId, customerId);
    if (!summary) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }

    const today = new Date();
    const todayUtcMs = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());

    let totalUnpaid = 0n;
    let totalOverdue = 0n;
    let totalAdvances = 0n;

    const invoices = summary.invoices.map((inv) => {
      const dueMs = Date.UTC(
        inv.date_echeance.getUTCFullYear(),
        inv.date_echeance.getUTCMonth(),
        inv.date_echeance.getUTCDate()
      );
      const diffDays = Math.floor((todayUtcMs - dueMs) / 86_400_000);
      const echue = diffDays > 0;
      const rel = tndToMillimesBigInt(inv.reliquat_tnd);
      totalUnpaid += rel;
      if (echue) totalOverdue += rel;

      return {
        id: inv.id,
        reference_facture: inv.reference_facture,
        date_facture: formatIsoDate(inv.date_facture),
        date_echeance: formatIsoDate(inv.date_echeance),
        echue,
        jours_retard: echue ? diffDays : 0,
        montant_ht: inv.montant_ht,
        montant_ttc: inv.montant_ttc,
        net_a_payer_ttc: inv.net_a_payer_ttc,
        montant_avoirs_tnd: inv.montant_avoirs_tnd,
        montant_regle_tnd: inv.montant_regle_tnd,
        reliquat_tnd: inv.reliquat_tnd,
        statut_reglement: inv.statut_reglement,
        modalite_paiement: inv.modalite_paiement,
        echeancier: inv.echeancier.map((tr) => ({
          id: tr.id,
          numero_tranche: tr.numero_tranche,
          date_echeance: formatIsoDate(tr.date_echeance),
          montant_tnd: tr.montant_tnd,
          montant_regle_tnd: tr.montant_regle_tnd,
          statut: tr.statut
        }))
      };
    });

    const advances = summary.advances.map((adv) => {
      totalAdvances += tndToMillimesBigInt(adv.solde_non_lettre_tnd);
      return toPaymentDto(adv);
    });

    return {
      customer: summary.customer,
      invoices,
      advances,
      total_unpaid_tnd: millimesBigIntToTnd(totalUnpaid),
      total_overdue_tnd: millimesBigIntToTnd(totalOverdue),
      total_advances_tnd: millimesBigIntToTnd(totalAdvances)
    };
  }

  async create(ctx: TenantContext, body: CreatePaymentBody): Promise<CustomerPaymentDto> {
    const [customer, runtimeParams] = await Promise.all([
      this.repository.findCustomer(ctx.tenantId, body.client_id),
      this.repository.getRuntimeParameters(ctx.tenantId)
    ]);

    if (!customer) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }

    const dateReglement = parseIsoDate(body.date_reglement);
    const exerciceComptable = dateReglement.getUTCFullYear();
    const montantEncaisseMillimes = tndToMillimesBigInt(body.montant_encaisse_tnd);

    // 1. Mode-specific validations
    let compteTresorerieId: string | null = null;
    let initialStatus: "ENCAISSE" | "EN_PORTEFEUILLE" = "ENCAISSE";
    let alertePlafondEspeces = false;
    let dateEncaissement: Date | null = null;

    if (body.mode_reglement === "ESPECES") {
      if (!body.compte_tresorerie_id) {
        throw new AppError(
          400,
          "ERR-PAY-ACCOUNT-TYPE-MISMATCH",
          "Un compte de trésorerie de type CAISSE est obligatoire pour un règlement en espèces"
        );
      }
      const account = await this.repository.findAccount(ctx.tenantId, body.compte_tresorerie_id);
      if (!account) {
        throw new AppError(404, "NOT_FOUND", "Compte de trésorerie introuvable");
      }
      if (account.statut !== "ACTIF" || account.type_compte !== "CAISSE") {
        throw new AppError(
          400,
          "ERR-PAY-ACCOUNT-TYPE-MISMATCH",
          "Le compte sélectionné doit être un compte CAISSE actif"
        );
      }
      if (account.gestion_session_requise) {
        throw new AppError(
          409,
          "ERR-CASH-NO-OPEN-SESSION",
          "Une session de caisse ouverte est obligatoire pour encaisser sur ce compte"
        );
      }

      const plafondMillimes = tndToMillimesBigInt(runtimeParams.plafond_especes_tnd);
      if (plafondMillimes > 0n && montantEncaisseMillimes > plafondMillimes) {
        if (runtimeParams.plafond_especes_mode === "BLOCAGE") {
          throw new AppError(
            400,
            "ERR-PAY-CASH-LIMIT-EXCEEDED",
            `Le montant en espèces dépasse le plafond autorisé (${runtimeParams.plafond_especes_tnd} TND)`
          );
        }
        alertePlafondEspeces = true;
      }

      compteTresorerieId = account.id;
      initialStatus = "ENCAISSE";
      dateEncaissement = dateReglement;
    } else if (body.mode_reglement === "VIREMENT") {
      if (!body.compte_tresorerie_id) {
        throw new AppError(
          400,
          "ERR-PAY-ACCOUNT-TYPE-MISMATCH",
          "Un compte de trésorerie de type BANQUE est obligatoire pour un virement"
        );
      }
      const account = await this.repository.findAccount(ctx.tenantId, body.compte_tresorerie_id);
      if (!account) {
        throw new AppError(404, "NOT_FOUND", "Compte de trésorerie introuvable");
      }
      if (account.statut !== "ACTIF" || account.type_compte !== "BANQUE") {
        throw new AppError(
          400,
          "ERR-PAY-ACCOUNT-TYPE-MISMATCH",
          "Le compte sélectionné doit être un compte BANQUE actif"
        );
      }
      if (!body.reference_piece?.trim()) {
        throw new AppError(
          400,
          "ERR-PAY-PIECE-REF-REQUIRED",
          "La référence du virement est obligatoire"
        );
      }
      compteTresorerieId = account.id;
      initialStatus = "ENCAISSE";
      dateEncaissement = dateReglement;
    } else if (body.mode_reglement === "CHEQUE") {
      if (!body.reference_piece?.trim() || !body.banque_emettrice?.trim()) {
        throw new AppError(
          400,
          "ERR-PAY-PIECE-REF-REQUIRED",
          "Le numéro de chèque et la banque émettrice sont obligatoires"
        );
      }
      compteTresorerieId = null;
      initialStatus = "EN_PORTEFEUILLE";
    } else {
      // EFFET_TRAITE
      if (
        !body.reference_piece?.trim() ||
        !body.banque_emettrice?.trim() ||
        !body.date_echeance_piece
      ) {
        throw new AppError(
          400,
          "ERR-PAY-PIECE-REF-REQUIRED",
          "Le numéro de traite, la banque émettrice et la date d'échéance sont obligatoires"
        );
      }
      compteTresorerieId = null;
      initialStatus = "EN_PORTEFEUILLE";
    }

    // 2. Withholding Tax (RS) exact BigInt computation
    let montantRsMillimes = 0n;
    let withholdingTaxData: {
      taux_rs_pct: string;
      assiette_type: "TTC" | "HT";
      montant_assiette_tnd: string;
      montant_rs_tnd: string;
      numero_certificat_rs: string | null;
      date_certificat_rs: Date | null;
      statut_certificat: "EN_ATTENTE" | "RECU";
    } | null = null;

    if (body.withholding_tax) {
      const wt = body.withholding_tax;
      const assietteMillimes = tndToMillimesBigInt(wt.montant_assiette_tnd);
      const tauxBps = percentStringToBpsBigInt(wt.taux_rs_pct);
      const computedRs = halfUpDiv(assietteMillimes * tauxBps, 10_000n);
      montantRsMillimes = wt.montant_rs_tnd
        ? tndToMillimesBigInt(wt.montant_rs_tnd)
        : computedRs;

      if (montantRsMillimes <= 0n) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          "Le montant de la retenue à la source doit être strictement positif"
        );
      }

      const certNum = wt.numero_certificat_rs?.trim() || null;
      const certDate = wt.date_certificat_rs ? parseIsoDate(wt.date_certificat_rs) : null;
      const hasCert = Boolean(certNum && certDate);

      withholdingTaxData = {
        taux_rs_pct: wt.taux_rs_pct,
        assiette_type: wt.assiette_type,
        montant_assiette_tnd: wt.montant_assiette_tnd,
        montant_rs_tnd: millimesBigIntToTnd(montantRsMillimes),
        numero_certificat_rs: certNum,
        date_certificat_rs: certDate,
        statut_certificat: hasCert ? "RECU" : "EN_ATTENTE"
      };
    }

    const montantTotalMillimes = montantEncaisseMillimes + montantRsMillimes;

    // 3. Encours liberation policy
    const releaseNow =
      initialStatus === "ENCAISSE" ||
      runtimeParams.encours_liberation_cheque_traite === "A_LA_RECEPTION";
    const encoursLibereMillimes = releaseNow ? montantTotalMillimes : 0n;

    // 4. Amount in words FR & AR via @repo/fiscal-tn
    const montantLettresFr = amountToWordsTnd(Number(montantEncaisseMillimes), "fr");
    const montantLettresAr = amountToWordsTnd(Number(montantEncaisseMillimes), "ar");

    const created = await this.repository.createPaymentAtomic({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      exerciceComptable,
      clientId: customer.id,
      dateReglement,
      modeReglement: body.mode_reglement,
      compteTresorerieId,
      sessionCaisseId: null,
      montantEncaisseMillimes,
      montantRsMillimes,
      montantTotalMillimes,
      referencePiece: body.reference_piece?.trim() || null,
      banqueEmettrice: body.banque_emettrice?.trim() || null,
      tireur:
        body.tireur?.trim() ||
        (body.mode_reglement === "CHEQUE" || body.mode_reglement === "EFFET_TRAITE"
          ? customer.raison_sociale
          : null),
      dateEcheancePiece: body.date_echeance_piece ? parseIsoDate(body.date_echeance_piece) : null,
      statut: initialStatus,
      alertePlafondEspeces,
      encoursLibereMillimes,
      dateEncaissement,
      notes: body.notes?.trim() || null,
      montantLettresFr,
      montantLettresAr,
      withholdingTax: withholdingTaxData,
      allocations: body.allocations.map((al) => ({
        facture_id: al.facture_id,
        echeance_id: al.echeance_id ?? null,
        montant_impute_millimes: tndToMillimesBigInt(al.montant_impute_tnd)
      }))
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.payment.recorded",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        payment_id: created.id,
        numero_reglement: created.numero_reglement,
        customer_id: created.client_id,
        mode_reglement: created.mode_reglement,
        statut: initialStatus,
        compte_tresorerie_id: created.compte_tresorerie_id,
        session_caisse_id: created.session_caisse_id,
        montant_encaisse_tnd: created.montant_encaisse_tnd,
        montant_rs_tnd: created.montant_rs_tnd,
        montant_total_tnd: created.montant_total_tnd,
        montant_lettre_tnd: created.montant_lettre_tnd,
        solde_non_lettre_tnd: created.solde_non_lettre_tnd,
        alerte_plafond_especes: created.alerte_plafond_especes,
        date_reglement: formatIsoDate(created.date_reglement)
      }
    });

    if (created.allocations.length > 0) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "commercial.payment.allocated",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: ctx.tenantId,
        user_id: ctx.userId,
        correlation_id: ctx.correlationId,
        payload: {
          payment_id: created.id,
          numero_reglement: created.numero_reglement,
          customer_id: created.client_id,
          solde_non_lettre_tnd: created.solde_non_lettre_tnd,
          allocations: created.allocations.map((al) => ({
            allocation_id: al.id,
            invoice_id: al.facture_id,
            montant_impute_tnd: al.montant_impute_tnd
          }))
        }
      });
    }

    return toPaymentDto(created);
  }

  async allocate(
    ctx: TenantContext,
    paymentId: string,
    body: AllocatePaymentBody
  ): Promise<CustomerPaymentDto> {
    const { payment, createdAllocations } = await this.repository.allocatePaymentAtomic({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      paymentId,
      allocations: body.allocations.map((al) => ({
        facture_id: al.facture_id,
        echeance_id: al.echeance_id ?? null,
        montant_impute_millimes: tndToMillimesBigInt(al.montant_impute_tnd)
      }))
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.payment.allocated",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        payment_id: payment.id,
        numero_reglement: payment.numero_reglement,
        customer_id: payment.client_id,
        solde_non_lettre_tnd: payment.solde_non_lettre_tnd,
        allocations: createdAllocations
      }
    });

    return toPaymentDto(payment);
  }

  async deallocate(
    ctx: TenantContext,
    paymentId: string,
    allocationId: string,
    body: DeallocatePaymentBody
  ): Promise<CustomerPaymentDto> {
    const { payment, deallocated } = await this.repository.deallocatePaymentAtomic({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      paymentId,
      allocationId,
      motif: body.motif.trim()
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.payment.deallocated",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        payment_id: payment.id,
        allocation_id: deallocated.allocation_id,
        invoice_id: deallocated.invoice_id,
        customer_id: payment.client_id,
        montant_desimpute_tnd: deallocated.montant_desimpute_tnd,
        motif: body.motif.trim()
      }
    });

    return toPaymentDto(payment);
  }

  async updateWithholdingCertificate(
    ctx: TenantContext,
    paymentId: string,
    body: UpdateWithholdingCertificateBody
  ): Promise<CustomerPaymentDto> {
    const updated = await this.repository.updateWithholdingCertificate(
      ctx.tenantId,
      paymentId,
      ctx.userId,
      body.numero_certificat_rs.trim(),
      parseIsoDate(body.date_certificat_rs)
    );

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.payment.withholding_cert_received",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        payment_id: updated.id,
        numero_reglement: updated.numero_reglement,
        customer_id: updated.client_id,
        montant_rs_tnd: updated.montant_rs_tnd,
        numero_certificat_rs: body.numero_certificat_rs.trim(),
        date_certificat_rs: body.date_certificat_rs
      }
    });

    return toPaymentDto(updated);
  }

  async cancel(
    ctx: TenantContext,
    paymentId: string,
    body: CancelPaymentBody
  ): Promise<CustomerPaymentDto> {
    const cancelled = await this.repository.cancelPaymentAtomic({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      paymentId,
      motif: body.motif.trim()
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.payment.cancelled",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        payment_id: cancelled.id,
        numero_reglement: cancelled.numero_reglement,
        customer_id: cancelled.client_id,
        motif: body.motif.trim(),
        cancelled_at: new Date().toISOString()
      }
    });

    return toPaymentDto(cancelled);
  }

  async getReceiptPdf(
    ctx: TenantContext,
    paymentId: string,
    lang: "fr" | "ar" = "fr"
  ): Promise<{ filename: string; buffer: Buffer }> {
    const record = await this.repository.findById(ctx.tenantId, paymentId);
    if (!record) {
      throw new AppError(404, "NOT_FOUND", "Règlement introuvable");
    }
    const dto = toPaymentDto(record);
    const buffer = await generatePaymentReceiptPdfBuffer(dto, lang);
    return {
      filename: `recu-${dto.numero_reglement}.pdf`,
      buffer
    };
  }
}
