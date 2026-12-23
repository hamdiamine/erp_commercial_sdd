import crypto from "node:crypto";
import {
  createEmptyLinkedDocuments,
  type LinkedDocumentsGroup
} from "../../lib/document-links.js";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import { generateBankRemittancePdfBuffer } from "../../lib/bank-remittance-pdf.js";
import type { TenantContext } from "../../middlewares/tenantContext.js";
import { tndToMillimesBigInt } from "../payments/payments.repository.js";
import type {
  BankRemittanceRecord,
  PortfolioKpis,
  PortfolioPaymentRecord,
  TreasuryRemittancesRepository
} from "./treasury-remittances.repository.js";
import type {
  BatchClearRemittanceBody,
  CreateRemittanceBody,
  ListPortfolioQuery,
  ListRemittancesQuery
} from "./treasury-remittances.schema.js";

function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseIsoDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export interface PortfolioPaymentDto {
  id: string;
  tenant_id: string;
  numero_reglement: string;
  exercice_comptable: number;
  client_id: string;
  client: PortfolioPaymentRecord["client"];
  date_reglement: string;
  mode_reglement: PortfolioPaymentRecord["mode_reglement"];
  compte_tresorerie_id: string | null;
  compte: PortfolioPaymentRecord["compte"];
  montant_encaisse_tnd: string;
  montant_rs_tnd: string;
  montant_total_tnd: string;
  reference_piece: string | null;
  banque_emettrice: string | null;
  tireur: string | null;
  date_echeance_piece: string | null;
  statut: PortfolioPaymentRecord["statut"];
  date_encaissement: string | null;
  politique_impaye_appliquee: PortfolioPaymentRecord["politique_impaye_appliquee"];
  reliquat_impaye_tnd: string;
  nb_rejets: number;
  motif_rejet: string | null;
  date_rejet: string | null;
  frais_rejet_tnd: string;
  withholding_tax: PortfolioPaymentRecord["withholding_tax"];
  active_remittance: PortfolioPaymentRecord["active_remittance"];
  version_lock: number;
}

export interface BankRemittanceDto {
  id: string;
  tenant_id: string;
  numero_bordereau: string;
  exercice_comptable: number;
  compte_banque_id: string;
  compte_banque: BankRemittanceRecord["compte_banque"];
  type_bordereau: BankRemittanceRecord["type_bordereau"];
  date_remise: string;
  statut: BankRemittanceRecord["statut"];
  nb_pieces: number;
  montant_total_tnd: string;
  montant_lettres_fr: string | null;
  montant_lettres_ar: string | null;
  notes: string | null;
  submitted_at: string | null;
  submitted_by: string | null;
  closed_at: string | null;
  lignes: Array<{
    id: string;
    bordereau_id: string;
    numero_bordereau: string;
    reglement_id: string;
    montant_tnd: string;
    est_representation: boolean;
    statut_ligne: "EN_ATTENTE" | "ENCAISSE" | "IMPAYE";
    date_sort: string | null;
    frais_bancaires_tnd: string;
    reglement: {
      id: string;
      numero_reglement: string;
      mode_reglement: "ESPECES" | "VIREMENT" | "CHEQUE" | "EFFET_TRAITE";
      reference_piece: string | null;
      banque_emettrice: string | null;
      tireur: string | null;
      date_echeance_piece: string | null;
      statut: string;
      politique_impaye_appliquee: "SUIVI_PIECE" | "REOUVERTURE_FACTURE" | null;
      reliquat_impaye_tnd: string;
      nb_rejets: number;
      client: {
        id: string;
        code_client: string;
        raison_sociale: string;
      };
      withholding_tax: {
        id: string;
        montant_rs_tnd: string;
        statut_certificat: "EN_ATTENTE" | "RECU" | "ANNULE";
      } | null;
    };
  }>;
  documentsLies: LinkedDocumentsGroup;
  created_at: string;
  updated_at: string;
  version_lock: number;
}

function toPortfolioDto(r: PortfolioPaymentRecord): PortfolioPaymentDto {
  return {
    id: r.id,
    tenant_id: r.tenant_id,
    numero_reglement: r.numero_reglement,
    exercice_comptable: r.exercice_comptable,
    client_id: r.client_id,
    client: r.client,
    date_reglement: formatIsoDate(r.date_reglement),
    mode_reglement: r.mode_reglement,
    compte_tresorerie_id: r.compte_tresorerie_id,
    compte: r.compte,
    montant_encaisse_tnd: r.montant_encaisse_tnd,
    montant_rs_tnd: r.montant_rs_tnd,
    montant_total_tnd: r.montant_total_tnd,
    reference_piece: r.reference_piece,
    banque_emettrice: r.banque_emettrice,
    tireur: r.tireur,
    date_echeance_piece: r.date_echeance_piece ? formatIsoDate(r.date_echeance_piece) : null,
    statut: r.statut,
    date_encaissement: r.date_encaissement ? formatIsoDate(r.date_encaissement) : null,
    politique_impaye_appliquee: r.politique_impaye_appliquee,
    reliquat_impaye_tnd: r.reliquat_impaye_tnd,
    nb_rejets: r.nb_rejets,
    motif_rejet: r.motif_rejet,
    date_rejet: r.date_rejet ? formatIsoDate(r.date_rejet) : null,
    frais_rejet_tnd: r.frais_rejet_tnd,
    withholding_tax: r.withholding_tax,
    active_remittance: r.active_remittance,
    version_lock: r.version_lock
  };
}

function toRemittanceDto(r: BankRemittanceRecord): BankRemittanceDto {
  return {
    id: r.id,
    tenant_id: r.tenant_id,
    numero_bordereau: r.numero_bordereau,
    exercice_comptable: r.exercice_comptable,
    compte_banque_id: r.compte_banque_id,
    compte_banque: r.compte_banque,
    type_bordereau: r.type_bordereau,
    date_remise: formatIsoDate(r.date_remise),
    statut: r.statut,
    nb_pieces: r.nb_pieces,
    montant_total_tnd: r.montant_total_tnd,
    montant_lettres_fr: r.montant_lettres_fr,
    montant_lettres_ar: r.montant_lettres_ar,
    notes: r.notes,
    submitted_at: r.submitted_at ? r.submitted_at.toISOString() : null,
    submitted_by: r.submitted_by,
    closed_at: r.closed_at ? r.closed_at.toISOString() : null,
    lignes: r.lignes.map((l) => ({
      id: l.id,
      bordereau_id: l.bordereau_id,
      numero_bordereau: l.numero_bordereau,
      reglement_id: l.reglement_id,
      montant_tnd: l.montant_tnd,
      est_representation: l.est_representation,
      statut_ligne: l.statut_ligne,
      date_sort: l.date_sort ? formatIsoDate(l.date_sort) : null,
      frais_bancaires_tnd: l.frais_bancaires_tnd,
      reglement: {
        ...l.reglement,
        date_echeance_piece: l.reglement.date_echeance_piece
          ? formatIsoDate(l.reglement.date_echeance_piece)
          : null
      }
    })),
    documentsLies: r.documentsLies ?? createEmptyLinkedDocuments(),
    created_at: r.created_at.toISOString(),
    updated_at: r.updated_at.toISOString(),
    version_lock: r.version_lock
  };
}

export class TreasuryRemittancesService {
  constructor(
    private readonly repository: TreasuryRemittancesRepository,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  async listPortfolio(
    ctx: TenantContext,
    query: ListPortfolioQuery
  ): Promise<{
    data: PortfolioPaymentDto[];
    meta: { page: number; limit: number; total: number; total_pages: number };
    kpis: PortfolioKpis;
  }> {
    const search = query.search ?? query.q;
    const clientId = query.client_id ?? query.clientId;
    const { items, total, kpis } = await this.repository.listPortfolio(ctx.tenantId, {
      page: query.page,
      limit: query.limit,
      statut: query.statut,
      ...(query.mode_reglement !== undefined ? { mode_reglement: query.mode_reglement } : {}),
      ...(query.due_filter !== undefined ? { due_filter: query.due_filter } : {}),
      ...(query.date_echeance_debut !== undefined
        ? { date_echeance_debut: query.date_echeance_debut }
        : {}),
      ...(query.date_echeance_fin !== undefined
        ? { date_echeance_fin: query.date_echeance_fin }
        : {}),
      ...(clientId !== undefined ? { client_id: clientId } : {}),
      ...(query.banque_emettrice !== undefined ? { banque_emettrice: query.banque_emettrice } : {}),
      ...(search !== undefined ? { search } : {})
    });

    return {
      data: items.map(toPortfolioDto),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.limit))
      },
      kpis
    };
  }

  async listRemittances(
    ctx: TenantContext,
    query: ListRemittancesQuery
  ): Promise<{
    data: BankRemittanceDto[];
    meta: { page: number; limit: number; total: number; total_pages: number };
  }> {
    const { items, total } = await this.repository.listRemittances(ctx.tenantId, {
      page: query.page,
      limit: query.limit,
      ...(query.statut !== undefined ? { statut: query.statut } : {}),
      ...(query.compte_banque_id !== undefined ? { compte_banque_id: query.compte_banque_id } : {})
    });

    return {
      data: items.map(toRemittanceDto),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.limit))
      }
    };
  }

  async getById(ctx: TenantContext, id: string): Promise<BankRemittanceDto> {
    const record = await this.repository.findById(ctx.tenantId, id);
    if (!record) {
      throw new AppError(404, "NOT_FOUND", "Bordereau de remise introuvable");
    }
    return toRemittanceDto(record);
  }

  async create(ctx: TenantContext, body: CreateRemittanceBody): Promise<BankRemittanceDto> {
    const created = await this.repository.createDraftAtomic({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      compteBanqueId: body.compte_banque_id,
      typeBordereau: body.type_bordereau,
      dateRemise: parseIsoDate(body.date_remise),
      notes: body.notes?.trim() || null,
      paymentIds: body.payment_ids
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.remittance.created",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        remittance_id: created.id,
        compte_banque_id: created.compte_banque_id,
        type_bordereau: created.type_bordereau,
        nb_pieces: created.nb_pieces,
        montant_total_tnd: created.montant_total_tnd
      }
    });

    return toRemittanceDto(created);
  }

  async update(
    ctx: TenantContext,
    id: string,
    body: CreateRemittanceBody
  ): Promise<BankRemittanceDto> {
    const updated = await this.repository.updateDraftAtomic(id, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      compteBanqueId: body.compte_banque_id,
      typeBordereau: body.type_bordereau,
      dateRemise: parseIsoDate(body.date_remise),
      notes: body.notes?.trim() || null,
      paymentIds: body.payment_ids
    });

    return toRemittanceDto(updated);
  }

  async delete(ctx: TenantContext, id: string): Promise<void> {
    await this.repository.deleteDraftAtomic(ctx.tenantId, id);
  }

  async submit(ctx: TenantContext, id: string): Promise<BankRemittanceDto> {
    const { remittance, paymentIds, representedPieces } = await this.repository.submitAtomic(
      ctx.tenantId,
      id,
      ctx.userId
    );

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.remittance.submitted",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        remittance_id: remittance.id,
        numero_bordereau: remittance.numero_bordereau,
        compte_banque_id: remittance.compte_banque_id,
        type_bordereau: remittance.type_bordereau,
        date_remise: formatIsoDate(remittance.date_remise),
        nb_pieces: remittance.nb_pieces,
        montant_total_tnd: remittance.montant_total_tnd,
        payment_ids: paymentIds,
        represented_payment_ids: representedPieces.map((p) => p.payment_id)
      }
    });

    for (const rep of representedPieces) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "commercial.payment.represented",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: ctx.tenantId,
        user_id: ctx.userId,
        correlation_id: ctx.correlationId,
        payload: {
          payment_id: rep.payment_id,
          numero_reglement: rep.numero_reglement,
          customer_id: rep.customer_id,
          bordereau_id: remittance.id,
          numero_bordereau: remittance.numero_bordereau,
          compte_banque_id: remittance.compte_banque_id,
          montant_encaisse_tnd: rep.montant_encaisse_tnd,
          nb_rejets_precedents: rep.nb_rejets_precedents
        }
      });
    }

    return toRemittanceDto(remittance);
  }

  async revertToDraft(ctx: TenantContext, id: string): Promise<BankRemittanceDto> {
    const { remittance, revertedPaymentIds, revertedAt } =
      await this.repository.revertToDraftAtomic(ctx.tenantId, id, ctx.userId);

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.remittance.reverted",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        remittance_id: remittance.id,
        numero_bordereau: remittance.numero_bordereau,
        reverted_payment_ids: revertedPaymentIds,
        reverted_at: revertedAt
      }
    });

    return toRemittanceDto(remittance);
  }

  async clearBatch(
    ctx: TenantContext,
    id: string,
    body: BatchClearRemittanceBody
  ): Promise<BankRemittanceDto> {
    const { remittance, clearedItems, closedRemittance } = await this.repository.clearBatchAtomic({
      tenantId: ctx.tenantId,
      remittanceId: id,
      userId: ctx.userId,
      dateEncaissement: parseIsoDate(body.date_encaissement),
      ...(body.payment_ids !== undefined ? { paymentIds: body.payment_ids } : {}),
      fraisBancairesMillimes: tndToMillimesBigInt(body.frais_bancaires_tnd)
    });

    for (const item of clearedItems) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "commercial.payment.cleared",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: ctx.tenantId,
        user_id: ctx.userId,
        correlation_id: ctx.correlationId,
        payload: {
          payment_id: item.payment_id,
          numero_reglement: item.numero_reglement,
          customer_id: item.customer_id,
          compte_banque_id: remittance.compte_banque_id,
          bordereau_id: remittance.id,
          montant_encaisse_tnd: item.montant_encaisse_tnd,
          frais_bancaires_tnd: item.frais_bancaires_tnd,
          encours_libere_tnd: item.encours_libere_tnd,
          was_represented: item.was_represented,
          reliquat_impaye_solde_tnd: item.reliquat_impaye_solde_tnd,
          date_encaissement: body.date_encaissement
        }
      });
    }

    if (closedRemittance) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "commercial.remittance.closed",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: ctx.tenantId,
        user_id: ctx.userId,
        correlation_id: ctx.correlationId,
        payload: closedRemittance
      });
    }

    return toRemittanceDto(remittance);
  }

  async getPdf(
    ctx: TenantContext,
    id: string,
    lang: "fr" | "ar" = "fr"
  ): Promise<{ filename: string; buffer: Buffer }> {
    const record = await this.repository.findById(ctx.tenantId, id);
    if (!record) {
      throw new AppError(404, "NOT_FOUND", "Bordereau de remise introuvable");
    }
    const dto = toRemittanceDto(record);
    const buffer = await generateBankRemittancePdfBuffer(dto, lang);
    return {
      filename: `bordereau-${dto.numero_bordereau}.pdf`,
      buffer
    };
  }
}
