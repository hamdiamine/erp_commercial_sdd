import type { ActiveStatus, Prisma, PrismaClient } from "../../generated/prisma/index.js";
import { AppError } from "../../lib/errors.js";

export interface PricingArticleSummaryRecord {
  id: string;
  code: string;
  designation_fr: string;
  designation_ar: string | null;
  type_entite_indexation_id: string | null;
  famille_id: string;
  tva_defaut_id: string;
  statut: string;
}

export interface PricingSectorSummaryRecord {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  type_entite_id: string;
  statut: ActiveStatus;
}

export interface PricingCustomerCategorySummaryRecord {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  statut: ActiveStatus;
}

export interface PricingVatSummaryRecord {
  id: string;
  tenant_id: string;
  code: string;
  taux: string;
  libelle: string;
  libelle_ar: string | null;
  statut: ActiveStatus;
  version_lock: number;
}

export interface PricingPeriodRecord {
  id: string;
  tenant_id: string;
  tarification_id: string;
  tva_id: string;
  tva: PricingVatSummaryRecord;
  prix_unitaire_ht: string;
  date_debut: string;
  date_fin: string | null;
  version_lock: number;
  created_at: Date;
  updated_at: Date;
}

export interface PricingRecord {
  id: string;
  tenant_id: string;
  article_id: string;
  secteur_zone_id: string | null;
  categorie_client_id: string | null;
  statut: ActiveStatus;
  version_lock: number;
  created_at: Date;
  updated_at: Date;
  article: PricingArticleSummaryRecord;
  secteur_zone: PricingSectorSummaryRecord | null;
  categorie_client: PricingCustomerCategorySummaryRecord | null;
  current_period: PricingPeriodRecord | null;
}

export interface PricingDetailRecord extends PricingRecord {
  periods: PricingPeriodRecord[];
}

export interface AvailablePricingArticlesFilter {
  q?: string;
  categorie_client_id: string | null;
  secteur_zone_id: string | null;
}

export interface ListPricingFilter {
  article_id?: string;
  secteur_zone_id?: string;
  categorie_client_id?: string;
  statut?: ActiveStatus;
}

export interface CreatePricingWithInitialPeriodInput {
  article_id: string;
  secteur_zone_id: string | null;
  categorie_client_id: string | null;
  tva_id: string;
  prix_unitaire_ht: string;
  date_debut: string;
  created_by: string;
}

export interface OpenPricingPeriodRepoInput {
  tva_id: string;
  prix_unitaire_ht: string;
  date_debut: string;
  previous_period_closed_at: string;
  created_by: string;
}

export interface OpenPricingPeriodRepoResult {
  new_period: PricingPeriodRecord;
  previous_period_id: string | null;
  previous_period_closed_at: string | null;
}

export interface PricingRepository {
  findManyByTenant(tenantId: string, filter: ListPricingFilter): Promise<PricingRecord[]>;
  findAvailableArticles(
    tenantId: string,
    filter: AvailablePricingArticlesFilter
  ): Promise<PricingArticleSummaryRecord[]>;
  findByIdWithPeriods(tenantId: string, id: string): Promise<PricingDetailRecord | null>;
  findByAxesInTenant(
    tenantId: string,
    articleId: string,
    secteurZoneId: string | null,
    categorieClientId: string | null
  ): Promise<{ id: string } | null>;
  findPeriodsByPricingId(tenantId: string, pricingId: string): Promise<PricingPeriodRecord[]>;
  findArticleByIdAndTenant(
    tenantId: string,
    articleId: string
  ): Promise<PricingArticleSummaryRecord | null>;
  findSectorByIdAndTenant(
    tenantId: string,
    sectorId: string
  ): Promise<PricingSectorSummaryRecord | null>;
  findCustomerCategoryByIdAndTenant(
    tenantId: string,
    categoryId: string
  ): Promise<PricingCustomerCategorySummaryRecord | null>;
  findVatByIdAndTenant(tenantId: string, vatId: string): Promise<PricingVatSummaryRecord | null>;
  createWithInitialPeriod(
    tenantId: string,
    input: CreatePricingWithInitialPeriodInput
  ): Promise<PricingRecord>;
  openNewPeriod(
    tenantId: string,
    pricingId: string,
    input: OpenPricingPeriodRepoInput
  ): Promise<OpenPricingPeriodRepoResult>;
  updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<PricingRecord | null>;
}

function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseDateOnlyUtc(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

function mapVat(row: {
  id: string;
  tenant_id: string;
  code: string;
  taux: Prisma.Decimal;
  libelle: string;
  libelle_ar: string | null;
  statut: ActiveStatus;
  version_lock: number;
}): PricingVatSummaryRecord {
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    code: row.code,
    taux: row.taux.toFixed(2),
    libelle: row.libelle,
    libelle_ar: row.libelle_ar,
    statut: row.statut,
    version_lock: row.version_lock
  };
}

function mapPeriod(row: {
  id: string;
  tenant_id: string;
  tarification_id: string;
  tva_id: string;
  tva: {
    id: string;
    tenant_id: string;
    code: string;
    taux: Prisma.Decimal;
    libelle: string;
    libelle_ar: string | null;
    statut: ActiveStatus;
    version_lock: number;
  };
  prix_unitaire_ht: Prisma.Decimal;
  date_debut: Date;
  date_fin: Date | null;
  version_lock: number;
  created_at: Date;
  updated_at: Date;
}): PricingPeriodRecord {
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    tarification_id: row.tarification_id,
    tva_id: row.tva_id,
    tva: mapVat(row.tva),
    prix_unitaire_ht: row.prix_unitaire_ht.toFixed(3),
    date_debut: formatDateOnly(row.date_debut),
    date_fin: row.date_fin ? formatDateOnly(row.date_fin) : null,
    version_lock: row.version_lock,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

const PRICING_INCLUDE = {
  article: {
    select: {
      id: true,
      code: true,
      designation_fr: true,
      designation_ar: true,
      type_entite_indexation_id: true,
      famille_id: true,
      statut: true,
      famille: {
        select: {
          tva_defaut_id: true
        }
      }
    }
  },
  secteur_zone: {
    select: {
      id: true,
      code: true,
      libelle_fr: true,
      libelle_ar: true,
      type_entite_id: true,
      statut: true
    }
  },
  categorie_client: {
    select: {
      id: true,
      code: true,
      libelle_fr: true,
      libelle_ar: true,
      statut: true
    }
  },
  periods: {
    include: {
      tva: true
    },
    orderBy: [{ date_debut: "desc" as const }, { created_at: "desc" as const }]
  }
};

type PrismaPricingRow = Prisma.PricingGetPayload<{
  include: typeof PRICING_INCLUDE;
}>;

function mapPricing(row: PrismaPricingRow): PricingDetailRecord {
  const periods = row.periods.map(mapPeriod);
  const currentPeriod = periods.find((p) => p.date_fin === null) ?? null;

  return {
    id: row.id,
    tenant_id: row.tenant_id,
    article_id: row.article_id,
    secteur_zone_id: row.secteur_zone_id,
    categorie_client_id: row.categorie_client_id,
    statut: row.statut,
    version_lock: row.version_lock,
    created_at: row.created_at,
    updated_at: row.updated_at,
    article: {
      id: row.article.id,
      code: row.article.code,
      designation_fr: row.article.designation_fr,
      designation_ar: row.article.designation_ar,
      type_entite_indexation_id: row.article.type_entite_indexation_id,
      famille_id: row.article.famille_id,
      tva_defaut_id: row.article.famille.tva_defaut_id,
      statut: row.article.statut
    },
    secteur_zone: row.secteur_zone
      ? {
          id: row.secteur_zone.id,
          code: row.secteur_zone.code,
          libelle_fr: row.secteur_zone.libelle_fr,
          libelle_ar: row.secteur_zone.libelle_ar,
          type_entite_id: row.secteur_zone.type_entite_id,
          statut: row.secteur_zone.statut
        }
      : null,
    categorie_client: row.categorie_client
      ? {
          id: row.categorie_client.id,
          code: row.categorie_client.code,
          libelle_fr: row.categorie_client.libelle_fr,
          libelle_ar: row.categorie_client.libelle_ar,
          statut: row.categorie_client.statut
        }
      : null,
    current_period: currentPeriod,
    periods
  };
}

export class PrismaPricingRepository implements PricingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findManyByTenant(tenantId: string, filter: ListPricingFilter): Promise<PricingRecord[]> {
    const rows = await this.prisma.pricing.findMany({
      where: {
        tenant_id: tenantId,
        ...(filter.article_id ? { article_id: filter.article_id } : {}),
        ...(filter.secteur_zone_id ? { secteur_zone_id: filter.secteur_zone_id } : {}),
        ...(filter.categorie_client_id
          ? { categorie_client_id: filter.categorie_client_id }
          : {}),
        ...(filter.statut ? { statut: filter.statut } : {})
      },
      include: PRICING_INCLUDE,
      orderBy: [{ created_at: "desc" }]
    });

    return rows.map((row) => {
      const mapped = mapPricing(row);
      const { periods: _periods, ...summary } = mapped;
      return summary;
    });
  }

  async findAvailableArticles(
    tenantId: string,
    filter: AvailablePricingArticlesFilter
  ): Promise<PricingArticleSummaryRecord[]> {
    const rows = await this.prisma.articleService.findMany({
      where: {
        tenant_id: tenantId,
        statut: "ACTIF",
        ...(filter.q
          ? {
              OR: [
                { code: { contains: filter.q, mode: "insensitive" } },
                { designation_fr: { contains: filter.q, mode: "insensitive" } },
                { designation_ar: { contains: filter.q, mode: "insensitive" } }
              ]
            }
          : {}),
        pricings: {
          none: {
            tenant_id: tenantId,
            categorie_client_id: filter.categorie_client_id,
            secteur_zone_id: filter.secteur_zone_id
          }
        }
      },
      select: {
        id: true,
        code: true,
        designation_fr: true,
        designation_ar: true,
        type_entite_indexation_id: true,
        famille_id: true,
        statut: true,
        famille: {
          select: { tva_defaut_id: true }
        }
      },
      orderBy: [{ code: "asc" }]
    });

    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      designation_fr: row.designation_fr,
      designation_ar: row.designation_ar,
      type_entite_indexation_id: row.type_entite_indexation_id,
      famille_id: row.famille_id,
      tva_defaut_id: row.famille.tva_defaut_id,
      statut: row.statut
    }));
  }

  async findByIdWithPeriods(tenantId: string, id: string): Promise<PricingDetailRecord | null> {
    const row = await this.prisma.pricing.findFirst({
      where: { id, tenant_id: tenantId },
      include: PRICING_INCLUDE
    });
    return row ? mapPricing(row) : null;
  }

  async findByAxesInTenant(
    tenantId: string,
    articleId: string,
    secteurZoneId: string | null,
    categorieClientId: string | null
  ): Promise<{ id: string } | null> {
    return this.prisma.pricing.findFirst({
      where: {
        tenant_id: tenantId,
        article_id: articleId,
        secteur_zone_id: secteurZoneId,
        categorie_client_id: categorieClientId
      },
      select: { id: true }
    });
  }

  async findPeriodsByPricingId(
    tenantId: string,
    pricingId: string
  ): Promise<PricingPeriodRecord[]> {
    const rows = await this.prisma.pricingPeriod.findMany({
      where: {
        tenant_id: tenantId,
        tarification_id: pricingId
      },
      include: {
        tva: true
      },
      orderBy: [{ date_debut: "desc" }, { created_at: "desc" }]
    });
    return rows.map(mapPeriod);
  }

  async findArticleByIdAndTenant(
    tenantId: string,
    articleId: string
  ): Promise<PricingArticleSummaryRecord | null> {
    const row = await this.prisma.articleService.findFirst({
      where: { id: articleId, tenant_id: tenantId },
      select: {
        id: true,
        code: true,
        designation_fr: true,
        designation_ar: true,
        type_entite_indexation_id: true,
        famille_id: true,
        statut: true,
        famille: {
          select: { tva_defaut_id: true }
        }
      }
    });
    if (!row) return null;
    return {
      id: row.id,
      code: row.code,
      designation_fr: row.designation_fr,
      designation_ar: row.designation_ar,
      type_entite_indexation_id: row.type_entite_indexation_id,
      famille_id: row.famille_id,
      tva_defaut_id: row.famille.tva_defaut_id,
      statut: row.statut
    };
  }

  async findSectorByIdAndTenant(
    tenantId: string,
    sectorId: string
  ): Promise<PricingSectorSummaryRecord | null> {
    return this.prisma.sectorZone.findFirst({
      where: { id: sectorId, tenant_id: tenantId },
      select: {
        id: true,
        code: true,
        libelle_fr: true,
        libelle_ar: true,
        type_entite_id: true,
        statut: true
      }
    });
  }

  async findCustomerCategoryByIdAndTenant(
    tenantId: string,
    categoryId: string
  ): Promise<PricingCustomerCategorySummaryRecord | null> {
    return this.prisma.customerCategory.findFirst({
      where: { id: categoryId, tenant_id: tenantId },
      select: {
        id: true,
        code: true,
        libelle_fr: true,
        libelle_ar: true,
        statut: true
      }
    });
  }

  async findVatByIdAndTenant(
    tenantId: string,
    vatId: string
  ): Promise<PricingVatSummaryRecord | null> {
    const row = await this.prisma.vatRate.findFirst({
      where: { id: vatId, tenant_id: tenantId }
    });
    return row ? mapVat(row) : null;
  }

  async createWithInitialPeriod(
    tenantId: string,
    input: CreatePricingWithInitialPeriodInput
  ): Promise<PricingRecord> {
    const created = await this.prisma.$transaction(async (tx) => {
      const pricing = await tx.pricing.create({
        data: {
          tenant_id: tenantId,
          article_id: input.article_id,
          secteur_zone_id: input.secteur_zone_id,
          categorie_client_id: input.categorie_client_id,
          statut: "ACTIF",
          created_by: input.created_by,
          updated_by: input.created_by
        }
      });

      await tx.pricingPeriod.create({
        data: {
          tenant_id: tenantId,
          tarification_id: pricing.id,
          tva_id: input.tva_id,
          prix_unitaire_ht: input.prix_unitaire_ht,
          date_debut: parseDateOnlyUtc(input.date_debut),
          date_fin: null,
          created_by: input.created_by,
          updated_by: input.created_by
        }
      });

      return tx.pricing.findFirstOrThrow({
        where: { id: pricing.id, tenant_id: tenantId },
        include: PRICING_INCLUDE
      });
    });

    const { periods: _periods, ...summary } = mapPricing(created);
    return summary;
  }

  async openNewPeriod(
    tenantId: string,
    pricingId: string,
    input: OpenPricingPeriodRepoInput
  ): Promise<OpenPricingPeriodRepoResult> {
    return this.prisma.$transaction(async (tx) => {
      const currentOpen = await tx.pricingPeriod.findFirst({
        where: {
          tenant_id: tenantId,
          tarification_id: pricingId,
          date_fin: null
        }
      });

      let previousPeriodId: string | null = null;
      let previousClosedAt: string | null = null;

      if (currentOpen) {
        const currentStartStr = formatDateOnly(currentOpen.date_debut);
        if (input.date_debut <= currentStartStr) {
          throw new AppError(
            400,
            "ERR-TAR-DATE-INVALID",
            `New period start date (${input.date_debut}) must be strictly after current open period start date (${currentStartStr})`
          );
        }

        await tx.pricingPeriod.update({
          where: { id: currentOpen.id },
          data: {
            date_fin: parseDateOnlyUtc(input.previous_period_closed_at),
            updated_by: input.created_by,
            version_lock: { increment: 1 }
          }
        });

        previousPeriodId = currentOpen.id;
        previousClosedAt = input.previous_period_closed_at;
      }

      const createdPeriod = await tx.pricingPeriod.create({
        data: {
          tenant_id: tenantId,
          tarification_id: pricingId,
          tva_id: input.tva_id,
          prix_unitaire_ht: input.prix_unitaire_ht,
          date_debut: parseDateOnlyUtc(input.date_debut),
          date_fin: null,
          created_by: input.created_by,
          updated_by: input.created_by
        },
        include: {
          tva: true
        }
      });

      return {
        new_period: mapPeriod(createdPeriod),
        previous_period_id: previousPeriodId,
        previous_period_closed_at: previousClosedAt
      };
    });
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<PricingRecord | null> {
    const res = await this.prisma.pricing.updateMany({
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

    const updated = await this.findByIdWithPeriods(tenantId, id);
    if (!updated) return null;
    const { periods: _periods, ...summary } = updated;
    return summary;
  }
}
