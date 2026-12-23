import crypto from "node:crypto";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import type {
  SystemParameterRecord,
  SystemParametersRepository
} from "./system-parameters.repository.js";
import type {
  ListSystemParametersQuery,
  UpdateSystemParameterBody
} from "./system-parameters.schema.js";

export interface SystemParameterActorContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

export interface SystemParameterDto {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  type_valeur: SystemParameterRecord["type_valeur"];
  valeur_numerique: string | null;
  valeur_string: string | null;
  modifiable: boolean;
  description: string | null;
  version_lock: number;
}

function toDto(record: SystemParameterRecord): SystemParameterDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    code: record.code,
    libelle_fr: record.libelle_fr,
    libelle_ar: record.libelle_ar,
    type_valeur: record.type_valeur,
    valeur_numerique: record.valeur_numerique,
    valeur_string: record.valeur_string,
    modifiable: record.modifiable,
    description: record.description,
    version_lock: record.version_lock
  };
}

/**
 * Parses a decimal string with up to 3 decimal places into integer thousandths (BigInt)
 * and a canonical 3-decimal string without using binary floating point.
 */
function parseExactDecimal3(raw: string): { thousandths: bigint; canonical: string } | null {
  const match = /^(-?)(\d+)(?:\.(\d{1,3}))?$/.exec(raw.trim());
  if (!match) return null;

  const sign = match[1] === "-" ? -1n : 1n;
  const intPart = match[2] ?? "0";
  const fracPart = (match[3] ?? "").padEnd(3, "0");
  const thousandths = sign * (BigInt(intPart) * 1000n + BigInt(fracPart));
  const absThousandths = thousandths < 0n ? -thousandths : thousandths;
  const normInt = (absThousandths / 1000n).toString();
  const normFrac = (absThousandths % 1000n).toString().padStart(3, "0");
  const canonical = `${thousandths < 0n ? "-" : ""}${normInt}.${normFrac}`;

  return { thousandths, canonical };
}

export class SystemParametersService {
  constructor(
    private readonly repository: SystemParametersRepository,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  async list(
    ctx: SystemParameterActorContext,
    query: ListSystemParametersQuery
  ): Promise<SystemParameterDto[]> {
    const records = await this.repository.findManyByTenant(ctx.tenantId, {
      ...(query.search !== undefined ? { search: query.search } : {}),
      ...(query.type_valeur !== undefined ? { type_valeur: query.type_valeur } : {})
    });
    return records.map(toDto);
  }

  async getById(ctx: SystemParameterActorContext, id: string): Promise<SystemParameterDto> {
    const record = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!record) {
      throw new AppError(404, "NOT_FOUND", "General parameter not found");
    }
    return toDto(record);
  }

  async updateValue(
    ctx: SystemParameterActorContext,
    id: string,
    body: UpdateSystemParameterBody
  ): Promise<SystemParameterDto> {
    const existing = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "General parameter not found");
    }

    if (!existing.modifiable) {
      throw new AppError(403, "ERR-PARAM-IMMUTABLE", "This general parameter is not modifiable");
    }

    if (body.version_lock !== undefined && existing.version_lock !== body.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "General parameter was modified by another request"
      );
    }

    let nextNumeric: string | null = existing.valeur_numerique;
    let nextString: string | null = existing.valeur_string;
    const changedFields: string[] = [];

    switch (existing.type_valeur) {
      case "INTEGER": {
        if (typeof body.valeur_numerique !== "string" || body.valeur_numerique.trim().length === 0) {
          throw new AppError(400, "VALIDATION_ERROR", "valeur_numerique is required for INTEGER parameter", [
            { field: "valeur_numerique", reason: "Must be a valid integer" }
          ]);
        }
        const parsed = parseExactDecimal3(body.valeur_numerique);
        if (!parsed || parsed.thousandths % 1000n !== 0n) {
          throw new AppError(400, "VALIDATION_ERROR", "valeur_numerique must be an exact integer", [
            { field: "valeur_numerique", reason: "Expected integer value (decimal part must be .000)" }
          ]);
        }
        nextNumeric = parsed.canonical;
        nextString = null;
        changedFields.push("valeur_numerique");
        break;
      }

      case "DECIMAL_MILLIMES": {
        if (typeof body.valeur_numerique !== "string" || body.valeur_numerique.trim().length === 0) {
          throw new AppError(
            400,
            "VALIDATION_ERROR",
            "valeur_numerique is required for DECIMAL_MILLIMES parameter",
            [{ field: "valeur_numerique", reason: "Must be a non-negative decimal with up to 3 decimals" }]
          );
        }
        const parsed = parseExactDecimal3(body.valeur_numerique);
        if (!parsed || parsed.thousandths < 0n) {
          throw new AppError(
            400,
            "VALIDATION_ERROR",
            "valeur_numerique must be a non-negative decimal in millimes",
            [{ field: "valeur_numerique", reason: "Expected non-negative number with up to 3 decimal places" }]
          );
        }
        nextNumeric = parsed.canonical;
        nextString = null;
        changedFields.push("valeur_numerique");
        break;
      }

      case "PERCENT": {
        if (typeof body.valeur_numerique !== "string" || body.valeur_numerique.trim().length === 0) {
          throw new AppError(400, "VALIDATION_ERROR", "valeur_numerique is required for PERCENT parameter", [
            { field: "valeur_numerique", reason: "Must be a percentage between 0 and 100" }
          ]);
        }
        const parsed = parseExactDecimal3(body.valeur_numerique);
        if (!parsed || parsed.thousandths < 0n || parsed.thousandths > 100_000n) {
          throw new AppError(400, "VALIDATION_ERROR", "valeur_numerique must be between 0 and 100", [
            { field: "valeur_numerique", reason: "Expected percentage in [0, 100]" }
          ]);
        }
        nextNumeric = parsed.canonical;
        nextString = null;
        changedFields.push("valeur_numerique");
        break;
      }

      case "BOOLEAN": {
        const raw = body.valeur_string?.trim().toLowerCase();
        if (raw !== "true" && raw !== "false") {
          throw new AppError(400, "VALIDATION_ERROR", "valeur_string must be 'true' or 'false'", [
            { field: "valeur_string", reason: "Expected 'true' or 'false'" }
          ]);
        }
        nextNumeric = null;
        nextString = raw;
        changedFields.push("valeur_string");
        break;
      }

      case "STRING": {
        const raw = body.valeur_string?.trim();
        if (!raw || raw.length === 0) {
          throw new AppError(400, "VALIDATION_ERROR", "valeur_string must be a non-empty string", [
            { field: "valeur_string", reason: "Must not be empty" }
          ]);
        }
        const ALLOWED_ENUM_VALUES: Record<string, readonly string[]> = {
          POLITIQUE_TRAITEMENT_IMPAYE: ["SUIVI_PIECE", "REOUVERTURE_FACTURE"],
          ENCOURS_LIBERATION_CHEQUE_TRAITE: ["A_LA_RECEPTION", "A_L_ENCAISSEMENT"],
          PLAFOND_PAIEMENT_ESPECES_MODE: ["ALERTE", "BLOCAGE"],
          RS_ASSIETTE_DEFAUT: ["TTC", "HT"]
        };
        const allowed = ALLOWED_ENUM_VALUES[existing.code];
        if (allowed && !allowed.includes(raw)) {
          throw new AppError(
            400,
            "ERR-PARAM-INVALID-ENUM-VALUE",
            `Valeur non autorisée pour ${existing.code}. Valeurs attendues : ${allowed.join(", ")}`,
            [{ field: "valeur_string", reason: `Expected one of: ${allowed.join(", ")}` }]
          );
        }
        nextNumeric = null;
        nextString = raw;
        changedFields.push("valeur_string");
        break;
      }
    }

    const updated = await this.repository.updateValue(ctx.tenantId, id, {
      valeur_numerique: nextNumeric,
      valeur_string: nextString,
      updated_by: ctx.userId,
      ...(body.version_lock !== undefined ? { expected_version_lock: body.version_lock } : {})
    });

    if (!updated) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "General parameter was modified by another request"
      );
    }

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.referential.updated",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        entity_type: "GENERAL_PARAMETER",
        entity_id: updated.id,
        code: updated.code,
        changed_fields: changedFields,
        version_lock: updated.version_lock
      }
    });

    return toDto(updated);
  }
}
