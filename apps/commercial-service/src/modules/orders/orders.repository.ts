import crypto from "node:crypto";
import type {
  LineDiscountType,
  OrderStatus,
  Prisma,
  PrismaClient,
  QuoteStatus,
  TariffSource
} from "../../generated/prisma/index.js";
import {
  createEmptyLinkedDocuments,
  deduplicateDocumentLinks,
  formatIsoDateOnly,
  type LinkedDocumentsGroup
} from "../../lib/document-links.js";
import { AppError } from "../../lib/errors.js";
import type {
  QuoteCustomerSummaryRecord,
  QuoteRecord,
  QuoteVatRateRecord,
  TenantFiscalParamsRecord
} from "../quotes/quotes.repository.js";

export interface DuplicateOrderAlertRecord {
  commande_id: string;
  numero_commande: string;
  article_id: string;
  code_article: string;
  qte_restante: string;
}

export interface OrderLineRecord {
  id: string;
  tenant_id: string;
  commande_id: string;
  devis_ligne_id: string | null;
  ordre: number;
  article_id: string;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  designation_complementaire: string | null;
  unite_code_snapshot: string;
  qte_commandee: string;
  qte_livree: string;
  qte_facturee: string;
  qte_soldee: string;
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

export interface OrderRecord {
  id: string;
  tenant_id: string;
  numero_commande: string;
  reference_bc_client: string | null;
  devis_id: string | null;
  client_id: string;
  depot_id?: string | null;
  depot?: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  } | null;
  secteur_zone_id: string;
  date_commande: Date;
  date_livraison_prevue: Date;
  modalite_paiement_id: string;
  responsable_suivi_id: string;
  formule_penalite_id: string | null;
  statut: OrderStatus;
  statut_avant_annulation: OrderStatus | null;
  est_bloquee_encours: boolean;
  depassement_encours_tnd: string | null;
  debloquee_par_user_id: string | null;
  debloquee_at: Date | null;
  motif_deblocage: string | null;
  motif_solde_annul_id: string | null;
  demandeur_annulation_id: string | null;
  valideur_annulation_id: string | null;
  commentaire_cycle: string | null;
  commandes_doublons_ids: DuplicateOrderAlertRecord[];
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
  devis?: {
    id: string;
    numero_devis: string;
    version_num: number;
  } | null;
  client?: QuoteCustomerSummaryRecord;
  modalite_paiement?: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  };
  formule_penalite?: {
    id: string;
    code: string;
    intitule: string;
  } | null;
  motif_solde_annul?: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  } | null;
  lignes: OrderLineRecord[];
  billing_summary?: {
    delivered_pct: number;
    uninvoiced_delivery_notes: Array<{
      id: string;
      numero_bl: string;
      date_livraison: Date;
    }>;
    has_uninvoiced_delivered_lines: boolean;
    has_direct_remaining_lines: boolean;
  };
  documentsLies?: LinkedDocumentsGroup;
}

export interface OrderLineWriteData {
  ordre: number;
  devis_ligne_id?: string | null;
  article_id: string;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  designation_complementaire: string | null;
  unite_code_snapshot: string;
  qte_commandee: string;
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

export interface CreateOrderWriteData {
  tenant_id: string;
  exercice: number;
  devis_id: string | null;
  reference_bc_client: string | null;
  client_id: string;
  depot_id?: string | null;
  secteur_zone_id: string;
  date_commande: Date;
  date_livraison_prevue: Date;
  modalite_paiement_id: string;
  responsable_suivi_id: string;
  formule_penalite_id: string | null;
  commandes_doublons_ids: DuplicateOrderAlertRecord[];
  notes: string | null;
  total_brut_ht: string;
  total_remise: string;
  total_net_ht: string;
  total_fodec: string;
  total_base_tva: string;
  total_tva: string;
  total_tva_suspendue: string;
  total_ttc: string;
  total_ttc_millimes: bigint;
  vat_breakdown_json: Prisma.InputJsonValue;
  client_snapshot_json: Prisma.InputJsonValue;
  created_by: string;
  updated_by: string;
  lignes: OrderLineWriteData[];
  onInTx?: (tx: Prisma.TransactionClient, order: OrderRecord) => Promise<void>;
}

export interface UpdateOrderWriteData {
  depot_id?: string | null;
  reference_bc_client: string | null;
  date_livraison_prevue: Date;
  modalite_paiement_id: string;
  formule_penalite_id: string | null;
  commandes_doublons_ids: DuplicateOrderAlertRecord[];
  notes: string | null;
  total_brut_ht: string;
  total_remise: string;
  total_net_ht: string;
  total_fodec: string;
  total_base_tva: string;
  total_tva: string;
  total_tva_suspendue: string;
  total_ttc: string;
  old_total_ttc_millimes: bigint;
  new_total_ttc_millimes: bigint;
  vat_breakdown_json: Prisma.InputJsonValue;
  updated_by: string;
  lignes: OrderLineWriteData[];
  onInTx?: (tx: Prisma.TransactionClient, order: OrderRecord) => Promise<void>;
}

export interface OrderListFilters {
  page: number;
  limit: number;
  search?: string | undefined;
  statut?: OrderStatus | undefined;
  clientId?: string | undefined;
  origine?: "DEVIS" | "DIRECTE" | undefined;
  dateFrom?: Date | undefined;
  dateTo?: Date | undefined;
}

export interface OrderKpisRecord {
  total_count: number;
  en_cours_count: number;
  bloquees_encours_count: number;
  livrees_part_count: number;
  en_annulation_count: number;
  soldees_annulees_count: number;
  montant_en_cours_tnd: string;
  montant_mois_tnd: string;
}

export interface OrderCloseReasonRecord {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
}

export interface OrdersRepository {
  list(
    tenantId: string,
    filters: OrderListFilters
  ): Promise<{ rows: OrderRecord[]; total: number; kpis: OrderKpisRecord }>;
  findById(tenantId: string, id: string): Promise<OrderRecord | null>;
  findQuoteForConversion(tenantId: string, quoteId: string): Promise<QuoteRecord | null>;
  findCustomer(tenantId: string, clientId: string): Promise<QuoteCustomerSummaryRecord | null>;
  paymentTermExists(tenantId: string, paymentTermId: string): Promise<boolean>;
  penaltyFormulaExists(tenantId: string, formulaId: string): Promise<boolean>;
  findVatRateById(tenantId: string, vatId: string): Promise<QuoteVatRateRecord | null>;
  findCloseCancelReason(tenantId: string, reasonId: string): Promise<OrderCloseReasonRecord | null>;
  getTenantFiscalParams(tenantId: string): Promise<TenantFiscalParamsRecord>;
  findDuplicateOpenOrderLines(
    tenantId: string,
    clientId: string,
    articleIds: readonly string[],
    excludeOrderId?: string
  ): Promise<DuplicateOrderAlertRecord[]>;
  createWithCreditControl(data: CreateOrderWriteData): Promise<{
    order: OrderRecord;
    encoursAutoriseTnd: string;
    encoursConsommeTnd: string;
  }>;
  updateWithCreditControl(
    tenantId: string,
    id: string,
    data: UpdateOrderWriteData
  ): Promise<{
    order: OrderRecord;
    encoursAutoriseTnd: string;
    encoursConsommeTnd: string;
  }>;
  unblockCredit(params: {
    tenantId: string;
    orderId: string;
    userId: string;
    motifDeblocage: string;
    unblockedAt: Date;
    orderTotalTtcMillimes: bigint;
    onInTx?: (tx: Prisma.TransactionClient, order: OrderRecord) => Promise<void>;
  }): Promise<OrderRecord>;
  closeOrder(params: {
    tenantId: string;
    orderId: string;
    motifId: string;
    commentaire: string | null;
    releasedTtcMillimes: bigint;
    updatedBy: string;
    onInTx?: (tx: Prisma.TransactionClient, order: OrderRecord) => Promise<void>;
  }): Promise<OrderRecord>;
  requestCancelOrder(params: {
    tenantId: string;
    orderId: string;
    motifId: string;
    commentaire: string | null;
    requestedBy: string;
    previousStatus: OrderStatus;
  }): Promise<OrderRecord>;
  validateCancelOrder(params: {
    tenantId: string;
    orderId: string;
    decision: "VALIDER" | "REFUSER";
    commentaire: string | null;
    validatedBy: string;
    restoreStatus: OrderStatus;
    releasedTtcMillimes: bigint;
    onInTx?: (tx: Prisma.TransactionClient, order: OrderRecord) => Promise<void>;
  }): Promise<OrderRecord>;
}

const ORDER_INCLUDE = {
  devis: {
    select: {
      id: true,
      tenant_id: true,
      numero_devis: true,
      version_num: true,
      date_devis: true,
      statut: true,
      total_ttc: true
    }
  },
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
  depot: {
    select: {
      id: true,
      code: true,
      libelle_fr: true,
      libelle_ar: true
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
  formule_penalite: {
    select: {
      id: true,
      code: true,
      intitule: true
    }
  },
  motif_solde_annul: {
    select: {
      id: true,
      code: true,
      libelle_fr: true,
      libelle_ar: true
    }
  },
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
    },
    orderBy: { created_at: "asc" as const }
  },
  invoices: {
    select: {
      id: true,
      tenant_id: true,
      reference_facture: true,
      date_facture: true,
      statut_facture: true,
      net_a_payer_ttc: true
    },
    orderBy: { created_at: "asc" as const }
  },
  lignes: {
    orderBy: { ordre: "asc" as const },
    include: {
      delivery_note_lines: {
        select: {
          qte_livree: true,
          qte_facturee: true,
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
      },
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
      }
    }
  }
} satisfies Prisma.SalesOrderInclude;

type PrismaOrderWithRelations = Prisma.SalesOrderGetPayload<{
  include: typeof ORDER_INCLUDE;
}>;

function parseDuplicates(raw: unknown): DuplicateOrderAlertRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw as DuplicateOrderAlertRecord[];
}

function millimesBigIntToTndString(millimes: bigint): string {
  const safe = millimes < 0n ? 0n : millimes;
  const intPart = (safe / 1000n).toString();
  const fracPart = (safe % 1000n).toString().padStart(3, "0");
  return `${intPart}.${fracPart}`;
}

function tndStringToMillimesBigInt(raw: string): bigint {
  const [intPart = "0", fracPart = "000"] = raw.trim().split(".");
  return BigInt(`${intPart}${fracPart.padEnd(3, "0").slice(0, 3)}`);
}

function sumMillimesStrings(values: readonly string[]): string {
  let total = 0n;
  for (const val of values) {
    total += tndStringToMillimesBigInt(val);
  }
  return millimesBigIntToTndString(total);
}

function mapOrderRecord(row: PrismaOrderWithRelations): OrderRecord {
  let totalCmdMilli = 0n;
  let totalLivMilli = 0n;
  let hasDirectRemaining = false;
  const uninvoicedBlsMap = new Map<
    string,
    { id: string; numero_bl: string; date_livraison: Date }
  >();

  for (const l of row.lignes) {
    const cmdM = tndStringToMillimesBigInt(l.qte_commandee.toFixed(3));
    const livM = tndStringToMillimesBigInt(l.qte_livree.toFixed(3));
    const facM = tndStringToMillimesBigInt(l.qte_facturee.toFixed(3));
    const solM = tndStringToMillimesBigInt(l.qte_soldee.toFixed(3));
    totalCmdMilli += cmdM;
    totalLivMilli += livM;

    let uninvoicedBlQtyForLine = 0n;
    for (const blLine of l.delivery_note_lines) {
      if (
        blLine.bon_livraison.statut !== "VALIDE" &&
        blLine.bon_livraison.statut !== "FACTURE_PARTIELLEMENT"
      ) {
        continue;
      }
      const blLiv = tndStringToMillimesBigInt(blLine.qte_livree.toFixed(3));
      const blFac = tndStringToMillimesBigInt(blLine.qte_facturee.toFixed(3));
      const rem = blLiv > blFac ? blLiv - blFac : 0n;
      if (rem > 0n) {
        uninvoicedBlQtyForLine += rem;
        if (!uninvoicedBlsMap.has(blLine.bon_livraison.id)) {
          uninvoicedBlsMap.set(blLine.bon_livraison.id, {
            id: blLine.bon_livraison.id,
            numero_bl: blLine.bon_livraison.numero_bl,
            date_livraison: blLine.bon_livraison.date_livraison
          });
        }
      }
    }

    const directRem = cmdM - solM - facM - uninvoicedBlQtyForLine;
    if (directRem > 0n) {
      hasDirectRemaining = true;
    }
  }

  const deliveredPct =
    totalCmdMilli > 0n
      ? Math.min(100, Number((totalLivMilli * 100n) / totalCmdMilli))
      : 0;
  const uninvoicedBls = Array.from(uninvoicedBlsMap.values());

  return {
    id: row.id,
    tenant_id: row.tenant_id,
    numero_commande: row.numero_commande,
    reference_bc_client: row.reference_bc_client,
    devis_id: row.devis_id,
    client_id: row.client_id,
    depot_id: row.depot_id ?? null,
    depot: row.depot ?? null,
    secteur_zone_id: row.secteur_zone_id,
    date_commande: row.date_commande,
    date_livraison_prevue: row.date_livraison_prevue,
    modalite_paiement_id: row.modalite_paiement_id,
    responsable_suivi_id: row.responsable_suivi_id,
    formule_penalite_id: row.formule_penalite_id,
    statut: row.statut,
    statut_avant_annulation: row.statut_avant_annulation,
    est_bloquee_encours: row.est_bloquee_encours,
    depassement_encours_tnd:
      row.depassement_encours_tnd !== null ? row.depassement_encours_tnd.toFixed(3) : null,
    debloquee_par_user_id: row.debloquee_par_user_id,
    debloquee_at: row.debloquee_at,
    motif_deblocage: row.motif_deblocage,
    motif_solde_annul_id: row.motif_solde_annul_id,
    demandeur_annulation_id: row.demandeur_annulation_id,
    valideur_annulation_id: row.valideur_annulation_id,
    commentaire_cycle: row.commentaire_cycle,
    commandes_doublons_ids: parseDuplicates(row.commandes_doublons_ids),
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
    devis: row.devis,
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
    formule_penalite: row.formule_penalite,
    motif_solde_annul: row.motif_solde_annul,
    lignes: row.lignes.map((l) => ({
      id: l.id,
      tenant_id: l.tenant_id,
      commande_id: l.commande_id,
      devis_ligne_id: l.devis_ligne_id,
      ordre: l.ordre,
      article_id: l.article_id,
      code_article_snapshot: l.code_article_snapshot,
      designation_snapshot_fr: l.designation_snapshot_fr,
      designation_snapshot_ar: l.designation_snapshot_ar,
      designation_complementaire: l.designation_complementaire,
      unite_code_snapshot: l.unite_code_snapshot,
      qte_commandee: l.qte_commandee.toFixed(3),
      qte_livree: l.qte_livree.toFixed(3),
      qte_facturee: l.qte_facturee.toFixed(3),
      qte_soldee: l.qte_soldee.toFixed(3),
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
    billing_summary: {
      delivered_pct: deliveredPct,
      uninvoiced_delivery_notes: uninvoicedBls,
      has_uninvoiced_delivered_lines: uninvoicedBls.length > 0,
      has_direct_remaining_lines: hasDirectRemaining
    },
    documentsLies: buildOrderLinkedDocuments(row)
  };
}

function buildOrderLinkedDocuments(row: PrismaOrderWithRelations): LinkedDocumentsGroup {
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

  if (row.devis && row.devis.tenant_id === tenantId) {
    group.amont.push({
      docType: "QUOTE",
      id: row.devis.id,
      numero: row.devis.numero_devis,
      date: formatIsoDateOnly(row.devis.date_devis),
      statut: row.devis.statut,
      montantTnd: row.devis.total_ttc.toFixed(3)
    });
  }

  for (const bl of row.delivery_notes) {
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

  for (const inv of row.invoices) {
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
    for (const blLine of line.delivery_note_lines) {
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
  }

  group.amont = deduplicateDocumentLinks(group.amont);
  group.aval = deduplicateDocumentLinks(group.aval);
  group.tiers = deduplicateDocumentLinks(group.tiers);
  return group;
}

export class PrismaOrdersRepository implements OrdersRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(
    tenantId: string,
    filters: OrderListFilters
  ): Promise<{ rows: OrderRecord[]; total: number; kpis: OrderKpisRecord }> {
    const where: Prisma.SalesOrderWhereInput = {
      tenant_id: tenantId,
      ...(filters.statut ? { statut: filters.statut } : {}),
      ...(filters.clientId ? { client_id: filters.clientId } : {}),
      ...(filters.origine === "DEVIS" ? { devis_id: { not: null } } : {}),
      ...(filters.origine === "DIRECTE" ? { devis_id: null } : {}),
      ...(filters.dateFrom || filters.dateTo
        ? {
            date_commande: {
              ...(filters.dateFrom ? { gte: filters.dateFrom } : {}),
              ...(filters.dateTo ? { lte: filters.dateTo } : {})
            }
          }
        : {}),
      ...(filters.search && filters.search.trim().length > 0
        ? {
            OR: [
              { numero_commande: { contains: filters.search.trim(), mode: "insensitive" } },
              { reference_bc_client: { contains: filters.search.trim(), mode: "insensitive" } },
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
        : {})
    };

    const skip = (filters.page - 1) * filters.limit;
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

    const [rows, total, allForKpis] = await Promise.all([
      this.prisma.salesOrder.findMany({
        where,
        include: ORDER_INCLUDE,
        orderBy: [{ created_at: "desc" }, { numero_commande: "desc" }],
        skip,
        take: filters.limit
      }),
      this.prisma.salesOrder.count({ where }),
      this.prisma.salesOrder.findMany({
        where: { tenant_id: tenantId },
        select: {
          statut: true,
          total_ttc: true,
          date_commande: true
        }
      })
    ]);

    let enCoursCount = 0;
    let bloqueesCount = 0;
    let livreesPartCount = 0;
    let enAnnulationCount = 0;
    let soldeesAnnuleesCount = 0;
    const enCoursAmounts: string[] = [];
    const monthAmounts: string[] = [];

    for (const o of allForKpis) {
      const ttc = o.total_ttc.toFixed(3);
      if (o.statut === "EN_COURS") {
        enCoursCount += 1;
        enCoursAmounts.push(ttc);
      } else if (o.statut === "BLOQUEE_ENCOURS") {
        bloqueesCount += 1;
      } else if (o.statut === "LIVREE_PARTIELLEMENT") {
        livreesPartCount += 1;
        enCoursAmounts.push(ttc);
      } else if (o.statut === "EN_ANNULATION") {
        enAnnulationCount += 1;
      } else if (o.statut === "SOLDEE" || o.statut === "ANNULEE") {
        soldeesAnnuleesCount += 1;
      }

      if (o.date_commande >= monthStart && o.statut !== "ANNULEE") {
        monthAmounts.push(ttc);
      }
    }

    return {
      rows: rows.map(mapOrderRecord),
      total,
      kpis: {
        total_count: allForKpis.length,
        en_cours_count: enCoursCount,
        bloquees_encours_count: bloqueesCount,
        livrees_part_count: livreesPartCount,
        en_annulation_count: enAnnulationCount,
        soldees_annulees_count: soldeesAnnuleesCount,
        montant_en_cours_tnd: sumMillimesStrings(enCoursAmounts),
        montant_mois_tnd: sumMillimesStrings(monthAmounts)
      }
    };
  }

  async findById(tenantId: string, id: string): Promise<OrderRecord | null> {
    const row = await this.prisma.salesOrder.findFirst({
      where: { tenant_id: tenantId, id },
      include: ORDER_INCLUDE
    });
    return row ? mapOrderRecord(row) : null;
  }

  async findQuoteForConversion(tenantId: string, quoteId: string): Promise<QuoteRecord | null> {
    const row = await this.prisma.salesQuote.findFirst({
      where: { tenant_id: tenantId, id: quoteId },
      include: {
        lignes: { orderBy: { ordre: "asc" } }
      }
    });
    if (!row) return null;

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
      }))
    };
  }

  async findCustomer(
    tenantId: string,
    clientId: string
  ): Promise<QuoteCustomerSummaryRecord | null> {
    const row = await this.prisma.customer.findFirst({
      where: { tenant_id: tenantId, id: clientId },
      include: {
        categorie_client: { select: { id: true, remise_max_pct: true } },
        secteur_zone: { select: { id: true, path: true } }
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
      where: { tenant_id: tenantId, id: paymentTermId },
      select: { id: true }
    });
    return row !== null;
  }

  async penaltyFormulaExists(tenantId: string, formulaId: string): Promise<boolean> {
    const row = await this.prisma.penaltyFormula.findFirst({
      where: { tenant_id: tenantId, id: formulaId, statut: "ACTIF" },
      select: { id: true }
    });
    return row !== null;
  }

  async findVatRateById(tenantId: string, vatId: string): Promise<QuoteVatRateRecord | null> {
    const row = await this.prisma.vatRate.findFirst({
      where: { tenant_id: tenantId, id: vatId },
      select: { id: true, code: true, taux: true }
    });
    if (!row) return null;
    return { id: row.id, code: row.code, taux: row.taux.toFixed(2) };
  }

  async findCloseCancelReason(
    tenantId: string,
    reasonId: string
  ): Promise<OrderCloseReasonRecord | null> {
    return this.prisma.reasonAction.findFirst({
      where: {
        tenant_id: tenantId,
        id: reasonId,
        categorie_usage: "MOTIF_SOLDE_CMD",
        statut: "ACTIF"
      },
      select: { id: true, code: true, libelle_fr: true, libelle_ar: true }
    });
  }

  async getTenantFiscalParams(tenantId: string): Promise<TenantFiscalParamsRecord> {
    const rows = await this.prisma.generalParameter.findMany({
      where: {
        tenant_id: tenantId,
        code: { in: ["FODEC_RATE_BPS", "STAMP_DUTY_MILLIMES"] }
      },
      select: { code: true, valeur_numerique: true, valeur_string: true }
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
        if (row.code === "FODEC_RATE_BPS" && numVal <= 10000) fodecRateBps = numVal;
        if (row.code === "STAMP_DUTY_MILLIMES") stampDutyMillimes = numVal;
      }
    }

    return { fodec_rate_bps: fodecRateBps, stamp_duty_millimes: stampDutyMillimes };
  }

  async findDuplicateOpenOrderLines(
    tenantId: string,
    clientId: string,
    articleIds: readonly string[],
    excludeOrderId?: string
  ): Promise<DuplicateOrderAlertRecord[]> {
    if (articleIds.length === 0) return [];

    const openLines = await this.prisma.salesOrderLine.findMany({
      where: {
        tenant_id: tenantId,
        article_id: { in: [...articleIds] },
        commande: {
          tenant_id: tenantId,
          client_id: clientId,
          statut: { in: ["EN_COURS", "LIVREE_PARTIELLEMENT"] },
          ...(excludeOrderId ? { id: { not: excludeOrderId } } : {})
        }
      },
      include: {
        commande: {
          select: { id: true, numero_commande: true }
        }
      }
    });

    const duplicates: DuplicateOrderAlertRecord[] = [];
    for (const line of openLines) {
      const cmdQty = tndStringToMillimesBigInt(line.qte_commandee.toFixed(3));
      const livQty = tndStringToMillimesBigInt(line.qte_livree.toFixed(3));
      if (livQty < cmdQty) {
        duplicates.push({
          commande_id: line.commande.id,
          numero_commande: line.commande.numero_commande,
          article_id: line.article_id,
          code_article: line.code_article_snapshot,
          qte_restante: millimesBigIntToTndString(cmdQty - livQty)
        });
      }
    }
    return duplicates;
  }

  async createWithCreditControl(data: CreateOrderWriteData): Promise<{
    order: OrderRecord;
    encoursAutoriseTnd: string;
    encoursConsommeTnd: string;
  }> {
    return this.prisma.$transaction(async (tx) => {
      // 1. Lock customer row for atomic credit exposure check
      const lockedClients = await tx.$queryRaw<
        Array<{ encours_autorise_tnd: string; encours_consomme_tnd: string }>
      >`
        SELECT "encours_autorise_tnd"::text, "encours_consomme_tnd"::text
        FROM "ref_client"
        WHERE "id" = ${data.client_id}::uuid AND "tenant_id" = ${data.tenant_id}::uuid
        FOR UPDATE
      `;

      const lockedClient = lockedClients[0]!;
      const autorise = tndStringToMillimesBigInt(lockedClient.encours_autorise_tnd);
      const consomme = tndStringToMillimesBigInt(lockedClient.encours_consomme_tnd);
      const projected = consomme + data.total_ttc_millimes;

      const blocked = projected > autorise;
      const depassement = blocked ? millimesBigIntToTndString(projected - autorise) : null;
      const statut: OrderStatus = blocked ? "BLOQUEE_ENCOURS" : "EN_COURS";

      if (!blocked) {
        await tx.customer.update({
          where: { id: data.client_id },
          data: { encours_consomme_tnd: millimesBigIntToTndString(projected) }
        });
      }

      // 2. Atomic sequence CMD-{YYYY}-{SEQ5}
      const seqId = crypto.randomUUID();
      await tx.$executeRaw`
        INSERT INTO "com_sequence_document" ("id", "tenant_id", "document_type", "exercice", "dernier_numero", "updated_at")
        VALUES (${seqId}::uuid, ${data.tenant_id}::uuid, 'ORDER'::"SalesDocumentType", ${data.exercice}, 0, NOW())
        ON CONFLICT ("tenant_id", "document_type", "exercice") DO NOTHING
      `;

      const lockedSeq = await tx.$queryRaw<Array<{ dernier_numero: number }>>`
        SELECT "dernier_numero"
        FROM "com_sequence_document"
        WHERE "tenant_id" = ${data.tenant_id}::uuid
          AND "document_type" = 'ORDER'::"SalesDocumentType"
          AND "exercice" = ${data.exercice}
        FOR UPDATE
      `;

      const nextSeq = (lockedSeq[0]?.dernier_numero ?? 0) + 1;
      await tx.$executeRaw`
        UPDATE "com_sequence_document"
        SET "dernier_numero" = ${nextSeq}, "updated_at" = NOW()
        WHERE "tenant_id" = ${data.tenant_id}::uuid
          AND "document_type" = 'ORDER'::"SalesDocumentType"
          AND "exercice" = ${data.exercice}
      `;

      const numeroCommande = `CMD-${String(data.exercice)}-${String(nextSeq).padStart(5, "0")}`;

      // 3. If converted from a quote, lock quote & lines, verify remaining quantities, increment qte_commandee and update quote status atomically
      if (data.devis_id) {
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "com_devis"
          WHERE "id" = ${data.devis_id}::uuid AND "tenant_id" = ${data.tenant_id}::uuid
          FOR UPDATE
        `;

        const quoteLines = await tx.salesQuoteLine.findMany({
          where: { tenant_id: data.tenant_id, devis_id: data.devis_id },
          select: { id: true, quantite: true, qte_commandee: true, qte_facturee_directe: true }
        });

        const quoteLineMap = new Map(
          quoteLines.map((ql) => [
            ql.id,
            {
              quantite: tndStringToMillimesBigInt(ql.quantite.toFixed(3)),
              qte_commandee: tndStringToMillimesBigInt(ql.qte_commandee.toFixed(3)),
              qte_facturee_directe: tndStringToMillimesBigInt(ql.qte_facturee_directe.toFixed(3))
            }
          ])
        );

        const increments = new Map<string, bigint>();
        for (const ol of data.lignes) {
          if (!ol.devis_ligne_id) continue;
          const ql = quoteLineMap.get(ol.devis_ligne_id);
          if (!ql) {
            throw new AppError(400, "VALIDATION_ERROR", "Ligne de devis introuvable");
          }
          const addQty = tndStringToMillimesBigInt(ol.qte_commandee);
          const nextConsumed =
            ql.qte_commandee +
            ql.qte_facturee_directe +
            (increments.get(ol.devis_ligne_id) ?? 0n) +
            addQty;
          if (nextConsumed > ql.quantite) {
            throw new AppError(
              400,
              "ERR-CMD-EXCEEDS-QUOTE",
              "La quantité commandée dépasse le reliquat disponible sur le devis"
            );
          }
          increments.set(ol.devis_ligne_id, (increments.get(ol.devis_ligne_id) ?? 0n) + addQty);
        }

        for (const [quoteLineId, addQty] of increments.entries()) {
          const ql = quoteLineMap.get(quoteLineId)!;
          const nextOrdered = ql.qte_commandee + addQty;
          ql.qte_commandee = nextOrdered;
          await tx.salesQuoteLine.update({
            where: { id: quoteLineId },
            data: { qte_commandee: millimesBigIntToTndString(nextOrdered) }
          });
        }

        const allFullyConverted =
          quoteLines.length > 0 &&
          quoteLines.every((ql) => {
            const state = quoteLineMap.get(ql.id)!;
            return state.qte_commandee + state.qte_facturee_directe >= state.quantite;
          });
        const nextQuoteStatus: QuoteStatus = allFullyConverted
          ? "CONVERTI"
          : "CONVERTI_PARTIELLEMENT";

        await tx.salesQuote.update({
          where: { id: data.devis_id, tenant_id: data.tenant_id },
          data: {
            statut: nextQuoteStatus,
            updated_by: data.updated_by,
            version_lock: { increment: 1 }
          }
        });
      }

      // 4. Create order & lines
      const created = await tx.salesOrder.create({
        data: {
          tenant_id: data.tenant_id,
          numero_commande: numeroCommande,
          reference_bc_client: data.reference_bc_client,
          devis_id: data.devis_id,
          client_id: data.client_id,
          depot_id: data.depot_id ?? null,
          secteur_zone_id: data.secteur_zone_id,
          date_commande: data.date_commande,
          date_livraison_prevue: data.date_livraison_prevue,
          modalite_paiement_id: data.modalite_paiement_id,
          responsable_suivi_id: data.responsable_suivi_id,
          formule_penalite_id: data.formule_penalite_id,
          statut,
          est_bloquee_encours: blocked,
          depassement_encours_tnd: depassement,
          commandes_doublons_ids: data.commandes_doublons_ids as unknown as Prisma.InputJsonValue,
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
          client_snapshot_json: data.client_snapshot_json,
          created_by: data.created_by,
          updated_by: data.updated_by,
          lignes: {
            create: data.lignes.map((l) => ({
              tenant_id: data.tenant_id,
              devis_ligne_id: l.devis_ligne_id ?? null,
              ordre: l.ordre,
              article_id: l.article_id,
              code_article_snapshot: l.code_article_snapshot,
              designation_snapshot_fr: l.designation_snapshot_fr,
              designation_snapshot_ar: l.designation_snapshot_ar,
              designation_complementaire: l.designation_complementaire,
              unite_code_snapshot: l.unite_code_snapshot,
              qte_commandee: l.qte_commandee,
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
        include: ORDER_INCLUDE
      });

      const mappedOrder = mapOrderRecord(created);
      if (data.onInTx) {
        await data.onInTx(tx, mappedOrder);
      }

      return {
        order: mappedOrder,
        encoursAutoriseTnd: millimesBigIntToTndString(autorise),
        encoursConsommeTnd: millimesBigIntToTndString(blocked ? consomme : projected)
      };
    });
  }

  async updateWithCreditControl(
    tenantId: string,
    id: string,
    data: UpdateOrderWriteData
  ): Promise<{
    order: OrderRecord;
    encoursAutoriseTnd: string;
    encoursConsommeTnd: string;
  }> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.salesOrder.findFirst({
        where: { tenant_id: tenantId, id },
        select: { client_id: true }
      });
      const clientId = existing!.client_id;

      const lockedClients = await tx.$queryRaw<
        Array<{ encours_autorise_tnd: string; encours_consomme_tnd: string }>
      >`
        SELECT "encours_autorise_tnd"::text, "encours_consomme_tnd"::text
        FROM "ref_client"
        WHERE "id" = ${clientId}::uuid AND "tenant_id" = ${tenantId}::uuid
        FOR UPDATE
      `;

      const lockedClient = lockedClients[0]!;
      const autorise = tndStringToMillimesBigInt(lockedClient.encours_autorise_tnd);
      const currentConsomme = tndStringToMillimesBigInt(lockedClient.encours_consomme_tnd);
      const baseWithoutOld =
        currentConsomme > data.old_total_ttc_millimes
          ? currentConsomme - data.old_total_ttc_millimes
          : 0n;
      const projected = baseWithoutOld + data.new_total_ttc_millimes;
      const blocked = projected > autorise;

      const nextConsomme = blocked ? baseWithoutOld : projected;
      await tx.customer.update({
        where: { id: clientId },
        data: { encours_consomme_tnd: millimesBigIntToTndString(nextConsomme) }
      });

      await tx.salesOrderLine.deleteMany({
        where: { tenant_id: tenantId, commande_id: id }
      });

      const updated = await tx.salesOrder.update({
        where: { id },
        data: {
          ...(data.depot_id !== undefined ? { depot_id: data.depot_id } : {}),
          reference_bc_client: data.reference_bc_client,
          date_livraison_prevue: data.date_livraison_prevue,
          modalite_paiement_id: data.modalite_paiement_id,
          formule_penalite_id: data.formule_penalite_id,
          statut: blocked ? "BLOQUEE_ENCOURS" : "EN_COURS",
          est_bloquee_encours: blocked,
          depassement_encours_tnd: blocked
            ? millimesBigIntToTndString(projected - autorise)
            : null,
          commandes_doublons_ids: data.commandes_doublons_ids as unknown as Prisma.InputJsonValue,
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
              devis_ligne_id: l.devis_ligne_id ?? null,
              ordre: l.ordre,
              article_id: l.article_id,
              code_article_snapshot: l.code_article_snapshot,
              designation_snapshot_fr: l.designation_snapshot_fr,
              designation_snapshot_ar: l.designation_snapshot_ar,
              designation_complementaire: l.designation_complementaire,
              unite_code_snapshot: l.unite_code_snapshot,
              qte_commandee: l.qte_commandee,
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
        include: ORDER_INCLUDE
      });

      const mappedOrder = mapOrderRecord(updated);
      if (data.onInTx) {
        await data.onInTx(tx, mappedOrder);
      }

      return {
        order: mappedOrder,
        encoursAutoriseTnd: millimesBigIntToTndString(autorise),
        encoursConsommeTnd: millimesBigIntToTndString(nextConsomme)
      };
    });
  }

  async unblockCredit(params: {
    tenantId: string;
    orderId: string;
    userId: string;
    motifDeblocage: string;
    unblockedAt: Date;
    orderTotalTtcMillimes: bigint;
    onInTx?: (tx: Prisma.TransactionClient, order: OrderRecord) => Promise<void>;
  }): Promise<OrderRecord> {
    return this.prisma.$transaction(async (tx) => {
      const orderRow = await tx.salesOrder.findFirst({
        where: { tenant_id: params.tenantId, id: params.orderId },
        select: { client_id: true }
      });
      const clientId = orderRow!.client_id;

      const lockedClients = await tx.$queryRaw<Array<{ encours_consomme_tnd: string }>>`
        SELECT "encours_consomme_tnd"::text
        FROM "ref_client"
        WHERE "id" = ${clientId}::uuid AND "tenant_id" = ${params.tenantId}::uuid
        FOR UPDATE
      `;
      const consomme = tndStringToMillimesBigInt(lockedClients[0]!.encours_consomme_tnd);
      const nextConsomme = consomme + params.orderTotalTtcMillimes;

      await tx.customer.update({
        where: { id: clientId },
        data: { encours_consomme_tnd: millimesBigIntToTndString(nextConsomme) }
      });

      const updated = await tx.salesOrder.update({
        where: { id: params.orderId, tenant_id: params.tenantId },
        data: {
          statut: "EN_COURS",
          est_bloquee_encours: false,
          debloquee_par_user_id: params.userId,
          debloquee_at: params.unblockedAt,
          motif_deblocage: params.motifDeblocage,
          updated_by: params.userId,
          version_lock: { increment: 1 }
        },
        include: ORDER_INCLUDE
      });

      const mappedOrder = mapOrderRecord(updated);
      if (params.onInTx) {
        await params.onInTx(tx, mappedOrder);
      }
      return mappedOrder;
    });
  }

  async closeOrder(params: {
    tenantId: string;
    orderId: string;
    motifId: string;
    commentaire: string | null;
    releasedTtcMillimes: bigint;
    updatedBy: string;
    onInTx?: (tx: Prisma.TransactionClient, order: OrderRecord) => Promise<void>;
  }): Promise<OrderRecord> {
    return this.prisma.$transaction(async (tx) => {
      const orderRow = await tx.salesOrder.findFirst({
        where: { tenant_id: params.tenantId, id: params.orderId },
        include: { lignes: true }
      });
      const clientId = orderRow!.client_id;

      const lockedClients = await tx.$queryRaw<Array<{ encours_consomme_tnd: string }>>`
        SELECT "encours_consomme_tnd"::text
        FROM "ref_client"
        WHERE "id" = ${clientId}::uuid AND "tenant_id" = ${params.tenantId}::uuid
        FOR UPDATE
      `;
      const consomme = tndStringToMillimesBigInt(lockedClients[0]!.encours_consomme_tnd);
      const nextConsomme =
        consomme > params.releasedTtcMillimes ? consomme - params.releasedTtcMillimes : 0n;

      await tx.customer.update({
        where: { id: clientId },
        data: { encours_consomme_tnd: millimesBigIntToTndString(nextConsomme) }
      });

      for (const line of orderRow!.lignes) {
        const qCmd = tndStringToMillimesBigInt(line.qte_commandee.toFixed(3));
        const qFac = tndStringToMillimesBigInt(line.qte_facturee.toFixed(3));
        const qSoldee = qCmd > qFac ? qCmd - qFac : 0n;
        await tx.salesOrderLine.update({
          where: { id: line.id },
          data: { qte_soldee: millimesBigIntToTndString(qSoldee) }
        });
      }

      const updated = await tx.salesOrder.update({
        where: { id: params.orderId, tenant_id: params.tenantId },
        data: {
          statut: "SOLDEE",
          motif_solde_annul_id: params.motifId,
          commentaire_cycle: params.commentaire,
          updated_by: params.updatedBy,
          version_lock: { increment: 1 }
        },
        include: ORDER_INCLUDE
      });

      const mappedOrder = mapOrderRecord(updated);
      if (params.onInTx) {
        await params.onInTx(tx, mappedOrder);
      }
      return mappedOrder;
    });
  }

  async requestCancelOrder(params: {
    tenantId: string;
    orderId: string;
    motifId: string;
    commentaire: string | null;
    requestedBy: string;
    previousStatus: OrderStatus;
  }): Promise<OrderRecord> {
    const updated = await this.prisma.salesOrder.update({
      where: { id: params.orderId, tenant_id: params.tenantId },
      data: {
        statut_avant_annulation: params.previousStatus,
        statut: "EN_ANNULATION",
        motif_solde_annul_id: params.motifId,
        demandeur_annulation_id: params.requestedBy,
        commentaire_cycle: params.commentaire,
        updated_by: params.requestedBy,
        version_lock: { increment: 1 }
      },
      include: ORDER_INCLUDE
    });
    return mapOrderRecord(updated);
  }

  async validateCancelOrder(params: {
    tenantId: string;
    orderId: string;
    decision: "VALIDER" | "REFUSER";
    commentaire: string | null;
    validatedBy: string;
    restoreStatus: OrderStatus;
    releasedTtcMillimes: bigint;
    onInTx?: (tx: Prisma.TransactionClient, order: OrderRecord) => Promise<void>;
  }): Promise<OrderRecord> {
    return this.prisma.$transaction(async (tx) => {
      const orderRow = await tx.salesOrder.findFirst({
        where: { tenant_id: params.tenantId, id: params.orderId },
        select: {
          client_id: true,
          devis_id: true,
          lignes: {
            select: {
              devis_ligne_id: true,
              qte_commandee: true
            }
          }
        }
      });

      if (params.decision === "VALIDER" && params.releasedTtcMillimes > 0n) {
        const clientId = orderRow!.client_id;

        const lockedClients = await tx.$queryRaw<Array<{ encours_consomme_tnd: string }>>`
          SELECT "encours_consomme_tnd"::text
          FROM "ref_client"
          WHERE "id" = ${clientId}::uuid AND "tenant_id" = ${params.tenantId}::uuid
          FOR UPDATE
        `;
        const consomme = tndStringToMillimesBigInt(lockedClients[0]!.encours_consomme_tnd);
        const nextConsomme =
          consomme > params.releasedTtcMillimes ? consomme - params.releasedTtcMillimes : 0n;

        await tx.customer.update({
          where: { id: clientId },
          data: { encours_consomme_tnd: millimesBigIntToTndString(nextConsomme) }
        });
      }

      if (params.decision === "VALIDER" && orderRow?.devis_id) {
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "com_devis"
          WHERE "id" = ${orderRow.devis_id}::uuid AND "tenant_id" = ${params.tenantId}::uuid
          FOR UPDATE
        `;

        const quote = await tx.salesQuote.findFirst({
          where: { tenant_id: params.tenantId, id: orderRow.devis_id },
          select: {
            id: true,
            date_expiration: true,
            expiration_debloquee: true,
            lignes: {
              select: { id: true, quantite: true, qte_commandee: true, qte_facturee_directe: true }
            }
          }
        });

        if (quote) {
          const decrements = new Map<string, bigint>();
          for (const ol of orderRow.lignes) {
            if (!ol.devis_ligne_id) continue;
            const qty = tndStringToMillimesBigInt(ol.qte_commandee.toFixed(3));
            decrements.set(ol.devis_ligne_id, (decrements.get(ol.devis_ligne_id) ?? 0n) + qty);
          }

          let anyConverted = false;
          let allFullyConverted = quote.lignes.length > 0;
          for (const ql of quote.lignes) {
            const current = tndStringToMillimesBigInt(ql.qte_commandee.toFixed(3));
            const directInvoiced = tndStringToMillimesBigInt(ql.qte_facturee_directe.toFixed(3));
            const dec = decrements.get(ql.id) ?? 0n;
            const next = current > dec ? current - dec : 0n;
            if (dec > 0n) {
              await tx.salesQuoteLine.update({
                where: { id: ql.id },
                data: { qte_commandee: millimesBigIntToTndString(next) }
              });
            }
            const totalConsumed = next + directInvoiced;
            if (totalConsumed > 0n) anyConverted = true;
            if (totalConsumed < tndStringToMillimesBigInt(ql.quantite.toFixed(3))) {
              allFullyConverted = false;
            }
          }

          const todayIso = new Date().toISOString().slice(0, 10);
          const quoteExpIso = quote.date_expiration.toISOString().slice(0, 10);
          let nextQuoteStatus: QuoteStatus;
          if (!anyConverted) {
            nextQuoteStatus =
              quoteExpIso < todayIso && !quote.expiration_debloquee ? "EXPIRE" : "VALIDE";
          } else if (allFullyConverted) {
            nextQuoteStatus = "CONVERTI";
          } else {
            nextQuoteStatus = "CONVERTI_PARTIELLEMENT";
          }

          await tx.salesQuote.update({
            where: { id: quote.id, tenant_id: params.tenantId },
            data: {
              statut: nextQuoteStatus,
              updated_by: params.validatedBy,
              version_lock: { increment: 1 }
            }
          });
        }
      }

      const updated = await tx.salesOrder.update({
        where: { id: params.orderId, tenant_id: params.tenantId },
        data: {
          statut: params.decision === "VALIDER" ? "ANNULEE" : params.restoreStatus,
          valideur_annulation_id: params.validatedBy,
          ...(params.commentaire !== null ? { commentaire_cycle: params.commentaire } : {}),
          updated_by: params.validatedBy,
          version_lock: { increment: 1 }
        },
        include: ORDER_INCLUDE
      });

      const mappedOrder = mapOrderRecord(updated);
      if (params.onInTx) {
        await params.onInTx(tx, mappedOrder);
      }
      return mappedOrder;
    });
  }
}
