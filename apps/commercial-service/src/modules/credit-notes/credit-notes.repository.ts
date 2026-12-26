import crypto from "node:crypto";
import type {
  CreditNoteNature,
  CreditNoteStatus,
  CreditNoteType,
  DeliveryNoteStatus,
  DeliveryNoteType,
  InvoiceStatus,
  LineDiscountType,
  OrderStatus,
  PaymentSettlementStatus,
  Prisma,
  PrismaClient,
  QuoteStatus
} from "../../generated/prisma/index.js";
import {
  createEmptyLinkedDocuments,
  deduplicateDocumentLinks,
  formatIsoDateOnly,
  type LinkedDocumentsGroup
} from "../../lib/document-links.js";
import { AppError } from "../../lib/errors.js";
import {
  millimesBigIntToTndString,
  tndStringToMillimesBigInt,
  type InvoiceCustomerSummaryRecord,
  type InvoiceTenantSnapshot
} from "../invoices/invoices.repository.js";
import type { QuoteVatRateRecord } from "../quotes/quotes.repository.js";

export { millimesBigIntToTndString, tndStringToMillimesBigInt };

export interface CreditNoteFiscalParamsRecord {
  fodecRateBps: number;
  stampDutyMillimes: number;
  creditNoteNumberFormat: string;
}

export interface CreditNoteReasonRecord {
  id: string;
  code: string;
  categorie_usage: string;
  libelle_fr: string;
  libelle_ar: string | null;
  statut: string;
}

export interface CreditNoteArticleRecord {
  id: string;
  code: string;
  designation_fr: string;
  designation_ar: string | null;
  unite_code: string;
  soumis_fodec: boolean;
}

export interface InvoiceLineForCreditNoteRecord {
  id: string;
  facture_id: string;
  devis_ligne_id: string | null;
  bl_ligne_id: string | null;
  commande_ligne_id: string | null;
  ordre: number;
  article_id: string;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  designation_complementaire: string | null;
  unite_code_snapshot: string;
  quantite: string;
  prix_unitaire_ht: string;
  discount_type: LineDiscountType;
  taux_remise_pct: string;
  remise_fixe_tnd: string;
  soumis_fodec: boolean;
  tva_id: string;
  tva_code_snapshot: string;
  taux_tva_theorique: string;
  taux_tva_effectif: string;
  montant_ttc: string;
}

export interface InvoiceForCreditNoteRecord {
  id: string;
  tenant_id: string;
  reference_facture: string;
  client_id: string;
  date_facture: Date;
  statut_facture: InvoiceStatus;
  statut_reglement: PaymentSettlementStatus;
  timbre_fiscal_applique: boolean;
  timbre_fiscal: string;
  montant_ttc: string;
  net_a_payer_ttc: string;
  montant_avoirs_tnd: string;
  montant_regle_tnd: string;
  reliquat_tnd: string;
  lignes: InvoiceLineForCreditNoteRecord[];
}

export interface CreditNoteLineRecord {
  id: string;
  tenant_id: string;
  avoir_id: string;
  ordre: number;
  facture_id: string | null;
  facture_ligne_id: string | null;
  article_id: string | null;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  designation_complementaire: string | null;
  unite_code_snapshot: string;
  quantite: string;
  prix_unitaire_ht: string;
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
}

export interface CreditNoteLinkedDeliveryNoteRecord {
  id: string;
  numero_bl: string;
  date_livraison: Date;
  statut: DeliveryNoteStatus;
  type_document: DeliveryNoteType;
}

export interface CreditNoteLinkedOrderRecord {
  id: string;
  numero_commande: string;
  reference_bc_client: string | null;
  statut: OrderStatus;
}

export interface CreditNoteLinkedQuoteRecord {
  id: string;
  numero_devis: string;
  version_num: number;
  statut: QuoteStatus;
}

export interface CreditNoteInvoiceLinkRecord {
  id: string;
  tenant_id: string;
  avoir_id: string;
  facture_id: string;
  montant_impute_tnd: string;
  facture?:
    | {
        id: string;
        reference_facture: string;
        date_facture: Date;
        montant_ttc: string;
        net_a_payer_ttc: string;
        reliquat_tnd: string;
        statut_facture: InvoiceStatus;
        statut_reglement: PaymentSettlementStatus;
        has_reopenable_source?: boolean;
        delivery_notes?: CreditNoteLinkedDeliveryNoteRecord[];
        orders?: CreditNoteLinkedOrderRecord[];
        quotes?: CreditNoteLinkedQuoteRecord[];
      }
    | undefined;
}

export interface CreditNoteRecord {
  id: string;
  tenant_id: string;
  reference_avoir: string;
  has_legal_number: boolean;
  exercice_comptable: number;
  client_id: string;
  type_avoir: CreditNoteType;
  nature_avoir: CreditNoteNature;
  date_avoir: Date;
  motif_id: string;
  commentaire_motif: string | null;
  rembourser_timbre: boolean;
  reintegrer_stock?: boolean;
  depot_id?: string | null;
  depot?: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  } | null;
  stock_mouvement_genere?: boolean;
  reouvrir_source_pour_refacturation: boolean;
  sources_reouvertes: boolean;
  sources_reouvertes_at: Date | null;
  sources_reouvertes_par: string | null;
  motif_reouverture_sources: string | null;
  accounting_sign: number;
  montant_brut_ht: string;
  total_remise: string;
  montant_ht: string;
  montant_fodec: string;
  total_base_tva: string;
  montant_tva: string;
  total_tva_suspendue: string;
  timbre_fiscal: string;
  montant_ttc: string;
  vat_suspension_applied: boolean;
  vat_suspension_cert_snapshot: string | null;
  vat_suspension_po_snapshot: string | null;
  montant_lettres_fr: string | null;
  montant_lettres_ar: string | null;
  ventilation_tva_json: unknown;
  client_snapshot_json: unknown;
  tenant_snapshot_json: unknown;
  notes: string | null;
  statut: CreditNoteStatus;
  validated_by: string | null;
  validated_at: Date | null;
  created_at: Date;
  created_by: string;
  updated_at: Date;
  updated_by: string;
  version_lock: number;
  client: {
    id: string;
    code_client: string;
    raison_sociale: string;
    matricule_fiscal: string;
    encours_autorise_tnd: string;
    encours_consomme_tnd: string;
  };
  motif: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  };
  lignes: CreditNoteLineRecord[];
  factures: CreditNoteInvoiceLinkRecord[];
  documentsLies?: LinkedDocumentsGroup;
}

export interface CreditNoteKpisRecord {
  en_cours_count: number;
  en_validation_count: number;
  total_valides_mois_tnd: string;
  full_count: number;
  partial_count: number;
}

export interface CreditNoteListFilter {
  tenantId: string;
  page: number;
  limit: number;
  q?: string | undefined;
  statut?: CreditNoteStatus | undefined;
  typeAvoir?: CreditNoteType | undefined;
  clientId?: string | undefined;
  dateFrom?: Date | undefined;
  dateTo?: Date | undefined;
}

export interface CreditNoteLineWriteData {
  ordre: number;
  facture_id: string | null;
  facture_ligne_id: string | null;
  article_id: string | null;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  designation_complementaire: string | null;
  unite_code_snapshot: string;
  quantite: string;
  prix_unitaire_ht: string;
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
}

export interface CreditNoteAllocationWriteData {
  facture_id: string;
  montant_impute_tnd: string;
}

export interface CreateCreditNoteData {
  tenant_id: string;
  reference_avoir: string;
  has_legal_number: boolean;
  exercice_comptable: number;
  client_id: string;
  type_avoir: CreditNoteType;
  nature_avoir: CreditNoteNature;
  date_avoir: Date;
  motif_id: string;
  commentaire_motif: string | null;
  rembourser_timbre: boolean;
  reintegrer_stock?: boolean;
  depot_id?: string | null;
  reouvrir_source_pour_refacturation: boolean;
  accounting_sign: number;
  montant_brut_ht: string;
  total_remise: string;
  montant_ht: string;
  montant_fodec: string;
  total_base_tva: string;
  montant_tva: string;
  total_tva_suspendue: string;
  timbre_fiscal: string;
  montant_ttc: string;
  vat_suspension_applied: boolean;
  vat_suspension_cert_snapshot: string | null;
  vat_suspension_po_snapshot: string | null;
  montant_lettres_fr: string | null;
  montant_lettres_ar: string | null;
  ventilation_tva_json: unknown;
  client_snapshot_json: unknown;
  tenant_snapshot_json: unknown;
  notes: string | null;
  created_by: string;
  lignes: CreditNoteLineWriteData[];
  allocations: CreditNoteAllocationWriteData[];
}

export interface UpdateCreditNoteData {
  tenantId: string;
  id: string;
  updated_by: string;
  expectedVersionLock?: number | undefined;
  exercice_comptable: number;
  type_avoir: CreditNoteType;
  nature_avoir: CreditNoteNature;
  date_avoir: Date;
  motif_id: string;
  commentaire_motif: string | null;
  rembourser_timbre: boolean;
  reintegrer_stock?: boolean;
  depot_id?: string | null;
  reouvrir_source_pour_refacturation: boolean;
  montant_brut_ht: string;
  total_remise: string;
  montant_ht: string;
  montant_fodec: string;
  total_base_tva: string;
  montant_tva: string;
  total_tva_suspendue: string;
  timbre_fiscal: string;
  montant_ttc: string;
  vat_suspension_applied: boolean;
  vat_suspension_cert_snapshot: string | null;
  vat_suspension_po_snapshot: string | null;
  montant_lettres_fr: string | null;
  montant_lettres_ar: string | null;
  ventilation_tva_json: unknown;
  client_snapshot_json: unknown;
  notes: string | null;
  lignes: CreditNoteLineWriteData[];
  allocations: CreditNoteAllocationWriteData[];
}

export interface ComputeInvoiceAfterCreditNoteInput {
  netAPayerTtcMillimes: bigint;
  currentMontantAvoirsMillimes: bigint;
  currentMontantRegleMillimes: bigint;
  montantImputeMillimes: bigint;
}

export interface ComputeInvoiceAfterCreditNoteResult {
  montantAvoirsMillimes: bigint;
  reliquatMillimes: bigint;
  statutFacture: InvoiceStatus;
  statutReglement: PaymentSettlementStatus;
  cancelUnpaidSchedules: boolean;
}

export interface ValidateCreditNoteAtomicParams {
  tenantId: string;
  creditNoteId: string;
  userId: string;
  exerciceComptable: number;
  numberFormat: string;
  montant_brut_ht: string;
  total_remise: string;
  montant_ht: string;
  montant_fodec: string;
  total_base_tva: string;
  montant_tva: string;
  total_tva_suspendue: string;
  timbre_fiscal: string;
  montant_ttc: string;
  vat_suspension_applied: boolean;
  vat_suspension_cert_snapshot: string | null;
  vat_suspension_po_snapshot: string | null;
  montant_lettres_fr: string;
  montant_lettres_ar: string;
  ventilation_tva_json: unknown;
  client_snapshot_json: unknown;
  tenant_snapshot_json: unknown;
  lignes: CreditNoteLineWriteData[];
  computeNextInvoiceState: (
    input: ComputeInvoiceAfterCreditNoteInput
  ) => ComputeInvoiceAfterCreditNoteResult;
  onInTx?: (
    tx: Prisma.TransactionClient,
    ctx: {
      finalReference: string;
      reintegrerStock: boolean;
      depotId: string | null;
      stockMouvementGenereBefore: boolean;
      invoiceLineSourceMap: Map<string, { facture_id: string; bl_id: string | null }>;
      fallbackInvoiceId: string | null;
    }
  ) => Promise<{ stockMouvementGenere: boolean }>;
}

export interface ReopenCreditNoteSourcesResult {
  reopenedDeliveryNoteIds: string[];
  reopenedOrderIds: string[];
  reopenedQuoteIds: string[];
}

export interface ValidateCreditNoteAtomicResult extends ReopenCreditNoteSourcesResult {
  creditNote: CreditNoteRecord;
  sourcesReouvertes: boolean;
}

export interface ReopenSourcesAtomicParams {
  tenantId: string;
  creditNoteId: string;
  userId: string;
  motif: string;
}

export interface ReopenSourcesAtomicResult extends ReopenCreditNoteSourcesResult {
  creditNote: CreditNoteRecord;
}

export interface CreditNotesRepository {
  list(filter: CreditNoteListFilter): Promise<{ items: CreditNoteRecord[]; total: number }>;
  getKpis(tenantId: string, monthStart: Date, monthEnd: Date): Promise<CreditNoteKpisRecord>;
  findById(tenantId: string, id: string): Promise<CreditNoteRecord | null>;
  findCustomerById(tenantId: string, customerId: string): Promise<InvoiceCustomerSummaryRecord | null>;
  findReasonById(tenantId: string, reasonId: string): Promise<CreditNoteReasonRecord | null>;
  findFiscalParams(tenantId: string): Promise<CreditNoteFiscalParamsRecord>;
  findTenantSnapshot(tenantId: string): Promise<InvoiceTenantSnapshot>;
  findVatRatesByIds(tenantId: string, ids: string[]): Promise<Map<string, QuoteVatRateRecord>>;
  findArticlesByIds(tenantId: string, ids: string[]): Promise<Map<string, CreditNoteArticleRecord>>;
  findInvoicesByIds(tenantId: string, ids: string[]): Promise<Map<string, InvoiceForCreditNoteRecord>>;
  sumAllocatedByInvoiceIds(
    tenantId: string,
    invoiceIds: string[],
    excludeCreditNoteId?: string
  ): Promise<Map<string, { sumMillimes: bigint; count: number }>>;
  create(data: CreateCreditNoteData): Promise<CreditNoteRecord>;
  update(data: UpdateCreditNoteData): Promise<CreditNoteRecord | "CONFLICT" | null>;
  submit(tenantId: string, id: string, userId: string): Promise<CreditNoteRecord>;
  validateAtomic(params: ValidateCreditNoteAtomicParams): Promise<ValidateCreditNoteAtomicResult>;
  reopenSourcesAtomic(params: ReopenSourcesAtomicParams): Promise<ReopenSourcesAtomicResult>;
}

export function formatCreditNoteNumber(format: string, exercice: number, seq: number): string {
  const padded = String(seq).padStart(5, "0");
  return format
    .replaceAll("{YYYY}", String(exercice))
    .replaceAll("{AAAA}", String(exercice))
    .replaceAll("{SEQ5}", padded)
    .replaceAll("{NNNNN}", padded);
}

const CREDIT_NOTE_INCLUDE = {
  client: {
    select: {
      id: true,
      tenant_id: true,
      code_client: true,
      raison_sociale: true,
      matricule_fiscal: true,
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
  motif: {
    select: {
      id: true,
      code: true,
      libelle_fr: true,
      libelle_ar: true
    }
  },
  lignes: {
    orderBy: { ordre: "asc" as const }
  },
  factures: {
    include: {
      facture: {
        select: {
          id: true,
          tenant_id: true,
          reference_facture: true,
          date_facture: true,
          montant_ttc: true,
          net_a_payer_ttc: true,
          reliquat_tnd: true,
          statut_facture: true,
          statut_reglement: true,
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
          delivery_note_links: {
            include: {
              bon_livraison: {
                select: {
                  id: true,
                  tenant_id: true,
                  numero_bl: true,
                  date_livraison: true,
                  statut: true,
                  montant_ttc: true,
                  type_document: true
                }
              }
            }
          },
          lignes: {
            select: {
              devis_ligne_id: true,
              bl_ligne_id: true,
              commande_ligne_id: true,
              commande_ligne: {
                select: {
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
                      version_num: true,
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
      }
    }
  }
} satisfies Prisma.SalesCreditNoteInclude;

type PrismaCreditNoteFull = Prisma.SalesCreditNoteGetPayload<{
  include: typeof CREDIT_NOTE_INCLUDE;
}>;

function mapCreditNote(row: PrismaCreditNoteFull): CreditNoteRecord {
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    reference_avoir: row.reference_avoir,
    has_legal_number: row.has_legal_number,
    exercice_comptable: row.exercice_comptable,
    client_id: row.client_id,
    type_avoir: row.type_avoir,
    nature_avoir: row.nature_avoir,
    date_avoir: row.date_avoir,
    motif_id: row.motif_id,
    commentaire_motif: row.commentaire_motif,
    rembourser_timbre: row.rembourser_timbre,
    reintegrer_stock: row.reintegrer_stock,
    depot_id: row.depot_id ?? null,
    depot: row.depot ?? null,
    stock_mouvement_genere: row.stock_mouvement_genere,
    reouvrir_source_pour_refacturation: row.reouvrir_source_pour_refacturation,
    sources_reouvertes: row.sources_reouvertes,
    sources_reouvertes_at: row.sources_reouvertes_at,
    sources_reouvertes_par: row.sources_reouvertes_par,
    motif_reouverture_sources: row.motif_reouverture_sources,
    accounting_sign: row.accounting_sign,
    montant_brut_ht: row.montant_brut_ht.toFixed(3),
    total_remise: row.total_remise.toFixed(3),
    montant_ht: row.montant_ht.toFixed(3),
    montant_fodec: row.montant_fodec.toFixed(3),
    total_base_tva: row.total_base_tva.toFixed(3),
    montant_tva: row.montant_tva.toFixed(3),
    total_tva_suspendue: row.total_tva_suspendue.toFixed(3),
    timbre_fiscal: row.timbre_fiscal.toFixed(3),
    montant_ttc: row.montant_ttc.toFixed(3),
    vat_suspension_applied: row.vat_suspension_applied,
    vat_suspension_cert_snapshot: row.vat_suspension_cert_snapshot,
    vat_suspension_po_snapshot: row.vat_suspension_po_snapshot,
    montant_lettres_fr: row.montant_lettres_fr,
    montant_lettres_ar: row.montant_lettres_ar,
    ventilation_tva_json: row.ventilation_tva_json,
    client_snapshot_json: row.client_snapshot_json,
    tenant_snapshot_json: row.tenant_snapshot_json,
    notes: row.notes,
    statut: row.statut,
    validated_by: row.validated_by,
    validated_at: row.validated_at,
    created_at: row.created_at,
    created_by: row.created_by,
    updated_at: row.updated_at,
    updated_by: row.updated_by,
    version_lock: row.version_lock,
    client: {
      id: row.client.id,
      code_client: row.client.code_client,
      raison_sociale: row.client.raison_sociale,
      matricule_fiscal: row.client.matricule_fiscal,
      encours_autorise_tnd: row.client.encours_autorise_tnd.toFixed(3),
      encours_consomme_tnd: row.client.encours_consomme_tnd.toFixed(3)
    },
    motif: {
      id: row.motif.id,
      code: row.motif.code,
      libelle_fr: row.motif.libelle_fr,
      libelle_ar: row.motif.libelle_ar
    },
    lignes: row.lignes.map((l) => ({
      id: l.id,
      tenant_id: l.tenant_id,
      avoir_id: l.avoir_id,
      ordre: l.ordre,
      facture_id: l.facture_id,
      facture_ligne_id: l.facture_ligne_id,
      article_id: l.article_id,
      code_article_snapshot: l.code_article_snapshot,
      designation_snapshot_fr: l.designation_snapshot_fr,
      designation_snapshot_ar: l.designation_snapshot_ar,
      designation_complementaire: l.designation_complementaire,
      unite_code_snapshot: l.unite_code_snapshot,
      quantite: l.quantite.toFixed(3),
      prix_unitaire_ht: l.prix_unitaire_ht.toFixed(3),
      discount_type: l.discount_type,
      taux_remise_pct: l.taux_remise_pct.toFixed(2),
      remise_fixe_tnd: l.remise_fixe_tnd.toFixed(3),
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
    factures: row.factures.map((f) => ({
      id: f.id,
      tenant_id: f.tenant_id,
      avoir_id: f.avoir_id,
      facture_id: f.facture_id,
      montant_impute_tnd: f.montant_impute_tnd.toFixed(3),
      facture: f.facture
        ? {
            id: f.facture.id,
            reference_facture: f.facture.reference_facture,
            date_facture: f.facture.date_facture,
            montant_ttc: f.facture.montant_ttc.toFixed(3),
            net_a_payer_ttc: f.facture.net_a_payer_ttc.toFixed(3),
            reliquat_tnd: f.facture.reliquat_tnd.toFixed(3),
            statut_facture: f.facture.statut_facture,
            statut_reglement: f.facture.statut_reglement,
            has_reopenable_source:
              f.facture.delivery_note_links.length > 0 ||
              f.facture.lignes.some(
                (il) =>
                  il.bl_ligne_id !== null ||
                  il.commande_ligne_id !== null ||
                  il.devis_ligne_id !== null
              ),
            delivery_notes: f.facture.delivery_note_links.map((link) => ({
              id: link.bon_livraison.id,
              numero_bl: link.bon_livraison.numero_bl,
              date_livraison: link.bon_livraison.date_livraison,
              statut: link.bon_livraison.statut,
              type_document: link.bon_livraison.type_document
            })),
            orders: (() => {
              const map = new Map<string, CreditNoteLinkedOrderRecord>();
              if (f.facture.commande) {
                map.set(f.facture.commande.id, f.facture.commande);
              }
              for (const il of f.facture.lignes) {
                const cmd = il.commande_ligne?.commande;
                if (cmd && !map.has(cmd.id)) {
                  map.set(cmd.id, cmd);
                }
              }
              return Array.from(map.values());
            })(),
            quotes: (() => {
              const map = new Map<string, CreditNoteLinkedQuoteRecord>();
              if (f.facture.devis) {
                map.set(f.facture.devis.id, f.facture.devis);
              }
              for (const il of f.facture.lignes) {
                if (il.commande_ligne_id !== null) continue;
                const q = il.devis_ligne?.devis;
                if (q && !map.has(q.id)) {
                  map.set(q.id, q);
                }
              }
              return Array.from(map.values());
            })()
          }
        : undefined
    })),
    documentsLies: buildCreditNoteLinkedDocuments(row)
  };
}

function buildCreditNoteLinkedDocuments(row: PrismaCreditNoteFull): LinkedDocumentsGroup {
  const group = createEmptyLinkedDocuments();
  const tenantId = row.tenant_id;
  const sourceRelationStatut = row.sources_reouvertes ? "REOUVERTE" : null;

  if (row.client && row.client.tenant_id === tenantId) {
    group.tiers.push({
      docType: "CLIENT",
      id: row.client.id,
      numero: row.client.raison_sociale,
      statut: row.client.statut,
      extra: { codeTiers: row.client.code_client }
    });
  }

  for (const link of row.factures) {
    const inv = link.facture;
    if (!inv || inv.tenant_id !== tenantId) continue;

    group.amont.push({
      docType: "INVOICE",
      id: inv.id,
      numero: inv.reference_facture,
      date: formatIsoDateOnly(inv.date_facture),
      statut: inv.statut_facture,
      montantTnd: link.montant_impute_tnd.toFixed(3)
    });

    if (inv.devis && inv.devis.tenant_id === tenantId) {
      group.amont.push({
        docType: "QUOTE",
        id: inv.devis.id,
        numero: inv.devis.numero_devis,
        date: formatIsoDateOnly(inv.devis.date_devis),
        statut: inv.devis.statut,
        montantTnd: inv.devis.total_ttc.toFixed(3),
        ...(sourceRelationStatut ? { relationStatut: sourceRelationStatut } : {})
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
          montantTnd: cmd.devis.total_ttc.toFixed(3),
          ...(sourceRelationStatut ? { relationStatut: sourceRelationStatut } : {})
        });
      }
      group.amont.push({
        docType: "ORDER",
        id: cmd.id,
        numero: cmd.numero_commande,
        date: formatIsoDateOnly(cmd.date_commande),
        statut: cmd.statut,
        montantTnd: cmd.total_ttc.toFixed(3),
        ...(sourceRelationStatut ? { relationStatut: sourceRelationStatut } : {})
      });
    };

    addOrderAndQuote(inv.commande);

    for (const blLink of inv.delivery_note_links) {
      const bl = blLink.bon_livraison;
      if (bl.tenant_id !== tenantId) continue;
      group.amont.push({
        docType: "DELIVERY_NOTE",
        id: bl.id,
        numero: bl.numero_bl,
        date: formatIsoDateOnly(bl.date_livraison),
        statut: bl.statut,
        montantTnd: bl.montant_ttc.toFixed(3),
        ...(sourceRelationStatut ? { relationStatut: sourceRelationStatut } : {})
      });
    }

    for (const il of inv.lignes) {
      addOrderAndQuote(il.commande_ligne?.commande);
      const q = il.devis_ligne?.devis;
      if (q && q.tenant_id === tenantId) {
        group.amont.push({
          docType: "QUOTE",
          id: q.id,
          numero: q.numero_devis,
          date: formatIsoDateOnly(q.date_devis),
          statut: q.statut,
          montantTnd: q.total_ttc.toFixed(3),
          ...(sourceRelationStatut ? { relationStatut: sourceRelationStatut } : {})
        });
      }
    }
  }

  group.amont = deduplicateDocumentLinks(group.amont);
  group.tiers = deduplicateDocumentLinks(group.tiers);
  return group;
}

export class PrismaCreditNotesRepository implements CreditNotesRepository {
  constructor(private readonly db: PrismaClient) {}

  async list(filter: CreditNoteListFilter): Promise<{ items: CreditNoteRecord[]; total: number }> {
    const where: Prisma.SalesCreditNoteWhereInput = {
      tenant_id: filter.tenantId
    };

    if (filter.statut) {
      where.statut = filter.statut;
    }
    if (filter.typeAvoir) {
      where.type_avoir = filter.typeAvoir;
    }
    if (filter.clientId) {
      where.client_id = filter.clientId;
    }
    if (filter.dateFrom || filter.dateTo) {
      where.date_avoir = {};
      if (filter.dateFrom) where.date_avoir.gte = filter.dateFrom;
      if (filter.dateTo) where.date_avoir.lte = filter.dateTo;
    }
    if (filter.q && filter.q.trim().length > 0) {
      const q = filter.q.trim();
      where.OR = [
        { reference_avoir: { contains: q, mode: "insensitive" } },
        { client: { raison_sociale: { contains: q, mode: "insensitive" } } },
        { client: { code_client: { contains: q, mode: "insensitive" } } },
        { client: { matricule_fiscal: { contains: q, mode: "insensitive" } } },
        {
          factures: {
            some: {
              facture: {
                reference_facture: { contains: q, mode: "insensitive" }
              }
            }
          }
        }
      ];
    }

    const [total, rows] = await Promise.all([
      this.db.salesCreditNote.count({ where }),
      this.db.salesCreditNote.findMany({
        where,
        include: CREDIT_NOTE_INCLUDE,
        orderBy: [{ date_avoir: "desc" }, { created_at: "desc" }],
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit
      })
    ]);

    return {
      items: rows.map(mapCreditNote),
      total
    };
  }

  async getKpis(tenantId: string, monthStart: Date, monthEnd: Date): Promise<CreditNoteKpisRecord> {
    const [enCoursCount, enValidationCount, fullCount, partialCount, monthValidated] =
      await Promise.all([
        this.db.salesCreditNote.count({
          where: { tenant_id: tenantId, statut: "EN_COURS" }
        }),
        this.db.salesCreditNote.count({
          where: { tenant_id: tenantId, statut: "EN_VALIDATION" }
        }),
        this.db.salesCreditNote.count({
          where: { tenant_id: tenantId, type_avoir: "FULL", statut: { not: "ANNULEE" } }
        }),
        this.db.salesCreditNote.count({
          where: { tenant_id: tenantId, type_avoir: "PARTIAL", statut: { not: "ANNULEE" } }
        }),
        this.db.salesCreditNote.findMany({
          where: {
            tenant_id: tenantId,
            statut: "VALIDEE",
            date_avoir: { gte: monthStart, lte: monthEnd }
          },
          select: { montant_ttc: true }
        })
      ]);

    let monthSum = 0n;
    for (const row of monthValidated) {
      monthSum += tndStringToMillimesBigInt(row.montant_ttc.toFixed(3));
    }

    return {
      en_cours_count: enCoursCount,
      en_validation_count: enValidationCount,
      total_valides_mois_tnd: millimesBigIntToTndString(monthSum),
      full_count: fullCount,
      partial_count: partialCount
    };
  }

  async findById(tenantId: string, id: string): Promise<CreditNoteRecord | null> {
    const row = await this.db.salesCreditNote.findFirst({
      where: { id, tenant_id: tenantId },
      include: CREDIT_NOTE_INCLUDE
    });
    return row ? mapCreditNote(row) : null;
  }

  async findCustomerById(
    tenantId: string,
    customerId: string
  ): Promise<InvoiceCustomerSummaryRecord | null> {
    const row = await this.db.customer.findFirst({
      where: { id: customerId, tenant_id: tenantId }
    });
    if (!row) return null;
    return {
      id: row.id,
      code_client: row.code_client,
      raison_sociale: row.raison_sociale,
      type_client: row.type_client,
      matricule_fiscal: row.matricule_fiscal,
      registre_rne: row.registre_rne,
      adresse: row.adresse,
      email_facturation: row.email_facturation,
      telephone: row.telephone,
      categorie_client_id: row.categorie_client_id,
      secteur_zone_id: row.secteur_zone_id,
      modalite_paiement_id: row.modalite_paiement_id,
      statut: row.statut,
      encours_autorise_tnd: row.encours_autorise_tnd.toFixed(3),
      encours_consomme_tnd: row.encours_consomme_tnd.toFixed(3),
      exonere_tva: row.exonere_tva,
      fodec_exempt: row.fodec_exempt,
      stamp_duty_exempt: row.stamp_duty_exempt,
      vat_suspension_cert_number: row.vat_suspension_cert_number,
      vat_suspension_po_ref: row.vat_suspension_po_ref,
      vat_suspension_valid_from: row.vat_suspension_valid_from,
      vat_suspension_valid_until: row.vat_suspension_valid_until
    };
  }

  async findReasonById(tenantId: string, reasonId: string): Promise<CreditNoteReasonRecord | null> {
    const row = await this.db.reasonAction.findFirst({
      where: { id: reasonId, tenant_id: tenantId }
    });
    if (!row) return null;
    return {
      id: row.id,
      code: row.code,
      categorie_usage: row.categorie_usage,
      libelle_fr: row.libelle_fr,
      libelle_ar: row.libelle_ar,
      statut: row.statut
    };
  }

  async findFiscalParams(tenantId: string): Promise<CreditNoteFiscalParamsRecord> {
    const rows = await this.db.generalParameter.findMany({
      where: {
        tenant_id: tenantId,
        code: {
          in: ["FODEC_RATE_BPS", "STAMP_DUTY_MILLIMES", "CREDIT_NOTE_NUMBER_FORMAT"]
        }
      }
    });
    const byCode = new Map(rows.map((r) => [r.code, r]));
    const fodecParam = byCode.get("FODEC_RATE_BPS");
    const stampParam = byCode.get("STAMP_DUTY_MILLIMES");
    const fmtParam = byCode.get("CREDIT_NOTE_NUMBER_FORMAT");

    return {
      fodecRateBps: fodecParam?.valeur_numerique ? Number(fodecParam.valeur_numerique) : 100,
      stampDutyMillimes: stampParam?.valeur_numerique
        ? Number(stampParam.valeur_numerique)
        : 1000,
      creditNoteNumberFormat: fmtParam?.valeur_string?.trim() || "AVO-{AAAA}-{NNNNN}"
    };
  }

  async findTenantSnapshot(tenantId: string): Promise<InvoiceTenantSnapshot> {
    const rows = await this.db.generalParameter.findMany({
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
    const byCode = new Map(rows.map((r) => [r.code, r.valeur_string ?? null]));
    return {
      company_name: byCode.get("COMPANY_NAME") ?? "Société Émettrice",
      tax_id: byCode.get("COMPANY_TAX_ID") ?? "0000000/A/M/000",
      rne_number: byCode.get("COMPANY_RNE") ?? null,
      bank_rib: byCode.get("COMPANY_RIB") ?? null,
      address: byCode.get("COMPANY_ADDRESS") ?? "Tunis, Tunisie",
      phone: byCode.get("COMPANY_PHONE") ?? null,
      email: byCode.get("COMPANY_EMAIL") ?? null
    };
  }

  async findVatRatesByIds(
    tenantId: string,
    ids: string[]
  ): Promise<Map<string, QuoteVatRateRecord>> {
    const uniqueIds = Array.from(new Set(ids));
    if (uniqueIds.length === 0) return new Map();
    const rows = await this.db.vatRate.findMany({
      where: { tenant_id: tenantId, id: { in: uniqueIds } }
    });
    const map = new Map<string, QuoteVatRateRecord>();
    for (const r of rows) {
      map.set(r.id, {
        id: r.id,
        code: r.code,
        taux: r.taux.toFixed(2)
      });
    }
    return map;
  }

  async findArticlesByIds(
    tenantId: string,
    ids: string[]
  ): Promise<Map<string, CreditNoteArticleRecord>> {
    const uniqueIds = Array.from(new Set(ids));
    if (uniqueIds.length === 0) return new Map();
    const rows = await this.db.articleService.findMany({
      where: { tenant_id: tenantId, id: { in: uniqueIds } },
      include: { unite: { select: { code: true } } }
    });
    const map = new Map<string, CreditNoteArticleRecord>();
    for (const r of rows) {
      map.set(r.id, {
        id: r.id,
        code: r.code,
        designation_fr: r.designation_fr,
        designation_ar: r.designation_ar,
        unite_code: r.unite.code,
        soumis_fodec: r.soumis_fodec
      });
    }
    return map;
  }

  async findInvoicesByIds(
    tenantId: string,
    ids: string[]
  ): Promise<Map<string, InvoiceForCreditNoteRecord>> {
    const uniqueIds = Array.from(new Set(ids));
    if (uniqueIds.length === 0) return new Map();
    const rows = await this.db.salesInvoice.findMany({
      where: { tenant_id: tenantId, id: { in: uniqueIds } },
      include: {
        lignes: { orderBy: { ordre: "asc" } }
      }
    });
    const map = new Map<string, InvoiceForCreditNoteRecord>();
    for (const inv of rows) {
      map.set(inv.id, {
        id: inv.id,
        tenant_id: inv.tenant_id,
        reference_facture: inv.reference_facture,
        client_id: inv.client_id,
        date_facture: inv.date_facture,
        statut_facture: inv.statut_facture,
        statut_reglement: inv.statut_reglement,
        timbre_fiscal_applique: inv.timbre_fiscal_applique,
        timbre_fiscal: inv.timbre_fiscal.toFixed(3),
        montant_ttc: inv.montant_ttc.toFixed(3),
        net_a_payer_ttc: inv.net_a_payer_ttc.toFixed(3),
        montant_avoirs_tnd: inv.montant_avoirs_tnd.toFixed(3),
        montant_regle_tnd: inv.montant_regle_tnd.toFixed(3),
        reliquat_tnd: inv.reliquat_tnd.toFixed(3),
        lignes: inv.lignes.map((l) => ({
          id: l.id,
          facture_id: l.facture_id,
          devis_ligne_id: l.devis_ligne_id,
          bl_ligne_id: l.bl_ligne_id,
          commande_ligne_id: l.commande_ligne_id,
          ordre: l.ordre,
          article_id: l.article_id,
          code_article_snapshot: l.code_article_snapshot,
          designation_snapshot_fr: l.designation_snapshot_fr,
          designation_snapshot_ar: l.designation_snapshot_ar,
          designation_complementaire: l.designation_complementaire,
          unite_code_snapshot: l.unite_code_snapshot,
          quantite: l.quantite.toFixed(3),
          prix_unitaire_ht: l.prix_unitaire_ht.toFixed(3),
          discount_type: l.discount_type,
          taux_remise_pct: l.taux_remise_pct.toFixed(2),
          remise_fixe_tnd: l.remise_fixe_tnd.toFixed(3),
          soumis_fodec: l.soumis_fodec,
          tva_id: l.tva_id,
          tva_code_snapshot: l.tva_code_snapshot,
          taux_tva_theorique: l.taux_tva_theorique.toFixed(2),
          taux_tva_effectif: l.taux_tva_effectif.toFixed(2),
          montant_ttc: l.montant_ttc.toFixed(3)
        }))
      });
    }
    return map;
  }

  async sumAllocatedByInvoiceIds(
    tenantId: string,
    invoiceIds: string[],
    excludeCreditNoteId?: string
  ): Promise<Map<string, { sumMillimes: bigint; count: number }>> {
    const uniqueIds = Array.from(new Set(invoiceIds));
    const map = new Map<string, { sumMillimes: bigint; count: number }>();
    if (uniqueIds.length === 0) return map;

    const links = await this.db.creditNoteInvoiceLink.findMany({
      where: {
        tenant_id: tenantId,
        facture_id: { in: uniqueIds },
        ...(excludeCreditNoteId ? { avoir_id: { not: excludeCreditNoteId } } : {}),
        avoir: {
          statut: { not: "ANNULEE" }
        }
      },
      select: {
        facture_id: true,
        montant_impute_tnd: true
      }
    });

    for (const link of links) {
      const current = map.get(link.facture_id) ?? { sumMillimes: 0n, count: 0 };
      current.sumMillimes += tndStringToMillimesBigInt(link.montant_impute_tnd.toFixed(3));
      current.count += 1;
      map.set(link.facture_id, current);
    }

    return map;
  }

  async create(data: CreateCreditNoteData): Promise<CreditNoteRecord> {
    const created = await this.db.salesCreditNote.create({
      data: {
        tenant_id: data.tenant_id,
        reference_avoir: data.reference_avoir,
        has_legal_number: data.has_legal_number,
        exercice_comptable: data.exercice_comptable,
        client_id: data.client_id,
        type_avoir: data.type_avoir,
        nature_avoir: data.nature_avoir,
        date_avoir: data.date_avoir,
        motif_id: data.motif_id,
        commentaire_motif: data.commentaire_motif,
        rembourser_timbre: data.rembourser_timbre,
        reintegrer_stock: data.reintegrer_stock ?? false,
        depot_id: data.depot_id ?? null,
        reouvrir_source_pour_refacturation: data.reouvrir_source_pour_refacturation,
        accounting_sign: data.accounting_sign,
        montant_brut_ht: data.montant_brut_ht,
        total_remise: data.total_remise,
        montant_ht: data.montant_ht,
        montant_fodec: data.montant_fodec,
        total_base_tva: data.total_base_tva,
        montant_tva: data.montant_tva,
        total_tva_suspendue: data.total_tva_suspendue,
        timbre_fiscal: data.timbre_fiscal,
        montant_ttc: data.montant_ttc,
        vat_suspension_applied: data.vat_suspension_applied,
        vat_suspension_cert_snapshot: data.vat_suspension_cert_snapshot,
        vat_suspension_po_snapshot: data.vat_suspension_po_snapshot,
        montant_lettres_fr: data.montant_lettres_fr,
        montant_lettres_ar: data.montant_lettres_ar,
        ventilation_tva_json: data.ventilation_tva_json as Prisma.InputJsonValue,
        client_snapshot_json: data.client_snapshot_json as Prisma.InputJsonValue,
        ...(data.tenant_snapshot_json !== null && data.tenant_snapshot_json !== undefined
          ? { tenant_snapshot_json: data.tenant_snapshot_json as Prisma.InputJsonValue }
          : {}),
        notes: data.notes,
        statut: "EN_COURS",
        created_by: data.created_by,
        updated_by: data.created_by,
        lignes: {
          create: data.lignes.map((l) => ({
            tenant_id: data.tenant_id,
            ordre: l.ordre,
            facture_id: l.facture_id,
            facture_ligne_id: l.facture_ligne_id,
            article_id: l.article_id,
            code_article_snapshot: l.code_article_snapshot,
            designation_snapshot_fr: l.designation_snapshot_fr,
            designation_snapshot_ar: l.designation_snapshot_ar,
            designation_complementaire: l.designation_complementaire,
            unite_code_snapshot: l.unite_code_snapshot,
            quantite: l.quantite,
            prix_unitaire_ht: l.prix_unitaire_ht,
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
            montant_ttc: l.montant_ttc
          }))
        },
        factures: {
          create: data.allocations.map((a) => ({
            tenant_id: data.tenant_id,
            facture_id: a.facture_id,
            montant_impute_tnd: a.montant_impute_tnd
          }))
        }
      },
      include: CREDIT_NOTE_INCLUDE
    });

    return mapCreditNote(created);
  }

  async update(data: UpdateCreditNoteData): Promise<CreditNoteRecord | "CONFLICT" | null> {
    return this.db.$transaction(async (tx) => {
      const existing = await tx.salesCreditNote.findFirst({
        where: { id: data.id, tenant_id: data.tenantId }
      });
      if (!existing) return null;
      if (
        data.expectedVersionLock !== undefined &&
        existing.version_lock !== data.expectedVersionLock
      ) {
        return "CONFLICT";
      }

      await tx.salesCreditNoteLine.deleteMany({
        where: { avoir_id: existing.id, tenant_id: data.tenantId }
      });
      await tx.creditNoteInvoiceLink.deleteMany({
        where: { avoir_id: existing.id, tenant_id: data.tenantId }
      });

      const updated = await tx.salesCreditNote.update({
        where: { id: existing.id },
        data: {
          exercice_comptable: data.exercice_comptable,
          type_avoir: data.type_avoir,
          nature_avoir: data.nature_avoir,
          date_avoir: data.date_avoir,
          motif_id: data.motif_id,
          commentaire_motif: data.commentaire_motif,
          rembourser_timbre: data.rembourser_timbre,
          ...(data.reintegrer_stock !== undefined
            ? { reintegrer_stock: data.reintegrer_stock }
            : {}),
          ...(data.depot_id !== undefined ? { depot_id: data.depot_id } : {}),
          reouvrir_source_pour_refacturation: data.reouvrir_source_pour_refacturation,
          montant_brut_ht: data.montant_brut_ht,
          total_remise: data.total_remise,
          montant_ht: data.montant_ht,
          montant_fodec: data.montant_fodec,
          total_base_tva: data.total_base_tva,
          montant_tva: data.montant_tva,
          total_tva_suspendue: data.total_tva_suspendue,
          timbre_fiscal: data.timbre_fiscal,
          montant_ttc: data.montant_ttc,
          vat_suspension_applied: data.vat_suspension_applied,
          vat_suspension_cert_snapshot: data.vat_suspension_cert_snapshot,
          vat_suspension_po_snapshot: data.vat_suspension_po_snapshot,
          montant_lettres_fr: data.montant_lettres_fr,
          montant_lettres_ar: data.montant_lettres_ar,
          ventilation_tva_json: data.ventilation_tva_json as Prisma.InputJsonValue,
          client_snapshot_json: data.client_snapshot_json as Prisma.InputJsonValue,
          notes: data.notes,
          updated_by: data.updated_by,
          version_lock: { increment: 1 },
          lignes: {
            create: data.lignes.map((l) => ({
              tenant_id: data.tenantId,
              ordre: l.ordre,
              facture_id: l.facture_id,
              facture_ligne_id: l.facture_ligne_id,
              article_id: l.article_id,
              code_article_snapshot: l.code_article_snapshot,
              designation_snapshot_fr: l.designation_snapshot_fr,
              designation_snapshot_ar: l.designation_snapshot_ar,
              designation_complementaire: l.designation_complementaire,
              unite_code_snapshot: l.unite_code_snapshot,
              quantite: l.quantite,
              prix_unitaire_ht: l.prix_unitaire_ht,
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
              montant_ttc: l.montant_ttc
            }))
          },
          factures: {
            create: data.allocations.map((a) => ({
              tenant_id: data.tenantId,
              facture_id: a.facture_id,
              montant_impute_tnd: a.montant_impute_tnd
            }))
          }
        },
        include: CREDIT_NOTE_INCLUDE
      });

      return mapCreditNote(updated);
    });
  }

  async submit(tenantId: string, id: string, userId: string): Promise<CreditNoteRecord> {
    const existing = await this.db.salesCreditNote.findFirstOrThrow({
      where: { id, tenant_id: tenantId }
    });
    const updated = await this.db.salesCreditNote.update({
      where: { id: existing.id },
      data: {
        statut: "EN_VALIDATION",
        updated_by: userId,
        version_lock: { increment: 1 }
      },
      include: CREDIT_NOTE_INCLUDE
    });
    return mapCreditNote(updated);
  }

  async validateAtomic(
    params: ValidateCreditNoteAtomicParams
  ): Promise<ValidateCreditNoteAtomicResult> {
    return this.db.$transaction(async (tx) => {
      const existing = await tx.salesCreditNote.findFirstOrThrow({
        where: { id: params.creditNoteId, tenant_id: params.tenantId },
        include: { factures: true }
      });

      // 1. Lock all linked invoices in deterministic order (prevent deadlocks)
      const sortedLinks = [...existing.factures].sort((a, b) =>
        a.facture_id.localeCompare(b.facture_id)
      );

      for (const link of sortedLinks) {
        const lockedInvoices = await tx.$queryRaw<
          Array<{
            id: string;
            statut_facture: InvoiceStatus;
            net_a_payer_ttc: Prisma.Decimal;
            montant_avoirs_tnd: Prisma.Decimal;
            montant_regle_tnd: Prisma.Decimal;
            reliquat_tnd: Prisma.Decimal;
          }>
        >`
          SELECT "id", "statut_facture", "net_a_payer_ttc", "montant_avoirs_tnd", "montant_regle_tnd", "reliquat_tnd"
          FROM "com_facture"
          WHERE "id" = ${link.facture_id}::uuid AND "tenant_id" = ${params.tenantId}::uuid
          FOR UPDATE
        `;
        const inv = lockedInvoices[0];
        if (!inv || inv.statut_facture !== "VALIDEE") {
          throw new AppError(
            400,
            "ERR-AVO-INVOICE-NOT-VALIDATED",
            "Toutes les factures imputées doivent être au statut VALIDEE"
          );
        }

        const otherLinks = await tx.creditNoteInvoiceLink.findMany({
          where: {
            tenant_id: params.tenantId,
            facture_id: link.facture_id,
            avoir_id: { not: existing.id },
            avoir: { statut: { not: "ANNULEE" } }
          },
          select: { montant_impute_tnd: true }
        });

        let alreadyAllocated = 0n;
        for (const ol of otherLinks) {
          alreadyAllocated += tndStringToMillimesBigInt(ol.montant_impute_tnd.toFixed(3));
        }

        const currentImpute = tndStringToMillimesBigInt(link.montant_impute_tnd.toFixed(3));
        const invoiceNetTtc = tndStringToMillimesBigInt(inv.net_a_payer_ttc.toFixed(3));
        const invoiceAvoirs = tndStringToMillimesBigInt(inv.montant_avoirs_tnd.toFixed(3));
        const invoiceRegle = tndStringToMillimesBigInt(inv.montant_regle_tnd.toFixed(3));
        const invoiceReliquat = tndStringToMillimesBigInt(inv.reliquat_tnd.toFixed(3));

        if (alreadyAllocated + currentImpute > invoiceNetTtc || currentImpute > invoiceReliquat) {
          throw new AppError(
            400,
            "ERR-AVO-EXCEEDS-INVOICE",
            "Le montant imputé dépasse le plafond ou le reliquat de la facture d'origine"
          );
        }

        const nextState = params.computeNextInvoiceState({
          netAPayerTtcMillimes: invoiceNetTtc,
          currentMontantAvoirsMillimes: invoiceAvoirs,
          currentMontantRegleMillimes: invoiceRegle,
          montantImputeMillimes: currentImpute
        });

        await tx.salesInvoice.update({
          where: { id: link.facture_id },
          data: {
            montant_avoirs_tnd: millimesBigIntToTndString(nextState.montantAvoirsMillimes),
            reliquat_tnd: millimesBigIntToTndString(nextState.reliquatMillimes),
            statut_facture: nextState.statutFacture,
            statut_reglement: nextState.statutReglement,
            updated_by: params.userId,
            version_lock: { increment: 1 }
          }
        });

        // Strict separation: a credit note NEVER increments paymentSchedule.montant_regle_tnd.
        // Only cancel unpaid schedule tranches when the invoice is fully cancelled by credit note(s).
        if (nextState.cancelUnpaidSchedules) {
          await tx.paymentSchedule.updateMany({
            where: {
              tenant_id: params.tenantId,
              facture_id: link.facture_id,
              statut: { not: "REGLEE" }
            },
            data: {
              statut: "ANNULEE"
            }
          });
        }
      }

      // 2. Lock and increment annual legal sequence (AVO-AAAA-NNNNN)
      let finalReference = existing.reference_avoir;
      if (!existing.has_legal_number) {
        const seqRows = await tx.$queryRaw<Array<{ dernier_numero: number }>>`
          INSERT INTO "com_sequence_document" ("id", "tenant_id", "document_type", "exercice", "dernier_numero", "updated_at")
          VALUES (${crypto.randomUUID()}::uuid, ${params.tenantId}::uuid, 'CREDIT_NOTE'::"SalesDocumentType", ${params.exerciceComptable}, 1, NOW())
          ON CONFLICT ("tenant_id", "document_type", "exercice")
          DO UPDATE SET
            "dernier_numero" = "com_sequence_document"."dernier_numero" + 1,
            "updated_at" = NOW()
          RETURNING "dernier_numero"
        `;
        const nextSeq = seqRows[0]?.dernier_numero ?? 1;
        finalReference = formatCreditNoteNumber(
          params.numberFormat,
          params.exerciceComptable,
          nextSeq
        );
      }

      // 3. Reopen upstream sources (BL / Order / Quote) atomically if reouvrir_source_pour_refacturation === true
      let reopenResult: ReopenCreditNoteSourcesResult = {
        reopenedDeliveryNoteIds: [],
        reopenedOrderIds: [],
        reopenedQuoteIds: []
      };
      let sourcesReouvertes = existing.sources_reouvertes;
      let sourcesReouvertesAt = existing.sources_reouvertes_at;
      let sourcesReouvertesPar = existing.sources_reouvertes_par;

      if (existing.reouvrir_source_pour_refacturation) {
        reopenResult = await this.reopenCreditNoteSources(tx, {
          tenantId: params.tenantId,
          creditNoteId: existing.id,
          userId: params.userId,
          typeAvoir: existing.type_avoir,
          natureAvoir: existing.nature_avoir,
          invoiceIds: sortedLinks.map((l) => l.facture_id),
          creditNoteLines: params.lignes.map((l) => ({
            facture_ligne_id: l.facture_ligne_id,
            quantite: l.quantite
          })),
          motif: null,
          updateCreditNoteHeader: false
        });
        sourcesReouvertes = true;
        sourcesReouvertesAt = new Date();
        sourcesReouvertesPar = params.userId;
      }

      // 4. Recompute customer encours_consomme_tnd under FOR UPDATE lock (zero double counting)
      await this.recomputeCustomerEncours(tx, params.tenantId, existing.client_id, params.userId);

      // 4b. Execute transactional stock return hook (RETOUR_CLIENT) if reintegrer_stock === true
      let stockMouvementGenere = existing.stock_mouvement_genere;
      if (params.onInTx) {
        const refInvLineIds = Array.from(
          new Set(
            params.lignes
              .map((l) => l.facture_ligne_id)
              .filter((id): id is string => typeof id === "string" && id.length > 0)
          )
        );
        const invoiceLineSourceMap = new Map<
          string,
          { facture_id: string; bl_id: string | null }
        >();
        if (refInvLineIds.length > 0) {
          const invLines = await tx.salesInvoiceLine.findMany({
            where: { tenant_id: params.tenantId, id: { in: refInvLineIds } },
            select: {
              id: true,
              facture_id: true,
              bl_ligne: { select: { bon_livraison_id: true } }
            }
          });
          for (const il of invLines) {
            invoiceLineSourceMap.set(il.id, {
              facture_id: il.facture_id,
              bl_id: il.bl_ligne?.bon_livraison_id ?? null
            });
          }
        }

        const stockHookRes = await params.onInTx(tx, {
          finalReference,
          reintegrerStock: existing.reintegrer_stock,
          depotId: existing.depot_id ?? null,
          stockMouvementGenereBefore: existing.stock_mouvement_genere,
          invoiceLineSourceMap,
          fallbackInvoiceId: sortedLinks[0]?.facture_id ?? null
        });
        if (stockHookRes.stockMouvementGenere) {
          stockMouvementGenere = true;
        }
      }

      // 5. Freeze lines & credit note header as VALIDEE
      await tx.salesCreditNoteLine.deleteMany({
        where: { avoir_id: existing.id, tenant_id: params.tenantId }
      });

      const updated = await tx.salesCreditNote.update({
        where: { id: existing.id },
        data: {
          reference_avoir: finalReference,
          has_legal_number: true,
          statut: "VALIDEE",
          stock_mouvement_genere: stockMouvementGenere,
          validated_by: params.userId,
          validated_at: new Date(),
          sources_reouvertes: sourcesReouvertes,
          sources_reouvertes_at: sourcesReouvertesAt,
          sources_reouvertes_par: sourcesReouvertesPar,
          montant_brut_ht: params.montant_brut_ht,
          total_remise: params.total_remise,
          montant_ht: params.montant_ht,
          montant_fodec: params.montant_fodec,
          total_base_tva: params.total_base_tva,
          montant_tva: params.montant_tva,
          total_tva_suspendue: params.total_tva_suspendue,
          timbre_fiscal: params.timbre_fiscal,
          montant_ttc: params.montant_ttc,
          vat_suspension_applied: params.vat_suspension_applied,
          vat_suspension_cert_snapshot: params.vat_suspension_cert_snapshot,
          vat_suspension_po_snapshot: params.vat_suspension_po_snapshot,
          montant_lettres_fr: params.montant_lettres_fr,
          montant_lettres_ar: params.montant_lettres_ar,
          ventilation_tva_json: params.ventilation_tva_json as Prisma.InputJsonValue,
          client_snapshot_json: params.client_snapshot_json as Prisma.InputJsonValue,
          tenant_snapshot_json: params.tenant_snapshot_json as Prisma.InputJsonValue,
          updated_by: params.userId,
          version_lock: { increment: 1 },
          lignes: {
            create: params.lignes.map((l) => ({
              tenant_id: params.tenantId,
              ordre: l.ordre,
              facture_id: l.facture_id,
              facture_ligne_id: l.facture_ligne_id,
              article_id: l.article_id,
              code_article_snapshot: l.code_article_snapshot,
              designation_snapshot_fr: l.designation_snapshot_fr,
              designation_snapshot_ar: l.designation_snapshot_ar,
              designation_complementaire: l.designation_complementaire,
              unite_code_snapshot: l.unite_code_snapshot,
              quantite: l.quantite,
              prix_unitaire_ht: l.prix_unitaire_ht,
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
              montant_ttc: l.montant_ttc
            }))
          }
        },
        include: CREDIT_NOTE_INCLUDE
      });

      return {
        creditNote: mapCreditNote(updated),
        sourcesReouvertes,
        reopenedDeliveryNoteIds: reopenResult.reopenedDeliveryNoteIds,
        reopenedOrderIds: reopenResult.reopenedOrderIds,
        reopenedQuoteIds: reopenResult.reopenedQuoteIds
      };
    });
  }

  async reopenSourcesAtomic(
    params: ReopenSourcesAtomicParams
  ): Promise<ReopenSourcesAtomicResult> {
    return this.db.$transaction(async (tx) => {
      const existing = await tx.salesCreditNote.findFirst({
        where: { id: params.creditNoteId, tenant_id: params.tenantId },
        include: {
          factures: true,
          lignes: true
        }
      });

      if (!existing) {
        throw new AppError(404, "NOT_FOUND", "Avoir client introuvable");
      }
      if (existing.statut !== "VALIDEE") {
        throw new AppError(
          409,
          "ERR-SALES-INVALID-TRANSITION",
          "La réouverture a posteriori des sources n'est autorisée que sur un avoir déjà validé"
        );
      }

      const reopenResult = await this.reopenCreditNoteSources(tx, {
        tenantId: params.tenantId,
        creditNoteId: existing.id,
        userId: params.userId,
        typeAvoir: existing.type_avoir,
        natureAvoir: existing.nature_avoir,
        invoiceIds: existing.factures.map((f) => f.facture_id),
        creditNoteLines: existing.lignes.map((l) => ({
          facture_ligne_id: l.facture_ligne_id,
          quantite: l.quantite.toFixed(3)
        })),
        motif: params.motif,
        updateCreditNoteHeader: true
      });

      await this.recomputeCustomerEncours(tx, params.tenantId, existing.client_id, params.userId);

      const updated = await tx.salesCreditNote.findFirstOrThrow({
        where: { id: existing.id, tenant_id: params.tenantId },
        include: CREDIT_NOTE_INCLUDE
      });

      return {
        creditNote: mapCreditNote(updated),
        reopenedDeliveryNoteIds: reopenResult.reopenedDeliveryNoteIds,
        reopenedOrderIds: reopenResult.reopenedOrderIds,
        reopenedQuoteIds: reopenResult.reopenedQuoteIds
      };
    });
  }

  /**
   * Shared transactional helper used by both `validateAtomic` (when reouvrir_source_pour_refacturation = true)
   * and `reopenSourcesAtomic` (retroactive catch-up).
   */
  private async reopenCreditNoteSources(
    tx: Prisma.TransactionClient,
    params: {
      tenantId: string;
      creditNoteId: string;
      userId: string;
      typeAvoir: CreditNoteType;
      natureAvoir: CreditNoteNature;
      invoiceIds: string[];
      creditNoteLines: Array<{ facture_ligne_id: string | null; quantite: string }>;
      motif: string | null;
      updateCreditNoteHeader: boolean;
    }
  ): Promise<ReopenCreditNoteSourcesResult> {
    // 1. Lock credit note row and enforce strict anti-double-execution lock
    const lockedCreditNotes = await tx.$queryRaw<Array<{ id: string; sources_reouvertes: boolean }>>`
      SELECT "id", "sources_reouvertes"
      FROM "com_avoir"
      WHERE "id" = ${params.creditNoteId}::uuid AND "tenant_id" = ${params.tenantId}::uuid
      FOR UPDATE
    `;
    const lockedAvoir = lockedCreditNotes[0];
    if (!lockedAvoir) {
      throw new AppError(404, "NOT_FOUND", "Avoir client introuvable");
    }
    if (lockedAvoir.sources_reouvertes) {
      throw new AppError(
        409,
        "ERR-AVO-SOURCES-ALREADY-REOPENED",
        "Les documents sources de cet avoir ont déjà été réouverts"
      );
    }

    if (params.typeAvoir === "PARTIAL" && params.natureAvoir === "FINANCIER") {
      throw new AppError(
        400,
        "ERR-AVO-REOPEN-NO-SOURCE",
        "La réouverture des sources n'est pas autorisée pour un avoir financier pur sans lien quantité"
      );
    }

    const blLineDecrements = new Map<string, bigint>();
    const orderLineDecrements = new Map<string, bigint>();
    const quoteLineDecrements = new Map<string, bigint>();

    if (params.typeAvoir === "FULL") {
      const invoiceLines = await tx.salesInvoiceLine.findMany({
        where: {
          tenant_id: params.tenantId,
          facture_id: { in: params.invoiceIds }
        },
        select: {
          bl_ligne_id: true,
          commande_ligne_id: true,
          devis_ligne_id: true,
          quantite: true
        }
      });

      for (const fl of invoiceLines) {
        const qtyMilli = tndStringToMillimesBigInt(fl.quantite.toFixed(3));
        if (qtyMilli <= 0n) continue;
        if (fl.bl_ligne_id) {
          blLineDecrements.set(
            fl.bl_ligne_id,
            (blLineDecrements.get(fl.bl_ligne_id) ?? 0n) + qtyMilli
          );
        }
        if (fl.commande_ligne_id) {
          orderLineDecrements.set(
            fl.commande_ligne_id,
            (orderLineDecrements.get(fl.commande_ligne_id) ?? 0n) + qtyMilli
          );
        }
        if (fl.devis_ligne_id && fl.commande_ligne_id === null) {
          quoteLineDecrements.set(
            fl.devis_ligne_id,
            (quoteLineDecrements.get(fl.devis_ligne_id) ?? 0n) + qtyMilli
          );
        }
      }
    } else {
      const referencedInvoiceLineIds = Array.from(
        new Set(
          params.creditNoteLines
            .map((l) => l.facture_ligne_id)
            .filter((id): id is string => typeof id === "string" && id.length > 0)
        )
      );

      if (referencedInvoiceLineIds.length > 0) {
        const invoiceLines = await tx.salesInvoiceLine.findMany({
          where: {
            tenant_id: params.tenantId,
            id: { in: referencedInvoiceLineIds }
          },
          select: {
            id: true,
            bl_ligne_id: true,
            commande_ligne_id: true,
            devis_ligne_id: true
          }
        });
        const invLineById = new Map(invoiceLines.map((fl) => [fl.id, fl]));

        for (const al of params.creditNoteLines) {
          if (!al.facture_ligne_id) continue;
          const fl = invLineById.get(al.facture_ligne_id);
          if (!fl) continue;
          const qtyMilli = tndStringToMillimesBigInt(al.quantite);
          if (qtyMilli <= 0n) continue;
          if (fl.bl_ligne_id) {
            blLineDecrements.set(
              fl.bl_ligne_id,
              (blLineDecrements.get(fl.bl_ligne_id) ?? 0n) + qtyMilli
            );
          }
          if (fl.commande_ligne_id) {
            orderLineDecrements.set(
              fl.commande_ligne_id,
              (orderLineDecrements.get(fl.commande_ligne_id) ?? 0n) + qtyMilli
            );
          }
          if (fl.devis_ligne_id && fl.commande_ligne_id === null) {
            quoteLineDecrements.set(
              fl.devis_ligne_id,
              (quoteLineDecrements.get(fl.devis_ligne_id) ?? 0n) + qtyMilli
            );
          }
        }
      }
    }

    if (
      blLineDecrements.size === 0 &&
      orderLineDecrements.size === 0 &&
      quoteLineDecrements.size === 0
    ) {
      throw new AppError(
        400,
        "ERR-AVO-REOPEN-NO-SOURCE",
        "Aucune ligne de facture créditée n'est rattachée à un Devis, une Commande ou un Bon de Livraison"
      );
    }

    // Lock & decrement delivery note lines in deterministic order
    const affectedBlIds = new Set<string>();
    const sortedBlLineIds = Array.from(blLineDecrements.keys()).sort();
    for (const blLineId of sortedBlLineIds) {
      const decMilli = blLineDecrements.get(blLineId) ?? 0n;
      if (decMilli <= 0n) continue;
      const lockedBlLines = await tx.$queryRaw<
        Array<{ id: string; bon_livraison_id: string; qte_facturee: Prisma.Decimal }>
      >`
        SELECT "id", "bon_livraison_id", "qte_facturee"
        FROM "com_bon_livraison_ligne"
        WHERE "id" = ${blLineId}::uuid AND "tenant_id" = ${params.tenantId}::uuid
        FOR UPDATE
      `;
      const blLine = lockedBlLines[0];
      if (!blLine) continue;
      const currentFac = tndStringToMillimesBigInt(blLine.qte_facturee.toFixed(3));
      const nextFac = currentFac > decMilli ? currentFac - decMilli : 0n;
      await tx.deliveryNoteLine.update({
        where: { id: blLine.id },
        data: { qte_facturee: millimesBigIntToTndString(nextFac) }
      });
      affectedBlIds.add(blLine.bon_livraison_id);
    }

    // Lock & decrement order lines in deterministic order (never touches com_devis_ligne.qte_commandee)
    const affectedOrderIds = new Set<string>();
    const sortedOrderLineIds = Array.from(orderLineDecrements.keys()).sort();
    for (const orderLineId of sortedOrderLineIds) {
      const decMilli = orderLineDecrements.get(orderLineId) ?? 0n;
      if (decMilli <= 0n) continue;
      const lockedOrderLines = await tx.$queryRaw<
        Array<{ id: string; commande_id: string; qte_facturee: Prisma.Decimal }>
      >`
        SELECT "id", "commande_id", "qte_facturee"
        FROM "com_commande_ligne"
        WHERE "id" = ${orderLineId}::uuid AND "tenant_id" = ${params.tenantId}::uuid
        FOR UPDATE
      `;
      const orderLine = lockedOrderLines[0];
      if (!orderLine) continue;
      const currentFac = tndStringToMillimesBigInt(orderLine.qte_facturee.toFixed(3));
      const nextFac = currentFac > decMilli ? currentFac - decMilli : 0n;
      await tx.salesOrderLine.update({
        where: { id: orderLine.id },
        data: { qte_facturee: millimesBigIntToTndString(nextFac) }
      });
      affectedOrderIds.add(orderLine.commande_id);
    }

    // Lock & decrement direct-invoiced quote lines in deterministic order
    const affectedQuoteIds = new Set<string>();
    const sortedQuoteLineIds = Array.from(quoteLineDecrements.keys()).sort();
    for (const quoteLineId of sortedQuoteLineIds) {
      const decMilli = quoteLineDecrements.get(quoteLineId) ?? 0n;
      if (decMilli <= 0n) continue;
      const lockedQuoteLines = await tx.$queryRaw<
        Array<{ id: string; devis_id: string; qte_facturee_directe: Prisma.Decimal }>
      >`
        SELECT "id", "devis_id", "qte_facturee_directe"
        FROM "com_devis_ligne"
        WHERE "id" = ${quoteLineId}::uuid AND "tenant_id" = ${params.tenantId}::uuid
        FOR UPDATE
      `;
      const quoteLine = lockedQuoteLines[0];
      if (!quoteLine) continue;
      const currentFacDir = tndStringToMillimesBigInt(quoteLine.qte_facturee_directe.toFixed(3));
      const nextFacDir = currentFacDir > decMilli ? currentFacDir - decMilli : 0n;
      await tx.salesQuoteLine.update({
        where: { id: quoteLine.id },
        data: { qte_facturee_directe: millimesBigIntToTndString(nextFacDir) }
      });
      affectedQuoteIds.add(quoteLine.devis_id);
    }

    // Recalculate status for each affected delivery note
    const reopenedDeliveryNoteIds: string[] = [];
    const sortedBlIds = Array.from(affectedBlIds).sort();
    for (const blId of sortedBlIds) {
      await tx.$queryRaw`
        SELECT "id"
        FROM "com_bon_livraison"
        WHERE "id" = ${blId}::uuid AND "tenant_id" = ${params.tenantId}::uuid
        FOR UPDATE
      `;
      const blLines = await tx.deliveryNoteLine.findMany({
        where: { tenant_id: params.tenantId, bon_livraison_id: blId },
        select: { qte_livree: true, qte_facturee: true }
      });
      const allZero = blLines.every(
        (l) => tndStringToMillimesBigInt(l.qte_facturee.toFixed(3)) === 0n
      );
      const allInvoiced =
        blLines.length > 0 &&
        blLines.every(
          (l) =>
            tndStringToMillimesBigInt(l.qte_facturee.toFixed(3)) >=
            tndStringToMillimesBigInt(l.qte_livree.toFixed(3))
        );
      const nextBlStatus: DeliveryNoteStatus = allZero
        ? "VALIDE"
        : allInvoiced
          ? "FACTURE"
          : "FACTURE_PARTIELLEMENT";

      await tx.deliveryNote.update({
        where: { id: blId },
        data: {
          statut: nextBlStatus,
          updated_by: params.userId,
          version_lock: { increment: 1 }
        }
      });
      reopenedDeliveryNoteIds.push(blId);
    }

    // Recalculate status for each affected quote
    const reopenedQuoteIds: string[] = [];
    const sortedQuoteIds = Array.from(affectedQuoteIds).sort();
    for (const quoteId of sortedQuoteIds) {
      await tx.$queryRaw`
        SELECT "id"
        FROM "com_devis"
        WHERE "id" = ${quoteId}::uuid AND "tenant_id" = ${params.tenantId}::uuid
        FOR UPDATE
      `;
      const quoteLines = await tx.salesQuoteLine.findMany({
        where: { tenant_id: params.tenantId, devis_id: quoteId },
        select: { quantite: true, qte_commandee: true, qte_facturee_directe: true }
      });
      const allZero = quoteLines.every(
        (l) =>
          tndStringToMillimesBigInt(l.qte_commandee.toFixed(3)) === 0n &&
          tndStringToMillimesBigInt(l.qte_facturee_directe.toFixed(3)) === 0n
      );
      const hasRemaining = quoteLines.some((l) => {
        const qte = tndStringToMillimesBigInt(l.quantite.toFixed(3));
        const cmd = tndStringToMillimesBigInt(l.qte_commandee.toFixed(3));
        const facDir = tndStringToMillimesBigInt(l.qte_facturee_directe.toFixed(3));
        return qte - cmd - facDir > 0n;
      });
      const nextQuoteStatus: QuoteStatus = allZero
        ? "VALIDE"
        : hasRemaining
          ? "CONVERTI_PARTIELLEMENT"
          : "CONVERTI";

      await tx.salesQuote.update({
        where: { id: quoteId },
        data: {
          statut: nextQuoteStatus,
          updated_by: params.userId,
          version_lock: { increment: 1 }
        }
      });
      reopenedQuoteIds.push(quoteId);
    }

    if (params.updateCreditNoteHeader) {
      await tx.salesCreditNote.update({
        where: { id: params.creditNoteId },
        data: {
          sources_reouvertes: true,
          sources_reouvertes_at: new Date(),
          sources_reouvertes_par: params.userId,
          motif_reouverture_sources: params.motif,
          updated_by: params.userId,
          version_lock: { increment: 1 }
        }
      });
    }

    return {
      reopenedDeliveryNoteIds,
      reopenedOrderIds: Array.from(affectedOrderIds).sort(),
      reopenedQuoteIds
    };
  }

  private async recomputeCustomerEncours(
    tx: Prisma.TransactionClient,
    tenantId: string,
    clientId: string,
    userId: string
  ): Promise<void> {
    await tx.$queryRaw`
      SELECT "id"
      FROM "ref_client"
      WHERE "id" = ${clientId}::uuid AND "tenant_id" = ${tenantId}::uuid
      FOR UPDATE
    `;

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
        const cmdMilli = tndStringToMillimesBigInt(line.qte_commandee.toFixed(3));
        const facMilli = tndStringToMillimesBigInt(line.qte_facturee.toFixed(3));
        const solMilli = tndStringToMillimesBigInt(line.qte_soldee.toFixed(3));
        const remainingQty = cmdMilli - facMilli - solMilli;
        if (remainingQty > 0n && cmdMilli > 0n) {
          const lineTtc = tndStringToMillimesBigInt(line.montant_ttc.toFixed(3));
          ordersMillimes += (lineTtc * remainingQty * 2n + cmdMilli) / (2n * cmdMilli);
        }
      }
    }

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
      const livMilli = tndStringToMillimesBigInt(line.qte_livree.toFixed(3));
      const facMilli = tndStringToMillimesBigInt(line.qte_facturee.toFixed(3));
      const remainingQty = livMilli - facMilli;
      if (remainingQty > 0n && livMilli > 0n) {
        const lineTtc = tndStringToMillimesBigInt(line.montant_ttc.toFixed(3));
        directBlMillimes += (lineTtc * remainingQty * 2n + livMilli) / (2n * livMilli);
      }
    }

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
      invoicesMillimes += tndStringToMillimesBigInt(inv.reliquat_tnd.toFixed(3));
    }

    const nextEncours = ordersMillimes + directBlMillimes + invoicesMillimes;

    await tx.customer.update({
      where: { id: clientId },
      data: {
        encours_consomme_tnd: millimesBigIntToTndString(nextEncours),
        updated_by: userId
      }
    });
  }
}
