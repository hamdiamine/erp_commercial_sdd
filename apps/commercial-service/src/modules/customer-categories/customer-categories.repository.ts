import type {
  ActiveStatus,
  Prisma,
  PrismaClient,
  ReasonUsageCategory,
  RiskLevel
} from "../../generated/prisma/index.js";

export interface ScenarioRelanceSummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  categorie_usage: ReasonUsageCategory;
  statut: ActiveStatus;
}

export interface CustomerCategoryRecord {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  niveau_risque: RiskLevel;
  encours_defaut_tnd: string;
  remise_max_pct: string | null;
  delai_alerte_contentieux_j: number;
  blocage_auto_impaye: boolean;
  scenario_relance_id: string | null;
  scenario_relance: ScenarioRelanceSummary | null;
  statut: ActiveStatus;
  version_lock: number;
  created_at: Date;
  updated_at: Date;
}

export interface ListCustomerCategoriesFilter {
  search?: string;
  niveau_risque?: RiskLevel;
  statut?: ActiveStatus;
}

export interface CreateCustomerCategoryRepoInput {
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  niveau_risque: RiskLevel;
  encours_defaut_tnd: string;
  remise_max_pct: string | null;
  delai_alerte_contentieux_j: number;
  blocage_auto_impaye: boolean;
  scenario_relance_id: string | null;
  created_by: string;
}

export interface UpdateCustomerCategoryRepoInput {
  code?: string;
  libelle_fr?: string;
  libelle_ar?: string | null;
  niveau_risque?: RiskLevel;
  encours_defaut_tnd?: string;
  remise_max_pct?: string | null;
  delai_alerte_contentieux_j?: number;
  blocage_auto_impaye?: boolean;
  scenario_relance_id?: string | null;
  updated_by: string;
  expected_version_lock?: number;
}

export interface CustomerCategoriesRepository {
  findManyByTenant(
    tenantId: string,
    filter: ListCustomerCategoriesFilter
  ): Promise<CustomerCategoryRecord[]>;
  findByIdAndTenant(tenantId: string, id: string): Promise<CustomerCategoryRecord | null>;
  findByCodeAndTenant(tenantId: string, normalizedCode: string): Promise<{ id: string } | null>;
  findReasonActionByIdAndTenant(
    tenantId: string,
    reasonActionId: string
  ): Promise<ScenarioRelanceSummary | null>;
  create(
    tenantId: string,
    input: CreateCustomerCategoryRepoInput
  ): Promise<CustomerCategoryRecord>;
  update(
    tenantId: string,
    id: string,
    input: UpdateCustomerCategoryRepoInput
  ): Promise<CustomerCategoryRecord | null>;
  updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<CustomerCategoryRecord | null>;
}

const CATEGORY_INCLUDE = {
  scenario_relance: {
    select: {
      id: true,
      code: true,
      libelle_fr: true,
      libelle_ar: true,
      categorie_usage: true,
      statut: true
    }
  }
};

type PrismaCategoryRow = Prisma.CustomerCategoryGetPayload<{
  include: typeof CATEGORY_INCLUDE;
}>;

function mapCategory(row: PrismaCategoryRow): CustomerCategoryRecord {
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    code: row.code,
    libelle_fr: row.libelle_fr,
    libelle_ar: row.libelle_ar,
    niveau_risque: row.niveau_risque,
    encours_defaut_tnd: row.encours_defaut_tnd.toFixed(3),
    remise_max_pct: row.remise_max_pct !== null ? row.remise_max_pct.toFixed(2) : null,
    delai_alerte_contentieux_j: row.delai_alerte_contentieux_j,
    blocage_auto_impaye: row.blocage_auto_impaye,
    scenario_relance_id: row.scenario_relance_id,
    scenario_relance: row.scenario_relance
      ? {
          id: row.scenario_relance.id,
          code: row.scenario_relance.code,
          libelle_fr: row.scenario_relance.libelle_fr,
          libelle_ar: row.scenario_relance.libelle_ar,
          categorie_usage: row.scenario_relance.categorie_usage,
          statut: row.scenario_relance.statut
        }
      : null,
    statut: row.statut,
    version_lock: row.version_lock,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

export class PrismaCustomerCategoriesRepository implements CustomerCategoriesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findManyByTenant(
    tenantId: string,
    filter: ListCustomerCategoriesFilter
  ): Promise<CustomerCategoryRecord[]> {
    const search = filter.search?.trim();
    const rows = await this.prisma.customerCategory.findMany({
      where: {
        tenant_id: tenantId,
        ...(filter.niveau_risque ? { niveau_risque: filter.niveau_risque } : {}),
        ...(filter.statut ? { statut: filter.statut } : {}),
        ...(search
          ? {
              OR: [
                { code: { contains: search, mode: "insensitive" } },
                { libelle_fr: { contains: search, mode: "insensitive" } },
                { libelle_ar: { contains: search, mode: "insensitive" } }
              ]
            }
          : {})
      },
      include: CATEGORY_INCLUDE,
      orderBy: [{ code: "asc" }]
    });

    return rows.map(mapCategory);
  }

  async findByIdAndTenant(tenantId: string, id: string): Promise<CustomerCategoryRecord | null> {
    const row = await this.prisma.customerCategory.findFirst({
      where: { id, tenant_id: tenantId },
      include: CATEGORY_INCLUDE
    });
    return row ? mapCategory(row) : null;
  }

  async findByCodeAndTenant(
    tenantId: string,
    normalizedCode: string
  ): Promise<{ id: string } | null> {
    return this.prisma.customerCategory.findFirst({
      where: { tenant_id: tenantId, code: normalizedCode },
      select: { id: true }
    });
  }

  async findReasonActionByIdAndTenant(
    tenantId: string,
    reasonActionId: string
  ): Promise<ScenarioRelanceSummary | null> {
    return this.prisma.reasonAction.findFirst({
      where: { id: reasonActionId, tenant_id: tenantId },
      select: {
        id: true,
        code: true,
        libelle_fr: true,
        libelle_ar: true,
        categorie_usage: true,
        statut: true
      }
    });
  }

  async create(
    tenantId: string,
    input: CreateCustomerCategoryRepoInput
  ): Promise<CustomerCategoryRecord> {
    const created = await this.prisma.customerCategory.create({
      data: {
        tenant_id: tenantId,
        code: input.code,
        libelle_fr: input.libelle_fr,
        libelle_ar: input.libelle_ar,
        niveau_risque: input.niveau_risque,
        encours_defaut_tnd: input.encours_defaut_tnd,
        remise_max_pct: input.remise_max_pct,
        delai_alerte_contentieux_j: input.delai_alerte_contentieux_j,
        blocage_auto_impaye: input.blocage_auto_impaye,
        scenario_relance_id: input.scenario_relance_id,
        statut: "ACTIF",
        created_by: input.created_by,
        updated_by: input.created_by
      },
      include: CATEGORY_INCLUDE
    });
    return mapCategory(created);
  }

  async update(
    tenantId: string,
    id: string,
    input: UpdateCustomerCategoryRepoInput
  ): Promise<CustomerCategoryRecord | null> {
    const res = await this.prisma.customerCategory.updateMany({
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
        ...(input.niveau_risque !== undefined ? { niveau_risque: input.niveau_risque } : {}),
        ...(input.encours_defaut_tnd !== undefined
          ? { encours_defaut_tnd: input.encours_defaut_tnd }
          : {}),
        ...(input.remise_max_pct !== undefined ? { remise_max_pct: input.remise_max_pct } : {}),
        ...(input.delai_alerte_contentieux_j !== undefined
          ? { delai_alerte_contentieux_j: input.delai_alerte_contentieux_j }
          : {}),
        ...(input.blocage_auto_impaye !== undefined
          ? { blocage_auto_impaye: input.blocage_auto_impaye }
          : {}),
        ...(input.scenario_relance_id !== undefined
          ? { scenario_relance_id: input.scenario_relance_id }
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
  ): Promise<CustomerCategoryRecord | null> {
    const res = await this.prisma.customerCategory.updateMany({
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
