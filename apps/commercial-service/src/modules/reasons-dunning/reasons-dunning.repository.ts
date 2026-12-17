import type {
  ActiveStatus,
  PrismaClient,
  ReasonUsageCategory,
  TriggerMode
} from "../../generated/prisma/index.js";

export interface ReasonActionRecord {
  id: string;
  tenant_id: string;
  code: string;
  categorie_usage: ReasonUsageCategory;
  libelle_fr: string;
  libelle_ar: string | null;
  mode_declenchement: TriggerMode;
  delai_apres_echeance_j: number | null;
  ordre_escalade: number | null;
  modele_message_code: string | null;
  statut: ActiveStatus;
  version_lock: number;
  created_at: Date;
  updated_at: Date;
}

export interface ListReasonsDunningFilters {
  categorie_usage?: ReasonUsageCategory;
  statut?: ActiveStatus;
}

export interface CreateReasonActionRepoInput {
  code: string;
  categorie_usage: ReasonUsageCategory;
  libelle_fr: string;
  libelle_ar: string | null;
  mode_declenchement: TriggerMode;
  delai_apres_echeance_j: number | null;
  ordre_escalade: number | null;
  modele_message_code: string | null;
  created_by: string;
}

export interface UpdateReasonActionRepoInput {
  code?: string;
  categorie_usage?: ReasonUsageCategory;
  libelle_fr?: string;
  libelle_ar?: string | null;
  mode_declenchement?: TriggerMode;
  delai_apres_echeance_j?: number | null;
  ordre_escalade?: number | null;
  modele_message_code?: string | null;
  updated_by: string;
  expected_version_lock?: number;
}

export interface ReasonsDunningRepository {
  findManyByTenant(
    tenantId: string,
    filters?: ListReasonsDunningFilters
  ): Promise<ReasonActionRecord[]>;
  findByIdAndTenant(tenantId: string, id: string): Promise<ReasonActionRecord | null>;
  findByCodeInTenant(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<ReasonActionRecord | null>;
  findActiveAutoByEscalationOrder(
    tenantId: string,
    ordreEscalade: number,
    excludeId?: string
  ): Promise<ReasonActionRecord | null>;
  create(tenantId: string, input: CreateReasonActionRepoInput): Promise<ReasonActionRecord>;
  update(
    tenantId: string,
    id: string,
    input: UpdateReasonActionRepoInput
  ): Promise<ReasonActionRecord | null>;
  updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<ReasonActionRecord | null>;
}

export class PrismaReasonsDunningRepository implements ReasonsDunningRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findManyByTenant(
    tenantId: string,
    filters: ListReasonsDunningFilters = {}
  ): Promise<ReasonActionRecord[]> {
    return this.prisma.reasonAction.findMany({
      where: {
        tenant_id: tenantId,
        ...(filters.categorie_usage ? { categorie_usage: filters.categorie_usage } : {}),
        ...(filters.statut ? { statut: filters.statut } : {})
      },
      orderBy: [
        { categorie_usage: "asc" },
        { ordre_escalade: "asc" },
        { code: "asc" }
      ]
    });
  }

  async findByIdAndTenant(tenantId: string, id: string): Promise<ReasonActionRecord | null> {
    return this.prisma.reasonAction.findFirst({
      where: { id, tenant_id: tenantId }
    });
  }

  async findByCodeInTenant(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<ReasonActionRecord | null> {
    return this.prisma.reasonAction.findFirst({
      where: {
        tenant_id: tenantId,
        code: { equals: normalizedCode, mode: "insensitive" },
        ...(excludeId ? { id: { not: excludeId } } : {})
      }
    });
  }

  async findActiveAutoByEscalationOrder(
    tenantId: string,
    ordreEscalade: number,
    excludeId?: string
  ): Promise<ReasonActionRecord | null> {
    return this.prisma.reasonAction.findFirst({
      where: {
        tenant_id: tenantId,
        categorie_usage: "ACTION_RECOUVREMENT",
        mode_declenchement: "AUTOMATIQUE",
        statut: "ACTIF",
        ordre_escalade: ordreEscalade,
        ...(excludeId ? { id: { not: excludeId } } : {})
      }
    });
  }

  async create(tenantId: string, input: CreateReasonActionRepoInput): Promise<ReasonActionRecord> {
    return this.prisma.reasonAction.create({
      data: {
        tenant_id: tenantId,
        code: input.code,
        categorie_usage: input.categorie_usage,
        libelle_fr: input.libelle_fr,
        libelle_ar: input.libelle_ar,
        mode_declenchement: input.mode_declenchement,
        delai_apres_echeance_j: input.delai_apres_echeance_j,
        ordre_escalade: input.ordre_escalade,
        modele_message_code: input.modele_message_code,
        statut: "ACTIF",
        created_by: input.created_by,
        updated_by: input.created_by
      }
    });
  }

  async update(
    tenantId: string,
    id: string,
    input: UpdateReasonActionRepoInput
  ): Promise<ReasonActionRecord | null> {
    const res = await this.prisma.reasonAction.updateMany({
      where: {
        id,
        tenant_id: tenantId,
        ...(input.expected_version_lock !== undefined
          ? { version_lock: input.expected_version_lock }
          : {})
      },
      data: {
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.categorie_usage !== undefined ? { categorie_usage: input.categorie_usage } : {}),
        ...(input.libelle_fr !== undefined ? { libelle_fr: input.libelle_fr } : {}),
        ...(input.libelle_ar !== undefined ? { libelle_ar: input.libelle_ar } : {}),
        ...(input.mode_declenchement !== undefined
          ? { mode_declenchement: input.mode_declenchement }
          : {}),
        ...(input.delai_apres_echeance_j !== undefined
          ? { delai_apres_echeance_j: input.delai_apres_echeance_j }
          : {}),
        ...(input.ordre_escalade !== undefined ? { ordre_escalade: input.ordre_escalade } : {}),
        ...(input.modele_message_code !== undefined
          ? { modele_message_code: input.modele_message_code }
          : {}),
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
  ): Promise<ReasonActionRecord | null> {
    const res = await this.prisma.reasonAction.updateMany({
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
