import type {
  ActiveStatus,
  ArticleStatus,
  CustomerStatus,
  PriceListScope,
  PrismaClient
} from "../../generated/prisma/index.js";

export interface PricingCustomerRecord {
  id: string;
  tenant_id: string;
  code_client: string;
  raison_sociale: string;
  categorie_client_id: string;
  secteur_zone_id: string;
  statut: CustomerStatus;
  exonere_tva: boolean;
  fodec_exempt: boolean;
  stamp_duty_exempt: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_po_ref: string | null;
  vat_suspension_valid_from: Date | null;
  vat_suspension_valid_until: Date | null;
  categorie_client: {
    id: string;
    remise_max_pct: string | null;
  };
  secteur_zone: {
    id: string;
    path: string;
  };
}

export interface PricingArticleRecord {
  id: string;
  tenant_id: string;
  code: string;
  designation_fr: string;
  designation_ar: string | null;
  type_entite_indexation_id: string | null;
  soumis_fodec: boolean;
  prix_verrouille_facture: boolean;
  elements_lies_ids: string[];
  statut: ArticleStatus;
  unite: {
    code: string;
  };
  famille: {
    tva_defaut: {
      id: string;
      code: string;
      taux: string;
    };
  };
  sous_famille: {
    remise_max_pct: string | null;
  };
}

export interface PricingSectorNodeRecord {
  id: string;
  code: string;
  libelle_fr: string;
  type_entite_id: string;
}

export interface PricingPriceListCandidateRecord {
  id: string;
  portee: PriceListScope;
  client_id: string | null;
  categorie_client_id: string | null;
  date_debut: Date;
  updated_at: Date;
  lignes: Array<{
    article_id: string;
    qte_min: string;
    qte_max: string;
    prix_unitaire_ht: string;
    taux_remise_pct: string;
  }>;
}

export interface PricingRuleCandidateRecord {
  id: string;
  secteur_zone_id: string | null;
  categorie_client_id: string | null;
  statut: ActiveStatus;
  periods: Array<{
    id: string;
    prix_unitaire_ht: string;
    date_debut: Date;
    date_fin: Date | null;
    tva: {
      id: string;
      code: string;
      taux: string;
    };
  }>;
}

export interface SalesPricingRepository {
  findCustomerForPricing(tenantId: string, clientId: string): Promise<PricingCustomerRecord | null>;
  findArticleForPricing(tenantId: string, articleId: string): Promise<PricingArticleRecord | null>;
  findSectorAncestorsByType(
    tenantId: string,
    ancestorIds: readonly string[],
    typeEntiteId: string
  ): Promise<PricingSectorNodeRecord | null>;
  findActivePriceListsForArticle(
    tenantId: string,
    articleId: string,
    clientId: string,
    categorieClientId: string,
    dateDocument: Date
  ): Promise<PricingPriceListCandidateRecord[]>;
  findActivePricingsForArticle(
    tenantId: string,
    articleId: string,
    dateDocument: Date
  ): Promise<PricingRuleCandidateRecord[]>;
  findLinkedArticles(tenantId: string, articleIds: readonly string[]): Promise<PricingArticleRecord[]>;
}

function parseElementsLies(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === "string" && item.length > 0);
}

export class PrismaSalesPricingRepository implements SalesPricingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findCustomerForPricing(
    tenantId: string,
    clientId: string
  ): Promise<PricingCustomerRecord | null> {
    const row = await this.prisma.customer.findFirst({
      where: {
        tenant_id: tenantId,
        id: clientId
      },
      include: {
        categorie_client: {
          select: {
            id: true,
            remise_max_pct: true
          }
        },
        secteur_zone: {
          select: {
            id: true,
            path: true
          }
        }
      }
    });

    if (!row) return null;

    return {
      id: row.id,
      tenant_id: row.tenant_id,
      code_client: row.code_client,
      raison_sociale: row.raison_sociale,
      categorie_client_id: row.categorie_client_id,
      secteur_zone_id: row.secteur_zone_id,
      statut: row.statut,
      exonere_tva: row.exonere_tva,
      fodec_exempt: row.fodec_exempt,
      stamp_duty_exempt: row.stamp_duty_exempt,
      vat_suspension_cert_number: row.vat_suspension_cert_number,
      vat_suspension_po_ref: row.vat_suspension_po_ref,
      vat_suspension_valid_from: row.vat_suspension_valid_from,
      vat_suspension_valid_until: row.vat_suspension_valid_until,
      categorie_client: {
        id: row.categorie_client.id,
        remise_max_pct:
          row.categorie_client.remise_max_pct !== null
            ? row.categorie_client.remise_max_pct.toFixed(2)
            : null
      },
      secteur_zone: {
        id: row.secteur_zone.id,
        path: row.secteur_zone.path
      }
    };
  }

  async findArticleForPricing(
    tenantId: string,
    articleId: string
  ): Promise<PricingArticleRecord | null> {
    const row = await this.prisma.articleService.findFirst({
      where: {
        tenant_id: tenantId,
        id: articleId
      },
      include: {
        unite: {
          select: {
            code: true
          }
        },
        famille: {
          include: {
            tva_defaut: {
              select: {
                id: true,
                code: true,
                taux: true
              }
            }
          }
        },
        sous_famille: {
          select: {
            remise_max_pct: true
          }
        }
      }
    });

    if (!row) return null;

    return {
      id: row.id,
      tenant_id: row.tenant_id,
      code: row.code,
      designation_fr: row.designation_fr,
      designation_ar: row.designation_ar,
      type_entite_indexation_id: row.type_entite_indexation_id,
      soumis_fodec: row.soumis_fodec,
      prix_verrouille_facture: row.prix_verrouille_facture,
      elements_lies_ids: parseElementsLies(row.elements_lies_ids),
      statut: row.statut,
      unite: {
        code: row.unite.code
      },
      famille: {
        tva_defaut: {
          id: row.famille.tva_defaut.id,
          code: row.famille.tva_defaut.code,
          taux: row.famille.tva_defaut.taux.toFixed(2)
        }
      },
      sous_famille: {
        remise_max_pct:
          row.sous_famille.remise_max_pct !== null
            ? row.sous_famille.remise_max_pct.toFixed(2)
            : null
      }
    };
  }

  async findSectorAncestorsByType(
    tenantId: string,
    ancestorIds: readonly string[],
    typeEntiteId: string
  ): Promise<PricingSectorNodeRecord | null> {
    if (ancestorIds.length === 0) return null;

    const row = await this.prisma.sectorZone.findFirst({
      where: {
        tenant_id: tenantId,
        id: { in: [...ancestorIds] },
        type_entite_id: typeEntiteId
      },
      select: {
        id: true,
        code: true,
        libelle_fr: true,
        type_entite_id: true
      }
    });

    return row;
  }

  async findActivePriceListsForArticle(
    tenantId: string,
    articleId: string,
    clientId: string,
    categorieClientId: string,
    dateDocument: Date
  ): Promise<PricingPriceListCandidateRecord[]> {
    const rows = await this.prisma.priceList.findMany({
      where: {
        tenant_id: tenantId,
        statut: "ACTIVE",
        date_debut: { lte: dateDocument },
        date_fin: { gte: dateDocument },
        OR: [
          { portee: { in: ["CLIENT", "CONTRAT"] }, client_id: clientId },
          { portee: "CATEGORIE_CLIENT", categorie_client_id: categorieClientId },
          { portee: "GLOBAL" }
        ],
        lignes: {
          some: {
            article_id: articleId
          }
        }
      },
      include: {
        lignes: {
          where: {
            article_id: articleId
          }
        }
      },
      orderBy: [{ date_debut: "desc" }, { updated_at: "desc" }]
    });

    return rows.map((row) => ({
      id: row.id,
      portee: row.portee,
      client_id: row.client_id,
      categorie_client_id: row.categorie_client_id,
      date_debut: row.date_debut,
      updated_at: row.updated_at,
      lignes: row.lignes.map((l) => ({
        article_id: l.article_id,
        qte_min: l.qte_min.toFixed(3),
        qte_max: l.qte_max.toFixed(3),
        prix_unitaire_ht: l.prix_unitaire_ht.toFixed(3),
        taux_remise_pct: l.taux_remise_pct.toFixed(2)
      }))
    }));
  }

  async findActivePricingsForArticle(
    tenantId: string,
    articleId: string,
    dateDocument: Date
  ): Promise<PricingRuleCandidateRecord[]> {
    const rows = await this.prisma.pricing.findMany({
      where: {
        tenant_id: tenantId,
        article_id: articleId,
        statut: "ACTIF"
      },
      include: {
        periods: {
          where: {
            date_debut: { lte: dateDocument },
            OR: [{ date_fin: null }, { date_fin: { gte: dateDocument } }]
          },
          orderBy: { date_debut: "desc" },
          include: {
            tva: {
              select: {
                id: true,
                code: true,
                taux: true
              }
            }
          }
        }
      }
    });

    return rows.map((row) => ({
      id: row.id,
      secteur_zone_id: row.secteur_zone_id,
      categorie_client_id: row.categorie_client_id,
      statut: row.statut,
      periods: row.periods.map((p) => ({
        id: p.id,
        prix_unitaire_ht: p.prix_unitaire_ht.toFixed(3),
        date_debut: p.date_debut,
        date_fin: p.date_fin,
        tva: {
          id: p.tva.id,
          code: p.tva.code,
          taux: p.tva.taux.toFixed(2)
        }
      }))
    }));
  }

  async findLinkedArticles(
    tenantId: string,
    articleIds: readonly string[]
  ): Promise<PricingArticleRecord[]> {
    if (articleIds.length === 0) return [];
    const rows = await this.prisma.articleService.findMany({
      where: {
        tenant_id: tenantId,
        id: { in: [...articleIds] },
        statut: "ACTIF"
      },
      include: {
        unite: {
          select: {
            code: true
          }
        },
        famille: {
          include: {
            tva_defaut: {
              select: {
                id: true,
                code: true,
                taux: true
              }
            }
          }
        },
        sous_famille: {
          select: {
            remise_max_pct: true
          }
        }
      }
    });

    return rows.map((row) => ({
      id: row.id,
      tenant_id: row.tenant_id,
      code: row.code,
      designation_fr: row.designation_fr,
      designation_ar: row.designation_ar,
      type_entite_indexation_id: row.type_entite_indexation_id,
      soumis_fodec: row.soumis_fodec,
      prix_verrouille_facture: row.prix_verrouille_facture,
      elements_lies_ids: parseElementsLies(row.elements_lies_ids),
      statut: row.statut,
      unite: {
        code: row.unite.code
      },
      famille: {
        tva_defaut: {
          id: row.famille.tva_defaut.id,
          code: row.famille.tva_defaut.code,
          taux: row.famille.tva_defaut.taux.toFixed(2)
        }
      },
      sous_famille: {
        remise_max_pct:
          row.sous_famille.remise_max_pct !== null
            ? row.sous_famille.remise_max_pct.toFixed(2)
            : null
      }
    }));
  }
}
