import crypto from "node:crypto";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import type { PaymentTermRecord, PaymentTermsRepository } from "./payment-terms.repository.js";
import type {
  CreatePaymentTermBody,
  ListPaymentTermsQuery,
  PaymentTranche,
  UpdatePaymentTermBody,
  UpdatePaymentTermStatusBody
} from "./payment-terms.schema.js";

export interface PaymentTermActorContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

export interface PaymentTermDto {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  mode_reglement: PaymentTermRecord["mode_reglement"];
  base_calcul_echeance: PaymentTermRecord["base_calcul_echeance"];
  nb_jours: number;
  fin_de_mois: boolean;
  nb_echeances: number;
  tranches_json: PaymentTranche[];
  taux_rs_defaut: string;
  statut: PaymentTermRecord["statut"];
  version_lock: number;
}

export interface ComputedPaymentDueDate {
  pct: number;
  jours: number;
  due_date: string;
}

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const EXACT_100_PERCENT_BP = 10_000n;

function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

/**
 * Convertit un pourcentage (max 2 décimales) en entier exact en centièmes (basis points).
 * Ex. 33.33 -> 3333n, 100 -> 10000n.
 */
export function percentToBasisPoints(pct: number): bigint {
  if (!Number.isFinite(pct)) {
    throw new AppError(400, "ERR-MOD-001", "Invalid tranche percentage value");
  }
  const fixed = pct.toFixed(2);
  const [intPart = "0", fracPart = "00"] = fixed.split(".");
  return BigInt(intPart) * 100n + BigInt(fracPart);
}

/**
 * Valide que tranches_json correspond exactement à nb_echeances et que
 * la somme exacte en centièmes vaut 100.00 % (10_000 bp).
 */
export function validatePaymentTranches(
  nbEcheances: number,
  tranches: readonly PaymentTranche[]
): void {
  if (tranches.length !== nbEcheances) {
    throw new AppError(
      400,
      "ERR-MOD-001",
      `Number of tranches (${String(tranches.length)}) must match nb_echeances (${String(nbEcheances)})`
    );
  }

  let totalBp = 0n;
  for (const tranche of tranches) {
    const bp = percentToBasisPoints(tranche.pct);
    if (bp <= 0n || tranche.jours < 0 || !Number.isInteger(tranche.jours)) {
      throw new AppError(400, "ERR-MOD-001", "Each tranche must have pct > 0 and integer jours >= 0");
    }
    totalBp += bp;
  }

  if (totalBp !== EXACT_100_PERCENT_BP) {
    const formattedTotal = `${String(totalBp / 100n)}.${String(totalBp % 100n).padStart(2, "0")}`;
    throw new AppError(
      400,
      "ERR-MOD-001",
      `Sum of tranche percentages must equal 100.00% (got ${formattedTotal}%)`
    );
  }
}

/**
 * Calcule une date d'échéance ISO UTC (YYYY-MM-DD) à partir d'une date de base,
 * d'un décalage en jours et de l'option fin_de_mois (gestion exacte des années bissextiles).
 */
export function calculateDueDate(baseDateIso: string, jours: number, finDeMois: boolean): string {
  const match = ISO_DATE_REGEX.exec(baseDateIso.trim());
  if (!match) {
    throw new AppError(400, "VALIDATION_ERROR", `Invalid ISO date '${baseDateIso}' (expected YYYY-MM-DD)`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const baseDate = new Date(Date.UTC(year, month - 1, day));
  if (
    baseDate.getUTCFullYear() !== year ||
    baseDate.getUTCMonth() !== month - 1 ||
    baseDate.getUTCDate() !== day
  ) {
    throw new AppError(400, "VALIDATION_ERROR", `Calendar date '${baseDateIso}' does not exist`);
  }

  const shifted = new Date(Date.UTC(year, month - 1, day + jours));
  const finalDate = finDeMois
    ? new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, 0))
    : shifted;

  const y = String(finalDate.getUTCFullYear()).padStart(4, "0");
  const m = String(finalDate.getUTCMonth() + 1).padStart(2, "0");
  const d = String(finalDate.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Calcule l'échéancier complet (dates d'échéance ISO UTC) pour un ensemble de tranches.
 */
export function calculatePaymentScheduleDueDates(
  baseDateIso: string,
  tranches: readonly PaymentTranche[],
  finDeMois: boolean
): ComputedPaymentDueDate[] {
  return tranches.map((tranche) => ({
    pct: tranche.pct,
    jours: tranche.jours,
    due_date: calculateDueDate(baseDateIso, tranche.jours, finDeMois)
  }));
}

function toDto(record: PaymentTermRecord): PaymentTermDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    code: record.code,
    libelle_fr: record.libelle_fr,
    libelle_ar: record.libelle_ar,
    mode_reglement: record.mode_reglement,
    base_calcul_echeance: record.base_calcul_echeance,
    nb_jours: record.nb_jours,
    fin_de_mois: record.fin_de_mois,
    nb_echeances: record.nb_echeances,
    tranches_json: record.tranches_json,
    taux_rs_defaut: record.taux_rs_defaut,
    statut: record.statut,
    version_lock: record.version_lock
  };
}

export class PaymentTermsService {
  constructor(
    private readonly repository: PaymentTermsRepository,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  async list(
    ctx: PaymentTermActorContext,
    query: ListPaymentTermsQuery = {}
  ): Promise<PaymentTermDto[]> {
    const search = (query.q ?? query.search)?.trim().toLowerCase();
    const rows = await this.repository.findManyByTenant(ctx.tenantId, {
      ...(query.mode_reglement ? { mode_reglement: query.mode_reglement } : {}),
      ...(query.base_calcul_echeance ? { base_calcul_echeance: query.base_calcul_echeance } : {}),
      ...(query.statut ? { statut: query.statut } : {})
    });

    return rows
      .filter((row) => {
        if (!search) return true;
        return (
          row.code.toLowerCase().includes(search) ||
          row.libelle_fr.toLowerCase().includes(search) ||
          (row.libelle_ar ?? "").toLowerCase().includes(search)
        );
      })
      .map(toDto);
  }

  async getById(ctx: PaymentTermActorContext, id: string): Promise<PaymentTermDto> {
    const record = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!record) {
      throw new AppError(404, "NOT_FOUND", "Payment term not found");
    }
    return toDto(record);
  }

  async create(ctx: PaymentTermActorContext, body: CreatePaymentTermBody): Promise<PaymentTermDto> {
    const normalizedCode = normalizeCode(body.code);
    const duplicate = await this.repository.findByCodeInTenant(ctx.tenantId, normalizedCode);
    if (duplicate) {
      throw new AppError(
        409,
        "ERR-MOD-DUPLICATE",
        `Payment term code '${normalizedCode}' already exists for this tenant`
      );
    }

    validatePaymentTranches(body.nb_echeances, body.tranches_json);

    const created = await this.repository.create(ctx.tenantId, {
      code: normalizedCode,
      libelle_fr: body.libelle_fr.trim(),
      libelle_ar: body.libelle_ar?.trim() || null,
      mode_reglement: body.mode_reglement,
      base_calcul_echeance: body.base_calcul_echeance,
      nb_jours: body.nb_jours,
      fin_de_mois: body.fin_de_mois ?? false,
      nb_echeances: body.nb_echeances,
      tranches_json: body.tranches_json,
      taux_rs_defaut: body.taux_rs_defaut ?? "0.00",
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
        entity_type: "PAYMENT_TERM",
        entity_id: created.id,
        code: created.code,
        summary: {
          mode_reglement: created.mode_reglement,
          nb_jours: created.nb_jours,
          fin_de_mois: created.fin_de_mois,
          nb_echeances: created.nb_echeances
        }
      }
    });

    return toDto(created);
  }

  async update(
    ctx: PaymentTermActorContext,
    id: string,
    body: UpdatePaymentTermBody
  ): Promise<PaymentTermDto> {
    const existing = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Payment term not found");
    }

    if (body.version_lock !== undefined && existing.version_lock !== body.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Payment term was modified by another request"
      );
    }

    const changedFields: string[] = [];
    let normalizedCode: string | undefined;

    if (body.code !== undefined) {
      normalizedCode = normalizeCode(body.code);
      if (normalizedCode !== existing.code) {
        const duplicate = await this.repository.findByCodeInTenant(
          ctx.tenantId,
          normalizedCode,
          existing.id
        );
        if (duplicate) {
          throw new AppError(
            409,
            "ERR-MOD-DUPLICATE",
            `Payment term code '${normalizedCode}' already exists for this tenant`
          );
        }
        changedFields.push("code");
      }
    }

    const nextNbEcheances = body.nb_echeances ?? existing.nb_echeances;
    const nextTranches = body.tranches_json ?? existing.tranches_json;
    validatePaymentTranches(nextNbEcheances, nextTranches);

    if (body.libelle_fr !== undefined && body.libelle_fr.trim() !== existing.libelle_fr) {
      changedFields.push("libelle_fr");
    }
    if (body.libelle_ar !== undefined && (body.libelle_ar?.trim() || null) !== existing.libelle_ar) {
      changedFields.push("libelle_ar");
    }
    if (body.mode_reglement !== undefined && body.mode_reglement !== existing.mode_reglement) {
      changedFields.push("mode_reglement");
    }
    if (
      body.base_calcul_echeance !== undefined &&
      body.base_calcul_echeance !== existing.base_calcul_echeance
    ) {
      changedFields.push("base_calcul_echeance");
    }
    if (body.nb_jours !== undefined && body.nb_jours !== existing.nb_jours) {
      changedFields.push("nb_jours");
    }
    if (body.fin_de_mois !== undefined && body.fin_de_mois !== existing.fin_de_mois) {
      changedFields.push("fin_de_mois");
    }
    if (body.nb_echeances !== undefined && body.nb_echeances !== existing.nb_echeances) {
      changedFields.push("nb_echeances");
    }
    if (
      body.tranches_json !== undefined &&
      JSON.stringify(body.tranches_json) !== JSON.stringify(existing.tranches_json)
    ) {
      changedFields.push("tranches_json");
    }
    if (body.taux_rs_defaut !== undefined && body.taux_rs_defaut !== existing.taux_rs_defaut) {
      changedFields.push("taux_rs_defaut");
    }

    const updated = await this.repository.update(ctx.tenantId, id, {
      ...(normalizedCode !== undefined ? { code: normalizedCode } : {}),
      ...(body.libelle_fr !== undefined ? { libelle_fr: body.libelle_fr.trim() } : {}),
      ...(body.libelle_ar !== undefined ? { libelle_ar: body.libelle_ar?.trim() || null } : {}),
      ...(body.mode_reglement !== undefined ? { mode_reglement: body.mode_reglement } : {}),
      ...(body.base_calcul_echeance !== undefined
        ? { base_calcul_echeance: body.base_calcul_echeance }
        : {}),
      ...(body.nb_jours !== undefined ? { nb_jours: body.nb_jours } : {}),
      ...(body.fin_de_mois !== undefined ? { fin_de_mois: body.fin_de_mois } : {}),
      ...(body.nb_echeances !== undefined ? { nb_echeances: body.nb_echeances } : {}),
      ...(body.tranches_json !== undefined ? { tranches_json: body.tranches_json } : {}),
      ...(body.taux_rs_defaut !== undefined ? { taux_rs_defaut: body.taux_rs_defaut } : {}),
      updated_by: ctx.userId,
      ...(body.version_lock !== undefined ? { expected_version_lock: body.version_lock } : {})
    });

    if (!updated) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Payment term was modified by another request"
      );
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
          entity_type: "PAYMENT_TERM",
          entity_id: updated.id,
          code: updated.code,
          changed_fields: changedFields,
          version_lock: updated.version_lock
        }
      });
    }

    return toDto(updated);
  }

  async updateStatus(
    ctx: PaymentTermActorContext,
    id: string,
    body: UpdatePaymentTermStatusBody
  ): Promise<PaymentTermDto> {
    const existing = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Payment term not found");
    }

    if (body.version_lock !== undefined && existing.version_lock !== body.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Payment term was modified by another request"
      );
    }

    const updated = await this.repository.updateStatus(
      ctx.tenantId,
      id,
      body.statut,
      ctx.userId,
      body.version_lock
    );
    if (!updated) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Payment term was modified by another request"
      );
    }

    if (existing.statut !== updated.statut) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "commercial.referential.status_changed",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: ctx.tenantId,
        user_id: ctx.userId,
        correlation_id: ctx.correlationId,
        payload: {
          entity_type: "PAYMENT_TERM",
          entity_id: updated.id,
          code: updated.code,
          previous_status: existing.statut,
          new_status: updated.statut
        }
      });
    }

    return toDto(updated);
  }
}
