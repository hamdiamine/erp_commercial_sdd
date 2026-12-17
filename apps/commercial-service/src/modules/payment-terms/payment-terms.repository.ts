import type {
  ActiveStatus,
  DueDateBase,
  PaymentMethod,
  Prisma,
  PrismaClient
} from "../../generated/prisma/index.js";
import type { PaymentTranche } from "./payment-terms.schema.js";

export interface PaymentTermRecord {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  mode_reglement: PaymentMethod;
  base_calcul_echeance: DueDateBase;
  nb_jours: number;
  fin_de_mois: boolean;
  nb_echeances: number;
  tranches_json: PaymentTranche[];
  taux_rs_defaut: string;
  statut: ActiveStatus;
  version_lock: number;
  created_at: Date;
  updated_at: Date;
}

export interface ListPaymentTermsFilters {
  mode_reglement?: PaymentMethod;
  base_calcul_echeance?: DueDateBase;
  statut?: ActiveStatus;
}

export interface CreatePaymentTermRepoInput {
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  mode_reglement: PaymentMethod;
  base_calcul_echeance: DueDateBase;
  nb_jours: number;
  fin_de_mois: boolean;
  nb_echeances: number;
  tranches_json: PaymentTranche[];
  taux_rs_defaut: string;
  created_by: string;
}

export interface UpdatePaymentTermRepoInput {
  code?: string;
  libelle_fr?: string;
  libelle_ar?: string | null;
  mode_reglement?: PaymentMethod;
  base_calcul_echeance?: DueDateBase;
  nb_jours?: number;
  fin_de_mois?: boolean;
  nb_echeances?: number;
  tranches_json?: PaymentTranche[];
  taux_rs_defaut?: string;
  updated_by: string;
  expected_version_lock?: number;
}

export interface PaymentTermsRepository {
  findManyByTenant(
    tenantId: string,
    filters?: ListPaymentTermsFilters
  ): Promise<PaymentTermRecord[]>;
  findByIdAndTenant(tenantId: string, id: string): Promise<PaymentTermRecord | null>;
  findByCodeInTenant(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<PaymentTermRecord | null>;
  create(tenantId: string, input: CreatePaymentTermRepoInput): Promise<PaymentTermRecord>;
  update(
    tenantId: string,
    id: string,
    input: UpdatePaymentTermRepoInput
  ): Promise<PaymentTermRecord | null>;
  updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<PaymentTermRecord | null>;
}

function parseTranchesJson(raw: Prisma.JsonValue): PaymentTranche[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is { pct: number; jours: number } =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as Record<string, unknown>)["pct"] === "number" &&
        typeof (item as Record<string, unknown>)["jours"] === "number"
    )
    .map((item) => ({ pct: item.pct, jours: item.jours }));
}

function mapPaymentTerm(row: {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  mode_reglement: PaymentMethod;
  base_calcul_echeance: DueDateBase;
  nb_jours: number;
  fin_de_mois: boolean;
  nb_echeances: number;
  tranches_json: Prisma.JsonValue;
  taux_rs_defaut: Prisma.Decimal;
  statut: ActiveStatus;
  version_lock: number;
  created_at: Date;
  updated_at: Date;
}): PaymentTermRecord {
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    code: row.code,
    libelle_fr: row.libelle_fr,
    libelle_ar: row.libelle_ar,
    mode_reglement: row.mode_reglement,
    base_calcul_echeance: row.base_calcul_echeance,
    nb_jours: row.nb_jours,
    fin_de_mois: row.fin_de_mois,
    nb_echeances: row.nb_echeances,
    tranches_json: parseTranchesJson(row.tranches_json),
    taux_rs_defaut: row.taux_rs_defaut.toFixed(2),
    statut: row.statut,
    version_lock: row.version_lock,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

export class PrismaPaymentTermsRepository implements PaymentTermsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findManyByTenant(
    tenantId: string,
    filters: ListPaymentTermsFilters = {}
  ): Promise<PaymentTermRecord[]> {
    const rows = await this.prisma.paymentTerm.findMany({
      where: {
        tenant_id: tenantId,
        ...(filters.mode_reglement ? { mode_reglement: filters.mode_reglement } : {}),
        ...(filters.base_calcul_echeance
          ? { base_calcul_echeance: filters.base_calcul_echeance }
          : {}),
        ...(filters.statut ? { statut: filters.statut } : {})
      },
      orderBy: [{ code: "asc" }]
    });
    return rows.map(mapPaymentTerm);
  }

  async findByIdAndTenant(tenantId: string, id: string): Promise<PaymentTermRecord | null> {
    const row = await this.prisma.paymentTerm.findFirst({
      where: { id, tenant_id: tenantId }
    });
    return row ? mapPaymentTerm(row) : null;
  }

  async findByCodeInTenant(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<PaymentTermRecord | null> {
    const row = await this.prisma.paymentTerm.findFirst({
      where: {
        tenant_id: tenantId,
        code: { equals: normalizedCode, mode: "insensitive" },
        ...(excludeId ? { id: { not: excludeId } } : {})
      }
    });
    return row ? mapPaymentTerm(row) : null;
  }

  async create(tenantId: string, input: CreatePaymentTermRepoInput): Promise<PaymentTermRecord> {
    const created = await this.prisma.paymentTerm.create({
      data: {
        tenant_id: tenantId,
        code: input.code,
        libelle_fr: input.libelle_fr,
        libelle_ar: input.libelle_ar,
        mode_reglement: input.mode_reglement,
        base_calcul_echeance: input.base_calcul_echeance,
        nb_jours: input.nb_jours,
        fin_de_mois: input.fin_de_mois,
        nb_echeances: input.nb_echeances,
        tranches_json: input.tranches_json as unknown as Prisma.InputJsonValue,
        taux_rs_defaut: input.taux_rs_defaut,
        statut: "ACTIF",
        created_by: input.created_by,
        updated_by: input.created_by
      }
    });
    return mapPaymentTerm(created);
  }

  async update(
    tenantId: string,
    id: string,
    input: UpdatePaymentTermRepoInput
  ): Promise<PaymentTermRecord | null> {
    const res = await this.prisma.paymentTerm.updateMany({
      where: {
        id,
        tenant_id: tenantId,
        ...(input.expected_version_lock !== undefined
          ? { version_lock: input.expected_version_lock }
          : {})
      },
      data: {
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.libelle_fr !== undefined ? { libelle_fr: input.libelle_fr } : {}),
        ...(input.libelle_ar !== undefined ? { libelle_ar: input.libelle_ar } : {}),
        ...(input.mode_reglement !== undefined ? { mode_reglement: input.mode_reglement } : {}),
        ...(input.base_calcul_echeance !== undefined
          ? { base_calcul_echeance: input.base_calcul_echeance }
          : {}),
        ...(input.nb_jours !== undefined ? { nb_jours: input.nb_jours } : {}),
        ...(input.fin_de_mois !== undefined ? { fin_de_mois: input.fin_de_mois } : {}),
        ...(input.nb_echeances !== undefined ? { nb_echeances: input.nb_echeances } : {}),
        ...(input.tranches_json !== undefined
          ? { tranches_json: input.tranches_json as unknown as Prisma.InputJsonValue }
          : {}),
        ...(input.taux_rs_defaut !== undefined ? { taux_rs_defaut: input.taux_rs_defaut } : {}),
        updated_by: input.updated_by,
        version_lock: { increment: 1 }
      }
    });
    if (res.count === 0) return null;
    return this.findByIdAndTenant(tenantId, id);
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<PaymentTermRecord | null> {
    const res = await this.prisma.paymentTerm.updateMany({
      where: {
        id,
        tenant_id: tenantId,
        ...(expectedVersionLock !== undefined ? { version_lock: expectedVersionLock } : {})
      },
      data: {
        statut,
        updated_by: updatedBy,
        version_lock: { increment: 1 }
      }
    });
    if (res.count === 0) return null;
    return this.findByIdAndTenant(tenantId, id);
  }
}
