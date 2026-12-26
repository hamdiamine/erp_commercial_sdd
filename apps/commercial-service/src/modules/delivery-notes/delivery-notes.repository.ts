import crypto from "node:crypto";
import type {
  DeliveryNoteStatus,
  DeliveryNoteType,
  LineDiscountType,
  OrderStatus,
  Prisma,
  PrismaClient,
  TariffSource
} from "../../generated/prisma/index.js";
import {
  createEmptyLinkedDocuments,
  deduplicateDocumentLinks,
  formatIsoDateOnly,
  type LinkedDocumentsGroup
} from "../../lib/document-links.js";
import {
  millimesBigIntToTndString,
  tndStringToMillimesBigInt,
  type InvoiceCustomerSummaryRecord,
  type InvoiceTenantSnapshot
} from "../invoices/invoices.repository.js";
import type { QuoteVatRateRecord } from "../quotes/quotes.repository.js";

export interface DeliveryNoteFiscalParamsRecord {
  fodecRateBps: number;
  stampDutyMillimes: number;
  defaultValuedPrint: boolean;
  deliveryNoteNumberFormat: string;
}

export interface DeliveryNoteLinkedOrderRecord {
  id: string;
  numero_commande: string;
  reference_bc_client?: string | null;
  statut: OrderStatus;
}

export interface DeliverableOrderLineRecord {
  commande_ligne_id: string;
  commande_id: string;
  numero_commande: string;
  reference_bc_client: string | null;
  date_commande: Date;
  statut_commande: OrderStatus;
  client_id: string;
  secteur_zone_id: string;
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
  qte_restante_a_livrer: string;
  prix_unitaire_ht: string;
  tarif_source: TariffSource;
  tarif_source_id: string | null;
  discount_type: LineDiscountType;
  taux_remise_pct: string;
  remise_fixe_tnd: string;
  soumis_fodec: boolean;
  tva_id: string;
  tva_code_snapshot: string;
  taux_tva_theorique: string;
  taux_tva_effectif: string;
}

export interface DeliveryNoteLineRecord {
  id: string;
  tenant_id: string;
  bon_livraison_id: string;
  commande_ligne_id: string | null;
  commande_id?: string | null;
  numero_commande?: string | null;
  reference_bc_client?: string | null;
  ordre: number;
  article_id: string;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  designation_complementaire: string | null;
  unite_code_snapshot: string;
  qte_livree: string;
  qte_facturee: string;
  prix_unitaire_ht: string;
  tarif_source: TariffSource;
  tarif_source_id: string | null;
  discount_type: LineDiscountType;
  taux_remise_pct: string;
  remise_fixe_tnd: string;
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
  numero_serie_lot: string | null;
}

export interface DeliveryNoteLinkedInvoiceRecord {
  facture_id: string;
  reference_facture: string;
  date_facture: Date;
  statut_facture: string;
  net_a_payer_ttc: string;
}

export interface DeliveryNoteRecord {
  id: string;
  tenant_id: string;
  numero_bl: string;
  has_legal_number: boolean;
  exercice_comptable: number;
  type_document: DeliveryNoteType;
  commande_id: string | null;
  client_id: string;
  depot_id?: string | null;
  depot?: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  } | null;
  stock_mouvement_genere?: boolean;
  secteur_zone_id: string;
  date_livraison: Date;
  adresse_livraison: string | null;
  transporteur: string | null;
  immatriculation_vehicule: string | null;
  nom_chauffeur: string | null;
  observations: string | null;
  imprimer_valorise: boolean;
  statut: DeliveryNoteStatus;
  validated_by: string | null;
  validated_at: Date | null;
  motif_annulation: string | null;
  cancelled_by: string | null;
  cancelled_at: Date | null;
  montant_brut_ht: string;
  total_remise: string;
  montant_ht: string;
  montant_fodec: string;
  total_base_tva: string;
  montant_tva: string;
  total_tva_suspendue: string;
  montant_ttc: string;
  ventilation_tva_json: unknown;
  client_snapshot_json: unknown;
  tenant_snapshot_json: unknown;
  created_at: Date;
  created_by: string;
  updated_at: Date;
  updated_by: string;
  version_lock: number;
  commande?: DeliveryNoteLinkedOrderRecord | null;
  commandes_liees?: DeliveryNoteLinkedOrderRecord[];
  client?: {
    id: string;
    code_client: string;
    raison_sociale: string;
    matricule_fiscal: string;
    registre_rne: string | null;
    adresse: string;
    telephone: string;
    email_facturation: string;
    statut: string;
    encours_autorise_tnd: string;
    encours_consomme_tnd: string;
  };
  lignes: DeliveryNoteLineRecord[];
  factures_liees: DeliveryNoteLinkedInvoiceRecord[];
  documentsLies?: LinkedDocumentsGroup;
}

export interface OrderForDeliveryRecord {
  id: string;
  tenant_id: string;
  numero_commande: string;
  client_id: string;
  depot_id?: string | null;
  secteur_zone_id: string;
  statut: OrderStatus;
  lignes: Array<{
    id: string;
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
    soumis_fodec: boolean;
    tva_id: string;
    tva_code_snapshot: string;
    taux_tva_theorique: string;
    taux_tva_effectif: string;
  }>;
}

export interface DeliveryNoteKpisRecord {
  nb_brouillons: number;
  nb_valides_a_facturer: number;
  nb_factures_partiels: number;
  nb_factures_mois: number;
  nb_pv_reception: number;
  montant_ht_non_facture_tnd: string;
  montant_ttc_non_facture_tnd: string;
}

export interface ListDeliveryNotesParams {
  tenantId: string;
  page: number;
  limit: number;
  q?: string | undefined;
  statut?: DeliveryNoteStatus | undefined;
  typeDocument?: DeliveryNoteType | undefined;
  clientId?: string | undefined;
  commandeId?: string | undefined;
  dateFrom?: Date | undefined;
  dateTo?: Date | undefined;
  nonFacturesUniquement?: boolean | undefined;
}

export interface CreateDeliveryNoteLineData {
  commande_ligne_id: string | null;
  ordre: number;
  article_id: string;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  designation_complementaire: string | null;
  unite_code_snapshot: string;
  qte_livree: string;
  prix_unitaire_ht: string;
  tarif_source: TariffSource;
  tarif_source_id: string | null;
  discount_type: LineDiscountType;
  taux_remise_pct: string;
  remise_fixe_tnd: string;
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
  numero_serie_lot: string | null;
}

export interface CreateDeliveryNoteData {
  tenant_id: string;
  numero_bl: string;
  exercice_comptable: number;
  type_document: DeliveryNoteType;
  commande_id: string | null;
  client_id: string;
  depot_id?: string | null;
  secteur_zone_id: string;
  date_livraison: Date;
  adresse_livraison: string | null;
  transporteur: string | null;
  immatriculation_vehicule: string | null;
  nom_chauffeur: string | null;
  observations: string | null;
  imprimer_valorise: boolean;
  montant_brut_ht: string;
  total_remise: string;
  montant_ht: string;
  montant_fodec: string;
  total_base_tva: string;
  montant_tva: string;
  total_tva_suspendue: string;
  montant_ttc: string;
  ventilation_tva_json: unknown;
  client_snapshot_json: unknown;
  tenant_snapshot_json: unknown;
  created_by: string;
  lignes: CreateDeliveryNoteLineData[];
}

export interface UpdateDeliveryNoteData {
  type_document?: DeliveryNoteType | undefined;
  commande_id?: string | null | undefined;
  depot_id?: string | null | undefined;
  date_livraison?: Date | undefined;
  exercice_comptable?: number | undefined;
  adresse_livraison?: string | null | undefined;
  transporteur?: string | null | undefined;
  immatriculation_vehicule?: string | null | undefined;
  nom_chauffeur?: string | null | undefined;
  observations?: string | null | undefined;
  imprimer_valorise?: boolean | undefined;
  montant_brut_ht?: string | undefined;
  total_remise?: string | undefined;
  montant_ht?: string | undefined;
  montant_fodec?: string | undefined;
  total_base_tva?: string | undefined;
  montant_tva?: string | undefined;
  total_tva_suspendue?: string | undefined;
  montant_ttc?: string | undefined;
  ventilation_tva_json?: unknown | undefined;
  client_snapshot_json?: unknown | undefined;
  updated_by: string;
  lignes?: CreateDeliveryNoteLineData[] | undefined;
}

export interface DeliveryNoteOrderLinePreState {
  commande_ligne_id: string;
  order_depot_id: string | null;
  qte_commandee: string;
  qte_livree_before: string;
  qte_facturee_before: string;
  qte_soldee_before: string;
}

export interface ValidateDeliveryNoteAtomicParams {
  tenantId: string;
  deliveryNoteId: string;
  userId: string;
  exercice: number;
  numberFormat: string;
  validatedAt: Date;
  clientSnapshotJson: unknown;
  tenantSnapshotJson: InvoiceTenantSnapshot;
  montant_brut_ht: string;
  total_remise: string;
  montant_ht: string;
  montant_fodec: string;
  total_base_tva: string;
  montant_tva: string;
  total_tva_suspendue: string;
  montant_ttc: string;
  ventilation_tva_json: unknown;
  lignes: CreateDeliveryNoteLineData[];
  onInTx?: (
    tx: Prisma.TransactionClient,
    ctx: {
      numeroBl: string;
      depotId: string | null;
      stockMouvementGenereBefore: boolean;
      orderLinePreState: Map<string, DeliveryNoteOrderLinePreState>;
    }
  ) => Promise<{ stockMouvementGenere: boolean }>;
}

export interface CancelDeliveryNoteAtomicParams {
  tenantId: string;
  deliveryNoteId: string;
  userId: string;
  motifAnnulation: string;
  cancelledAt: Date;
  onInTx?: (
    tx: Prisma.TransactionClient,
    ctx: {
      stockMouvementGenere: boolean;
      reopenedOrderReservations: Array<{
        order_depot_id: string | null;
        article_id: string;
        quantite: string;
      }>;
    }
  ) => Promise<void>;
}

export interface DeliveryNotesRepository {
  findCustomerById(
    tenantId: string,
    customerId: string
  ): Promise<InvoiceCustomerSummaryRecord | null>;
  findVatRateById(tenantId: string, vatRateId: string): Promise<QuoteVatRateRecord | null>;
  findOrderForDelivery(tenantId: string, orderId: string): Promise<OrderForDeliveryRecord | null>;
  findDeliverableOrderLines?(
    tenantId: string,
    clientId: string
  ): Promise<DeliverableOrderLineRecord[]>;
  findOrderLinesByIds?(
    tenantId: string,
    orderLineIds: string[]
  ): Promise<DeliverableOrderLineRecord[]>;
  getFiscalParams(tenantId: string): Promise<DeliveryNoteFiscalParamsRecord>;
  getTenantSnapshot(tenantId: string): Promise<InvoiceTenantSnapshot>;
  list(
    params: ListDeliveryNotesParams
  ): Promise<{ items: DeliveryNoteRecord[]; total: number; kpis: DeliveryNoteKpisRecord }>;
  findById(tenantId: string, id: string): Promise<DeliveryNoteRecord | null>;
  create(data: CreateDeliveryNoteData): Promise<DeliveryNoteRecord>;
  update(
    tenantId: string,
    id: string,
    data: UpdateDeliveryNoteData
  ): Promise<DeliveryNoteRecord>;
  validateAtomic(params: ValidateDeliveryNoteAtomicParams): Promise<DeliveryNoteRecord>;
  cancelAtomic(params: CancelDeliveryNoteAtomicParams): Promise<DeliveryNoteRecord>;
}

export function formatDeliveryNoteNumber(
  format: string,
  exercice: number,
  sequence: number
): string {
  const seqStr = String(sequence).padStart(5, "0");
  return format
    .replace("{YYYY}", String(exercice))
    .replace("{AAAA}", String(exercice))
    .replace("{NNNNN}", seqStr)
    .replace("{SEQ5}", seqStr);
}

export function generateDraftDeliveryNoteNumber(): string {
  return `BROUIL-BL-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

export function computeOrderStatusFromQuantities(
  lines: ReadonlyArray<{ qte_commandee: string; qte_livree: string; qte_soldee: string }>
): OrderStatus {
  let anyDelivered = false;
  let allDelivered = true;

  for (const line of lines) {
    const cmd = tndStringToMillimesBigInt(line.qte_commandee);
    const liv = tndStringToMillimesBigInt(line.qte_livree);
    const sol = tndStringToMillimesBigInt(line.qte_soldee);
    if (liv > 0n) {
      anyDelivered = true;
    }
    if (liv + sol < cmd) {
      allDelivered = false;
    }
  }

  if (allDelivered && anyDelivered) {
    return "LIVREE";
  }
  if (anyDelivered) {
    return "LIVREE_PARTIELLEMENT";
  }
  return "EN_COURS";
}

function decToString(value: Prisma.Decimal | string | number, decimals = 3): string {
  if (typeof value === "string") {
    const trimmed = value.trim();
    const neg = trimmed.startsWith("-");
    const clean = neg ? trimmed.slice(1) : trimmed;
    const [intPart = "0", fracPart = ""] = clean.split(".");
    return `${neg ? "-" : ""}${intPart}.${fracPart.padEnd(decimals, "0").slice(0, decimals)}`;
  }
  if (typeof value === "number") {
    return value.toFixed(decimals);
  }
  return value.toFixed(decimals);
}

const DELIVERY_NOTE_INCLUDE = {
  commande: {
    select: {
      id: true,
      tenant_id: true,
      numero_commande: true,
      reference_bc_client: true,
      date_commande: true,
      total_ttc: true,
      statut: true,
      devis: {
        select: {
          id: true,
          tenant_id: true,
          numero_devis: true,
          date_devis: true,
          statut: true,
          total_ttc: true
        }
      }
    }
  },
  client: {
    select: {
      id: true,
      tenant_id: true,
      code_client: true,
      raison_sociale: true,
      matricule_fiscal: true,
      registre_rne: true,
      adresse: true,
      telephone: true,
      email_facturation: true,
      statut: true,
      encours_autorise_tnd: true,
      encours_consomme_tnd: true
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
  lignes: {
    orderBy: { ordre: "asc" as const },
    include: {
      commande_ligne: {
        select: {
          commande_id: true,
          commande: {
            select: {
              id: true,
              tenant_id: true,
              numero_commande: true,
              reference_bc_client: true,
              date_commande: true,
              total_ttc: true,
              statut: true,
              devis: {
                select: {
                  id: true,
                  tenant_id: true,
                  numero_devis: true,
                  date_devis: true,
                  statut: true,
                  total_ttc: true
                }
              }
            }
          },
          devis_ligne: {
            select: {
              devis: {
                select: {
                  id: true,
                  tenant_id: true,
                  numero_devis: true,
                  date_devis: true,
                  statut: true,
                  total_ttc: true
                }
              }
            }
          }
        }
      }
    }
  },
  invoice_links: {
    include: {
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
} as const;

type PrismaDeliveryNoteWithRelations = Prisma.DeliveryNoteGetPayload<{
  include: typeof DELIVERY_NOTE_INCLUDE;
}>;

function mapDeliveryNoteRecord(row: PrismaDeliveryNoteWithRelations): DeliveryNoteRecord {
  const linkedOrdersMap = new Map<string, DeliveryNoteLinkedOrderRecord>();
  if (row.commande) {
    linkedOrdersMap.set(row.commande.id, {
      id: row.commande.id,
      numero_commande: row.commande.numero_commande,
      reference_bc_client: row.commande.reference_bc_client,
      statut: row.commande.statut
    });
  }
  for (const line of row.lignes) {
    const cmd = line.commande_ligne?.commande;
    if (cmd && !linkedOrdersMap.has(cmd.id)) {
      linkedOrdersMap.set(cmd.id, {
        id: cmd.id,
        numero_commande: cmd.numero_commande,
        reference_bc_client: cmd.reference_bc_client,
        statut: cmd.statut
      });
    }
  }

  return {
    id: row.id,
    tenant_id: row.tenant_id,
    numero_bl: row.numero_bl,
    has_legal_number: row.has_legal_number,
    exercice_comptable: row.exercice_comptable,
    type_document: row.type_document,
    commande_id: row.commande_id,
    client_id: row.client_id,
    depot_id: row.depot_id ?? null,
    depot: row.depot ?? null,
    stock_mouvement_genere: row.stock_mouvement_genere,
    secteur_zone_id: row.secteur_zone_id,
    date_livraison: row.date_livraison,
    adresse_livraison: row.adresse_livraison,
    transporteur: row.transporteur,
    immatriculation_vehicule: row.immatriculation_vehicule,
    nom_chauffeur: row.nom_chauffeur,
    observations: row.observations,
    imprimer_valorise: row.imprimer_valorise,
    statut: row.statut,
    validated_by: row.validated_by,
    validated_at: row.validated_at,
    motif_annulation: row.motif_annulation,
    cancelled_by: row.cancelled_by,
    cancelled_at: row.cancelled_at,
    montant_brut_ht: decToString(row.montant_brut_ht, 3),
    total_remise: decToString(row.total_remise, 3),
    montant_ht: decToString(row.montant_ht, 3),
    montant_fodec: decToString(row.montant_fodec, 3),
    total_base_tva: decToString(row.total_base_tva, 3),
    montant_tva: decToString(row.montant_tva, 3),
    total_tva_suspendue: decToString(row.total_tva_suspendue, 3),
    montant_ttc: decToString(row.montant_ttc, 3),
    ventilation_tva_json: row.ventilation_tva_json,
    client_snapshot_json: row.client_snapshot_json,
    tenant_snapshot_json: row.tenant_snapshot_json,
    created_at: row.created_at,
    created_by: row.created_by,
    updated_at: row.updated_at,
    updated_by: row.updated_by,
    version_lock: row.version_lock,
    commande: row.commande
      ? {
          id: row.commande.id,
          numero_commande: row.commande.numero_commande,
          reference_bc_client: row.commande.reference_bc_client,
          statut: row.commande.statut
        }
      : null,
    commandes_liees: Array.from(linkedOrdersMap.values()),
    client: {
      id: row.client.id,
      code_client: row.client.code_client,
      raison_sociale: row.client.raison_sociale,
      matricule_fiscal: row.client.matricule_fiscal,
      registre_rne: row.client.registre_rne,
      adresse: row.client.adresse,
      telephone: row.client.telephone,
      email_facturation: row.client.email_facturation,
      statut: row.client.statut,
      encours_autorise_tnd: decToString(row.client.encours_autorise_tnd, 3),
      encours_consomme_tnd: decToString(row.client.encours_consomme_tnd, 3)
    },
    lignes: row.lignes.map((line) => ({
      id: line.id,
      tenant_id: line.tenant_id,
      bon_livraison_id: line.bon_livraison_id,
      commande_ligne_id: line.commande_ligne_id,
      commande_id: line.commande_ligne?.commande_id ?? null,
      numero_commande: line.commande_ligne?.commande.numero_commande ?? null,
      reference_bc_client: line.commande_ligne?.commande.reference_bc_client ?? null,
      ordre: line.ordre,
      article_id: line.article_id,
      code_article_snapshot: line.code_article_snapshot,
      designation_snapshot_fr: line.designation_snapshot_fr,
      designation_snapshot_ar: line.designation_snapshot_ar,
      designation_complementaire: line.designation_complementaire,
      unite_code_snapshot: line.unite_code_snapshot,
      qte_livree: decToString(line.qte_livree, 3),
      qte_facturee: decToString(line.qte_facturee, 3),
      prix_unitaire_ht: decToString(line.prix_unitaire_ht, 3),
      tarif_source: line.tarif_source,
      tarif_source_id: line.tarif_source_id,
      discount_type: line.discount_type,
      taux_remise_pct: decToString(line.taux_remise_pct, 2),
      remise_fixe_tnd: decToString(line.remise_fixe_tnd, 3),
      soumis_fodec: line.soumis_fodec,
      tva_id: line.tva_id,
      tva_code_snapshot: line.tva_code_snapshot,
      taux_tva_theorique: decToString(line.taux_tva_theorique, 2),
      taux_tva_effectif: decToString(line.taux_tva_effectif, 2),
      brut_ht: decToString(line.brut_ht, 3),
      montant_remise: decToString(line.montant_remise, 3),
      net_ht: decToString(line.net_ht, 3),
      montant_fodec: decToString(line.montant_fodec, 3),
      base_tva: decToString(line.base_tva, 3),
      montant_tva: decToString(line.montant_tva, 3),
      montant_ttc: decToString(line.montant_ttc, 3),
      numero_serie_lot: line.numero_serie_lot
    })),
    factures_liees: row.invoice_links
      .filter((link) => link.facture.tenant_id === row.tenant_id)
      .map((link) => ({
        facture_id: link.facture.id,
        reference_facture: link.facture.reference_facture,
        date_facture: link.facture.date_facture,
        statut_facture: link.facture.statut_facture,
        net_a_payer_ttc: decToString(link.facture.net_a_payer_ttc, 3)
      })),
    documentsLies: buildDeliveryNoteLinkedDocuments(row)
  };
}

function buildDeliveryNoteLinkedDocuments(
  row: PrismaDeliveryNoteWithRelations
): LinkedDocumentsGroup {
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

  const addOrderAndQuote = (
    cmd:
      | {
          id: string;
          tenant_id: string;
          numero_commande: string;
          date_commande: Date;
          total_ttc: Prisma.Decimal;
          statut: OrderStatus;
          devis?: {
            id: string;
            tenant_id: string;
            numero_devis: string;
            date_devis: Date;
            statut: string;
            total_ttc: Prisma.Decimal;
          } | null;
        }
      | null
      | undefined
  ) => {
    if (!cmd || cmd.tenant_id !== tenantId) return;
    if (cmd.devis && cmd.devis.tenant_id === tenantId) {
      group.amont.push({
        docType: "QUOTE",
        id: cmd.devis.id,
        numero: cmd.devis.numero_devis,
        date: formatIsoDateOnly(cmd.devis.date_devis),
        statut: cmd.devis.statut,
        montantTnd: decToString(cmd.devis.total_ttc, 3)
      });
    }
    group.amont.push({
      docType: "ORDER",
      id: cmd.id,
      numero: cmd.numero_commande,
      date: formatIsoDateOnly(cmd.date_commande),
      statut: cmd.statut,
      montantTnd: decToString(cmd.total_ttc, 3)
    });
  };

  addOrderAndQuote(row.commande);
  for (const line of row.lignes) {
    addOrderAndQuote(line.commande_ligne?.commande);
    const quote = line.commande_ligne?.devis_ligne?.devis;
    if (quote && quote.tenant_id === tenantId) {
      group.amont.push({
        docType: "QUOTE",
        id: quote.id,
        numero: quote.numero_devis,
        date: formatIsoDateOnly(quote.date_devis),
        statut: quote.statut,
        montantTnd: decToString(quote.total_ttc, 3)
      });
    }
  }

  for (const link of row.invoice_links) {
    if (link.facture.tenant_id !== tenantId) continue;
    group.aval.push({
      docType: "INVOICE",
      id: link.facture.id,
      numero: link.facture.reference_facture,
      date: formatIsoDateOnly(link.facture.date_facture),
      statut: link.facture.statut_facture,
      montantTnd: decToString(link.facture.net_a_payer_ttc, 3)
    });
  }

  group.amont = deduplicateDocumentLinks(group.amont);
  group.aval = deduplicateDocumentLinks(group.aval);
  group.tiers = deduplicateDocumentLinks(group.tiers);
  return group;
}

export async function recomputeCustomerEncoursInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  clientId: string
): Promise<string> {
  // Lock customer row to serialize concurrent encours updates
  await tx.$queryRaw`
    SELECT id FROM ref_client
    WHERE tenant_id = ${tenantId}::uuid AND id = ${clientId}::uuid
    FOR UPDATE
  `;

  // 1. Uninvoiced remainder on active orders
  const activeOrders = await tx.salesOrder.findMany({
    where: {
      tenant_id: tenantId,
      client_id: clientId,
      statut: { in: ["EN_COURS", "LIVREE_PARTIELLEMENT", "LIVREE"] }
    },
    include: { lignes: true }
  });

  let ordersMillimes = 0n;
  for (const order of activeOrders) {
    for (const line of order.lignes) {
      const cmdMilli = tndStringToMillimesBigInt(decToString(line.qte_commandee, 3));
      const facMilli = tndStringToMillimesBigInt(decToString(line.qte_facturee, 3));
      const solMilli = tndStringToMillimesBigInt(decToString(line.qte_soldee, 3));
      const remainingQty = cmdMilli - facMilli - solMilli;
      if (remainingQty > 0n && cmdMilli > 0n) {
        const lineTtc = tndStringToMillimesBigInt(decToString(line.montant_ttc, 3));
        const prorata = (lineTtc * remainingQty * 2n + cmdMilli) / (2n * cmdMilli);
        ordersMillimes += prorata;
      }
    }
  }

  // 2. Uninvoiced remainder on DIRECT delivery note LINES (commande_ligne_id IS NULL)
  // Using line-level check prevents double-counting multi-order BLs where bl.commande_id IS NULL
  const directBlLines = await tx.deliveryNoteLine.findMany({
    where: {
      tenant_id: tenantId,
      commande_ligne_id: null,
      bon_livraison: {
        tenant_id: tenantId,
        client_id: clientId,
        statut: { in: ["VALIDE", "FACTURE_PARTIELLEMENT"] }
      }
    },
    select: {
      qte_livree: true,
      qte_facturee: true,
      montant_ttc: true
    }
  });

  let directBlMillimes = 0n;
  for (const line of directBlLines) {
    const livMilli = tndStringToMillimesBigInt(decToString(line.qte_livree, 3));
    const facMilli = tndStringToMillimesBigInt(decToString(line.qte_facturee, 3));
    const remainingQty = livMilli - facMilli;
    if (remainingQty > 0n && livMilli > 0n) {
      const lineTtc = tndStringToMillimesBigInt(decToString(line.montant_ttc, 3));
      const prorata = (lineTtc * remainingQty * 2n + livMilli) / (2n * livMilli);
      directBlMillimes += prorata;
    }
  }

  // 3. Unpaid remainder on validated invoices
  const validatedInvoices = await tx.salesInvoice.findMany({
    where: {
      tenant_id: tenantId,
      client_id: clientId,
      statut_facture: "VALIDEE"
    },
    select: { reliquat_tnd: true }
  });

  let invoicesMillimes = 0n;
  for (const inv of validatedInvoices) {
    invoicesMillimes += tndStringToMillimesBigInt(decToString(inv.reliquat_tnd, 3));
  }

  const totalEncours = millimesBigIntToTndString(ordersMillimes + directBlMillimes + invoicesMillimes);

  await tx.customer.update({
    where: { id: clientId },
    data: { encours_consomme_tnd: totalEncours }
  });

  return totalEncours;
}

export class PrismaDeliveryNotesRepository implements DeliveryNotesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findCustomerById(
    tenantId: string,
    customerId: string
  ): Promise<InvoiceCustomerSummaryRecord | null> {
    const c = await this.prisma.customer.findFirst({
      where: { tenant_id: tenantId, id: customerId }
    });
    if (!c) return null;
    return {
      id: c.id,
      code_client: c.code_client,
      raison_sociale: c.raison_sociale,
      type_client: c.type_client,
      matricule_fiscal: c.matricule_fiscal,
      registre_rne: c.registre_rne,
      adresse: c.adresse,
      email_facturation: c.email_facturation,
      telephone: c.telephone,
      categorie_client_id: c.categorie_client_id,
      secteur_zone_id: c.secteur_zone_id,
      modalite_paiement_id: c.modalite_paiement_id,
      statut: c.statut,
      encours_autorise_tnd: decToString(c.encours_autorise_tnd, 3),
      encours_consomme_tnd: decToString(c.encours_consomme_tnd, 3),
      exonere_tva: c.exonere_tva,
      fodec_exempt: c.fodec_exempt,
      stamp_duty_exempt: c.stamp_duty_exempt,
      vat_suspension_cert_number: c.vat_suspension_cert_number,
      vat_suspension_po_ref: c.vat_suspension_po_ref,
      vat_suspension_valid_from: c.vat_suspension_valid_from,
      vat_suspension_valid_until: c.vat_suspension_valid_until
    };
  }

  async findVatRateById(tenantId: string, vatRateId: string): Promise<QuoteVatRateRecord | null> {
    const row = await this.prisma.vatRate.findFirst({
      where: { tenant_id: tenantId, id: vatRateId }
    });
    if (!row) return null;
    return {
      id: row.id,
      code: row.code,
      taux: decToString(row.taux, 2)
    };
  }

  async findOrderForDelivery(
    tenantId: string,
    orderId: string
  ): Promise<OrderForDeliveryRecord | null> {
    const order = await this.prisma.salesOrder.findFirst({
      where: { tenant_id: tenantId, id: orderId },
      include: { lignes: { orderBy: { ordre: "asc" } } }
    });
    if (!order) return null;
    return {
      id: order.id,
      tenant_id: order.tenant_id,
      numero_commande: order.numero_commande,
      client_id: order.client_id,
      depot_id: order.depot_id ?? null,
      secteur_zone_id: order.secteur_zone_id,
      statut: order.statut,
      lignes: order.lignes.map((l) => ({
        id: l.id,
        ordre: l.ordre,
        article_id: l.article_id,
        code_article_snapshot: l.code_article_snapshot,
        designation_snapshot_fr: l.designation_snapshot_fr,
        designation_snapshot_ar: l.designation_snapshot_ar,
        designation_complementaire: l.designation_complementaire,
        unite_code_snapshot: l.unite_code_snapshot,
        qte_commandee: decToString(l.qte_commandee, 3),
        qte_livree: decToString(l.qte_livree, 3),
        qte_facturee: decToString(l.qte_facturee, 3),
        qte_soldee: decToString(l.qte_soldee, 3),
        prix_unitaire_ht: decToString(l.prix_unitaire_ht, 3),
        tarif_source: l.tarif_source,
        tarif_source_id: l.tarif_source_id,
        discount_type: l.discount_type,
        taux_remise_pct: decToString(l.taux_remise_pct, 2),
        remise_fixe_tnd: decToString(l.remise_fixe_tnd, 3),
        soumis_fodec: l.soumis_fodec,
        tva_id: l.tva_id,
        tva_code_snapshot: l.tva_code_snapshot,
        taux_tva_theorique: decToString(l.taux_tva_theorique, 2),
        taux_tva_effectif: decToString(l.taux_tva_effectif, 2)
      }))
    };
  }

  async findDeliverableOrderLines(
    tenantId: string,
    clientId: string
  ): Promise<DeliverableOrderLineRecord[]> {
    const rows = await this.prisma.salesOrderLine.findMany({
      where: {
        tenant_id: tenantId,
        commande: {
          tenant_id: tenantId,
          client_id: clientId,
          statut: { in: ["EN_COURS", "LIVREE_PARTIELLEMENT"] }
        }
      },
      include: {
        commande: {
          select: {
            id: true,
            numero_commande: true,
            reference_bc_client: true,
            date_commande: true,
            statut: true,
            client_id: true,
            secteur_zone_id: true
          }
        }
      },
      orderBy: [{ commande: { date_commande: "desc" } }, { commande: { numero_commande: "asc" } }, { ordre: "asc" }]
    });

    const result: DeliverableOrderLineRecord[] = [];
    for (const l of rows) {
      const cmdMilli = tndStringToMillimesBigInt(decToString(l.qte_commandee, 3));
      const livMilli = tndStringToMillimesBigInt(decToString(l.qte_livree, 3));
      const solMilli = tndStringToMillimesBigInt(decToString(l.qte_soldee, 3));
      const remaining = cmdMilli - livMilli - solMilli;
      if (remaining <= 0n) continue;

      result.push({
        commande_ligne_id: l.id,
        commande_id: l.commande.id,
        numero_commande: l.commande.numero_commande,
        reference_bc_client: l.commande.reference_bc_client,
        date_commande: l.commande.date_commande,
        statut_commande: l.commande.statut,
        client_id: l.commande.client_id,
        secteur_zone_id: l.commande.secteur_zone_id,
        ordre: l.ordre,
        article_id: l.article_id,
        code_article_snapshot: l.code_article_snapshot,
        designation_snapshot_fr: l.designation_snapshot_fr,
        designation_snapshot_ar: l.designation_snapshot_ar,
        designation_complementaire: l.designation_complementaire,
        unite_code_snapshot: l.unite_code_snapshot,
        qte_commandee: decToString(l.qte_commandee, 3),
        qte_livree: decToString(l.qte_livree, 3),
        qte_facturee: decToString(l.qte_facturee, 3),
        qte_soldee: decToString(l.qte_soldee, 3),
        qte_restante_a_livrer: millimesBigIntToTndString(remaining),
        prix_unitaire_ht: decToString(l.prix_unitaire_ht, 3),
        tarif_source: l.tarif_source,
        tarif_source_id: l.tarif_source_id,
        discount_type: l.discount_type,
        taux_remise_pct: decToString(l.taux_remise_pct, 2),
        remise_fixe_tnd: decToString(l.remise_fixe_tnd, 3),
        soumis_fodec: l.soumis_fodec,
        tva_id: l.tva_id,
        tva_code_snapshot: l.tva_code_snapshot,
        taux_tva_theorique: decToString(l.taux_tva_theorique, 2),
        taux_tva_effectif: decToString(l.taux_tva_effectif, 2)
      });
    }

    return result;
  }

  async findOrderLinesByIds(
    tenantId: string,
    orderLineIds: string[]
  ): Promise<DeliverableOrderLineRecord[]> {
    if (orderLineIds.length === 0) return [];
    const rows = await this.prisma.salesOrderLine.findMany({
      where: {
        tenant_id: tenantId,
        id: { in: orderLineIds }
      },
      include: {
        commande: {
          select: {
            id: true,
            numero_commande: true,
            reference_bc_client: true,
            date_commande: true,
            statut: true,
            client_id: true,
            secteur_zone_id: true
          }
        }
      }
    });

    return rows.map((l) => {
      const cmdMilli = tndStringToMillimesBigInt(decToString(l.qte_commandee, 3));
      const livMilli = tndStringToMillimesBigInt(decToString(l.qte_livree, 3));
      const solMilli = tndStringToMillimesBigInt(decToString(l.qte_soldee, 3));
      const remaining = cmdMilli - livMilli - solMilli;
      return {
        commande_ligne_id: l.id,
        commande_id: l.commande.id,
        numero_commande: l.commande.numero_commande,
        reference_bc_client: l.commande.reference_bc_client,
        date_commande: l.commande.date_commande,
        statut_commande: l.commande.statut,
        client_id: l.commande.client_id,
        secteur_zone_id: l.commande.secteur_zone_id,
        ordre: l.ordre,
        article_id: l.article_id,
        code_article_snapshot: l.code_article_snapshot,
        designation_snapshot_fr: l.designation_snapshot_fr,
        designation_snapshot_ar: l.designation_snapshot_ar,
        designation_complementaire: l.designation_complementaire,
        unite_code_snapshot: l.unite_code_snapshot,
        qte_commandee: decToString(l.qte_commandee, 3),
        qte_livree: decToString(l.qte_livree, 3),
        qte_facturee: decToString(l.qte_facturee, 3),
        qte_soldee: decToString(l.qte_soldee, 3),
        qte_restante_a_livrer: millimesBigIntToTndString(remaining > 0n ? remaining : 0n),
        prix_unitaire_ht: decToString(l.prix_unitaire_ht, 3),
        tarif_source: l.tarif_source,
        tarif_source_id: l.tarif_source_id,
        discount_type: l.discount_type,
        taux_remise_pct: decToString(l.taux_remise_pct, 2),
        remise_fixe_tnd: decToString(l.remise_fixe_tnd, 3),
        soumis_fodec: l.soumis_fodec,
        tva_id: l.tva_id,
        tva_code_snapshot: l.tva_code_snapshot,
        taux_tva_theorique: decToString(l.taux_tva_theorique, 2),
        taux_tva_effectif: decToString(l.taux_tva_effectif, 2)
      };
    });
  }

  async getFiscalParams(tenantId: string): Promise<DeliveryNoteFiscalParamsRecord> {
    const params = await this.prisma.generalParameter.findMany({
      where: {
        tenant_id: tenantId,
        code: {
          in: [
            "FODEC_RATE_BPS",
            "STAMP_DUTY_MILLIMES",
            "BL_IMPRESSION_VALORISEE_DEFAUT",
            "DELIVERY_NOTE_NUMBER_FORMAT"
          ]
        }
      }
    });

    const byCode = new Map(params.map((p) => [p.code, p]));
    const fodecParam = byCode.get("FODEC_RATE_BPS");
    const stampParam = byCode.get("STAMP_DUTY_MILLIMES");
    const valuedParam = byCode.get("BL_IMPRESSION_VALORISEE_DEFAUT");
    const formatParam = byCode.get("DELIVERY_NOTE_NUMBER_FORMAT");

    const fodecRateBps = fodecParam?.valeur_numerique
      ? Math.round(Number(fodecParam.valeur_numerique))
      : 100;
    const stampDutyMillimes = stampParam?.valeur_numerique
      ? Math.round(Number(stampParam.valeur_numerique))
      : 1000;
    const defaultValuedPrint =
      valuedParam?.valeur_string?.toLowerCase() === "true" ||
      valuedParam?.valeur_string === "1";
    const deliveryNoteNumberFormat =
      formatParam?.valeur_string && formatParam.valeur_string.trim().length > 0
        ? formatParam.valeur_string.trim()
        : "BL-{AAAA}-{NNNNN}";

    return {
      fodecRateBps,
      stampDutyMillimes,
      defaultValuedPrint,
      deliveryNoteNumberFormat
    };
  }

  async getTenantSnapshot(tenantId: string): Promise<InvoiceTenantSnapshot> {
    const params = await this.prisma.generalParameter.findMany({
      where: {
        tenant_id: tenantId,
        code: {
          in: [
            "COMPANY_NAME",
            "COMPANY_TAX_ID",
            "COMPANY_RNE",
            "COMPANY_RIB",
            "COMPANY_ADDRESS",
            "COMPANY_PHONE",
            "COMPANY_EMAIL"
          ]
        }
      }
    });
    const byCode = new Map(params.map((p) => [p.code, p.valeur_string ?? ""]));
    return {
      company_name: byCode.get("COMPANY_NAME") || "Société Commerciale (TN)",
      tax_id: byCode.get("COMPANY_TAX_ID") || "0000000/A/M/000",
      rne_number: byCode.get("COMPANY_RNE") || null,
      bank_rib: byCode.get("COMPANY_RIB") || null,
      address: byCode.get("COMPANY_ADDRESS") || "Tunis, Tunisie",
      phone: byCode.get("COMPANY_PHONE") || null,
      email: byCode.get("COMPANY_EMAIL") || null
    };
  }

  async list(
    params: ListDeliveryNotesParams
  ): Promise<{ items: DeliveryNoteRecord[]; total: number; kpis: DeliveryNoteKpisRecord }> {
    const where: Prisma.DeliveryNoteWhereInput = {
      tenant_id: params.tenantId
    };

    if (params.statut) {
      where.statut = params.statut;
    } else if (params.nonFacturesUniquement) {
      where.statut = { in: ["VALIDE", "FACTURE_PARTIELLEMENT"] };
    }

    if (params.typeDocument) {
      where.type_document = params.typeDocument;
    }
    if (params.clientId) {
      where.client_id = params.clientId;
    }
    if (params.commandeId) {
      where.AND = [
        ...(Array.isArray(where.AND) ? where.AND : []),
        {
          OR: [
            { commande_id: params.commandeId },
            { lignes: { some: { commande_ligne: { commande_id: params.commandeId } } } }
          ]
        }
      ];
    }
    if (params.dateFrom || params.dateTo) {
      where.date_livraison = {
        ...(params.dateFrom ? { gte: params.dateFrom } : {}),
        ...(params.dateTo ? { lte: params.dateTo } : {})
      };
    }
    if (params.q && params.q.trim().length > 0) {
      const term = params.q.trim();
      where.OR = [
        { numero_bl: { contains: term, mode: "insensitive" } },
        { client: { raison_sociale: { contains: term, mode: "insensitive" } } },
        { client: { code_client: { contains: term, mode: "insensitive" } } },
        { client: { matricule_fiscal: { contains: term, mode: "insensitive" } } },
        { commande: { numero_commande: { contains: term, mode: "insensitive" } } },
        { commande: { reference_bc_client: { contains: term, mode: "insensitive" } } },
        {
          lignes: {
            some: {
              commande_ligne: {
                commande: {
                  OR: [
                    { numero_commande: { contains: term, mode: "insensitive" } },
                    { reference_bc_client: { contains: term, mode: "insensitive" } }
                  ]
                }
              }
            }
          }
        }
      ];
    }

    const skip = (params.page - 1) * params.limit;
    const now = new Date();
    const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

    const [rows, total, allTenantBls] = await Promise.all([
      this.prisma.deliveryNote.findMany({
        where,
        include: DELIVERY_NOTE_INCLUDE,
        orderBy: [{ date_livraison: "desc" }, { created_at: "desc" }],
        skip,
        take: params.limit
      }),
      this.prisma.deliveryNote.count({ where }),
      this.prisma.deliveryNote.findMany({
        where: { tenant_id: params.tenantId },
        select: {
          statut: true,
          type_document: true,
          date_livraison: true,
          lignes: {
            select: {
              qte_livree: true,
              qte_facturee: true,
              net_ht: true,
              montant_ttc: true
            }
          }
        }
      })
    ]);

    let nbBrouillons = 0;
    let nbValidesAFacturer = 0;
    let nbFacturesPartiels = 0;
    let nbFacturesMois = 0;
    let nbPvReception = 0;
    let htNonFactureMilli = 0n;
    let ttcNonFactureMilli = 0n;

    for (const bl of allTenantBls) {
      if (bl.type_document === "PV_RECEPTION") nbPvReception += 1;
      if (bl.statut === "BROUILLON") nbBrouillons += 1;
      if (bl.statut === "VALIDE") nbValidesAFacturer += 1;
      if (bl.statut === "FACTURE_PARTIELLEMENT") nbFacturesPartiels += 1;
      if (bl.statut === "FACTURE" && bl.date_livraison >= startOfMonth) {
        nbFacturesMois += 1;
      }
      if (bl.statut === "VALIDE" || bl.statut === "FACTURE_PARTIELLEMENT") {
        for (const l of bl.lignes) {
          const liv = tndStringToMillimesBigInt(decToString(l.qte_livree, 3));
          const fac = tndStringToMillimesBigInt(decToString(l.qte_facturee, 3));
          const rem = liv - fac;
          if (rem > 0n && liv > 0n) {
            const lineHt = tndStringToMillimesBigInt(decToString(l.net_ht, 3));
            const lineTtc = tndStringToMillimesBigInt(decToString(l.montant_ttc, 3));
            htNonFactureMilli += (lineHt * rem * 2n + liv) / (2n * liv);
            ttcNonFactureMilli += (lineTtc * rem * 2n + liv) / (2n * liv);
          }
        }
      }
    }

    return {
      items: rows.map(mapDeliveryNoteRecord),
      total,
      kpis: {
        nb_brouillons: nbBrouillons,
        nb_valides_a_facturer: nbValidesAFacturer + nbFacturesPartiels,
        nb_factures_partiels: nbFacturesPartiels,
        nb_factures_mois: nbFacturesMois,
        nb_pv_reception: nbPvReception,
        montant_ht_non_facture_tnd: millimesBigIntToTndString(htNonFactureMilli),
        montant_ttc_non_facture_tnd: millimesBigIntToTndString(ttcNonFactureMilli)
      }
    };
  }

  async findById(tenantId: string, id: string): Promise<DeliveryNoteRecord | null> {
    const row = await this.prisma.deliveryNote.findFirst({
      where: { tenant_id: tenantId, id },
      include: DELIVERY_NOTE_INCLUDE
    });
    return row ? mapDeliveryNoteRecord(row) : null;
  }

  async create(data: CreateDeliveryNoteData): Promise<DeliveryNoteRecord> {
    const created = await this.prisma.deliveryNote.create({
      data: {
        tenant_id: data.tenant_id,
        numero_bl: data.numero_bl,
        has_legal_number: false,
        exercice_comptable: data.exercice_comptable,
        type_document: data.type_document,
        commande_id: data.commande_id,
        client_id: data.client_id,
        depot_id: data.depot_id ?? null,
        secteur_zone_id: data.secteur_zone_id,
        date_livraison: data.date_livraison,
        adresse_livraison: data.adresse_livraison,
        transporteur: data.transporteur,
        immatriculation_vehicule: data.immatriculation_vehicule,
        nom_chauffeur: data.nom_chauffeur,
        observations: data.observations,
        imprimer_valorise: data.imprimer_valorise,
        statut: "BROUILLON",
        montant_brut_ht: data.montant_brut_ht,
        total_remise: data.total_remise,
        montant_ht: data.montant_ht,
        montant_fodec: data.montant_fodec,
        total_base_tva: data.total_base_tva,
        montant_tva: data.montant_tva,
        total_tva_suspendue: data.total_tva_suspendue,
        montant_ttc: data.montant_ttc,
        ventilation_tva_json: data.ventilation_tva_json as Prisma.InputJsonValue,
        client_snapshot_json: data.client_snapshot_json as Prisma.InputJsonValue,
        tenant_snapshot_json: data.tenant_snapshot_json as Prisma.InputJsonValue,
        created_by: data.created_by,
        updated_by: data.created_by,
        lignes: {
          create: data.lignes.map((l) => ({
            tenant_id: data.tenant_id,
            commande_ligne_id: l.commande_ligne_id,
            ordre: l.ordre,
            article_id: l.article_id,
            code_article_snapshot: l.code_article_snapshot,
            designation_snapshot_fr: l.designation_snapshot_fr,
            designation_snapshot_ar: l.designation_snapshot_ar,
            designation_complementaire: l.designation_complementaire,
            unite_code_snapshot: l.unite_code_snapshot,
            qte_livree: l.qte_livree,
            qte_facturee: "0.000",
            prix_unitaire_ht: l.prix_unitaire_ht,
            tarif_source: l.tarif_source,
            tarif_source_id: l.tarif_source_id,
            discount_type: l.discount_type,
            taux_remise_pct: l.taux_remise_pct,
            remise_fixe_tnd: l.remise_fixe_tnd,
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
            montant_ttc: l.montant_ttc,
            numero_serie_lot: l.numero_serie_lot
          }))
        }
      },
      include: DELIVERY_NOTE_INCLUDE
    });

    return mapDeliveryNoteRecord(created);
  }

  async update(
    tenantId: string,
    id: string,
    data: UpdateDeliveryNoteData
  ): Promise<DeliveryNoteRecord> {
    const updated = await this.prisma.$transaction(async (tx) => {
      if (data.lignes) {
        await tx.deliveryNoteLine.deleteMany({
          where: { tenant_id: tenantId, bon_livraison_id: id }
        });
      }

      return tx.deliveryNote.update({
        where: { id },
        data: {
          ...(data.type_document !== undefined ? { type_document: data.type_document } : {}),
          ...(data.commande_id !== undefined ? { commande_id: data.commande_id } : {}),
          ...(data.depot_id !== undefined ? { depot_id: data.depot_id } : {}),
          ...(data.date_livraison !== undefined ? { date_livraison: data.date_livraison } : {}),
          ...(data.exercice_comptable !== undefined
            ? { exercice_comptable: data.exercice_comptable }
            : {}),
          ...(data.adresse_livraison !== undefined
            ? { adresse_livraison: data.adresse_livraison }
            : {}),
          ...(data.transporteur !== undefined ? { transporteur: data.transporteur } : {}),
          ...(data.immatriculation_vehicule !== undefined
            ? { immatriculation_vehicule: data.immatriculation_vehicule }
            : {}),
          ...(data.nom_chauffeur !== undefined ? { nom_chauffeur: data.nom_chauffeur } : {}),
          ...(data.observations !== undefined ? { observations: data.observations } : {}),
          ...(data.imprimer_valorise !== undefined
            ? { imprimer_valorise: data.imprimer_valorise }
            : {}),
          ...(data.montant_brut_ht !== undefined ? { montant_brut_ht: data.montant_brut_ht } : {}),
          ...(data.total_remise !== undefined ? { total_remise: data.total_remise } : {}),
          ...(data.montant_ht !== undefined ? { montant_ht: data.montant_ht } : {}),
          ...(data.montant_fodec !== undefined ? { montant_fodec: data.montant_fodec } : {}),
          ...(data.total_base_tva !== undefined ? { total_base_tva: data.total_base_tva } : {}),
          ...(data.montant_tva !== undefined ? { montant_tva: data.montant_tva } : {}),
          ...(data.total_tva_suspendue !== undefined
            ? { total_tva_suspendue: data.total_tva_suspendue }
            : {}),
          ...(data.montant_ttc !== undefined ? { montant_ttc: data.montant_ttc } : {}),
          ...(data.ventilation_tva_json !== undefined
            ? { ventilation_tva_json: data.ventilation_tva_json as Prisma.InputJsonValue }
            : {}),
          ...(data.client_snapshot_json !== undefined
            ? { client_snapshot_json: data.client_snapshot_json as Prisma.InputJsonValue }
            : {}),
          updated_by: data.updated_by,
          version_lock: { increment: 1 },
          ...(data.lignes
            ? {
                lignes: {
                  create: data.lignes.map((l) => ({
                    tenant_id: tenantId,
                    commande_ligne_id: l.commande_ligne_id,
                    ordre: l.ordre,
                    article_id: l.article_id,
                    code_article_snapshot: l.code_article_snapshot,
                    designation_snapshot_fr: l.designation_snapshot_fr,
                    designation_snapshot_ar: l.designation_snapshot_ar,
                    designation_complementaire: l.designation_complementaire,
                    unite_code_snapshot: l.unite_code_snapshot,
                    qte_livree: l.qte_livree,
                    qte_facturee: "0.000",
                    prix_unitaire_ht: l.prix_unitaire_ht,
                    tarif_source: l.tarif_source,
                    tarif_source_id: l.tarif_source_id,
                    discount_type: l.discount_type,
                    taux_remise_pct: l.taux_remise_pct,
                    remise_fixe_tnd: l.remise_fixe_tnd,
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
                    montant_ttc: l.montant_ttc,
                    numero_serie_lot: l.numero_serie_lot
                  }))
                }
              }
            : {})
        },
        include: DELIVERY_NOTE_INCLUDE
      });
    });

    return mapDeliveryNoteRecord(updated);
  }

  async validateAtomic(params: ValidateDeliveryNoteAtomicParams): Promise<DeliveryNoteRecord> {
    const validated = await this.prisma.$transaction(async (tx) => {
      const current = await tx.deliveryNote.findFirst({
        where: { tenant_id: params.tenantId, id: params.deliveryNoteId },
        include: { lignes: true }
      });
      if (!current) {
        throw new Error("NOT_FOUND");
      }

      // 1. Allocate gapless annual sequence number under FOR UPDATE
      let numeroBl = current.numero_bl;
      if (!current.has_legal_number) {
        await tx.$executeRaw`
          INSERT INTO com_sequence_document (id, tenant_id, document_type, exercice, dernier_numero, updated_at)
          VALUES (${crypto.randomUUID()}::uuid, ${params.tenantId}::uuid, 'DELIVERY_NOTE'::"SalesDocumentType", ${params.exercice}, 0, NOW())
          ON CONFLICT (tenant_id, document_type, exercice) DO NOTHING
        `;

        const seqRows = await tx.$queryRaw<Array<{ dernier_numero: number }>>`
          SELECT dernier_numero
          FROM com_sequence_document
          WHERE tenant_id = ${params.tenantId}::uuid
            AND document_type = 'DELIVERY_NOTE'::"SalesDocumentType"
            AND exercice = ${params.exercice}
          FOR UPDATE
        `;
        const nextSeq = (seqRows[0]?.dernier_numero ?? 0) + 1;
        await tx.$executeRaw`
          UPDATE com_sequence_document
          SET dernier_numero = ${nextSeq}, updated_at = NOW()
          WHERE tenant_id = ${params.tenantId}::uuid
            AND document_type = 'DELIVERY_NOTE'::"SalesDocumentType"
            AND exercice = ${params.exercice}
        `;
        numeroBl = formatDeliveryNoteNumber(params.numberFormat, params.exercice, nextSeq);
      }

      // 2. For all lines linked to orders (single-order OR multi-order BL), update qte_livree and recompute each impacted order's status
      const orderLinePreState = new Map<string, DeliveryNoteOrderLinePreState>();
      const orderLineIds = Array.from(
        new Set(
          current.lignes
            .map((l) => l.commande_ligne_id)
            .filter((oid): oid is string => Boolean(oid))
        )
      );

      if (orderLineIds.length > 0) {
        const linkedOrderLines = await tx.salesOrderLine.findMany({
          where: { tenant_id: params.tenantId, id: { in: orderLineIds } },
          select: { id: true, commande_id: true }
        });
        const impactedOrderIds = Array.from(new Set(linkedOrderLines.map((ol) => ol.commande_id)));

        const impactedOrders = await tx.salesOrder.findMany({
          where: { tenant_id: params.tenantId, id: { in: impactedOrderIds } },
          include: { lignes: true }
        });

        const orderLineMap = new Map<
          string,
          (typeof impactedOrders)[number]["lignes"][number]
        >();
        for (const ord of impactedOrders) {
          for (const ol of ord.lignes) {
            orderLineMap.set(ol.id, ol);
            if (orderLineIds.includes(ol.id)) {
              orderLinePreState.set(ol.id, {
                commande_ligne_id: ol.id,
                order_depot_id: ord.depot_id ?? null,
                qte_commandee: decToString(ol.qte_commandee, 3),
                qte_livree_before: decToString(ol.qte_livree, 3),
                qte_facturee_before: decToString(ol.qte_facturee, 3),
                qte_soldee_before: decToString(ol.qte_soldee, 3)
              });
            }
          }
        }

        for (const blLine of current.lignes) {
          if (!blLine.commande_ligne_id) continue;
          const orderLine = orderLineMap.get(blLine.commande_ligne_id);
          if (!orderLine) continue;

          const cmdQty = tndStringToMillimesBigInt(decToString(orderLine.qte_commandee, 3));
          const curLiv = tndStringToMillimesBigInt(decToString(orderLine.qte_livree, 3));
          const curSol = tndStringToMillimesBigInt(decToString(orderLine.qte_soldee, 3));
          const addQty = tndStringToMillimesBigInt(decToString(blLine.qte_livree, 3));

          if (curLiv + curSol + addQty > cmdQty) {
            throw new Error("ERR-BL-EXCEEDS-ORDER");
          }

          const nextLivStr = millimesBigIntToTndString(curLiv + addQty);
          await tx.salesOrderLine.update({
            where: { id: orderLine.id },
            data: { qte_livree: nextLivStr }
          });
          orderLine.qte_livree = new (orderLine.qte_livree.constructor as new (
            v: string
          ) => Prisma.Decimal)(nextLivStr);
        }

        for (const order of impactedOrders) {
          const nextOrderStatus = computeOrderStatusFromQuantities(
            order.lignes.map((l) => ({
              qte_commandee: decToString(l.qte_commandee, 3),
              qte_livree: decToString(l.qte_livree, 3),
              qte_soldee: decToString(l.qte_soldee, 3)
            }))
          );

          await tx.salesOrder.update({
            where: { id: order.id },
            data: {
              statut: nextOrderStatus,
              updated_by: params.userId,
              version_lock: { increment: 1 }
            }
          });
        }
      }

      // 2b. Execute transactional stock engine hook (release BC reservations + record LIVRAISON exits)
      let stockMouvementGenere = current.stock_mouvement_genere;
      if (params.onInTx) {
        const stockHookResult = await params.onInTx(tx, {
          numeroBl,
          depotId: current.depot_id ?? null,
          stockMouvementGenereBefore: current.stock_mouvement_genere,
          orderLinePreState
        });
        if (stockHookResult.stockMouvementGenere) {
          stockMouvementGenere = true;
        }
      }

      // 3. Freeze BL totals & snapshots and mark VALIDE
      const updatedBl = await tx.deliveryNote.update({
        where: { id: params.deliveryNoteId },
        data: {
          numero_bl: numeroBl,
          has_legal_number: true,
          statut: "VALIDE",
          stock_mouvement_genere: stockMouvementGenere,
          validated_by: params.userId,
          validated_at: params.validatedAt,
          montant_brut_ht: params.montant_brut_ht,
          total_remise: params.total_remise,
          montant_ht: params.montant_ht,
          montant_fodec: params.montant_fodec,
          total_base_tva: params.total_base_tva,
          montant_tva: params.montant_tva,
          total_tva_suspendue: params.total_tva_suspendue,
          montant_ttc: params.montant_ttc,
          ventilation_tva_json: params.ventilation_tva_json as Prisma.InputJsonValue,
          client_snapshot_json: params.clientSnapshotJson as Prisma.InputJsonValue,
          tenant_snapshot_json: params.tenantSnapshotJson as unknown as Prisma.InputJsonValue,
          updated_by: params.userId,
          version_lock: { increment: 1 }
        },
        include: DELIVERY_NOTE_INCLUDE
      });

      // 4. If BL contains at least one direct line (commande_ligne_id IS NULL), recompute customer encours atomically
      const hasDirectLines = current.lignes.some((l) => !l.commande_ligne_id);
      if (hasDirectLines) {
        await recomputeCustomerEncoursInTx(tx, params.tenantId, current.client_id);
      }

      return updatedBl;
    });

    return mapDeliveryNoteRecord(validated);
  }

  async cancelAtomic(params: CancelDeliveryNoteAtomicParams): Promise<DeliveryNoteRecord> {
    const cancelled = await this.prisma.$transaction(async (tx) => {
      const current = await tx.deliveryNote.findFirst({
        where: { tenant_id: params.tenantId, id: params.deliveryNoteId },
        include: { lignes: true, invoice_links: true }
      });
      if (!current) {
        throw new Error("NOT_FOUND");
      }

      if (current.invoice_links.length > 0) {
        throw new Error("ERR-BL-ALREADY-INVOICED");
      }

      // Restore order line qte_livree & order status for ALL impacted orders (single-order OR multi-order BL)
      const reopenedOrderReservations: Array<{
        order_depot_id: string | null;
        article_id: string;
        quantite: string;
      }> = [];
      const orderLineIds = Array.from(
        new Set(
          current.lignes
            .map((l) => l.commande_ligne_id)
            .filter((oid): oid is string => Boolean(oid))
        )
      );

      if (orderLineIds.length > 0) {
        const linkedOrderLines = await tx.salesOrderLine.findMany({
          where: { tenant_id: params.tenantId, id: { in: orderLineIds } },
          select: { id: true, commande_id: true }
        });
        const impactedOrderIds = Array.from(new Set(linkedOrderLines.map((ol) => ol.commande_id)));

        const impactedOrders = await tx.salesOrder.findMany({
          where: { tenant_id: params.tenantId, id: { in: impactedOrderIds } },
          include: { lignes: true }
        });

        const orderByLineId = new Map<string, (typeof impactedOrders)[number]>();
        const orderLineMap = new Map<
          string,
          (typeof impactedOrders)[number]["lignes"][number]
        >();
        for (const ord of impactedOrders) {
          for (const ol of ord.lignes) {
            orderLineMap.set(ol.id, ol);
            orderByLineId.set(ol.id, ord);
          }
        }

        for (const blLine of current.lignes) {
          if (!blLine.commande_ligne_id) continue;
          const orderLine = orderLineMap.get(blLine.commande_ligne_id);
          if (!orderLine) continue;

          const curLiv = tndStringToMillimesBigInt(decToString(orderLine.qte_livree, 3));
          const subQty = tndStringToMillimesBigInt(decToString(blLine.qte_livree, 3));
          const nextLiv = curLiv > subQty ? curLiv - subQty : 0n;
          const nextLivStr = millimesBigIntToTndString(nextLiv);

          await tx.salesOrderLine.update({
            where: { id: orderLine.id },
            data: { qte_livree: nextLivStr }
          });
          orderLine.qte_livree = new (orderLine.qte_livree.constructor as new (
            v: string
          ) => Prisma.Decimal)(nextLivStr);

          const parentOrder = orderByLineId.get(orderLine.id);
          if (
            parentOrder &&
            (parentOrder.statut === "EN_COURS" ||
              parentOrder.statut === "LIVREE_PARTIELLEMENT" ||
              parentOrder.statut === "LIVREE")
          ) {
            reopenedOrderReservations.push({
              order_depot_id: parentOrder.depot_id ?? null,
              article_id: blLine.article_id,
              quantite: decToString(blLine.qte_livree, 3)
            });
          }
        }

        for (const order of impactedOrders) {
          if (order.statut === "LIVREE" || order.statut === "LIVREE_PARTIELLEMENT") {
            const nextOrderStatus = computeOrderStatusFromQuantities(
              order.lignes.map((l) => ({
                qte_commandee: decToString(l.qte_commandee, 3),
                qte_livree: decToString(l.qte_livree, 3),
                qte_soldee: decToString(l.qte_soldee, 3)
              }))
            );
            await tx.salesOrder.update({
              where: { id: order.id },
              data: {
                statut: nextOrderStatus,
                updated_by: params.userId,
                version_lock: { increment: 1 }
              }
            });
          }
        }
      }

      if (params.onInTx) {
        await params.onInTx(tx, {
          stockMouvementGenere: current.stock_mouvement_genere,
          reopenedOrderReservations
        });
      }

      const updatedBl = await tx.deliveryNote.update({
        where: { id: params.deliveryNoteId },
        data: {
          statut: "ANNULE",
          motif_annulation: params.motifAnnulation,
          cancelled_by: params.userId,
          cancelled_at: params.cancelledAt,
          updated_by: params.userId,
          version_lock: { increment: 1 }
        },
        include: DELIVERY_NOTE_INCLUDE
      });

      const hasDirectLines = current.lignes.some((l) => !l.commande_ligne_id);
      if (hasDirectLines) {
        await recomputeCustomerEncoursInTx(tx, params.tenantId, current.client_id);
      }

      return updatedBl;
    });

    return mapDeliveryNoteRecord(cancelled);
  }
}
