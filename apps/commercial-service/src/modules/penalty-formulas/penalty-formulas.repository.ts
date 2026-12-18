import type { ActiveStatus, PenaltyFormula, Prisma, PrismaClient } from "../../generated/prisma/index.js";

export interface PenaltyFormulaRecord {
  id: string;
  tenant_id: string;
  code: string;
  intitule: string;
  expression: string;
  taux_fixe_pct: string;
  plafond_pct: string;
  jours_franchise: number;
  modifiable_facture: boolean;
  statut: ActiveStatus;
  created_at: Date;
  created_by: string;
  updated_at: Date;
  updated_by: string;
  version_lock: number;
}

export interface ListPenaltyFormulasFilter {
  search?: string | undefined;
  statut?: ActiveStatus | undefined;
}

export interface CreatePenaltyFormulaData {
  tenant_id: string;
  code: string;
  intitule: string;
  expression: string;
  taux_fixe_pct: string;
  plafond_pct: string;
  jours_franchise: number;
  modifiable_facture: boolean;
  created_by: string;
  updated_by: string;
}

export interface UpdatePenaltyFormulaData {
  intitule?: string | undefined;
  expression?: string | undefined;
  taux_fixe_pct?: string | undefined;
  plafond_pct?: string | undefined;
  jours_franchise?: number | undefined;
  modifiable_facture?: boolean | undefined;
  updated_by: string;
}

export interface PenaltyFormulasRepository {
  list(tenantId: string, filter: ListPenaltyFormulasFilter): Promise<PenaltyFormulaRecord[]>;
  findById(tenantId: string, id: string): Promise<PenaltyFormulaRecord | null>;
  findByCode(tenantId: string, code: string): Promise<PenaltyFormulaRecord | null>;
  create(data: CreatePenaltyFormulaData): Promise<PenaltyFormulaRecord>;
  update(
    tenantId: string,
    id: string,
    data: UpdatePenaltyFormulaData
  ): Promise<PenaltyFormulaRecord>;
  updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string
  ): Promise<PenaltyFormulaRecord>;
}

function mapPenaltyFormula(row: PenaltyFormula): PenaltyFormulaRecord {
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    code: row.code,
    intitule: row.intitule,
    expression: row.expression,
    taux_fixe_pct: row.taux_fixe_pct.toFixed(4),
    plafond_pct: row.plafond_pct.toFixed(2),
    jours_franchise: row.jours_franchise,
    modifiable_facture: row.modifiable_facture,
    statut: row.statut,
    created_at: row.created_at,
    created_by: row.created_by,
    updated_at: row.updated_at,
    updated_by: row.updated_by,
    version_lock: row.version_lock
  };
}

export class PrismaPenaltyFormulasRepository implements PenaltyFormulasRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(
    tenantId: string,
    filter: ListPenaltyFormulasFilter
  ): Promise<PenaltyFormulaRecord[]> {
    const where: Prisma.PenaltyFormulaWhereInput = {
      tenant_id: tenantId,
      ...(filter.statut ? { statut: filter.statut } : {}),
      ...(filter.search
        ? {
            OR: [
              { code: { contains: filter.search, mode: "insensitive" } },
              { intitule: { contains: filter.search, mode: "insensitive" } }
            ]
          }
        : {})
    };

    const rows = await this.prisma.penaltyFormula.findMany({
      where,
      orderBy: [{ code: "asc" }]
    });

    return rows.map(mapPenaltyFormula);
  }

  async findById(tenantId: string, id: string): Promise<PenaltyFormulaRecord | null> {
    const row = await this.prisma.penaltyFormula.findFirst({
      where: { tenant_id: tenantId, id }
    });
    return row ? mapPenaltyFormula(row) : null;
  }

  async findByCode(tenantId: string, code: string): Promise<PenaltyFormulaRecord | null> {
    const row = await this.prisma.penaltyFormula.findFirst({
      where: { tenant_id: tenantId, code }
    });
    return row ? mapPenaltyFormula(row) : null;
  }

  async create(data: CreatePenaltyFormulaData): Promise<PenaltyFormulaRecord> {
    const created = await this.prisma.penaltyFormula.create({
      data: {
        tenant_id: data.tenant_id,
        code: data.code,
        intitule: data.intitule,
        expression: data.expression,
        taux_fixe_pct: data.taux_fixe_pct,
        plafond_pct: data.plafond_pct,
        jours_franchise: data.jours_franchise,
        modifiable_facture: data.modifiable_facture,
        statut: "ACTIF",
        created_by: data.created_by,
        updated_by: data.updated_by
      }
    });
    return mapPenaltyFormula(created);
  }

  async update(
    tenantId: string,
    id: string,
    data: UpdatePenaltyFormulaData
  ): Promise<PenaltyFormulaRecord> {
    const updated = await this.prisma.penaltyFormula.update({
      where: { id, tenant_id: tenantId },
      data: {
        ...(data.intitule !== undefined ? { intitule: data.intitule } : {}),
        ...(data.expression !== undefined ? { expression: data.expression } : {}),
        ...(data.taux_fixe_pct !== undefined ? { taux_fixe_pct: data.taux_fixe_pct } : {}),
        ...(data.plafond_pct !== undefined ? { plafond_pct: data.plafond_pct } : {}),
        ...(data.jours_franchise !== undefined ? { jours_franchise: data.jours_franchise } : {}),
        ...(data.modifiable_facture !== undefined
          ? { modifiable_facture: data.modifiable_facture }
          : {}),
        updated_by: data.updated_by,
        version_lock: { increment: 1 }
      }
    });
    return mapPenaltyFormula(updated);
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string
  ): Promise<PenaltyFormulaRecord> {
    const updated = await this.prisma.penaltyFormula.update({
      where: { id, tenant_id: tenantId },
      data: {
        statut,
        updated_by: updatedBy,
        version_lock: { increment: 1 }
      }
    });
    return mapPenaltyFormula(updated);
  }
}
