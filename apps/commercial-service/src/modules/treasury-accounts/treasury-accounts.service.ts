import crypto from "node:crypto";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import type { TenantContext } from "../../middlewares/tenantContext.js";
import type {
  TreasuryAccountRecord,
  TreasuryAccountsRepository,
  TreasuryMovementRecord
} from "./treasury-accounts.repository.js";
import type {
  CreateTreasuryAccountBody,
  ListTreasuryAccountsQuery,
  ListTreasuryMovementsQuery,
  UpdateTreasuryAccountBody,
  UpdateTreasuryAccountStatusBody
} from "./treasury-accounts.schema.js";

function tndToMillimes(value: string): bigint {
  const trimmed = value.trim();
  const neg = trimmed.startsWith("-");
  const clean = neg ? trimmed.slice(1) : trimmed;
  const [intPart = "0", fracPart = "000"] = clean.split(".");
  const padded = fracPart.padEnd(3, "0").slice(0, 3);
  const res = BigInt(intPart) * 1000n + BigInt(padded);
  return neg ? -res : res;
}

function millimesToTnd(millimes: bigint): string {
  const neg = millimes < 0n;
  const abs = neg ? -millimes : millimes;
  const intPart = abs / 1000n;
  const fracPart = (abs % 1000n).toString().padStart(3, "0");
  return `${neg ? "-" : ""}${intPart.toString()}.${fracPart}`;
}

export interface TreasuryAccountDto {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  type_compte: "CAISSE" | "BANQUE";
  devise: string;
  banque_nom: string | null;
  rib_iban: string | null;
  agence: string | null;
  solde_initial_tnd: string;
  solde_courant_tnd: string;
  gestion_session_requise: boolean;
  statut: "ACTIF" | "INACTIF";
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  version_lock: number;
}

export interface TreasuryAccountsListResult {
  data: TreasuryAccountDto[];
  kpis: {
    total_caisses_tnd: string;
    total_banques_tnd: string;
    total_tresorerie_tnd: string;
    count_caisses: number;
    count_banques: number;
  };
}

export interface TreasuryMovementDto {
  id: string;
  tenant_id: string;
  compte_tresorerie_id: string;
  session_caisse_id: string | null;
  reglement_id: string | null;
  bordereau_id: string | null;
  type_mouvement: TreasuryMovementRecord["type_mouvement"];
  sens: TreasuryMovementRecord["sens"];
  montant_tnd: string;
  solde_avant_tnd: string;
  solde_apres_tnd: string;
  date_mouvement: string;
  reference_externe: string | null;
  motif: string | null;
  created_at: string;
  created_by: string;
}

export interface PaginatedTreasuryMovementsResult {
  data: TreasuryMovementDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

function toAccountDto(record: TreasuryAccountRecord): TreasuryAccountDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    code: record.code,
    libelle_fr: record.libelle_fr,
    libelle_ar: record.libelle_ar,
    type_compte: record.type_compte,
    devise: record.devise,
    banque_nom: record.banque_nom,
    rib_iban: record.rib_iban,
    agence: record.agence,
    solde_initial_tnd: record.solde_initial_tnd,
    solde_courant_tnd: record.solde_courant_tnd,
    gestion_session_requise: record.gestion_session_requise,
    statut: record.statut,
    created_at: record.created_at.toISOString(),
    created_by: record.created_by,
    updated_at: record.updated_at.toISOString(),
    updated_by: record.updated_by,
    version_lock: record.version_lock
  };
}

function toMovementDto(record: TreasuryMovementRecord): TreasuryMovementDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    compte_tresorerie_id: record.compte_tresorerie_id,
    session_caisse_id: record.session_caisse_id,
    reglement_id: record.reglement_id,
    bordereau_id: record.bordereau_id,
    type_mouvement: record.type_mouvement,
    sens: record.sens,
    montant_tnd: record.montant_tnd,
    solde_avant_tnd: record.solde_avant_tnd,
    solde_apres_tnd: record.solde_apres_tnd,
    date_mouvement: record.date_mouvement.toISOString(),
    reference_externe: record.reference_externe,
    motif: record.motif,
    created_at: record.created_at.toISOString(),
    created_by: record.created_by
  };
}

export class TreasuryAccountsService {
  constructor(
    private readonly repository: TreasuryAccountsRepository,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  async list(
    ctx: TenantContext,
    query: ListTreasuryAccountsQuery
  ): Promise<TreasuryAccountsListResult> {
    const search = query.search ?? query.q;
    const [filtered, allActive] = await Promise.all([
      this.repository.list(ctx.tenantId, {
        ...(search !== undefined ? { search } : {}),
        ...(query.type_compte !== undefined ? { type_compte: query.type_compte } : {}),
        ...(query.statut !== undefined ? { statut: query.statut } : {}),
        ...(query.gestion_session_requise !== undefined
          ? { gestion_session_requise: query.gestion_session_requise }
          : {})
      }),
      this.repository.list(ctx.tenantId, { statut: "ACTIF" })
    ]);

    let totalCaisses = 0n;
    let totalBanques = 0n;
    let countCaisses = 0;
    let countBanques = 0;

    for (const acc of allActive) {
      const bal = tndToMillimes(acc.solde_courant_tnd);
      if (acc.type_compte === "CAISSE") {
        totalCaisses += bal;
        countCaisses += 1;
      } else {
        totalBanques += bal;
        countBanques += 1;
      }
    }

    return {
      data: filtered.map(toAccountDto),
      kpis: {
        total_caisses_tnd: millimesToTnd(totalCaisses),
        total_banques_tnd: millimesToTnd(totalBanques),
        total_tresorerie_tnd: millimesToTnd(totalCaisses + totalBanques),
        count_caisses: countCaisses,
        count_banques: countBanques
      }
    };
  }

  async getById(ctx: TenantContext, id: string): Promise<TreasuryAccountDto> {
    const record = await this.repository.findById(ctx.tenantId, id);
    if (!record) {
      throw new AppError(404, "NOT_FOUND", "Compte de trésorerie introuvable");
    }
    return toAccountDto(record);
  }

  async create(ctx: TenantContext, body: CreateTreasuryAccountBody): Promise<TreasuryAccountDto> {
    const normalizedCode = body.code.trim().toUpperCase();

    const duplicate = await this.repository.findByCode(ctx.tenantId, normalizedCode);
    if (duplicate) {
      throw new AppError(
        409,
        "ERR-TREAS-ACCOUNT-DUPLICATE",
        `Un compte de trésorerie avec le code '${normalizedCode}' existe déjà`
      );
    }

    if (body.type_compte === "BANQUE") {
      if (body.gestion_session_requise) {
        throw new AppError(
          400,
          "ERR-TREAS-SESSION-CASH-ONLY",
          "La gestion par sessions de caisse n'est applicable qu'aux comptes de type CAISSE"
        );
      }
      if (!body.banque_nom?.trim() || !body.rib_iban?.trim()) {
        throw new AppError(
          400,
          "ERR-TREAS-BANK-FIELDS-REQUIRED",
          "Le nom de la banque et le RIB/IBAN sont obligatoires pour un compte BANQUE"
        );
      }
    }

    const isBank = body.type_compte === "BANQUE";
    const created = await this.repository.create({
      tenant_id: ctx.tenantId,
      code: normalizedCode,
      libelle_fr: body.libelle_fr.trim(),
      libelle_ar: body.libelle_ar?.trim() || null,
      type_compte: body.type_compte,
      devise: body.devise ?? "TND",
      banque_nom: isBank ? (body.banque_nom?.trim() ?? null) : null,
      rib_iban: isBank ? (body.rib_iban?.trim() ?? null) : null,
      agence: isBank ? (body.agence?.trim() || null) : null,
      solde_initial_tnd: body.solde_initial_tnd,
      solde_courant_tnd: body.solde_initial_tnd,
      gestion_session_requise: isBank ? false : Boolean(body.gestion_session_requise),
      created_by: ctx.userId
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.referential.created",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        entity_type: "TREASURY_ACCOUNT",
        entity_id: created.id,
        code: created.code,
        summary: {
          type_compte: created.type_compte,
          solde_initial_tnd: created.solde_initial_tnd,
          gestion_session_requise: created.gestion_session_requise
        }
      }
    });

    return toAccountDto(created);
  }

  async update(
    ctx: TenantContext,
    id: string,
    body: UpdateTreasuryAccountBody
  ): Promise<TreasuryAccountDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Compte de trésorerie introuvable");
    }

    if (body.version_lock !== undefined && body.version_lock !== existing.version_lock) {
      throw new AppError(409, "CONFLICT", "Conflit de version sur le compte de trésorerie");
    }

    const nextCode = body.code !== undefined ? body.code.trim().toUpperCase() : existing.code;
    if (nextCode !== existing.code) {
      const duplicate = await this.repository.findByCode(ctx.tenantId, nextCode);
      if (duplicate && duplicate.id !== existing.id) {
        throw new AppError(
          409,
          "ERR-TREAS-ACCOUNT-DUPLICATE",
          `Un compte de trésorerie avec le code '${nextCode}' existe déjà`
        );
      }
    }

    const nextType = body.type_compte ?? existing.type_compte;
    const typeChanged = nextType !== existing.type_compte;
    const initialBalanceChanged =
      body.solde_initial_tnd !== undefined && body.solde_initial_tnd !== existing.solde_initial_tnd;

    if (typeChanged || initialBalanceChanged) {
      const inUse = await this.repository.hasMovementsOrPayments(ctx.tenantId, existing.id);
      if (inUse) {
        throw new AppError(
          409,
          "ERR-TREAS-ACCOUNT-IN-USE",
          "Impossible de modifier le type ou le solde initial d'un compte disposant déjà de mouvements ou règlements"
        );
      }
    }

    const nextBanqueNom =
      body.banque_nom !== undefined ? body.banque_nom?.trim() || null : existing.banque_nom;
    const nextRibIban =
      body.rib_iban !== undefined ? body.rib_iban?.trim() || null : existing.rib_iban;
    const nextAgence = body.agence !== undefined ? body.agence?.trim() || null : existing.agence;
    const nextSessionReq =
      body.gestion_session_requise !== undefined
        ? body.gestion_session_requise
        : existing.gestion_session_requise;

    if (nextType === "BANQUE") {
      if (nextSessionReq) {
        throw new AppError(
          400,
          "ERR-TREAS-SESSION-CASH-ONLY",
          "La gestion par sessions de caisse n'est applicable qu'aux comptes de type CAISSE"
        );
      }
      if (!nextBanqueNom || !nextRibIban) {
        throw new AppError(
          400,
          "ERR-TREAS-BANK-FIELDS-REQUIRED",
          "Le nom de la banque et le RIB/IBAN sont obligatoires pour un compte BANQUE"
        );
      }
    }

    const isBank = nextType === "BANQUE";
    const changedFields: string[] = [];
    if (body.code !== undefined) changedFields.push("code");
    if (body.libelle_fr !== undefined) changedFields.push("libelle_fr");
    if (body.libelle_ar !== undefined) changedFields.push("libelle_ar");
    if (body.type_compte !== undefined) changedFields.push("type_compte");
    if (body.banque_nom !== undefined) changedFields.push("banque_nom");
    if (body.rib_iban !== undefined) changedFields.push("rib_iban");
    if (body.agence !== undefined) changedFields.push("agence");
    if (body.solde_initial_tnd !== undefined) changedFields.push("solde_initial_tnd");
    if (body.gestion_session_requise !== undefined) changedFields.push("gestion_session_requise");

    const updated = await this.repository.update(
      ctx.tenantId,
      existing.id,
      {
        code: nextCode,
        ...(body.libelle_fr !== undefined ? { libelle_fr: body.libelle_fr.trim() } : {}),
        ...(body.libelle_ar !== undefined ? { libelle_ar: body.libelle_ar?.trim() || null } : {}),
        type_compte: nextType,
        banque_nom: isBank ? nextBanqueNom : null,
        rib_iban: isBank ? nextRibIban : null,
        agence: isBank ? nextAgence : null,
        ...(initialBalanceChanged && body.solde_initial_tnd !== undefined
          ? {
              solde_initial_tnd: body.solde_initial_tnd,
              solde_courant_tnd: body.solde_initial_tnd
            }
          : {}),
        gestion_session_requise: isBank ? false : nextSessionReq,
        updated_by: ctx.userId
      },
      body.version_lock
    );

    if (!updated) {
      throw new AppError(409, "CONFLICT", "Conflit de version sur le compte de trésorerie");
    }

    if (changedFields.length > 0) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "commercial.referential.updated",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: ctx.tenantId,
        user_id: ctx.userId,
        correlation_id: ctx.correlationId,
        payload: {
          entity_type: "TREASURY_ACCOUNT",
          entity_id: updated.id,
          code: updated.code,
          changed_fields: changedFields,
          version_lock: updated.version_lock
        }
      });
    }

    return toAccountDto(updated);
  }

  async updateStatus(
    ctx: TenantContext,
    id: string,
    body: UpdateTreasuryAccountStatusBody
  ): Promise<TreasuryAccountDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Compte de trésorerie introuvable");
    }
    if (body.version_lock !== undefined && body.version_lock !== existing.version_lock) {
      throw new AppError(409, "CONFLICT", "Conflit de version sur le compte de trésorerie");
    }

    const updated = await this.repository.updateStatus(
      ctx.tenantId,
      existing.id,
      body.statut,
      ctx.userId,
      body.version_lock
    );
    if (!updated) {
      throw new AppError(409, "CONFLICT", "Conflit de version sur le compte de trésorerie");
    }

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.referential.status_changed",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        entity_type: "TREASURY_ACCOUNT",
        entity_id: updated.id,
        code: updated.code,
        previous_status: existing.statut,
        new_status: updated.statut
      }
    });

    return toAccountDto(updated);
  }

  async listMovements(
    ctx: TenantContext,
    accountId: string,
    query: ListTreasuryMovementsQuery
  ): Promise<PaginatedTreasuryMovementsResult> {
    const existing = await this.repository.findById(ctx.tenantId, accountId);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Compte de trésorerie introuvable");
    }

    const { items, total } = await this.repository.listMovements(ctx.tenantId, accountId, {
      page: query.page,
      limit: query.limit,
      ...(query.date_debut !== undefined ? { date_debut: query.date_debut } : {}),
      ...(query.date_fin !== undefined ? { date_fin: query.date_fin } : {}),
      ...(query.type_mouvement !== undefined ? { type_mouvement: query.type_mouvement } : {})
    });

    return {
      data: items.map(toMovementDto),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.limit))
      }
    };
  }
}
