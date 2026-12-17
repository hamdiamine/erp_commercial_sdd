import type { PrismaClient } from "../../generated/prisma/index.js";
import type { GeneralParameterValueType } from "./system-parameters.schema.js";

export interface SystemParameterRecord {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  type_valeur: GeneralParameterValueType;
  valeur_numerique: string | null;
  valeur_string: string | null;
  modifiable: boolean;
  description: string | null;
  version_lock: number;
  created_at: Date;
  created_by: string;
  updated_at: Date;
  updated_by: string;
}

export interface ListSystemParametersFilter {
  search?: string;
  type_valeur?: GeneralParameterValueType;
}

export interface UpdateSystemParameterValuesInput {
  valeur_numerique: string | null;
  valeur_string: string | null;
  updated_by: string;
  expected_version_lock?: number;
}

export interface SystemParametersRepository {
  findManyByTenant(
    tenantId: string,
    filter: ListSystemParametersFilter
  ): Promise<SystemParameterRecord[]>;
  findByIdAndTenant(tenantId: string, id: string): Promise<SystemParameterRecord | null>;
  updateValue(
    tenantId: string,
    id: string,
    input: UpdateSystemParameterValuesInput
  ): Promise<SystemParameterRecord | null>;
}

function formatDecimalToMillimesString(value: { toFixed(dp: number): string } | null): string | null {
  if (value === null) return null;
  return value.toFixed(3);
}

export class PrismaSystemParametersRepository implements SystemParametersRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findManyByTenant(
    tenantId: string,
    filter: ListSystemParametersFilter
  ): Promise<SystemParameterRecord[]> {
    const search = filter.search?.trim();
    const rows = await this.prisma.generalParameter.findMany({
      where: {
        tenant_id: tenantId,
        ...(filter.type_valeur ? { type_valeur: filter.type_valeur } : {}),
        ...(search && search.length > 0
          ? {
              OR: [
                { code: { contains: search, mode: "insensitive" } },
                { libelle_fr: { contains: search, mode: "insensitive" } },
                { libelle_ar: { contains: search, mode: "insensitive" } }
              ]
            }
          : {})
      },
      orderBy: [{ code: "asc" }]
    });

    return rows.map((row) => ({
      ...row,
      valeur_numerique: formatDecimalToMillimesString(row.valeur_numerique)
    }));
  }

  async findByIdAndTenant(tenantId: string, id: string): Promise<SystemParameterRecord | null> {
    const row = await this.prisma.generalParameter.findFirst({
      where: {
        id,
        tenant_id: tenantId
      }
    });

    if (!row) return null;

    return {
      ...row,
      valeur_numerique: formatDecimalToMillimesString(row.valeur_numerique)
    };
  }

  async updateValue(
    tenantId: string,
    id: string,
    input: UpdateSystemParameterValuesInput
  ): Promise<SystemParameterRecord | null> {
    const updated = await this.prisma.generalParameter.updateMany({
      where: {
        id,
        tenant_id: tenantId,
        ...(input.expected_version_lock !== undefined
          ? { version_lock: input.expected_version_lock }
          : {})
      },
      data: {
        valeur_numerique: input.valeur_numerique,
        valeur_string: input.valeur_string,
        updated_by: input.updated_by,
        version_lock: { increment: 1 }
      }
    });

    if (updated.count === 0) {
      return null;
    }

    return this.findByIdAndTenant(tenantId, id);
  }
}
