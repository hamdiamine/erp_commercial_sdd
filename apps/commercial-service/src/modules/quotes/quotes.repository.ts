import crypto from "node:crypto";
import type {
  CustomerStatus,
  CustomerType,
  LineDiscountType,
  OrderStatus,
  Prisma,
  PrismaClient,
  QuoteStatus,
  RiskLevel,
  TariffSource
} from "../../generated/prisma/index.js";
import {
  createEmptyLinkedDocuments,
  deduplicateDocumentLinks,
  formatIsoDateOnly,
  type LinkedDocumentsGroup
} from "../../lib/document-links.js";

export interface QuoteCustomerSummaryRecord {
  id: string;
  code_client: string;
  raison_sociale: string;
  type_client: CustomerType;
  matricule_fiscal: string;
  registre_rne: string | null;
  email_facturation: string;
  telephone: string;
  adresse: string;
  categorie_client_id: string;
  niveau_risque: RiskLevel;
  secteur_zone_id: string;
  modalite_paiement_id: string | null;
  encours_autorise_tnd: string;
  encours_consomme_tnd: string;
  exonere_tva: boolean;
  fodec_exempt: boolean;
  stamp_duty_exempt: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_po_ref: string | null;
  vat_suspension_valid_from: Date | null;
  vat_suspension_valid_until: Date | null;
  statut: CustomerStatus;
  categorie_client: {
    id: string;
    remise_max_pct: string | null;
  };
  secteur_zone: {
    id: string;
    path: string;
  };
}

export interface QuoteLineRecord {
  id: string;
  tenant_id: string;
  devis_id: string;
  ordre: number;
  article_id: string;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  designation_complementaire: string | null;
  unite_code_snapshot: string;
  quantite: string;
  qte_commandee: string;
  qte_facturee_directe: string;
  prix_unitaire_ht: string;
  tarif_source: TariffSource;
  tarif_source_id: string | null;
  discount_type: LineDiscountType;
  taux_remise_pct: string;
  remise_fixe_tnd: string;
  remise_depasse_plafond: boolean;
  soumis_fodec: boolean;
  tva_id: string;
  tva_code_snapshot: string;
  taux_tva_theorique: string;
  taux_tva_effectif: string;
  brut_ht: string;
  montant_remise: string;
  net_ht: string;
  montant_fodec: string;
  base_tva: string;
  montant_tva: string;
  montant_ttc: string;
}

export interface QuoteConvertedOrderSummaryRecord {
  id: string;
  numero_commande: string;
  reference_bc_client: string | null;
  date_commande: Date;
  statut: OrderStatus;
  total_ttc: string;
}

export interface QuoteRecord {
  id: string;
  tenant_id: string;
  numero_devis: string;
  version_num: number;
  parent_devis_id: string | null;
  client_id: string;
  date_devis: Date;
  duree_validite_jours: number;
  date_expiration: Date;
  date_livraison_prevue: Date;
  modalite_paiement_id: string;
  commercial_user_id: string;
  convertir_fiche_tarif: boolean;
  fiche_tarif_generee_id: string | null;
  statut: QuoteStatus;
  alerte_encours: boolean;
  depassement_encours_tnd: string | null;
  motif_rejet_id: string | null;
  commentaire_rejet: string | null;
  validated_by: string | null;
  validated_at: Date | null;
  expiration_debloquee: boolean;
  debloque_expiration_par: string | null;
  debloque_expiration_at: Date | null;
  motif_deblocage_expiration: string | null;
  notes: string | null;
  total_brut_ht: string;
  total_remise: string;
  total_net_ht: string;
  total_fodec: string;
  total_base_tva: string;
  total_tva: string;
  total_tva_suspendue: string;
  total_ttc: string;
  vat_breakdown_json: unknown;
  client_snapshot_json: unknown;
  created_at: Date;
  created_by: string;
  updated_at: Date;
  updated_by: string;
  version_lock: number;
  client?: QuoteCustomerSummaryRecord;
  modalite_paiement?: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  };
  motif_rejet?: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  } | null;
  fiche_tarif_generee?: {
    id: string;
    code: string;
    intitule: string;
  } | null;
  lignes: QuoteLineRecord[];
  converted_orders?: QuoteConvertedOrderSummaryRecord[];
  documentsLies?: LinkedDocumentsGroup;
}

export interface QuoteVersionSummaryRecord {
  id: string;
  numero_devis: string;
  version_num: number;
  statut: QuoteStatus;
  date_devis: Date;
  total_ttc: string;
  created_at: Date;
}

export interface QuoteLineWriteData {
  ordre: number;
  article_id: string;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  designation_complementaire: string | null;
  unite_code_snapshot: string;
  quantite: string;
  prix_unitaire_ht: string;
  tarif_source: TariffSource;
  tarif_source_id: string | null;
  discount_type: LineDiscountType;
  taux_remise_pct: string;
  remise_fixe_tnd: string;
  remise_depasse_plafond: boolean;
  soumis_fodec: boolean;
  tva_id: string;
  tva_code_snapshot: string;
  taux_tva_theorique: string;
  taux_tva_effectif: string;
  brut_ht: string;
  montant_remise: string;
  net_ht: string;
  montant_fodec: string;
  base_tva: string;
  montant_tva: string;
  montant_ttc: string;
}

export interface CreateQuoteWriteData {
  tenant_id: string;
  numero_devis?: string;
  version_num: number;
  parent_devis_id: string | null;
  exercice: number;
  client_id: string;
  date_devis: Date;
  duree_validite_jours: number;
  date_expiration: Date;
  date_livraison_prevue: Date;
  modalite_paiement_id: string;
  commercial_user_id: string;
  convertir_fiche_tarif: boolean;
  statut: QuoteStatus;
  alerte_encours: boolean;
  depassement_encours_tnd: string | null;
  notes: string | null;
  total_brut_ht: string;
  total_remise: string;
  total_net_ht: string;
  total_fodec: string;
  total_base_tva: string;
  total_tva: string;
  total_tva_suspendue: string;
  total_ttc: string;
  vat_breakdown_json: Prisma.InputJsonValue;
  created_by: string;
  updated_by: string;
  lignes: QuoteLineWriteData[];
}

export interface UpdateQuoteWriteData {
  date_devis: Date;
  duree_validite_jours: number;
  date_expiration: Date;
  date_livraison_prevue: Date;
  modalite_paiement_id: string;
  convertir_fiche_tarif: boolean;
  alerte_encours: boolean;
  depassement_encours_tnd: string | null;
  notes: string | null;
  total_brut_ht: string;
  total_remise: string;
  total_net_ht: string;
  total_fodec: string;
  total_base_tva: string;
  total_tva: string;
  total_tva_suspendue: string;
  total_ttc: string;
  vat_breakdown_json: Prisma.InputJsonValue;
  updated_by: string;
  lignes: QuoteLineWriteData[];
}

export interface QuoteListFilters {
  page: number;
  limit: number;
  search?: string | undefined;
  statut?: QuoteStatus | undefined;
  clientId?: string | undefined;
  dateFrom?: Date | undefined;
  dateTo?: Date | undefined;
  convertiblesOnly?: boolean | undefined;
}

export interface QuoteKpisRecord {
  total_count: number;
  en_cours_count: number;
  a_valider_count: number;
  valides_count: number;
  rejetes_count: number;
  expires_count: number;
  convertis_partiellement_count: number;
  convertis_count: number;
  montant_en_cours_tnd: string;
  montant_valide_mois_tnd: string;
  taux_conversion_pct: string;
}

export interface TenantFiscalParamsRecord {
  fodec_rate_bps: number;
  stamp_duty_millimes: number;
}

export interface QuoteVatRateRecord {
  id: string;
  code: string;
  taux: string;
}

export interface QuoteRejectionReasonRecord {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
}

export interface QuotesRepository {
  expireOutdatedQuotes(
    tenantId: string,
    todayUtc: Date
  ): Promise<Array<{ id: string; numero_devis: string; date_expiration: Date }>>;
  list(
    tenantId: string,
    filters: QuoteListFilters
  ): Promise<{ rows: QuoteRecord[]; total: number; kpis: QuoteKpisRecord }>;
  findById(tenantId: string, id: string): Promise<QuoteRecord | null>;
  findVersionsByNumber(tenantId: string, numeroDevis: string): Promise<QuoteVersionSummaryRecord[]>;
  getMaxVersionNumber(tenantId: string, numeroDevis: string): Promise<number>;
  findCustomer(tenantId: string, clientId: string): Promise<QuoteCustomerSummaryRecord | null>;
  paymentTermExists(tenantId: string, paymentTermId: string): Promise<boolean>;
  findVatRateById(tenantId: string, vatId: string): Promise<QuoteVatRateRecord | null>;
  findRejectionReason(tenantId: string, reasonId: string): Promise<QuoteRejectionReasonRecord | null>;
  getTenantFiscalParams(tenantId: string): Promise<TenantFiscalParamsRecord>;
  create(data: CreateQuoteWriteData): Promise<QuoteRecord>;
  update(tenantId: string, id: string, data: UpdateQuoteWriteData): Promise<QuoteRecord>;
  submit(
    tenantId: string,
    id: string,
    alerteEncours: boolean,
    depassementEncoursTnd: string | null,
    updatedBy: string
  ): Promise<QuoteRecord>;
  validateAndMaybeCreatePriceList(params: {
    tenantId: string;
    quoteId: string;
    validatedBy: string;
    validatedAt: Date;
    clientSnapshotJson: Prisma.InputJsonValue;
    createPriceList?: {
      code: string;
      intitule: string;
      client_id: string;
      date_debut: Date;
      date_fin: Date;
      lignes: Array<{
        article_id: string;
        qte_min: string;
        qte_max: string;
        prix_unitaire_ht: string;
        taux_remise_pct: string;
      }>;
    };
  }): Promise<QuoteRecord>;
  reject(
    tenantId: string,
    id: string,
    motifRejetId: string,
    commentaire: string | null,
    updatedBy: string
  ): Promise<QuoteRecord>;
  unlockExpired(params: {
    tenantId: string;
    quoteId: string;
    userId: string;
    unlockedAt: Date;
    motif: string;
  }): Promise<QuoteRecord>;
}

const QUOTE_INCLUDE = {
  client: {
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
  },
  modalite_paiement: {
    select: {
      id: true,
      code: true,
      libelle_fr: true,
      libelle_ar: true
    }
  },
  motif_rejet: {
    select: {
      id: true,
      code: true,
      libelle_fr: true,
      libelle_ar: true
    }
  },
  fiche_tarif_generee: {
    select: {
      id: true,
      code: true,
      intitule: true
    }
  },
  lignes: {
    orderBy: { ordre: "asc" as const },
    include: {
      invoice_lines: {
        select: {
          facture: {
            select: {
              id: true,
              tenant_id: true,
              reference_facture: true,
              date_facture: true,
              statut_facture: true,
              net_a_payer_ttc: true
            }
          }
        }
      },
      order_lines: {
        select: {
          commande: {
            select: {
              id: true,
              tenant_id: true,
              numero_commande: true,
              date_commande: true,
              statut: true,
              total_ttc: true
            }
          },
          delivery_note_lines: {
            select: {
              bon_livraison: {
                select: {
                  id: true,
                  tenant_id: true,
                  numero_bl: true,
                  date_livraison: true,
                  statut: true,
                  montant_ttc: true,
                  invoice_links: {
                    select: {
                      facture: {
                        select: {
                          id: true,
                          tenant_id: true,
                          reference_facture: true,
                          date_facture: true,
                          statut_facture: true,
                          net_a_payer_ttc: true
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  },
  converted_orders: {
    select: {
      id: true,
      tenant_id: true,
      numero_commande: true,
      reference_bc_client: true,
      date_commande: true,
      statut: true,
      total_ttc: true,
      delivery_notes: {
        select: {
          id: true,
          tenant_id: true,
          numero_bl: true,
          date_livraison: true,
          statut: true,
          montant_ttc: true,
          invoice_links: {
            select: {
              facture: {
                select: {
                  id: true,
                  tenant_id: true,
                  reference_facture: true,
                  date_facture: true,
                  statut_facture: true,
                  net_a_payer_ttc: true
                }
              }
            }
          }
        }
      },
      invoices: {
        select: {
          id: true,
          tenant_id: true,
          reference_facture: true,
          date_facture: true,
          statut_facture: true,
          net_a_payer_ttc: true
        }
      }
    },
    orderBy: { created_at: "asc" as const }
  },
  converted_invoices: {
    select: {
      id: true,
      tenant_id: true,
      reference_facture: true,
      date_facture: true,
      statut_facture: true,
      net_a_payer_ttc: true
    },
    orderBy: { created_at: "asc" as const }
  }
} as const;

type PrismaQuoteWithRelations = Prisma.SalesQuoteGetPayload<{
  include: typeof QUOTE_INCLUDE;
}>;

function mapQuoteRecord(row: PrismaQuoteWithRelations): QuoteRecord {
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    numero_devis: row.numero_devis,
    version_num: row.version_num,
    parent_devis_id: row.parent_devis_id,
    client_id: row.client_id,
    date_devis: row.date_devis,
    duree_validite_jours: row.duree_validite_jours,
    date_expiration: row.date_expiration,
    date_livraison_prevue: row.date_livraison_prevue,
    modalite_paiement_id: row.modalite_paiement_id,
    commercial_user_id: row.commercial_user_id,
    convertir_fiche_tarif: row.convertir_fiche_tarif,
    fiche_tarif_generee_id: row.fiche_tarif_generee_id,
    statut: row.statut,
    alerte_encours: row.alerte_encours,
    depassement_encours_tnd:
      row.depassement_encours_tnd !== null ? row.depassement_encours_tnd.toFixed(3) : null,
    motif_rejet_id: row.motif_rejet_id,
    commentaire_rejet: row.commentaire_rejet,
    validated_by: row.validated_by,
    validated_at: row.validated_at,
    expiration_debloquee: row.expiration_debloquee,
    debloque_expiration_par: row.debloque_expiration_par,
    debloque_expiration_at: row.debloque_expiration_at,
    motif_deblocage_expiration: row.motif_deblocage_expiration,
    notes: row.notes,
    total_brut_ht: row.total_brut_ht.toFixed(3),
    total_remise: row.total_remise.toFixed(3),
    total_net_ht: row.total_net_ht.toFixed(3),
    total_fodec: row.total_fodec.toFixed(3),
    total_base_tva: row.total_base_tva.toFixed(3),
    total_tva: row.total_tva.toFixed(3),
    total_tva_suspendue: row.total_tva_suspendue.toFixed(3),
    total_ttc: row.total_ttc.toFixed(3),
    vat_breakdown_json: row.vat_breakdown_json,
    client_snapshot_json: row.client_snapshot_json,
    created_at: row.created_at,
    created_by: row.created_by,
    updated_at: row.updated_at,
    updated_by: row.updated_by,
    version_lock: row.version_lock,
    client: {
      id: row.client.id,
      code_client: row.client.code_client,
      raison_sociale: row.client.raison_sociale,
      type_client: row.client.type_client,
      matricule_fiscal: row.client.matricule_fiscal,
      registre_rne: row.client.registre_rne,
      email_facturation: row.client.email_facturation,
      telephone: row.client.telephone,
      adresse: row.client.adresse,
      categorie_client_id: row.client.categorie_client_id,
      niveau_risque: row.client.niveau_risque,
      secteur_zone_id: row.client.secteur_zone_id,
      modalite_paiement_id: row.client.modalite_paiement_id,
      encours_autorise_tnd: row.client.encours_autorise_tnd.toFixed(3),
      encours_consomme_tnd: row.client.encours_consomme_tnd.toFixed(3),
      exonere_tva: row.client.exonere_tva,
      fodec_exempt: row.client.fodec_exempt,
      stamp_duty_exempt: row.client.stamp_duty_exempt,
      vat_suspension_cert_number: row.client.vat_suspension_cert_number,
      vat_suspension_po_ref: row.client.vat_suspension_po_ref,
      vat_suspension_valid_from: row.client.vat_suspension_valid_from,
      vat_suspension_valid_until: row.client.vat_suspension_valid_until,
      statut: row.client.statut,
      categorie_client: {
        id: row.client.categorie_client.id,
        remise_max_pct:
          row.client.categorie_client.remise_max_pct !== null
            ? row.client.categorie_client.remise_max_pct.toFixed(2)
            : null
      },
      secteur_zone: {
        id: row.client.secteur_zone.id,
        path: row.client.secteur_zone.path
      }
    },
    modalite_paiement: row.modalite_paiement,
    motif_rejet: row.motif_rejet,
    fiche_tarif_generee: row.fiche_tarif_generee,
    lignes: row.lignes.map((l) => ({
      id: l.id,
      tenant_id: l.tenant_id,
      devis_id: l.devis_id,
      ordre: l.ordre,
      article_id: l.article_id,
      code_article_snapshot: l.code_article_snapshot,
      designation_snapshot_fr: l.designation_snapshot_fr,
      designation_snapshot_ar: l.designation_snapshot_ar,
      designation_complementaire: l.designation_complementaire,
      unite_code_snapshot: l.unite_code_snapshot,
      quantite: l.quantite.toFixed(3),
      qte_commandee: l.qte_commandee.toFixed(3),
      qte_facturee_directe: l.qte_facturee_directe.toFixed(3),
      prix_unitaire_ht: l.prix_unitaire_ht.toFixed(3),
      tarif_source: l.tarif_source,
      tarif_source_id: l.tarif_source_id,
      discount_type: l.discount_type,
      taux_remise_pct: l.taux_remise_pct.toFixed(2),
      remise_fixe_tnd: l.remise_fixe_tnd.toFixed(3),
      remise_depasse_plafond: l.remise_depasse_plafond,
      soumis_fodec: l.soumis_fodec,
      tva_id: l.tva_id,
      tva_code_snapshot: l.tva_code_snapshot,
      taux_tva_theorique: l.taux_tva_theorique.toFixed(2),
      taux_tva_effectif: l.taux_tva_effectif.toFixed(2),
      brut_ht: l.brut_ht.toFixed(3),
      montant_remise: l.montant_remise.toFixed(3),
      net_ht: l.net_ht.toFixed(3),
      montant_fodec: l.montant_fodec.toFixed(3),
      base_tva: l.base_tva.toFixed(3),
      montant_tva: l.montant_tva.toFixed(3),
      montant_ttc: l.montant_ttc.toFixed(3)
    })),
    converted_orders: row.converted_orders
      .filter((o) => o.tenant_id === row.tenant_id)
      .map((o) => ({
        id: o.id,
        numero_commande: o.numero_commande,
        reference_bc_client: o.reference_bc_client,
        date_commande: o.date_commande,
        statut: o.statut,
        total_ttc: o.total_ttc.toFixed(3)
      })),
    documentsLies: buildQuoteLinkedDocuments(row)
  };
}

function buildQuoteLinkedDocuments(row: PrismaQuoteWithRelations): LinkedDocumentsGroup {
  const group = createEmptyLinkedDocuments();
  const tenantId = row.tenant_id;

  if (row.client && row.client.tenant_id === tenantId) {
    group.tiers.push({
      docType: "CLIENT",
      id: row.client.id,
      numero: row.client.raison_sociale,
      statut: row.client.statut,
      extra: { codeTiers: row.client.code_client }
    });
  }

  for (const order of row.converted_orders) {
    if (order.tenant_id !== tenantId) continue;
    group.aval.push({
      docType: "ORDER",
      id: order.id,
      numero: order.numero_commande,
      date: formatIsoDateOnly(order.date_commande),
      statut: order.statut,
      montantTnd: order.total_ttc.toFixed(3)
    });
    for (const bl of order.delivery_notes) {
      if (bl.tenant_id !== tenantId) continue;
      group.aval.push({
        docType: "DELIVERY_NOTE",
        id: bl.id,
        numero: bl.numero_bl,
        date: formatIsoDateOnly(bl.date_livraison),
        statut: bl.statut,
        montantTnd: bl.montant_ttc.toFixed(3)
      });
      for (const invLink of bl.invoice_links) {
        if (invLink.facture.tenant_id !== tenantId) continue;
        group.aval.push({
          docType: "INVOICE",
          id: invLink.facture.id,
          numero: invLink.facture.reference_facture,
          date: formatIsoDateOnly(invLink.facture.date_facture),
          statut: invLink.facture.statut_facture,
          montantTnd: invLink.facture.net_a_payer_ttc.toFixed(3)
        });
      }
    }
    for (const inv of order.invoices) {
      if (inv.tenant_id !== tenantId) continue;
      group.aval.push({
        docType: "INVOICE",
        id: inv.id,
        numero: inv.reference_facture,
        date: formatIsoDateOnly(inv.date_facture),
        statut: inv.statut_facture,
        montantTnd: inv.net_a_payer_ttc.toFixed(3)
      });
    }
  }

  for (const inv of row.converted_invoices) {
    if (inv.tenant_id !== tenantId) continue;
    group.aval.push({
      docType: "INVOICE",
      id: inv.id,
      numero: inv.reference_facture,
      date: formatIsoDateOnly(inv.date_facture),
      statut: inv.statut_facture,
      montantTnd: inv.net_a_payer_ttc.toFixed(3)
    });
  }

  for (const line of row.lignes) {
    for (const invLine of line.invoice_lines) {
      if (invLine.facture.tenant_id !== tenantId) continue;
      group.aval.push({
        docType: "INVOICE",
        id: invLine.facture.id,
        numero: invLine.facture.reference_facture,
        date: formatIsoDateOnly(invLine.facture.date_facture),
        statut: invLine.facture.statut_facture,
        montantTnd: invLine.facture.net_a_payer_ttc.toFixed(3)
      });
    }
    for (const ordLine of line.order_lines) {
      if (ordLine.commande.tenant_id === tenantId) {
        group.aval.push({
          docType: "ORDER",
          id: ordLine.commande.id,
          numero: ordLine.commande.numero_commande,
          date: formatIsoDateOnly(ordLine.commande.date_commande),
          statut: ordLine.commande.statut,
          montantTnd: ordLine.commande.total_ttc.toFixed(3)
        });
      }
      for (const blLine of ordLine.delivery_note_lines) {
        if (blLine.bon_livraison.tenant_id !== tenantId) continue;
        group.aval.push({
          docType: "DELIVERY_NOTE",
          id: blLine.bon_livraison.id,
          numero: blLine.bon_livraison.numero_bl,
          date: formatIsoDateOnly(blLine.bon_livraison.date_livraison),
          statut: blLine.bon_livraison.statut,
          montantTnd: blLine.bon_livraison.montant_ttc.toFixed(3)
        });
        for (const invLink of blLine.bon_livraison.invoice_links) {
          if (invLink.facture.tenant_id !== tenantId) continue;
          group.aval.push({
            docType: "INVOICE",
            id: invLink.facture.id,
            numero: invLink.facture.reference_facture,
            date: formatIsoDateOnly(invLink.facture.date_facture),
            statut: invLink.facture.statut_facture,
            montantTnd: invLink.facture.net_a_payer_ttc.toFixed(3)
          });
        }
      }
    }
  }

  group.aval = deduplicateDocumentLinks(group.aval);
  group.tiers = deduplicateDocumentLinks(group.tiers);
  return group;
}

function sumMillimesStrings(values: readonly string[]): string {
  let total = 0n;
  for (const val of values) {
    const [intPart = "0", fracPart = "000"] = val.split(".");
    total += BigInt(`${intPart}${fracPart.padEnd(3, "0").slice(0, 3)}`);
  }
  const intStr = (total / 1000n).toString();
  const fracStr = (total % 1000n).toString().padStart(3, "0");
  return `${intStr}.${fracStr}`;
}

export class PrismaQuotesRepository implements QuotesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async expireOutdatedQuotes(
    tenantId: string,
    todayUtc: Date
  ): Promise<Array<{ id: string; numero_devis: string; date_expiration: Date }>> {
    const outdated = await this.prisma.salesQuote.findMany({
      where: {
        tenant_id: tenantId,
        statut: "VALIDE",
        expiration_debloquee: false,
        date_expiration: { lt: todayUtc }
      },
      select: {
        id: true,
        numero_devis: true,
        date_expiration: true
      }
    });

    if (outdated.length === 0) return [];

    await this.prisma.salesQuote.updateMany({
      where: {
        tenant_id: tenantId,
        id: { in: outdated.map((q) => q.id) },
        statut: "VALIDE",
        expiration_debloquee: false
      },
      data: {
        statut: "EXPIRE"
      }
    });

    return outdated;
  }

  async list(
    tenantId: string,
    filters: QuoteListFilters
  ): Promise<{ rows: QuoteRecord[]; total: number; kpis: QuoteKpisRecord }> {
    const where: Prisma.SalesQuoteWhereInput = {
      tenant_id: tenantId,
      ...(filters.convertiblesOnly
        ? {
            OR: [
              { statut: { in: ["VALIDE", "CONVERTI_PARTIELLEMENT"] } },
              { statut: "EXPIRE", expiration_debloquee: true }
            ]
          }
        : filters.statut
          ? { statut: filters.statut }
          : {}),
      ...(filters.clientId ? { client_id: filters.clientId } : {}),
      ...(filters.dateFrom || filters.dateTo
        ? {
            date_devis: {
              ...(filters.dateFrom ? { gte: filters.dateFrom } : {}),
              ...(filters.dateTo ? { lte: filters.dateTo } : {})
            }
          }
        : {}),
      ...(filters.search && filters.search.trim().length > 0
        ? {
            AND: [
              {
                OR: [
                  { numero_devis: { contains: filters.search.trim(), mode: "insensitive" } },
                  {
                    client: {
                      OR: [
                        { raison_sociale: { contains: filters.search.trim(), mode: "insensitive" } },
                        { code_client: { contains: filters.search.trim(), mode: "insensitive" } },
                        { matricule_fiscal: { contains: filters.search.trim(), mode: "insensitive" } }
                      ]
                    }
                  }
                ]
              }
            ]
          }
        : {})
    };

    const skip = (filters.page - 1) * filters.limit;

    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

    const hasRemainingLine = (q: QuoteRecord): boolean =>
      q.lignes.some((l) => {
        const toMillimes = (s: string) => {
          const [i = "0", f = "000"] = s.split(".");
          return BigInt(`${i}${f.padEnd(3, "0").slice(0, 3)}`);
        };
        const qty = toMillimes(l.quantite);
        const ordered = toMillimes(l.qte_commandee);
        const invoiced = toMillimes(l.qte_facturee_directe);
        return qty > ordered + invoiced;
      });

    let mappedRows: QuoteRecord[];
    let total: number;

    const allForKpisPromise = this.prisma.salesQuote.findMany({
      where: { tenant_id: tenantId },
      select: {
        statut: true,
        total_ttc: true,
        validated_at: true,
        date_devis: true
      }
    });

    if (filters.convertiblesOnly) {
      const candidates = await this.prisma.salesQuote.findMany({
        where,
        include: QUOTE_INCLUDE,
        orderBy: [{ created_at: "desc" }, { numero_devis: "desc" }, { version_num: "desc" }]
      });
      const filtered = candidates.map(mapQuoteRecord).filter(hasRemainingLine);
      total = filtered.length;
      mappedRows = filtered.slice(skip, skip + filters.limit);
    } else {
      const [rows, count] = await Promise.all([
        this.prisma.salesQuote.findMany({
          where,
          include: QUOTE_INCLUDE,
          orderBy: [{ created_at: "desc" }, { numero_devis: "desc" }, { version_num: "desc" }],
          skip,
          take: filters.limit
        }),
        this.prisma.salesQuote.count({ where })
      ]);
      mappedRows = rows.map(mapQuoteRecord);
      total = count;
    }

    const allForKpis = await allForKpisPromise;

    let enCoursCount = 0;
    let aValiderCount = 0;
    let validesCount = 0;
    let rejetesCount = 0;
    let expiresCount = 0;
    let convertisPartiellementCount = 0;
    let convertisCount = 0;
    const enCoursAmounts: string[] = [];
    const valideMonthAmounts: string[] = [];

    for (const q of allForKpis) {
      const ttc = q.total_ttc.toFixed(3);
      if (q.statut === "EN_COURS") {
        enCoursCount += 1;
        enCoursAmounts.push(ttc);
      } else if (q.statut === "EN_VALIDATION") {
        aValiderCount += 1;
        enCoursAmounts.push(ttc);
      } else if (q.statut === "VALIDE") {
        validesCount += 1;
        if ((q.validated_at && q.validated_at >= monthStart) || q.date_devis >= monthStart) {
          valideMonthAmounts.push(ttc);
        }
      } else if (q.statut === "REJETE") {
        rejetesCount += 1;
      } else if (q.statut === "EXPIRE") {
        expiresCount += 1;
      } else if (q.statut === "CONVERTI_PARTIELLEMENT") {
        convertisPartiellementCount += 1;
        if ((q.validated_at && q.validated_at >= monthStart) || q.date_devis >= monthStart) {
          valideMonthAmounts.push(ttc);
        }
      } else if (q.statut === "CONVERTI") {
        convertisCount += 1;
        if ((q.validated_at && q.validated_at >= monthStart) || q.date_devis >= monthStart) {
          valideMonthAmounts.push(ttc);
        }
      }
    }

    const totalConverted = convertisCount + convertisPartiellementCount;
    const decidedCount = validesCount + totalConverted + expiresCount;
    const conversionPct =
      decidedCount > 0 ? ((totalConverted / decidedCount) * 100).toFixed(1) : "0.0";

    return {
      rows: mappedRows,
      total,
      kpis: {
        total_count: allForKpis.length,
        en_cours_count: enCoursCount,
        a_valider_count: aValiderCount,
        valides_count: validesCount,
        rejetes_count: rejetesCount,
        expires_count: expiresCount,
        convertis_partiellement_count: convertisPartiellementCount,
        convertis_count: convertisCount,
        montant_en_cours_tnd: sumMillimesStrings(enCoursAmounts),
        montant_valide_mois_tnd: sumMillimesStrings(valideMonthAmounts),
        taux_conversion_pct: conversionPct
      }
    };
  }

  async findById(tenantId: string, id: string): Promise<QuoteRecord | null> {
    const row = await this.prisma.salesQuote.findFirst({
      where: {
        tenant_id: tenantId,
        id
      },
      include: QUOTE_INCLUDE
    });
    return row ? mapQuoteRecord(row) : null;
  }

  async findVersionsByNumber(
    tenantId: string,
    numeroDevis: string
  ): Promise<QuoteVersionSummaryRecord[]> {
    const rows = await this.prisma.salesQuote.findMany({
      where: {
        tenant_id: tenantId,
        numero_devis: numeroDevis
      },
      select: {
        id: true,
        numero_devis: true,
        version_num: true,
        statut: true,
        date_devis: true,
        total_ttc: true,
        created_at: true
      },
      orderBy: { version_num: "desc" }
    });

    return rows.map((r) => ({
      id: r.id,
      numero_devis: r.numero_devis,
      version_num: r.version_num,
      statut: r.statut,
      date_devis: r.date_devis,
      total_ttc: r.total_ttc.toFixed(3),
      created_at: r.created_at
    }));
  }

  async getMaxVersionNumber(tenantId: string, numeroDevis: string): Promise<number> {
    const agg = await this.prisma.salesQuote.aggregate({
      where: {
        tenant_id: tenantId,
        numero_devis: numeroDevis
      },
      _max: {
        version_num: true
      }
    });
    return agg._max.version_num ?? 0;
  }

  async findCustomer(
    tenantId: string,
    clientId: string
  ): Promise<QuoteCustomerSummaryRecord | null> {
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
      code_client: row.code_client,
      raison_sociale: row.raison_sociale,
      type_client: row.type_client,
      matricule_fiscal: row.matricule_fiscal,
      registre_rne: row.registre_rne,
      email_facturation: row.email_facturation,
      telephone: row.telephone,
      adresse: row.adresse,
      categorie_client_id: row.categorie_client_id,
      niveau_risque: row.niveau_risque,
      secteur_zone_id: row.secteur_zone_id,
      modalite_paiement_id: row.modalite_paiement_id,
      encours_autorise_tnd: row.encours_autorise_tnd.toFixed(3),
      encours_consomme_tnd: row.encours_consomme_tnd.toFixed(3),
      exonere_tva: row.exonere_tva,
      fodec_exempt: row.fodec_exempt,
      stamp_duty_exempt: row.stamp_duty_exempt,
      vat_suspension_cert_number: row.vat_suspension_cert_number,
      vat_suspension_po_ref: row.vat_suspension_po_ref,
      vat_suspension_valid_from: row.vat_suspension_valid_from,
      vat_suspension_valid_until: row.vat_suspension_valid_until,
      statut: row.statut,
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

  async paymentTermExists(tenantId: string, paymentTermId: string): Promise<boolean> {
    const row = await this.prisma.paymentTerm.findFirst({
      where: {
        tenant_id: tenantId,
        id: paymentTermId
      },
      select: { id: true }
    });
    return row !== null;
  }

  async findVatRateById(tenantId: string, vatId: string): Promise<QuoteVatRateRecord | null> {
    const row = await this.prisma.vatRate.findFirst({
      where: {
        tenant_id: tenantId,
        id: vatId
      },
      select: {
        id: true,
        code: true,
        taux: true
      }
    });
    if (!row) return null;
    return {
      id: row.id,
      code: row.code,
      taux: row.taux.toFixed(2)
    };
  }

  async findRejectionReason(
    tenantId: string,
    reasonId: string
  ): Promise<QuoteRejectionReasonRecord | null> {
    const row = await this.prisma.reasonAction.findFirst({
      where: {
        tenant_id: tenantId,
        id: reasonId,
        categorie_usage: "MOTIF_REJET",
        statut: "ACTIF"
      },
      select: {
        id: true,
        code: true,
        libelle_fr: true,
        libelle_ar: true
      }
    });
    return row;
  }

  async getTenantFiscalParams(tenantId: string): Promise<TenantFiscalParamsRecord> {
    const rows = await this.prisma.generalParameter.findMany({
      where: {
        tenant_id: tenantId,
        code: { in: ["FODEC_RATE_BPS", "STAMP_DUTY_MILLIMES"] }
      },
      select: {
        code: true,
        valeur_numerique: true,
        valeur_string: true
      }
    });

    let fodecRateBps = 100;
    let stampDutyMillimes = 1000;

    for (const row of rows) {
      const numVal =
        row.valeur_numerique !== null
          ? Math.round(Number(row.valeur_numerique.toString()))
          : row.valeur_string !== null
            ? Number.parseInt(row.valeur_string, 10)
            : Number.NaN;
      if (Number.isSafeInteger(numVal) && numVal >= 0) {
        if (row.code === "FODEC_RATE_BPS" && numVal <= 10000) {
          fodecRateBps = numVal;
        }
        if (row.code === "STAMP_DUTY_MILLIMES") {
          stampDutyMillimes = numVal;
        }
      }
    }

    return {
      fodec_rate_bps: fodecRateBps,
      stamp_duty_millimes: stampDutyMillimes
    };
  }

  async create(data: CreateQuoteWriteData): Promise<QuoteRecord> {
    const created = await this.prisma.$transaction(async (tx) => {
      let numeroDevis = data.numero_devis;

      if (!numeroDevis) {
        const seqId = crypto.randomUUID();
        await tx.$executeRaw`
          INSERT INTO "com_sequence_document" ("id", "tenant_id", "document_type", "exercice", "dernier_numero", "updated_at")
          VALUES (${seqId}::uuid, ${data.tenant_id}::uuid, 'QUOTE'::"SalesDocumentType", ${data.exercice}, 0, NOW())
          ON CONFLICT ("tenant_id", "document_type", "exercice") DO NOTHING
        `;

        const locked = await tx.$queryRaw<Array<{ id: string; dernier_numero: number }>>`
          SELECT "id", "dernier_numero"
          FROM "com_sequence_document"
          WHERE "tenant_id" = ${data.tenant_id}::uuid
            AND "document_type" = 'QUOTE'::"SalesDocumentType"
            AND "exercice" = ${data.exercice}
          FOR UPDATE
        `;

        const nextSeq = (locked[0]?.dernier_numero ?? 0) + 1;
        await tx.$executeRaw`
          UPDATE "com_sequence_document"
          SET "dernier_numero" = ${nextSeq}, "updated_at" = NOW()
          WHERE "tenant_id" = ${data.tenant_id}::uuid
            AND "document_type" = 'QUOTE'::"SalesDocumentType"
            AND "exercice" = ${data.exercice}
        `;

        numeroDevis = `DEV-${String(data.exercice)}-${String(nextSeq).padStart(5, "0")}`;
      }

      return tx.salesQuote.create({
        data: {
          tenant_id: data.tenant_id,
          numero_devis: numeroDevis,
          version_num: data.version_num,
          parent_devis_id: data.parent_devis_id,
          client_id: data.client_id,
          date_devis: data.date_devis,
          duree_validite_jours: data.duree_validite_jours,
          date_expiration: data.date_expiration,
          date_livraison_prevue: data.date_livraison_prevue,
          modalite_paiement_id: data.modalite_paiement_id,
          commercial_user_id: data.commercial_user_id,
          convertir_fiche_tarif: data.convertir_fiche_tarif,
          statut: data.statut,
          alerte_encours: data.alerte_encours,
          depassement_encours_tnd: data.depassement_encours_tnd,
          notes: data.notes,
          total_brut_ht: data.total_brut_ht,
          total_remise: data.total_remise,
          total_net_ht: data.total_net_ht,
          total_fodec: data.total_fodec,
          total_base_tva: data.total_base_tva,
          total_tva: data.total_tva,
          total_tva_suspendue: data.total_tva_suspendue,
          total_ttc: data.total_ttc,
          vat_breakdown_json: data.vat_breakdown_json,
          created_by: data.created_by,
          updated_by: data.updated_by,
          lignes: {
            create: data.lignes.map((l) => ({
              tenant_id: data.tenant_id,
              ordre: l.ordre,
              article_id: l.article_id,
              code_article_snapshot: l.code_article_snapshot,
              designation_snapshot_fr: l.designation_snapshot_fr,
              designation_snapshot_ar: l.designation_snapshot_ar,
              designation_complementaire: l.designation_complementaire,
              unite_code_snapshot: l.unite_code_snapshot,
              quantite: l.quantite,
              prix_unitaire_ht: l.prix_unitaire_ht,
              tarif_source: l.tarif_source,
              tarif_source_id: l.tarif_source_id,
              discount_type: l.discount_type,
              taux_remise_pct: l.taux_remise_pct,
              remise_fixe_tnd: l.remise_fixe_tnd,
              remise_depasse_plafond: l.remise_depasse_plafond,
              soumis_fodec: l.soumis_fodec,
              tva_id: l.tva_id,
              tva_code_snapshot: l.tva_code_snapshot,
              taux_tva_theorique: l.taux_tva_theorique,
              taux_tva_effectif: l.taux_tva_effectif,
              brut_ht: l.brut_ht,
              montant_remise: l.montant_remise,
              net_ht: l.net_ht,
              montant_fodec: l.montant_fodec,
              base_tva: l.base_tva,
              montant_tva: l.montant_tva,
              montant_ttc: l.montant_ttc
            }))
          }
        },
        include: QUOTE_INCLUDE
      });
    });

    return mapQuoteRecord(created);
  }

  async update(tenantId: string, id: string, data: UpdateQuoteWriteData): Promise<QuoteRecord> {
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.salesQuoteLine.deleteMany({
        where: {
          tenant_id: tenantId,
          devis_id: id
        }
      });

      return tx.salesQuote.update({
        where: { id },
        data: {
          date_devis: data.date_devis,
          duree_validite_jours: data.duree_validite_jours,
          date_expiration: data.date_expiration,
          date_livraison_prevue: data.date_livraison_prevue,
          modalite_paiement_id: data.modalite_paiement_id,
          convertir_fiche_tarif: data.convertir_fiche_tarif,
          alerte_encours: data.alerte_encours,
          depassement_encours_tnd: data.depassement_encours_tnd,
          notes: data.notes,
          total_brut_ht: data.total_brut_ht,
          total_remise: data.total_remise,
          total_net_ht: data.total_net_ht,
          total_fodec: data.total_fodec,
          total_base_tva: data.total_base_tva,
          total_tva: data.total_tva,
          total_tva_suspendue: data.total_tva_suspendue,
          total_ttc: data.total_ttc,
          vat_breakdown_json: data.vat_breakdown_json,
          updated_by: data.updated_by,
          version_lock: { increment: 1 },
          lignes: {
            create: data.lignes.map((l) => ({
              tenant_id: tenantId,
              ordre: l.ordre,
              article_id: l.article_id,
              code_article_snapshot: l.code_article_snapshot,
              designation_snapshot_fr: l.designation_snapshot_fr,
              designation_snapshot_ar: l.designation_snapshot_ar,
              designation_complementaire: l.designation_complementaire,
              unite_code_snapshot: l.unite_code_snapshot,
              quantite: l.quantite,
              prix_unitaire_ht: l.prix_unitaire_ht,
              tarif_source: l.tarif_source,
              tarif_source_id: l.tarif_source_id,
              discount_type: l.discount_type,
              taux_remise_pct: l.taux_remise_pct,
              remise_fixe_tnd: l.remise_fixe_tnd,
              remise_depasse_plafond: l.remise_depasse_plafond,
              soumis_fodec: l.soumis_fodec,
              tva_id: l.tva_id,
              tva_code_snapshot: l.tva_code_snapshot,
              taux_tva_theorique: l.taux_tva_theorique,
              taux_tva_effectif: l.taux_tva_effectif,
              brut_ht: l.brut_ht,
              montant_remise: l.montant_remise,
              net_ht: l.net_ht,
              montant_fodec: l.montant_fodec,
              base_tva: l.base_tva,
              montant_tva: l.montant_tva,
              montant_ttc: l.montant_ttc
            }))
          }
        },
        include: QUOTE_INCLUDE
      });
    });

    return mapQuoteRecord(updated);
  }

  async submit(
    tenantId: string,
    id: string,
    alerteEncours: boolean,
    depassementEncoursTnd: string | null,
    updatedBy: string
  ): Promise<QuoteRecord> {
    const updated = await this.prisma.salesQuote.update({
      where: { id, tenant_id: tenantId },
      data: {
        statut: "EN_VALIDATION",
        alerte_encours: alerteEncours,
        depassement_encours_tnd: depassementEncoursTnd,
        updated_by: updatedBy,
        version_lock: { increment: 1 }
      },
      include: QUOTE_INCLUDE
    });
    return mapQuoteRecord(updated);
  }

  async validateAndMaybeCreatePriceList(params: {
    tenantId: string;
    quoteId: string;
    validatedBy: string;
    validatedAt: Date;
    clientSnapshotJson: Prisma.InputJsonValue;
    createPriceList?: {
      code: string;
      intitule: string;
      client_id: string;
      date_debut: Date;
      date_fin: Date;
      lignes: Array<{
        article_id: string;
        qte_min: string;
        qte_max: string;
        prix_unitaire_ht: string;
        taux_remise_pct: string;
      }>;
    };
  }): Promise<QuoteRecord> {
    const updated = await this.prisma.$transaction(async (tx) => {
      let generatedPriceListId: string | null = null;

      if (params.createPriceList) {
        const existingPl = await tx.priceList.findFirst({
          where: {
            tenant_id: params.tenantId,
            devis_origine_id: params.quoteId
          },
          select: { id: true }
        });

        if (existingPl) {
          generatedPriceListId = existingPl.id;
        } else {
          const createdPl = await tx.priceList.create({
            data: {
              tenant_id: params.tenantId,
              code: params.createPriceList.code,
              intitule: params.createPriceList.intitule,
              portee: "CLIENT",
              client_id: params.createPriceList.client_id,
              devis_origine_id: params.quoteId,
              devise: "TND",
              date_debut: params.createPriceList.date_debut,
              date_fin: params.createPriceList.date_fin,
              statut: "ACTIVE",
              created_by: params.validatedBy,
              updated_by: params.validatedBy,
              lignes: {
                create: params.createPriceList.lignes.map((line) => ({
                  tenant_id: params.tenantId,
                  article_id: line.article_id,
                  qte_min: line.qte_min,
                  qte_max: line.qte_max,
                  prix_unitaire_ht: line.prix_unitaire_ht,
                  taux_remise_pct: line.taux_remise_pct
                }))
              }
            },
            select: { id: true }
          });
          generatedPriceListId = createdPl.id;
        }
      }

      return tx.salesQuote.update({
        where: { id: params.quoteId, tenant_id: params.tenantId },
        data: {
          statut: "VALIDE",
          validated_by: params.validatedBy,
          validated_at: params.validatedAt,
          client_snapshot_json: params.clientSnapshotJson,
          ...(generatedPriceListId ? { fiche_tarif_generee_id: generatedPriceListId } : {}),
          updated_by: params.validatedBy,
          version_lock: { increment: 1 }
        },
        include: QUOTE_INCLUDE
      });
    });

    return mapQuoteRecord(updated);
  }

  async reject(
    tenantId: string,
    id: string,
    motifRejetId: string,
    commentaire: string | null,
    updatedBy: string
  ): Promise<QuoteRecord> {
    const updated = await this.prisma.salesQuote.update({
      where: { id, tenant_id: tenantId },
      data: {
        statut: "REJETE",
        motif_rejet_id: motifRejetId,
        commentaire_rejet: commentaire,
        updated_by: updatedBy,
        version_lock: { increment: 1 }
      },
      include: QUOTE_INCLUDE
    });
    return mapQuoteRecord(updated);
  }

  async unlockExpired(params: {
    tenantId: string;
    quoteId: string;
    userId: string;
    unlockedAt: Date;
    motif: string;
  }): Promise<QuoteRecord> {
    const updated = await this.prisma.salesQuote.update({
      where: { id: params.quoteId, tenant_id: params.tenantId },
      data: {
        expiration_debloquee: true,
        debloque_expiration_par: params.userId,
        debloque_expiration_at: params.unlockedAt,
        motif_deblocage_expiration: params.motif,
        updated_by: params.userId,
        version_lock: { increment: 1 }
      },
      include: QUOTE_INCLUDE
    });
    return mapQuoteRecord(updated);
  }
}
