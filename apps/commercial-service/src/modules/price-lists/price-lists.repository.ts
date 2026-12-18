import type {
  PriceListScope,
  PriceListStatus,
  Prisma,
  PrismaClient
} from "../../generated/prisma/index.js";

export interface PriceListLineRecord {
  id: string;
  tenant_id: string;
  fiche_tarif_id: string;
  article_id: string;
  qte_min: string;
  qte_max: string;
  prix_unitaire_ht: string;
  taux_remise_pct: string;
  article?: {
    id: string;
    code: string;
    designation_fr: string;
    designation_ar: string | null;
  };
}

export interface PriceListRecord {
  id: string;
  tenant_id: string;
  code: string;
  intitule: string;
  portee: PriceListScope;
  client_id: string | null;
  categorie_client_id: string | null;
  devis_origine_id: string | null;
  devise: string;
  date_debut: Date;
  date_fin: Date;
  statut: PriceListStatus;
  created_at: Date;
  created_by: string;
  updated_at: Date;
  updated_by: string;
  version_lock: number;
  client?: {
    id: string;
    code_client: string;
    raison_sociale: string;
  } | null;
  categorie_client?: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  } | null;
  lignes: PriceListLineRecord[];
}

export interface ListPriceListsFilter {
  search?: string | undefined;
  portee?: PriceListScope | undefined;
  clientId?: string | undefined;
  categorieClientId?: string | undefined;
  statut?: PriceListStatus | undefined;
  validOn?: Date | undefined;
}

export interface PriceListLineWriteData {
  article_id: string;
  qte_min: string;
  qte_max: string;
  prix_unitaire_ht: string;
  taux_remise_pct: string;
}

export interface CreatePriceListData {
  tenant_id: string;
  code: string;
  intitule: string;
  portee: PriceListScope;
  client_id: string | null;
  categorie_client_id: string | null;
  devise: string;
  date_debut: Date;
  date_fin: Date;
  statut: PriceListStatus;
  created_by: string;
  updated_by: string;
  lignes: readonly PriceListLineWriteData[];
}

export interface UpdatePriceListData {
  intitule?: string | undefined;
  portee?: PriceListScope | undefined;
  client_id?: string | null | undefined;
  categorie_client_id?: string | null | undefined;
  devise?: string | undefined;
  date_debut?: Date | undefined;
  date_fin?: Date | undefined;
  statut?: PriceListStatus | undefined;
  lignes?: readonly PriceListLineWriteData[] | undefined;
  updated_by: string;
}

export interface CustomerLookup {
  id: string;
  categorie_client_id: string;
  secteur_zone_id: string;
}

export interface StandardPricingLookup {
  prix_unitaire_ht: string;
}

export interface PriceListsRepository {
  list(tenantId: string, filter: ListPriceListsFilter): Promise<PriceListRecord[]>;
  findById(tenantId: string, id: string): Promise<PriceListRecord | null>;
  findByCode(tenantId: string, code: string): Promise<PriceListRecord | null>;
  findCustomer(tenantId: string, clientId: string): Promise<CustomerLookup | null>;
  customerCategoryExists(tenantId: string, categoryId: string): Promise<boolean>;
  findExistingArticleIds(tenantId: string, articleIds: readonly string[]): Promise<Set<string>>;
  create(data: CreatePriceListData): Promise<PriceListRecord>;
  update(tenantId: string, id: string, data: UpdatePriceListData): Promise<PriceListRecord>;
  updateStatus(
    tenantId: string,
    id: string,
    statut: PriceListStatus,
    updatedBy: string
  ): Promise<PriceListRecord>;
  findActivePriceListsForResolution(
    tenantId: string,
    articleId: string,
    clientId: string,
    categorieClientId: string,
    date: Date
  ): Promise<PriceListRecord[]>;
  findStandardPricingForResolution(
    tenantId: string,
    articleId: string,
    secteurZoneId: string,
    categorieClientId: string,
    date: Date
  ): Promise<StandardPricingLookup | null>;
}

const PRICE_LIST_INCLUDE = {
  client: {
    select: {
      id: true,
      code_client: true,
      raison_sociale: true
    }
  },
  categorie_client: {
    select: {
      id: true,
      code: true,
      libelle_fr: true,
      libelle_ar: true
    }
  },
  lignes: {
    orderBy: [{ article_id: "asc" as const }, { qte_min: "asc" as const }],
    include: {
      article: {
        select: {
          id: true,
          code: true,
          designation_fr: true,
          designation_ar: true
        }
      }
    }
  }
} satisfies Prisma.PriceListInclude;

type PrismaPriceListWithRelations = Prisma.PriceListGetPayload<{
  include: typeof PRICE_LIST_INCLUDE;
}>;

function mapPriceList(row: PrismaPriceListWithRelations): PriceListRecord {
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    code: row.code,
    intitule: row.intitule,
    portee: row.portee,
    client_id: row.client_id,
    categorie_client_id: row.categorie_client_id,
    devis_origine_id: row.devis_origine_id,
    devise: row.devise.trim(),
    date_debut: row.date_debut,
    date_fin: row.date_fin,
    statut: row.statut,
    created_at: row.created_at,
    created_by: row.created_by,
    updated_at: row.updated_at,
    updated_by: row.updated_by,
    version_lock: row.version_lock,
    client: row.client,
    categorie_client: row.categorie_client,
    lignes: row.lignes.map((line) => ({
      id: line.id,
      tenant_id: line.tenant_id,
      fiche_tarif_id: line.fiche_tarif_id,
      article_id: line.article_id,
      qte_min: line.qte_min.toFixed(3),
      qte_max: line.qte_max.toFixed(3),
      prix_unitaire_ht: line.prix_unitaire_ht.toFixed(3),
      taux_remise_pct: line.taux_remise_pct.toFixed(2),
      article: line.article
    }))
  };
}

export class PrismaPriceListsRepository implements PriceListsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(tenantId: string, filter: ListPriceListsFilter): Promise<PriceListRecord[]> {
    const where: Prisma.PriceListWhereInput = {
      tenant_id: tenantId,
      ...(filter.portee ? { portee: filter.portee } : {}),
      ...(filter.clientId ? { client_id: filter.clientId } : {}),
      ...(filter.categorieClientId ? { categorie_client_id: filter.categorieClientId } : {}),
      ...(filter.statut ? { statut: filter.statut } : {}),
      ...(filter.validOn
        ? {
            date_debut: { lte: filter.validOn },
            date_fin: { gte: filter.validOn }
          }
        : {}),
      ...(filter.search
        ? {
            OR: [
              { code: { contains: filter.search, mode: "insensitive" } },
              { intitule: { contains: filter.search, mode: "insensitive" } }
            ]
          }
        : {})
    };

    const rows = await this.prisma.priceList.findMany({
      where,
      include: PRICE_LIST_INCLUDE,
      orderBy: [{ code: "asc" }]
    });

    return rows.map(mapPriceList);
  }

  async findById(tenantId: string, id: string): Promise<PriceListRecord | null> {
    const row = await this.prisma.priceList.findFirst({
      where: { tenant_id: tenantId, id },
      include: PRICE_LIST_INCLUDE
    });
    return row ? mapPriceList(row) : null;
  }

  async findByCode(tenantId: string, code: string): Promise<PriceListRecord | null> {
    const row = await this.prisma.priceList.findFirst({
      where: { tenant_id: tenantId, code },
      include: PRICE_LIST_INCLUDE
    });
    return row ? mapPriceList(row) : null;
  }

  async findCustomer(tenantId: string, clientId: string): Promise<CustomerLookup | null> {
    const row = await this.prisma.customer.findFirst({
      where: { tenant_id: tenantId, id: clientId },
      select: {
        id: true,
        categorie_client_id: true,
        secteur_zone_id: true
      }
    });
    return row;
  }

  async customerCategoryExists(tenantId: string, categoryId: string): Promise<boolean> {
    const row = await this.prisma.customerCategory.findFirst({
      where: { tenant_id: tenantId, id: categoryId },
      select: { id: true }
    });
    return row !== null;
  }

  async findExistingArticleIds(
    tenantId: string,
    articleIds: readonly string[]
  ): Promise<Set<string>> {
    if (articleIds.length === 0) {
      return new Set<string>();
    }
    const rows = await this.prisma.articleService.findMany({
      where: {
        tenant_id: tenantId,
        id: { in: [...articleIds] }
      },
      select: { id: true }
    });
    return new Set(rows.map((r) => r.id));
  }

  async create(data: CreatePriceListData): Promise<PriceListRecord> {
    const created = await this.prisma.priceList.create({
      data: {
        tenant_id: data.tenant_id,
        code: data.code,
        intitule: data.intitule,
        portee: data.portee,
        client_id: data.client_id,
        categorie_client_id: data.categorie_client_id,
        devise: data.devise,
        date_debut: data.date_debut,
        date_fin: data.date_fin,
        statut: data.statut,
        created_by: data.created_by,
        updated_by: data.updated_by,
        lignes: {
          create: data.lignes.map((line) => ({
            tenant_id: data.tenant_id,
            article_id: line.article_id,
            qte_min: line.qte_min,
            qte_max: line.qte_max,
            prix_unitaire_ht: line.prix_unitaire_ht,
            taux_remise_pct: line.taux_remise_pct
          }))
        }
      },
      include: PRICE_LIST_INCLUDE
    });
    return mapPriceList(created);
  }

  async update(
    tenantId: string,
    id: string,
    data: UpdatePriceListData
  ): Promise<PriceListRecord> {
    const updated = await this.prisma.$transaction(async (tx) => {
      if (data.lignes !== undefined) {
        await tx.priceListLine.deleteMany({
          where: {
            tenant_id: tenantId,
            fiche_tarif_id: id
          }
        });
      }

      return tx.priceList.update({
        where: { id, tenant_id: tenantId },
        data: {
          ...(data.intitule !== undefined ? { intitule: data.intitule } : {}),
          ...(data.portee !== undefined ? { portee: data.portee } : {}),
          ...(data.client_id !== undefined ? { client_id: data.client_id } : {}),
          ...(data.categorie_client_id !== undefined
            ? { categorie_client_id: data.categorie_client_id }
            : {}),
          ...(data.devise !== undefined ? { devise: data.devise } : {}),
          ...(data.date_debut !== undefined ? { date_debut: data.date_debut } : {}),
          ...(data.date_fin !== undefined ? { date_fin: data.date_fin } : {}),
          ...(data.statut !== undefined ? { statut: data.statut } : {}),
          ...(data.lignes !== undefined
            ? {
                lignes: {
                  create: data.lignes.map((line) => ({
                    tenant_id: tenantId,
                    article_id: line.article_id,
                    qte_min: line.qte_min,
                    qte_max: line.qte_max,
                    prix_unitaire_ht: line.prix_unitaire_ht,
                    taux_remise_pct: line.taux_remise_pct
                  }))
                }
              }
            : {}),
          updated_by: data.updated_by,
          version_lock: { increment: 1 }
        },
        include: PRICE_LIST_INCLUDE
      });
    });

    return mapPriceList(updated);
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: PriceListStatus,
    updatedBy: string
  ): Promise<PriceListRecord> {
    const updated = await this.prisma.priceList.update({
      where: { id, tenant_id: tenantId },
      data: {
        statut,
        updated_by: updatedBy,
        version_lock: { increment: 1 }
      },
      include: PRICE_LIST_INCLUDE
    });
    return mapPriceList(updated);
  }

  async findActivePriceListsForResolution(
    tenantId: string,
    articleId: string,
    clientId: string,
    categorieClientId: string,
    date: Date
  ): Promise<PriceListRecord[]> {
    const rows = await this.prisma.priceList.findMany({
      where: {
        tenant_id: tenantId,
        statut: "ACTIVE",
        date_debut: { lte: date },
        date_fin: { gte: date },
        OR: [
          { portee: { in: ["CLIENT", "CONTRAT"] }, client_id: clientId },
          { portee: "CATEGORIE_CLIENT", categorie_client_id: categorieClientId },
          { portee: "GLOBAL" }
        ],
        lignes: {
          some: {
            tenant_id: tenantId,
            article_id: articleId
          }
        }
      },
      include: PRICE_LIST_INCLUDE,
      orderBy: [{ date_debut: "desc" }, { code: "asc" }]
    });

    return rows.map(mapPriceList);
  }

  async findStandardPricingForResolution(
    tenantId: string,
    articleId: string,
    secteurZoneId: string,
    categorieClientId: string,
    date: Date
  ): Promise<StandardPricingLookup | null> {
    const pricings = await this.prisma.pricing.findMany({
      where: {
        tenant_id: tenantId,
        article_id: articleId,
        statut: "ACTIF",
        OR: [
          { secteur_zone_id: secteurZoneId, categorie_client_id: categorieClientId },
          { secteur_zone_id: secteurZoneId, categorie_client_id: null },
          { secteur_zone_id: null, categorie_client_id: categorieClientId },
          { secteur_zone_id: null, categorie_client_id: null }
        ]
      },
      include: {
        periods: {
          where: {
            tenant_id: tenantId,
            date_debut: { lte: date },
            OR: [{ date_fin: null }, { date_fin: { gte: date } }]
          },
          orderBy: [{ date_debut: "desc" }],
          take: 1
        }
      }
    });

    const ranked = pricings
      .filter((p) => p.periods.length > 0)
      .sort((a, b) => {
        const score = (p: typeof a): number =>
          (p.secteur_zone_id === secteurZoneId ? 2 : 0) +
          (p.categorie_client_id === categorieClientId ? 1 : 0);
        return score(b) - score(a);
      });

    const best = ranked[0]?.periods[0];
    if (!best) return null;
    return {
      prix_unitaire_ht: best.prix_unitaire_ht.toFixed(3)
    };
  }
}
