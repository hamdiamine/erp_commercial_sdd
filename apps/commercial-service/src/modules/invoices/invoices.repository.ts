import crypto from "node:crypto";
import type {
  CreditNoteStatus,
  CreditNoteType,
  DeliveryNoteStatus,
  DeliveryNoteType,
  InvoiceStatus,
  LineDiscountType,
  OrderStatus,
  PaymentScheduleStatus,
  PaymentSettlementStatus,
  Prisma,
  PrismaClient,
  QuoteStatus,
  TariffSource
} from "../../generated/prisma/index.js";
import {
  createEmptyLinkedDocuments,
  deduplicateDocumentLinks,
  formatIsoDateOnly,
  type InvoiceLinkedPaymentItem,
  type LinkedDocumentsGroup
} from "../../lib/document-links.js";
import { AppError } from "../../lib/errors.js";
import type { PaymentTranche } from "../payment-terms/payment-terms.schema.js";
import type { QuoteVatRateRecord } from "../quotes/quotes.repository.js";

export interface InvoiceCustomerSummaryRecord {
  id: string;
  code_client: string;
  raison_sociale: string;
  type_client: string;
  matricule_fiscal: string;
  registre_rne: string | null;
  adresse: string;
  email_facturation: string;
  telephone: string;
  categorie_client_id: string;
  secteur_zone_id: string;
  modalite_paiement_id: string | null;
  statut: string;
  encours_autorise_tnd: string;
  encours_consomme_tnd: string;
  exonere_tva: boolean;
  fodec_exempt: boolean;
  stamp_duty_exempt: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_po_ref: string | null;
  vat_suspension_valid_from: Date | null;
  vat_suspension_valid_until: Date | null;
}

export interface InvoiceFiscalParamsRecord {
  fodecRateBps: number;
  stampDutyMillimes: number;
  invoiceNumberFormat: string;
}

export interface InvoicePaymentTermRecord {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  nb_jours: number;
  fin_de_mois: boolean;
  nb_echeances: number;
  tranches_json: PaymentTranche[];
}

export interface InvoicePenaltyFormulaRecord {
  id: string;
  code: string;
  intitule: string;
  expression: string;
  taux_fixe_pct: string;
  plafond_pct: string;
  jours_franchise: number;
  modifiable_facture: boolean;
}

export interface InvoiceTenantSnapshot {
  company_name: string;
  tax_id: string;
  rne_number: string | null;
  bank_rib: string | null;
  address: string;
  phone: string | null;
  email: string | null;
}

export interface InvoiceLineRecord {
  id: string;
  tenant_id: string;
  facture_id: string;
  devis_ligne_id?: string | null;
  commande_ligne_id: string | null;
  bl_ligne_id?: string | null;
  ordre: number;
  article_id: string;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  designation_complementaire: string | null;
  unite_code_snapshot: string;
  quantite: string;
  prix_unitaire_ht: string;
  prix_verrouille: boolean;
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

export interface PaymentScheduleRecord {
  id: string;
  tenant_id: string;
  facture_id: string;
  numero_tranche: number;
  pourcentage: string;
  date_echeance: Date;
  montant_tnd: string;
  montant_regle_tnd: string;
  statut: PaymentScheduleStatus;
}

export interface InvoiceCreditNoteLinkRecord {
  id: string;
  avoir_id: string;
  reference_avoir: string;
  date_avoir: Date;
  type_avoir: CreditNoteType;
  statut: CreditNoteStatus;
  montant_impute_tnd: string;
}

export interface InvoiceDeliveryNoteLinkRecord {
  bon_livraison_id: string;
  numero_bl: string;
  type_document: DeliveryNoteType;
  date_livraison: Date;
  commande_id: string | null;
}

export interface DeliveryNoteForInvoicingLine {
  id: string;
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
  montant_ttc: string;
}

export interface DeliveryNoteForInvoicingRecord {
  id: string;
  tenant_id: string;
  numero_bl: string;
  type_document: DeliveryNoteType;
  commande_id: string | null;
  client_id: string;
  secteur_zone_id: string;
  date_livraison: Date;
  statut: DeliveryNoteStatus;
  lignes: DeliveryNoteForInvoicingLine[];
}

export interface UninvoicedDeliveryNoteLineForOrderRecord extends DeliveryNoteForInvoicingLine {
  numero_bl: string;
  type_document: DeliveryNoteType;
  date_livraison: Date;
  secteur_zone_id: string;
}

export interface OrderLineForInvoicingLookupRecord {
  id: string;
  commande_id: string;
  numero_commande: string;
  reference_bc_client: string | null;
  qte_commandee: string;
  qte_facturee: string;
  qte_soldee: string;
  montant_ttc: string;
}

export interface InvoiceLinkedOrderSummary {
  id: string;
  numero_commande: string;
  reference_bc_client?: string | null;
  statut: OrderStatus;
}

export interface InvoiceLinkedQuoteSummary {
  id: string;
  numero_devis: string;
  version_num: number;
}

export interface InvoiceRecord {
  id: string;
  tenant_id: string;
  reference_facture: string;
  has_legal_number: boolean;
  exercice_comptable: number;
  devis_id?: string | null;
  commande_id: string | null;
  valant_bl?: boolean;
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
  modalite_paiement_id: string;
  formule_penalite_id: string | null;
  date_facture: Date;
  date_echeance: Date;
  nb_jours_retard_penalite: number;
  penalite_calculee_tnd: string;
  penalite_appliquee_tnd: string;
  penalite_surchargee: boolean;
  penalite_motif_surcharge: string | null;
  montant_brut_ht: string;
  total_remise: string;
  montant_ht: string;
  montant_fodec: string;
  total_base_tva: string;
  montant_tva: string;
  total_tva_suspendue: string;
  timbre_fiscal_applique: boolean;
  timbre_fiscal: string;
  montant_ttc: string;
  net_a_payer_ttc: string;
  montant_avoirs_tnd: string;
  montant_regle_tnd: string;
  reliquat_tnd: string;
  vat_suspension_applied: boolean;
  vat_suspension_cert_snapshot: string | null;
  vat_suspension_po_snapshot: string | null;
  montant_lettres_fr: string | null;
  montant_lettres_ar: string | null;
  ventilation_tva_json: unknown;
  client_snapshot_json: unknown;
  tenant_snapshot_json: unknown;
  notes: string | null;
  statut_facture: InvoiceStatus;
  statut_reglement: PaymentSettlementStatus;
  validated_by: string | null;
  validated_at: Date | null;
  motif_annulation_validation: string | null;
  created_at: Date;
  created_by: string;
  updated_at: Date;
  updated_by: string;
  version_lock: number;
  devis?: InvoiceLinkedQuoteSummary | null;
  commande?: InvoiceLinkedOrderSummary | null;
  commandes_liees?: InvoiceLinkedOrderSummary[];
  client?: InvoiceCustomerSummaryRecord;
  modalite_paiement?: InvoicePaymentTermRecord;
  formule_penalite?: InvoicePenaltyFormulaRecord | null;
  lignes: InvoiceLineRecord[];
  echeancier: PaymentScheduleRecord[];
  avoirs?: InvoiceCreditNoteLinkRecord[];
  delivery_notes?: InvoiceDeliveryNoteLinkRecord[];
  reglementsLies?: InvoiceLinkedPaymentItem[];
  documentsLies?: LinkedDocumentsGroup;
}

export interface InvoiceLineWriteData {
  devis_ligne_id?: string | null;
  commande_ligne_id: string | null;
  bl_ligne_id?: string | null;
  ordre: number;
  article_id: string;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  designation_complementaire: string | null;
  unite_code_snapshot: string;
  quantite: string;
  prix_unitaire_ht: string;
  prix_verrouille: boolean;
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

export interface PaymentScheduleWriteData {
  numero_tranche: number;
  pourcentage: string;
  date_echeance: Date;
  montant_tnd: string;
}

export interface QuoteForInvoicingLine {
  id: string;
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
}

export interface QuoteForInvoicingRecord {
  id: string;
  tenant_id: string;
  numero_devis: string;
  version_num: number;
  client_id: string;
  date_devis: Date;
  date_expiration: Date;
  expiration_debloquee: boolean;
  modalite_paiement_id: string;
  statut: QuoteStatus;
  notes: string | null;
  lignes: QuoteForInvoicingLine[];
}

export interface OrderForInvoicingLine {
  id: string;
  ordre: number;
  article_id: string;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  designation_complementaire: string | null;
  unite_code_snapshot: string;
  qte_commandee: string;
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
  montant_ttc: string;
}

export interface OrderForInvoicingRecord {
  id: string;
  tenant_id: string;
  numero_commande: string;
  client_id: string;
  depot_id?: string | null;
  secteur_zone_id: string;
  modalite_paiement_id: string;
  formule_penalite_id: string | null;
  statut: OrderStatus;
  lignes: OrderForInvoicingLine[];
}

export interface InvoiceArticleMeta {
  id: string;
  prix_verrouille_facture: boolean;
  elements_lies_ids: string[];
}

export interface InvoiceKpisRecord {
  en_cours_count: number;
  en_validation_count: number;
  ca_valide_mois_ttc: string;
  reliquat_impaye_echu_tnd: string;
  annulees_par_avoir_count: number;
}

export interface ListInvoicesParams {
  tenantId: string;
  page: number;
  limit: number;
  search?: string | undefined;
  statutFacture?: InvoiceStatus | undefined;
  statutReglement?: PaymentSettlementStatus | undefined;
  clientId?: string | undefined;
  secteurZoneId?: string | undefined;
  dateFrom?: Date | undefined;
  dateTo?: Date | undefined;
  echuesUniquement?: boolean | undefined;
  openOnly?: boolean | undefined;
  todayIso: string;
  monthStartDate: Date;
  monthEndDate: Date;
}

export interface CreateInvoiceData {
  tenant_id: string;
  reference_facture: string;
  exercice_comptable: number;
  devis_id?: string | null;
  commande_id: string | null;
  valant_bl?: boolean;
  client_id: string;
  depot_id?: string | null;
  secteur_zone_id: string;
  modalite_paiement_id: string;
  formule_penalite_id: string | null;
  date_facture: Date;
  date_echeance: Date;
  nb_jours_retard_penalite: number;
  penalite_calculee_tnd: string;
  penalite_appliquee_tnd: string;
  penalite_surchargee: boolean;
  penalite_motif_surcharge: string | null;
  montant_brut_ht: string;
  total_remise: string;
  montant_ht: string;
  montant_fodec: string;
  total_base_tva: string;
  montant_tva: string;
  total_tva_suspendue: string;
  timbre_fiscal_applique: boolean;
  timbre_fiscal: string;
  montant_ttc: string;
  net_a_payer_ttc: string;
  vat_suspension_applied: boolean;
  vat_suspension_cert_snapshot: string | null;
  vat_suspension_po_snapshot: string | null;
  montant_lettres_fr: string;
  montant_lettres_ar: string;
  ventilation_tva_json: unknown;
  client_snapshot_json: unknown;
  tenant_snapshot_json: unknown;
  notes: string | null;
  user_id: string;
  deliveryNoteIds?: string[];
  lignes: InvoiceLineWriteData[];
}

export interface UpdateInvoiceData {
  exercice_comptable: number;
  depot_id?: string | null;
  modalite_paiement_id: string;
  formule_penalite_id: string | null;
  date_facture: Date;
  date_echeance: Date;
  nb_jours_retard_penalite: number;
  penalite_calculee_tnd: string;
  penalite_appliquee_tnd: string;
  penalite_surchargee: boolean;
  penalite_motif_surcharge: string | null;
  montant_brut_ht: string;
  total_remise: string;
  montant_ht: string;
  montant_fodec: string;
  total_base_tva: string;
  montant_tva: string;
  total_tva_suspendue: string;
  timbre_fiscal_applique: boolean;
  timbre_fiscal: string;
  montant_ttc: string;
  net_a_payer_ttc: string;
  vat_suspension_applied: boolean;
  vat_suspension_cert_snapshot: string | null;
  vat_suspension_po_snapshot: string | null;
  montant_lettres_fr: string;
  montant_lettres_ar: string;
  ventilation_tva_json: unknown;
  client_snapshot_json: unknown;
  valant_bl?: boolean;
  notes: string | null;
  user_id: string;
  deliveryNoteIds?: string[];
  lignes: InvoiceLineWriteData[];
}

export interface InvoiceOrderLinePreState {
  commande_ligne_id: string;
  order_depot_id: string | null;
  qte_commandee: string;
  qte_livree_before: string;
  qte_facturee_before: string;
  qte_soldee_before: string;
}

export interface ValidateInvoiceAtomicParams {
  tenantId: string;
  invoiceId: string;
  exerciceComptable: number;
  numberFormat: string;
  userId: string;
  validatedAt: Date;
  montant_brut_ht: string;
  total_remise: string;
  montant_ht: string;
  montant_fodec: string;
  total_base_tva: string;
  montant_tva: string;
  total_tva_suspendue: string;
  timbre_fiscal_applique: boolean;
  timbre_fiscal: string;
  montant_ttc: string;
  net_a_payer_ttc: string;
  net_a_payer_millimes: bigint;
  date_echeance: Date;
  vat_suspension_applied: boolean;
  vat_suspension_cert_snapshot: string | null;
  vat_suspension_po_snapshot: string | null;
  montant_lettres_fr: string;
  montant_lettres_ar: string;
  ventilation_tva_json: unknown;
  client_snapshot_json: unknown;
  tenant_snapshot_json: unknown;
  lignes: InvoiceLineWriteData[];
  echeancier: PaymentScheduleWriteData[];
  orderLineQuantities: Array<{ commande_ligne_id: string; quantite_milli: bigint }>;
  invoicedOrderTtcMillimes: bigint;
  deliveryNoteLineQuantities?: Array<{ bl_ligne_id: string; quantite_milli: bigint }>;
  invoicedDirectBlTtcMillimes?: bigint;
  onInTx?: (
    tx: Prisma.TransactionClient,
    ctx: {
      referenceFacture: string;
      depotId: string | null;
      stockMouvementGenereBefore: boolean;
      orderLinePreState: Map<string, InvoiceOrderLinePreState>;
    }
  ) => Promise<{ stockMouvementGenere: boolean }>;
}

export interface CancelValidationAtomicParams {
  tenantId: string;
  invoiceId: string;
  userId: string;
  motif: string;
  net_a_payer_millimes: bigint;
  orderLineQuantities: Array<{ commande_ligne_id: string; quantite_milli: bigint }>;
  invoicedOrderTtcMillimes: bigint;
  deliveryNoteLineQuantities?: Array<{ bl_ligne_id: string; quantite_milli: bigint }>;
  invoicedDirectBlTtcMillimes?: bigint;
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

export interface InvoicesRepository {
  list(params: ListInvoicesParams): Promise<{
    items: InvoiceRecord[];
    total: number;
    kpis: InvoiceKpisRecord;
  }>;
  findById(tenantId: string, id: string): Promise<InvoiceRecord | null>;
  findCustomerById(tenantId: string, clientId: string): Promise<InvoiceCustomerSummaryRecord | null>;
  findPaymentTermById(
    tenantId: string,
    paymentTermId: string
  ): Promise<InvoicePaymentTermRecord | null>;
  findDefaultPaymentTerm?(tenantId: string): Promise<InvoicePaymentTermRecord | null>;
  findPenaltyFormulaById(
    tenantId: string,
    formulaId: string
  ): Promise<InvoicePenaltyFormulaRecord | null>;
  findOrderForInvoicing(tenantId: string, orderId: string): Promise<OrderForInvoicingRecord | null>;
  findQuoteForInvoicing?(tenantId: string, quoteId: string): Promise<QuoteForInvoicingRecord | null>;
  createFromQuoteAtomic?(data: CreateInvoiceData, quoteId: string): Promise<InvoiceRecord>;
  findArticlesMeta(tenantId: string, articleIds: string[]): Promise<Map<string, InvoiceArticleMeta>>;
  findVatRateById(tenantId: string, vatId: string): Promise<QuoteVatRateRecord | null>;
  getTenantFiscalParams(tenantId: string): Promise<InvoiceFiscalParamsRecord>;
  getTenantCompanySnapshot(tenantId: string): Promise<InvoiceTenantSnapshot>;
  create(data: CreateInvoiceData): Promise<InvoiceRecord>;
  update(tenantId: string, id: string, data: UpdateInvoiceData): Promise<InvoiceRecord>;
  updateStatus(
    tenantId: string,
    id: string,
    statut: InvoiceStatus,
    userId: string
  ): Promise<InvoiceRecord>;
  validateAtomic(params: ValidateInvoiceAtomicParams): Promise<InvoiceRecord>;
  cancelValidationAtomic(params: CancelValidationAtomicParams): Promise<InvoiceRecord>;
  hasActiveCreditNotes?(tenantId: string, invoiceId: string): Promise<boolean>;
  hasActivePaymentAllocations?(tenantId: string, invoiceId: string): Promise<boolean>;
  findDeliveryNotesForInvoicing?(
    tenantId: string,
    deliveryNoteIds: string[]
  ): Promise<DeliveryNoteForInvoicingRecord[]>;
  getUninvoicedDeliveredQtyByOrderLine?(
    tenantId: string,
    orderId: string
  ): Promise<Map<string, bigint>>;
  findUninvoicedDeliveryNoteLinesForOrder?(
    tenantId: string,
    orderId: string
  ): Promise<UninvoicedDeliveryNoteLineForOrderRecord[]>;
  findOrderLinesByIds?(
    tenantId: string,
    orderLineIds: string[]
  ): Promise<OrderLineForInvoicingLookupRecord[]>;
  isBlRequiredForGoods?(tenantId: string): Promise<boolean>;
  findGoodsArticleIds?(tenantId: string, articleIds: string[]): Promise<Set<string>>;
}

// ============================================================================
// Decimal & formatting helpers (BigInt exact)
// ============================================================================

export function tndStringToMillimesBigInt(raw: string): bigint {
  const trimmed = raw.trim();
  const isNeg = trimmed.startsWith("-");
  const clean = isNeg ? trimmed.slice(1) : trimmed;
  const [intPart = "0", fracPart = ""] = clean.split(".");
  const padded = fracPart.padEnd(3, "0").slice(0, 3);
  const abs = BigInt(intPart) * 1000n + BigInt(padded);
  return isNeg ? -abs : abs;
}

export function millimesBigIntToTndString(millimes: bigint): string {
  const isNeg = millimes < 0n;
  const abs = isNeg ? -millimes : millimes;
  const intPart = abs / 1000n;
  const fracPart = (abs % 1000n).toString().padStart(3, "0");
  return `${isNeg ? "-" : ""}${intPart.toString()}.${fracPart}`;
}

export function formatInvoiceNumber(format: string, exercice: number, seq: number): string {
  const seqStr = String(seq).padStart(5, "0");
  return format
    .replace(/\{YYYY\}/g, String(exercice))
    .replace(/\{SEQ5\}/g, seqStr);
}

// ============================================================================
// Prisma Implementation
// ============================================================================

const invoiceInclude = {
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
  client: {
    select: {
      id: true,
      tenant_id: true,
      code_client: true,
      raison_sociale: true,
      type_client: true,
      matricule_fiscal: true,
      registre_rne: true,
      adresse: true,
      email_facturation: true,
      telephone: true,
      categorie_client_id: true,
      secteur_zone_id: true,
      modalite_paiement_id: true,
      statut: true,
      encours_autorise_tnd: true,
      encours_consomme_tnd: true,
      exonere_tva: true,
      fodec_exempt: true,
      stamp_duty_exempt: true,
      vat_suspension_cert_number: true,
      vat_suspension_po_ref: true,
      vat_suspension_valid_from: true,
      vat_suspension_valid_until: true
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
      libelle_ar: true,
      nb_jours: true,
      fin_de_mois: true,
      nb_echeances: true,
      tranches_json: true
    }
  },
  formule_penalite: {
    select: {
      id: true,
      code: true,
      intitule: true,
      expression: true,
      taux_fixe_pct: true,
      plafond_pct: true,
      jours_franchise: true,
      modifiable_facture: true
    }
  },
  lignes: {
    orderBy: { ordre: "asc" as const },
    include: {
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
      },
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
      }
    }
  },
  echeancier: {
    orderBy: { numero_tranche: "asc" as const }
  },
  delivery_note_links: {
    include: {
      bon_livraison: {
        select: {
          id: true,
          tenant_id: true,
          numero_bl: true,
          type_document: true,
          date_livraison: true,
          statut: true,
          montant_ttc: true,
          commande_id: true
        }
      }
    }
  },
  credit_note_links: {
    where: {
      avoir: {
        statut: { not: "ANNULEE" as const }
      }
    },
    include: {
      avoir: {
        select: {
          id: true,
          tenant_id: true,
          reference_avoir: true,
          date_avoir: true,
          type_avoir: true,
          statut: true,
          montant_ttc: true
        }
      }
    }
  },
  payment_allocations: {
    orderBy: [
      { reglement: { date_reglement: "desc" as const } },
      { created_at: "desc" as const }
    ],
    include: {
      reglement: {
        select: {
          id: true,
          tenant_id: true,
          numero_reglement: true,
          date_reglement: true,
          mode_reglement: true,
          reference_piece: true,
          statut: true,
          montant_rs_tnd: true,
          withholding_tax: {
            select: {
              montant_rs_tnd: true,
              statut_certificat: true
            }
          }
        }
      }
    }
  }
} satisfies Prisma.SalesInvoiceInclude;

type PrismaInvoiceWithRelations = Prisma.SalesInvoiceGetPayload<{
  include: typeof invoiceInclude;
}>;

function mapInvoice(row: PrismaInvoiceWithRelations): InvoiceRecord {
  const linkedOrdersMap = new Map<string, InvoiceLinkedOrderSummary>();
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
    reference_facture: row.reference_facture,
    has_legal_number: row.has_legal_number,
    exercice_comptable: row.exercice_comptable,
    devis_id: row.devis_id,
    commande_id: row.commande_id,
    valant_bl: row.valant_bl,
    client_id: row.client_id,
    depot_id: row.depot_id ?? null,
    depot: row.depot ?? null,
    stock_mouvement_genere: row.stock_mouvement_genere,
    secteur_zone_id: row.secteur_zone_id,
    modalite_paiement_id: row.modalite_paiement_id,
    formule_penalite_id: row.formule_penalite_id,
    date_facture: row.date_facture,
    date_echeance: row.date_echeance,
    nb_jours_retard_penalite: row.nb_jours_retard_penalite,
    penalite_calculee_tnd: row.penalite_calculee_tnd.toFixed(3),
    penalite_appliquee_tnd: row.penalite_appliquee_tnd.toFixed(3),
    penalite_surchargee: row.penalite_surchargee,
    penalite_motif_surcharge: row.penalite_motif_surcharge,
    montant_brut_ht: row.montant_brut_ht.toFixed(3),
    total_remise: row.total_remise.toFixed(3),
    montant_ht: row.montant_ht.toFixed(3),
    montant_fodec: row.montant_fodec.toFixed(3),
    total_base_tva: row.total_base_tva.toFixed(3),
    montant_tva: row.montant_tva.toFixed(3),
    total_tva_suspendue: row.total_tva_suspendue.toFixed(3),
    timbre_fiscal_applique: row.timbre_fiscal_applique,
    timbre_fiscal: row.timbre_fiscal.toFixed(3),
    montant_ttc: row.montant_ttc.toFixed(3),
    net_a_payer_ttc: row.net_a_payer_ttc.toFixed(3),
    montant_avoirs_tnd: row.montant_avoirs_tnd.toFixed(3),
    montant_regle_tnd: row.montant_regle_tnd.toFixed(3),
    reliquat_tnd: row.reliquat_tnd.toFixed(3),
    vat_suspension_applied: row.vat_suspension_applied,
    vat_suspension_cert_snapshot: row.vat_suspension_cert_snapshot,
    vat_suspension_po_snapshot: row.vat_suspension_po_snapshot,
    montant_lettres_fr: row.montant_lettres_fr,
    montant_lettres_ar: row.montant_lettres_ar,
    ventilation_tva_json: row.ventilation_tva_json,
    client_snapshot_json: row.client_snapshot_json,
    tenant_snapshot_json: row.tenant_snapshot_json,
    notes: row.notes,
    statut_facture: row.statut_facture,
    statut_reglement: row.statut_reglement,
    validated_by: row.validated_by,
    validated_at: row.validated_at,
    motif_annulation_validation: row.motif_annulation_validation,
    created_at: row.created_at,
    created_by: row.created_by,
    updated_at: row.updated_at,
    updated_by: row.updated_by,
    version_lock: row.version_lock,
    devis: row.devis,
    commande: row.commande,
    commandes_liees: Array.from(linkedOrdersMap.values()),
    client: {
      id: row.client.id,
      code_client: row.client.code_client,
      raison_sociale: row.client.raison_sociale,
      type_client: row.client.type_client,
      matricule_fiscal: row.client.matricule_fiscal,
      registre_rne: row.client.registre_rne,
      adresse: row.client.adresse,
      email_facturation: row.client.email_facturation,
      telephone: row.client.telephone,
      categorie_client_id: row.client.categorie_client_id,
      secteur_zone_id: row.client.secteur_zone_id,
      modalite_paiement_id: row.client.modalite_paiement_id,
      statut: row.client.statut,
      encours_autorise_tnd: row.client.encours_autorise_tnd.toFixed(3),
      encours_consomme_tnd: row.client.encours_consomme_tnd.toFixed(3),
      exonere_tva: row.client.exonere_tva,
      fodec_exempt: row.client.fodec_exempt,
      stamp_duty_exempt: row.client.stamp_duty_exempt,
      vat_suspension_cert_number: row.client.vat_suspension_cert_number,
      vat_suspension_po_ref: row.client.vat_suspension_po_ref,
      vat_suspension_valid_from: row.client.vat_suspension_valid_from,
      vat_suspension_valid_until: row.client.vat_suspension_valid_until
    },
    modalite_paiement: {
      id: row.modalite_paiement.id,
      code: row.modalite_paiement.code,
      libelle_fr: row.modalite_paiement.libelle_fr,
      libelle_ar: row.modalite_paiement.libelle_ar,
      nb_jours: row.modalite_paiement.nb_jours,
      fin_de_mois: row.modalite_paiement.fin_de_mois,
      nb_echeances: row.modalite_paiement.nb_echeances,
      tranches_json: Array.isArray(row.modalite_paiement.tranches_json)
        ? (row.modalite_paiement.tranches_json as unknown as PaymentTranche[])
        : []
    },
    formule_penalite: row.formule_penalite
      ? {
          id: row.formule_penalite.id,
          code: row.formule_penalite.code,
          intitule: row.formule_penalite.intitule,
          expression: row.formule_penalite.expression,
          taux_fixe_pct: row.formule_penalite.taux_fixe_pct.toFixed(4),
          plafond_pct: row.formule_penalite.plafond_pct.toFixed(2),
          jours_franchise: row.formule_penalite.jours_franchise,
          modifiable_facture: row.formule_penalite.modifiable_facture
        }
      : null,
    lignes: row.lignes.map((line) => ({
      id: line.id,
      tenant_id: line.tenant_id,
      facture_id: line.facture_id,
      devis_ligne_id: line.devis_ligne_id,
      commande_ligne_id: line.commande_ligne_id,
      bl_ligne_id: line.bl_ligne_id,
      ordre: line.ordre,
      article_id: line.article_id,
      code_article_snapshot: line.code_article_snapshot,
      designation_snapshot_fr: line.designation_snapshot_fr,
      designation_snapshot_ar: line.designation_snapshot_ar,
      designation_complementaire: line.designation_complementaire,
      unite_code_snapshot: line.unite_code_snapshot,
      quantite: line.quantite.toFixed(3),
      prix_unitaire_ht: line.prix_unitaire_ht.toFixed(3),
      prix_verrouille: line.prix_verrouille,
      tarif_source: line.tarif_source,
      tarif_source_id: line.tarif_source_id,
      discount_type: line.discount_type,
      taux_remise_pct: line.taux_remise_pct.toFixed(2),
      remise_fixe_tnd: line.remise_fixe_tnd.toFixed(3),
      remise_depasse_plafond: line.remise_depasse_plafond,
      soumis_fodec: line.soumis_fodec,
      tva_id: line.tva_id,
      tva_code_snapshot: line.tva_code_snapshot,
      taux_tva_theorique: line.taux_tva_theorique.toFixed(2),
      taux_tva_effectif: line.taux_tva_effectif.toFixed(2),
      brut_ht: line.brut_ht.toFixed(3),
      montant_remise: line.montant_remise.toFixed(3),
      net_ht: line.net_ht.toFixed(3),
      montant_fodec: line.montant_fodec.toFixed(3),
      base_tva: line.base_tva.toFixed(3),
      montant_tva: line.montant_tva.toFixed(3),
      montant_ttc: line.montant_ttc.toFixed(3)
    })),
    echeancier: row.echeancier.map((item) => ({
      id: item.id,
      tenant_id: item.tenant_id,
      facture_id: item.facture_id,
      numero_tranche: item.numero_tranche,
      pourcentage: item.pourcentage.toFixed(2),
      date_echeance: item.date_echeance,
      montant_tnd: item.montant_tnd.toFixed(3),
      montant_regle_tnd: item.montant_regle_tnd.toFixed(3),
      statut: item.statut
    })),
    avoirs: row.credit_note_links.map((link) => ({
      id: link.id,
      avoir_id: link.avoir_id,
      reference_avoir: link.avoir.reference_avoir,
      date_avoir: link.avoir.date_avoir,
      type_avoir: link.avoir.type_avoir,
      statut: link.avoir.statut,
      montant_impute_tnd: link.montant_impute_tnd.toFixed(3)
    })),
    delivery_notes: row.delivery_note_links
      .filter((link) => link.bon_livraison.tenant_id === row.tenant_id)
      .map((link) => ({
        bon_livraison_id: link.bon_livraison.id,
        numero_bl: link.bon_livraison.numero_bl,
        type_document: link.bon_livraison.type_document,
        date_livraison: link.bon_livraison.date_livraison,
        commande_id: link.bon_livraison.commande_id
      })),
    reglementsLies: buildInvoiceLinkedPayments(row),
    documentsLies: buildInvoiceLinkedDocuments(row)
  };
}

function buildInvoiceLinkedPayments(row: PrismaInvoiceWithRelations): InvoiceLinkedPaymentItem[] {
  const tenantId = row.tenant_id;
  return row.payment_allocations
    .filter((al) => al.tenant_id === tenantId && al.reglement.tenant_id === tenantId)
    .map((al) => {
      const rsAmount =
        al.reglement.withholding_tax && al.reglement.withholding_tax.statut_certificat !== "ANNULE"
          ? al.reglement.withholding_tax.montant_rs_tnd.toFixed(3)
          : al.reglement.montant_rs_tnd.toFixed(3);
      return {
        allocationId: al.id,
        reglementId: al.reglement_id,
        numeroReglement: al.reglement.numero_reglement,
        dateReglement: formatIsoDateOnly(al.reglement.date_reglement) ?? "",
        modePaiement: al.reglement.mode_reglement,
        numeroPiece: al.reglement.reference_piece,
        statutReglement: al.reglement.statut,
        statutLettrage: al.statut,
        montantImputeTnd: al.montant_impute_tnd.toFixed(3),
        montantRsTnd: rsAmount,
        motifAnnulation: al.motif_annulation
      };
    });
}

function buildInvoiceLinkedDocuments(row: PrismaInvoiceWithRelations): LinkedDocumentsGroup {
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
        montantTnd: cmd.devis.total_ttc.toFixed(3)
      });
    }
    group.amont.push({
      docType: "ORDER",
      id: cmd.id,
      numero: cmd.numero_commande,
      date: formatIsoDateOnly(cmd.date_commande),
      statut: cmd.statut,
      montantTnd: cmd.total_ttc.toFixed(3)
    });
  };

  addOrderAndQuote(row.commande);
  for (const line of row.lignes) {
    const q = line.devis_ligne?.devis;
    if (q && q.tenant_id === tenantId) {
      group.amont.push({
        docType: "QUOTE",
        id: q.id,
        numero: q.numero_devis,
        date: formatIsoDateOnly(q.date_devis),
        statut: q.statut,
        montantTnd: q.total_ttc.toFixed(3)
      });
    }
    addOrderAndQuote(line.commande_ligne?.commande);
  }

  for (const link of row.delivery_note_links) {
    if (link.bon_livraison.tenant_id !== tenantId) continue;
    group.amont.push({
      docType: "DELIVERY_NOTE",
      id: link.bon_livraison.id,
      numero: link.bon_livraison.numero_bl,
      date: formatIsoDateOnly(link.bon_livraison.date_livraison),
      statut: link.bon_livraison.statut,
      montantTnd: link.bon_livraison.montant_ttc.toFixed(3)
    });
  }

  for (const link of row.credit_note_links) {
    if (link.avoir.tenant_id !== tenantId) continue;
    group.aval.push({
      docType: "CREDIT_NOTE",
      id: link.avoir.id,
      numero: link.avoir.reference_avoir,
      date: formatIsoDateOnly(link.avoir.date_avoir),
      statut: link.avoir.statut,
      montantTnd: link.montant_impute_tnd.toFixed(3)
    });
  }

  for (const pay of buildInvoiceLinkedPayments(row)) {
    group.tresorerie.push({
      docType: "PAYMENT",
      id: pay.reglementId,
      numero: pay.numeroReglement,
      date: pay.dateReglement,
      statut: pay.statutReglement,
      montantTnd: pay.montantImputeTnd,
      relationStatut: pay.statutLettrage,
      extra: {
        modePaiement: pay.modePaiement,
        numeroPiece: pay.numeroPiece,
        montantRsTnd: pay.montantRsTnd
      }
    });
  }

  group.amont = deduplicateDocumentLinks(group.amont);
  group.aval = deduplicateDocumentLinks(group.aval);
  group.tresorerie = deduplicateDocumentLinks(group.tresorerie);
  group.tiers = deduplicateDocumentLinks(group.tiers);
  return group;
}

export class PrismaInvoicesRepository implements InvoicesRepository {
  constructor(private readonly db: PrismaClient) {}

  async list(params: ListInvoicesParams): Promise<{
    items: InvoiceRecord[];
    total: number;
    kpis: InvoiceKpisRecord;
  }> {
    const todayDate = new Date(`${params.todayIso}T00:00:00.000Z`);
    const where: Prisma.SalesInvoiceWhereInput = {
      tenant_id: params.tenantId
    };

    if (params.statutFacture) {
      where.statut_facture = params.statutFacture;
    }
    if (params.statutReglement) {
      where.statut_reglement = params.statutReglement;
      if (params.statutReglement !== "ANNULEE_PAR_AVOIR" && !params.statutFacture) {
        where.statut_facture = { not: "ANNULEE_PAR_AVOIR" };
      }
    }
    if (params.clientId) {
      where.client_id = params.clientId;
    }
    if (params.secteurZoneId) {
      where.secteur_zone_id = params.secteurZoneId;
    }
    if (params.dateFrom || params.dateTo) {
      where.date_facture = {
        ...(params.dateFrom ? { gte: params.dateFrom } : {}),
        ...(params.dateTo ? { lte: params.dateTo } : {})
      };
    }
    if (params.openOnly) {
      where.statut_facture = "VALIDEE";
      where.statut_reglement = { in: ["NON_REGLEE", "REGLEE_PARTIELLEMENT"] };
      where.reliquat_tnd = { gt: 0 };
    }
    if (params.echuesUniquement) {
      where.statut_facture = "VALIDEE";
      where.statut_reglement = { in: ["NON_REGLEE", "REGLEE_PARTIELLEMENT"] };
      where.reliquat_tnd = { gt: 0 };
      where.date_echeance = { lt: todayDate };
    }
    if (params.search && params.search.trim().length > 0) {
      const q = params.search.trim();
      where.OR = [
        { reference_facture: { contains: q, mode: "insensitive" } },
        { client: { raison_sociale: { contains: q, mode: "insensitive" } } },
        { client: { code_client: { contains: q, mode: "insensitive" } } },
        { client: { matricule_fiscal: { contains: q, mode: "insensitive" } } }
      ];
    }

    const skip = (params.page - 1) * params.limit;

    const [
      rows,
      total,
      enCoursCount,
      enValidationCount,
      annuleesParAvoirCount,
      caValideAgg,
      impayeEchuAgg
    ] = await Promise.all([
      this.db.salesInvoice.findMany({
        where,
        include: invoiceInclude,
        orderBy: [{ created_at: "desc" }],
        skip,
        take: params.limit
      }),
      this.db.salesInvoice.count({ where }),
      this.db.salesInvoice.count({
        where: { tenant_id: params.tenantId, statut_facture: "EN_COURS" }
      }),
      this.db.salesInvoice.count({
        where: { tenant_id: params.tenantId, statut_facture: "EN_VALIDATION" }
      }),
      this.db.salesInvoice.count({
        where: { tenant_id: params.tenantId, statut_facture: "ANNULEE_PAR_AVOIR" }
      }),
      this.db.salesInvoice.aggregate({
        where: {
          tenant_id: params.tenantId,
          statut_facture: "VALIDEE",
          date_facture: {
            gte: params.monthStartDate,
            lte: params.monthEndDate
          }
        },
        _sum: { net_a_payer_ttc: true }
      }),
      this.db.salesInvoice.aggregate({
        where: {
          tenant_id: params.tenantId,
          statut_facture: "VALIDEE",
          statut_reglement: { in: ["NON_REGLEE", "REGLEE_PARTIELLEMENT"] },
          reliquat_tnd: { gt: 0 },
          date_echeance: { lt: todayDate }
        },
        _sum: { reliquat_tnd: true }
      })
    ]);

    return {
      items: rows.map(mapInvoice),
      total,
      kpis: {
        en_cours_count: enCoursCount,
        en_validation_count: enValidationCount,
        ca_valide_mois_ttc: caValideAgg._sum.net_a_payer_ttc?.toFixed(3) ?? "0.000",
        reliquat_impaye_echu_tnd: impayeEchuAgg._sum.reliquat_tnd?.toFixed(3) ?? "0.000",
        annulees_par_avoir_count: annuleesParAvoirCount
      }
    };
  }

  async findById(tenantId: string, id: string): Promise<InvoiceRecord | null> {
    const row = await this.db.salesInvoice.findFirst({
      where: { id, tenant_id: tenantId },
      include: invoiceInclude
    });
    return row ? mapInvoice(row) : null;
  }

  async findCustomerById(
    tenantId: string,
    clientId: string
  ): Promise<InvoiceCustomerSummaryRecord | null> {
    const row = await this.db.customer.findFirst({
      where: { id: clientId, tenant_id: tenantId }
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

  async findPaymentTermById(
    tenantId: string,
    paymentTermId: string
  ): Promise<InvoicePaymentTermRecord | null> {
    const row = await this.db.paymentTerm.findFirst({
      where: { id: paymentTermId, tenant_id: tenantId }
    });
    if (!row) return null;
    return {
      id: row.id,
      code: row.code,
      libelle_fr: row.libelle_fr,
      libelle_ar: row.libelle_ar,
      nb_jours: row.nb_jours,
      fin_de_mois: row.fin_de_mois,
      nb_echeances: row.nb_echeances,
      tranches_json: Array.isArray(row.tranches_json)
        ? (row.tranches_json as unknown as PaymentTranche[])
        : []
    };
  }

  async findDefaultPaymentTerm(tenantId: string): Promise<InvoicePaymentTermRecord | null> {
    const row = await this.db.paymentTerm.findFirst({
      where: { tenant_id: tenantId, statut: "ACTIF" },
      orderBy: { created_at: "asc" }
    });
    if (!row) return null;
    return {
      id: row.id,
      code: row.code,
      libelle_fr: row.libelle_fr,
      libelle_ar: row.libelle_ar,
      nb_jours: row.nb_jours,
      fin_de_mois: row.fin_de_mois,
      nb_echeances: row.nb_echeances,
      tranches_json: Array.isArray(row.tranches_json)
        ? (row.tranches_json as unknown as PaymentTranche[])
        : []
    };
  }

  async findPenaltyFormulaById(
    tenantId: string,
    formulaId: string
  ): Promise<InvoicePenaltyFormulaRecord | null> {
    const row = await this.db.penaltyFormula.findFirst({
      where: { id: formulaId, tenant_id: tenantId }
    });
    if (!row) return null;
    return {
      id: row.id,
      code: row.code,
      intitule: row.intitule,
      expression: row.expression,
      taux_fixe_pct: row.taux_fixe_pct.toFixed(4),
      plafond_pct: row.plafond_pct.toFixed(2),
      jours_franchise: row.jours_franchise,
      modifiable_facture: row.modifiable_facture
    };
  }

  async findOrderForInvoicing(
    tenantId: string,
    orderId: string
  ): Promise<OrderForInvoicingRecord | null> {
    const row = await this.db.salesOrder.findFirst({
      where: { id: orderId, tenant_id: tenantId },
      include: {
        lignes: { orderBy: { ordre: "asc" } }
      }
    });
    if (!row) return null;
    return {
      id: row.id,
      tenant_id: row.tenant_id,
      numero_commande: row.numero_commande,
      client_id: row.client_id,
      secteur_zone_id: row.secteur_zone_id,
      modalite_paiement_id: row.modalite_paiement_id,
      formule_penalite_id: row.formule_penalite_id,
      statut: row.statut,
      lignes: row.lignes.map((line) => ({
        id: line.id,
        ordre: line.ordre,
        article_id: line.article_id,
        code_article_snapshot: line.code_article_snapshot,
        designation_snapshot_fr: line.designation_snapshot_fr,
        designation_snapshot_ar: line.designation_snapshot_ar,
        designation_complementaire: line.designation_complementaire,
        unite_code_snapshot: line.unite_code_snapshot,
        qte_commandee: line.qte_commandee.toFixed(3),
        qte_facturee: line.qte_facturee.toFixed(3),
        qte_soldee: line.qte_soldee.toFixed(3),
        prix_unitaire_ht: line.prix_unitaire_ht.toFixed(3),
        tarif_source: line.tarif_source,
        tarif_source_id: line.tarif_source_id,
        discount_type: line.discount_type,
        taux_remise_pct: line.taux_remise_pct.toFixed(2),
        remise_fixe_tnd: line.remise_fixe_tnd.toFixed(3),
        remise_depasse_plafond: line.remise_depasse_plafond,
        soumis_fodec: line.soumis_fodec,
        tva_id: line.tva_id,
        montant_ttc: line.montant_ttc.toFixed(3)
      }))
    };
  }

  async findArticlesMeta(
    tenantId: string,
    articleIds: string[]
  ): Promise<Map<string, InvoiceArticleMeta>> {
    const map = new Map<string, InvoiceArticleMeta>();
    if (articleIds.length === 0) return map;
    const rows = await this.db.articleService.findMany({
      where: { tenant_id: tenantId, id: { in: articleIds } },
      select: {
        id: true,
        prix_verrouille_facture: true,
        elements_lies_ids: true
      }
    });
    for (const row of rows) {
      map.set(row.id, {
        id: row.id,
        prix_verrouille_facture: row.prix_verrouille_facture,
        elements_lies_ids: Array.isArray(row.elements_lies_ids)
          ? row.elements_lies_ids.filter((x): x is string => typeof x === "string")
          : []
      });
    }
    return map;
  }

  async findVatRateById(tenantId: string, vatId: string): Promise<QuoteVatRateRecord | null> {
    const row = await this.db.vatRate.findFirst({
      where: { id: vatId, tenant_id: tenantId }
    });
    if (!row) return null;
    return {
      id: row.id,
      code: row.code,
      taux: row.taux.toFixed(2)
    };
  }

  async getTenantFiscalParams(tenantId: string): Promise<InvoiceFiscalParamsRecord> {
    const rows = await this.db.generalParameter.findMany({
      where: {
        tenant_id: tenantId,
        code: {
          in: [
            "FODEC_RATE_BPS",
            "TAUX_FODEC",
            "STAMP_DUTY_MILLIMES",
            "TIMBRE_FISCAL_TND",
            "INVOICE_NUMBER_FORMAT"
          ]
        }
      }
    });

    let fodecRateBps = 100;
    let stampDutyMillimes = 1000;
    let invoiceNumberFormat = "FAC-{YYYY}-{SEQ5}";

    for (const row of rows) {
      if (row.code === "FODEC_RATE_BPS" && row.valeur_numerique !== null) {
        fodecRateBps = Math.round(Number(row.valeur_numerique));
      } else if (row.code === "TAUX_FODEC" && row.valeur_numerique !== null) {
        fodecRateBps = Math.round(Number(row.valeur_numerique) * 100);
      } else if (row.code === "STAMP_DUTY_MILLIMES" && row.valeur_numerique !== null) {
        stampDutyMillimes = Math.round(Number(row.valeur_numerique));
      } else if (row.code === "TIMBRE_FISCAL_TND" && row.valeur_numerique !== null) {
        stampDutyMillimes = Number(tndStringToMillimesBigInt(row.valeur_numerique.toFixed(3)));
      } else if (
        row.code === "INVOICE_NUMBER_FORMAT" &&
        row.valeur_string &&
        row.valeur_string.trim().length > 0
      ) {
        invoiceNumberFormat = row.valeur_string.trim();
      }
    }

    return { fodecRateBps, stampDutyMillimes, invoiceNumberFormat };
  }

  async getTenantCompanySnapshot(tenantId: string): Promise<InvoiceTenantSnapshot> {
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

    const map = new Map<string, string>();
    for (const row of rows) {
      if (row.valeur_string && row.valeur_string.trim().length > 0) {
        map.set(row.code, row.valeur_string.trim());
      }
    }

    return {
      company_name: map.get("COMPANY_NAME") ?? "Société Émettrice",
      tax_id: map.get("COMPANY_TAX_ID") ?? "0000000/A/M/000",
      rne_number: map.get("COMPANY_RNE") ?? null,
      bank_rib: map.get("COMPANY_RIB") ?? null,
      address: map.get("COMPANY_ADDRESS") ?? "Tunis, Tunisie",
      phone: map.get("COMPANY_PHONE") ?? null,
      email: map.get("COMPANY_EMAIL") ?? null
    };
  }

  async create(data: CreateInvoiceData): Promise<InvoiceRecord> {
    const created = await this.db.salesInvoice.create({
      data: {
        tenant_id: data.tenant_id,
        reference_facture: data.reference_facture,
        has_legal_number: false,
        exercice_comptable: data.exercice_comptable,
        devis_id: data.devis_id ?? null,
        commande_id: data.commande_id,
        valant_bl: data.valant_bl ?? false,
        client_id: data.client_id,
        depot_id: data.depot_id ?? null,
        secteur_zone_id: data.secteur_zone_id,
        modalite_paiement_id: data.modalite_paiement_id,
        formule_penalite_id: data.formule_penalite_id,
        date_facture: data.date_facture,
        date_echeance: data.date_echeance,
        nb_jours_retard_penalite: data.nb_jours_retard_penalite,
        penalite_calculee_tnd: data.penalite_calculee_tnd,
        penalite_appliquee_tnd: data.penalite_appliquee_tnd,
        penalite_surchargee: data.penalite_surchargee,
        penalite_motif_surcharge: data.penalite_motif_surcharge,
        montant_brut_ht: data.montant_brut_ht,
        total_remise: data.total_remise,
        montant_ht: data.montant_ht,
        montant_fodec: data.montant_fodec,
        total_base_tva: data.total_base_tva,
        montant_tva: data.montant_tva,
        total_tva_suspendue: data.total_tva_suspendue,
        timbre_fiscal_applique: data.timbre_fiscal_applique,
        timbre_fiscal: data.timbre_fiscal,
        montant_ttc: data.montant_ttc,
        net_a_payer_ttc: data.net_a_payer_ttc,
        montant_avoirs_tnd: "0.000",
        montant_regle_tnd: "0.000",
        reliquat_tnd: "0.000",
        vat_suspension_applied: data.vat_suspension_applied,
        vat_suspension_cert_snapshot: data.vat_suspension_cert_snapshot,
        vat_suspension_po_snapshot: data.vat_suspension_po_snapshot,
        montant_lettres_fr: data.montant_lettres_fr,
        montant_lettres_ar: data.montant_lettres_ar,
        ventilation_tva_json: data.ventilation_tva_json as Prisma.InputJsonValue,
        client_snapshot_json: data.client_snapshot_json as Prisma.InputJsonValue,
        tenant_snapshot_json: data.tenant_snapshot_json as Prisma.InputJsonValue,
        notes: data.notes,
        statut_facture: "EN_COURS",
        statut_reglement: "NON_REGLEE",
        created_by: data.user_id,
        updated_by: data.user_id,
        ...(data.deliveryNoteIds && data.deliveryNoteIds.length > 0
          ? {
              delivery_note_links: {
                create: data.deliveryNoteIds.map((blId) => ({
                  tenant_id: data.tenant_id,
                  bon_livraison_id: blId
                }))
              }
            }
          : {}),
        lignes: {
          create: data.lignes.map((line) => ({
            tenant_id: data.tenant_id,
            devis_ligne_id: line.devis_ligne_id ?? null,
            commande_ligne_id: line.commande_ligne_id,
            bl_ligne_id: line.bl_ligne_id ?? null,
            ordre: line.ordre,
            article_id: line.article_id,
            code_article_snapshot: line.code_article_snapshot,
            designation_snapshot_fr: line.designation_snapshot_fr,
            designation_snapshot_ar: line.designation_snapshot_ar,
            designation_complementaire: line.designation_complementaire,
            unite_code_snapshot: line.unite_code_snapshot,
            quantite: line.quantite,
            prix_unitaire_ht: line.prix_unitaire_ht,
            prix_verrouille: line.prix_verrouille,
            tarif_source: line.tarif_source,
            tarif_source_id: line.tarif_source_id,
            discount_type: line.discount_type,
            taux_remise_pct: line.taux_remise_pct,
            remise_fixe_tnd: line.remise_fixe_tnd,
            remise_depasse_plafond: line.remise_depasse_plafond,
            soumis_fodec: line.soumis_fodec,
            tva_id: line.tva_id,
            tva_code_snapshot: line.tva_code_snapshot,
            taux_tva_theorique: line.taux_tva_theorique,
            taux_tva_effectif: line.taux_tva_effectif,
            brut_ht: line.brut_ht,
            montant_remise: line.montant_remise,
            net_ht: line.net_ht,
            montant_fodec: line.montant_fodec,
            base_tva: line.base_tva,
            montant_tva: line.montant_tva,
            montant_ttc: line.montant_ttc
          }))
        }
      },
      include: invoiceInclude
    });

    return mapInvoice(created);
  }

  async update(tenantId: string, id: string, data: UpdateInvoiceData): Promise<InvoiceRecord> {
    return this.db.$transaction(async (tx) => {
      await tx.salesInvoiceLine.deleteMany({
        where: { tenant_id: tenantId, facture_id: id }
      });

      const updated = await tx.salesInvoice.update({
        where: { id },
        data: {
          exercice_comptable: data.exercice_comptable,
          ...(data.depot_id !== undefined ? { depot_id: data.depot_id } : {}),
          modalite_paiement_id: data.modalite_paiement_id,
          formule_penalite_id: data.formule_penalite_id,
          date_facture: data.date_facture,
          date_echeance: data.date_echeance,
          nb_jours_retard_penalite: data.nb_jours_retard_penalite,
          penalite_calculee_tnd: data.penalite_calculee_tnd,
          penalite_appliquee_tnd: data.penalite_appliquee_tnd,
          penalite_surchargee: data.penalite_surchargee,
          penalite_motif_surcharge: data.penalite_motif_surcharge,
          montant_brut_ht: data.montant_brut_ht,
          total_remise: data.total_remise,
          montant_ht: data.montant_ht,
          montant_fodec: data.montant_fodec,
          total_base_tva: data.total_base_tva,
          montant_tva: data.montant_tva,
          total_tva_suspendue: data.total_tva_suspendue,
          timbre_fiscal_applique: data.timbre_fiscal_applique,
          timbre_fiscal: data.timbre_fiscal,
          montant_ttc: data.montant_ttc,
          net_a_payer_ttc: data.net_a_payer_ttc,
          vat_suspension_applied: data.vat_suspension_applied,
          vat_suspension_cert_snapshot: data.vat_suspension_cert_snapshot,
          vat_suspension_po_snapshot: data.vat_suspension_po_snapshot,
          montant_lettres_fr: data.montant_lettres_fr,
          montant_lettres_ar: data.montant_lettres_ar,
          ventilation_tva_json: data.ventilation_tva_json as Prisma.InputJsonValue,
          client_snapshot_json: data.client_snapshot_json as Prisma.InputJsonValue,
          ...(data.valant_bl !== undefined ? { valant_bl: data.valant_bl } : {}),
          notes: data.notes,
          updated_by: data.user_id,
          version_lock: { increment: 1 },
          lignes: {
            create: data.lignes.map((line) => ({
              tenant_id: tenantId,
              devis_ligne_id: line.devis_ligne_id ?? null,
              commande_ligne_id: line.commande_ligne_id,
              bl_ligne_id: line.bl_ligne_id ?? null,
              ordre: line.ordre,
              article_id: line.article_id,
              code_article_snapshot: line.code_article_snapshot,
              designation_snapshot_fr: line.designation_snapshot_fr,
              designation_snapshot_ar: line.designation_snapshot_ar,
              designation_complementaire: line.designation_complementaire,
              unite_code_snapshot: line.unite_code_snapshot,
              quantite: line.quantite,
              prix_unitaire_ht: line.prix_unitaire_ht,
              prix_verrouille: line.prix_verrouille,
              tarif_source: line.tarif_source,
              tarif_source_id: line.tarif_source_id,
              discount_type: line.discount_type,
              taux_remise_pct: line.taux_remise_pct,
              remise_fixe_tnd: line.remise_fixe_tnd,
              remise_depasse_plafond: line.remise_depasse_plafond,
              soumis_fodec: line.soumis_fodec,
              tva_id: line.tva_id,
              tva_code_snapshot: line.tva_code_snapshot,
              taux_tva_theorique: line.taux_tva_theorique,
              taux_tva_effectif: line.taux_tva_effectif,
              brut_ht: line.brut_ht,
              montant_remise: line.montant_remise,
              net_ht: line.net_ht,
              montant_fodec: line.montant_fodec,
              base_tva: line.base_tva,
              montant_tva: line.montant_tva,
              montant_ttc: line.montant_ttc
            }))
          }
        },
        include: invoiceInclude
      });

      return mapInvoice(updated);
    });
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: InvoiceStatus,
    userId: string
  ): Promise<InvoiceRecord> {
    const updated = await this.db.salesInvoice.update({
      where: { id, tenant_id: tenantId },
      data: {
        statut_facture: statut,
        updated_by: userId,
        version_lock: { increment: 1 }
      },
      include: invoiceInclude
    });
    return mapInvoice(updated);
  }

  async validateAtomic(params: ValidateInvoiceAtomicParams): Promise<InvoiceRecord> {
    return this.db.$transaction(async (tx) => {
      const existing = await tx.salesInvoice.findFirstOrThrow({
        where: { id: params.invoiceId, tenant_id: params.tenantId }
      });

      let referenceFacture = existing.reference_facture;
      if (!existing.has_legal_number) {
        const seqRows = await tx.$queryRaw<Array<{ dernier_numero: number }>>`
          INSERT INTO "com_sequence_document" ("id", "tenant_id", "document_type", "exercice", "dernier_numero", "updated_at")
          VALUES (${crypto.randomUUID()}::uuid, ${params.tenantId}::uuid, 'INVOICE'::"SalesDocumentType", ${params.exerciceComptable}, 1, NOW())
          ON CONFLICT ("tenant_id", "document_type", "exercice")
          DO UPDATE SET
            "dernier_numero" = "com_sequence_document"."dernier_numero" + 1,
            "updated_at" = NOW()
          RETURNING "dernier_numero"
        `;
        const nextSeq = seqRows[0]?.dernier_numero ?? 1;
        referenceFacture = formatInvoiceNumber(
          params.numberFormat,
          params.exerciceComptable,
          nextSeq
        );
      }

      // Update order lines qte_facturee if linked to an order
      const orderLinePreState = new Map<string, InvoiceOrderLinePreState>();
      for (const item of params.orderLineQuantities) {
        const orderLine = await tx.salesOrderLine.findFirst({
          where: { id: item.commande_ligne_id, tenant_id: params.tenantId },
          include: { commande: { select: { depot_id: true } } }
        });
        if (orderLine) {
          orderLinePreState.set(orderLine.id, {
            commande_ligne_id: orderLine.id,
            order_depot_id: orderLine.commande.depot_id ?? null,
            qte_commandee: orderLine.qte_commandee.toFixed(3),
            qte_livree_before: orderLine.qte_livree.toFixed(3),
            qte_facturee_before: orderLine.qte_facturee.toFixed(3),
            qte_soldee_before: orderLine.qte_soldee.toFixed(3)
          });
          const currentFacturee = tndStringToMillimesBigInt(orderLine.qte_facturee.toFixed(3));
          const nextFacturee = currentFacturee + item.quantite_milli;
          await tx.salesOrderLine.update({
            where: { id: orderLine.id },
            data: { qte_facturee: millimesBigIntToTndString(nextFacturee) }
          });
        }
      }

      // Update delivery note lines qte_facturee & BL status if linked to BLs
      if (params.deliveryNoteLineQuantities && params.deliveryNoteLineQuantities.length > 0) {
        const affectedBlIds = new Set<string>();
        for (const item of params.deliveryNoteLineQuantities) {
          const blLine = await tx.deliveryNoteLine.findFirst({
            where: { id: item.bl_ligne_id, tenant_id: params.tenantId }
          });
          if (blLine) {
            const currentFac = tndStringToMillimesBigInt(blLine.qte_facturee.toFixed(3));
            const nextFac = currentFac + item.quantite_milli;
            await tx.deliveryNoteLine.update({
              where: { id: blLine.id },
              data: { qte_facturee: millimesBigIntToTndString(nextFac) }
            });
            affectedBlIds.add(blLine.bon_livraison_id);
          }
        }

        for (const blId of affectedBlIds) {
          const blLines = await tx.deliveryNoteLine.findMany({
            where: { tenant_id: params.tenantId, bon_livraison_id: blId }
          });
          const allInvoiced = blLines.every(
            (l) =>
              tndStringToMillimesBigInt(l.qte_facturee.toFixed(3)) >=
              tndStringToMillimesBigInt(l.qte_livree.toFixed(3))
          );
          await tx.deliveryNote.update({
            where: { id: blId },
            data: {
              statut: allInvoiced ? "FACTURE" : "FACTURE_PARTIELLEMENT",
              updated_by: params.userId,
              version_lock: { increment: 1 }
            }
          });
        }
      }

      // Lock customer & update encours without double counting
      const lockedClients = await tx.$queryRaw<Array<{ encours_consomme_tnd: string }>>`
        SELECT "encours_consomme_tnd"::text
        FROM "ref_client"
        WHERE "id" = ${existing.client_id}::uuid AND "tenant_id" = ${params.tenantId}::uuid
        FOR UPDATE
      `;
      const currentEncours = tndStringToMillimesBigInt(
        lockedClients[0]?.encours_consomme_tnd ?? "0.000"
      );
      const rawNextEncours =
        currentEncours +
        params.net_a_payer_millimes -
        params.invoicedOrderTtcMillimes -
        (params.invoicedDirectBlTtcMillimes ?? 0n);
      const nextEncours = rawNextEncours < 0n ? 0n : rawNextEncours;

      await tx.customer.update({
        where: { id: existing.client_id },
        data: { encours_consomme_tnd: millimesBigIntToTndString(nextEncours) }
      });

      // Execute transactional stock engine hook for direct (non-BL) lines
      let stockMouvementGenere = existing.stock_mouvement_genere;
      if (params.onInTx) {
        const stockHookResult = await params.onInTx(tx, {
          referenceFacture,
          depotId: existing.depot_id ?? null,
          stockMouvementGenereBefore: existing.stock_mouvement_genere,
          orderLinePreState
        });
        if (stockHookResult.stockMouvementGenere) {
          stockMouvementGenere = true;
        }
      }

      // Recreate payment schedule atomically
      await tx.paymentSchedule.deleteMany({
        where: { tenant_id: params.tenantId, facture_id: params.invoiceId }
      });

      const updated = await tx.salesInvoice.update({
        where: { id: params.invoiceId },
        data: {
          reference_facture: referenceFacture,
          has_legal_number: true,
          stock_mouvement_genere: stockMouvementGenere,
          date_echeance: params.date_echeance,
          montant_brut_ht: params.montant_brut_ht,
          total_remise: params.total_remise,
          montant_ht: params.montant_ht,
          montant_fodec: params.montant_fodec,
          total_base_tva: params.total_base_tva,
          montant_tva: params.montant_tva,
          total_tva_suspendue: params.total_tva_suspendue,
          timbre_fiscal_applique: params.timbre_fiscal_applique,
          timbre_fiscal: params.timbre_fiscal,
          montant_ttc: params.montant_ttc,
          net_a_payer_ttc: params.net_a_payer_ttc,
          montant_avoirs_tnd: "0.000",
          montant_regle_tnd: "0.000",
          reliquat_tnd: params.net_a_payer_ttc,
          vat_suspension_applied: params.vat_suspension_applied,
          vat_suspension_cert_snapshot: params.vat_suspension_cert_snapshot,
          vat_suspension_po_snapshot: params.vat_suspension_po_snapshot,
          montant_lettres_fr: params.montant_lettres_fr,
          montant_lettres_ar: params.montant_lettres_ar,
          ventilation_tva_json: params.ventilation_tva_json as Prisma.InputJsonValue,
          client_snapshot_json: params.client_snapshot_json as Prisma.InputJsonValue,
          tenant_snapshot_json: params.tenant_snapshot_json as Prisma.InputJsonValue,
          statut_facture: "VALIDEE",
          statut_reglement: "NON_REGLEE",
          validated_by: params.userId,
          validated_at: params.validatedAt,
          motif_annulation_validation: null,
          updated_by: params.userId,
          version_lock: { increment: 1 },
          echeancier: {
            create: params.echeancier.map((tranche) => ({
              tenant_id: params.tenantId,
              numero_tranche: tranche.numero_tranche,
              pourcentage: tranche.pourcentage,
              date_echeance: tranche.date_echeance,
              montant_tnd: tranche.montant_tnd,
              montant_regle_tnd: "0.000",
              statut: "EN_ATTENTE"
            }))
          }
        },
        include: invoiceInclude
      });

      return mapInvoice(updated);
    });
  }

  async hasActiveCreditNotes(tenantId: string, invoiceId: string): Promise<boolean> {
    const count = await this.db.creditNoteInvoiceLink.count({
      where: {
        tenant_id: tenantId,
        facture_id: invoiceId,
        avoir: {
          statut: { not: "ANNULEE" }
        }
      }
    });
    return count > 0;
  }

  async hasActivePaymentAllocations(tenantId: string, invoiceId: string): Promise<boolean> {
    const count = await this.db.paymentAllocation.count({
      where: {
        tenant_id: tenantId,
        facture_id: invoiceId,
        statut: "ACTIF"
      }
    });
    return count > 0;
  }

  async cancelValidationAtomic(params: CancelValidationAtomicParams): Promise<InvoiceRecord> {
    return this.db.$transaction(async (tx) => {
      const existing = await tx.salesInvoice.findFirstOrThrow({
        where: { id: params.invoiceId, tenant_id: params.tenantId },
        include: { lignes: true }
      });

      const reopenedOrderReservations: Array<{
        order_depot_id: string | null;
        article_id: string;
        quantite: string;
      }> = [];

      for (const item of params.orderLineQuantities) {
        const orderLine = await tx.salesOrderLine.findFirst({
          where: { id: item.commande_ligne_id, tenant_id: params.tenantId },
          include: { commande: { select: { depot_id: true, statut: true } } }
        });
        if (orderLine) {
          const currentFacturee = tndStringToMillimesBigInt(orderLine.qte_facturee.toFixed(3));
          const nextFacturee =
            currentFacturee > item.quantite_milli ? currentFacturee - item.quantite_milli : 0n;
          await tx.salesOrderLine.update({
            where: { id: orderLine.id },
            data: { qte_facturee: millimesBigIntToTndString(nextFacturee) }
          });

          const matchingDirectLine = existing.lignes.find(
            (l) => l.commande_ligne_id === orderLine.id && !l.bl_ligne_id
          );
          if (
            matchingDirectLine &&
            (orderLine.commande.statut === "EN_COURS" ||
              orderLine.commande.statut === "LIVREE_PARTIELLEMENT")
          ) {
            reopenedOrderReservations.push({
              order_depot_id: orderLine.commande.depot_id ?? null,
              article_id: orderLine.article_id,
              quantite: millimesBigIntToTndString(item.quantite_milli)
            });
          }
        }
      }

      if (params.deliveryNoteLineQuantities && params.deliveryNoteLineQuantities.length > 0) {
        const affectedBlIds = new Set<string>();
        for (const item of params.deliveryNoteLineQuantities) {
          const blLine = await tx.deliveryNoteLine.findFirst({
            where: { id: item.bl_ligne_id, tenant_id: params.tenantId }
          });
          if (blLine) {
            const currentFac = tndStringToMillimesBigInt(blLine.qte_facturee.toFixed(3));
            const nextFac =
              currentFac > item.quantite_milli ? currentFac - item.quantite_milli : 0n;
            await tx.deliveryNoteLine.update({
              where: { id: blLine.id },
              data: { qte_facturee: millimesBigIntToTndString(nextFac) }
            });
            affectedBlIds.add(blLine.bon_livraison_id);
          }
        }

        for (const blId of affectedBlIds) {
          const blLines = await tx.deliveryNoteLine.findMany({
            where: { tenant_id: params.tenantId, bon_livraison_id: blId }
          });
          const anyInvoiced = blLines.some(
            (l) => tndStringToMillimesBigInt(l.qte_facturee.toFixed(3)) > 0n
          );
          await tx.deliveryNote.update({
            where: { id: blId },
            data: {
              statut: anyInvoiced ? "FACTURE_PARTIELLEMENT" : "VALIDE",
              updated_by: params.userId,
              version_lock: { increment: 1 }
            }
          });
        }
      }

      const lockedClients = await tx.$queryRaw<Array<{ encours_consomme_tnd: string }>>`
        SELECT "encours_consomme_tnd"::text
        FROM "ref_client"
        WHERE "id" = ${existing.client_id}::uuid AND "tenant_id" = ${params.tenantId}::uuid
        FOR UPDATE
      `;
      const currentEncours = tndStringToMillimesBigInt(
        lockedClients[0]?.encours_consomme_tnd ?? "0.000"
      );
      const rawNextEncours =
        currentEncours -
        params.net_a_payer_millimes +
        params.invoicedOrderTtcMillimes +
        (params.invoicedDirectBlTtcMillimes ?? 0n);
      const nextEncours = rawNextEncours < 0n ? 0n : rawNextEncours;

      await tx.customer.update({
        where: { id: existing.client_id },
        data: { encours_consomme_tnd: millimesBigIntToTndString(nextEncours) }
      });

      await tx.paymentSchedule.deleteMany({
        where: { tenant_id: params.tenantId, facture_id: params.invoiceId }
      });

      if (params.onInTx) {
        await params.onInTx(tx, {
          stockMouvementGenere: existing.stock_mouvement_genere,
          reopenedOrderReservations
        });
      }

      const updated = await tx.salesInvoice.update({
        where: { id: params.invoiceId },
        data: {
          statut_facture: "EN_COURS",
          statut_reglement: "NON_REGLEE",
          stock_mouvement_genere: false,
          montant_avoirs_tnd: "0.000",
          montant_regle_tnd: "0.000",
          reliquat_tnd: "0.000",
          validated_by: null,
          validated_at: null,
          motif_annulation_validation: params.motif,
          updated_by: params.userId,
          version_lock: { increment: 1 }
        },
        include: invoiceInclude
      });

      return mapInvoice(updated);
    });
  }

  async findDeliveryNotesForInvoicing(
    tenantId: string,
    deliveryNoteIds: string[]
  ): Promise<DeliveryNoteForInvoicingRecord[]> {
    const rows = await this.db.deliveryNote.findMany({
      where: {
        tenant_id: tenantId,
        id: { in: deliveryNoteIds }
      },
      include: {
        lignes: {
          orderBy: { ordre: "asc" },
          include: {
            commande_ligne: {
              select: {
                commande_id: true,
                commande: {
                  select: {
                    numero_commande: true,
                    reference_bc_client: true
                  }
                }
              }
            }
          }
        }
      }
    });

    return rows.map((row) => ({
      id: row.id,
      tenant_id: row.tenant_id,
      numero_bl: row.numero_bl,
      type_document: row.type_document,
      commande_id: row.commande_id,
      client_id: row.client_id,
      secteur_zone_id: row.secteur_zone_id,
      date_livraison: row.date_livraison,
      statut: row.statut,
      lignes: row.lignes.map((l) => ({
        id: l.id,
        bon_livraison_id: l.bon_livraison_id,
        commande_ligne_id: l.commande_ligne_id,
        commande_id: l.commande_ligne?.commande_id ?? row.commande_id,
        numero_commande: l.commande_ligne?.commande.numero_commande ?? null,
        reference_bc_client: l.commande_ligne?.commande.reference_bc_client ?? null,
        ordre: l.ordre,
        article_id: l.article_id,
        code_article_snapshot: l.code_article_snapshot,
        designation_snapshot_fr: l.designation_snapshot_fr,
        designation_snapshot_ar: l.designation_snapshot_ar,
        designation_complementaire: l.designation_complementaire,
        unite_code_snapshot: l.unite_code_snapshot,
        qte_livree: l.qte_livree.toFixed(3),
        qte_facturee: l.qte_facturee.toFixed(3),
        prix_unitaire_ht: l.prix_unitaire_ht.toFixed(3),
        tarif_source: l.tarif_source,
        tarif_source_id: l.tarif_source_id,
        discount_type: l.discount_type,
        taux_remise_pct: l.taux_remise_pct.toFixed(2),
        remise_fixe_tnd: l.remise_fixe_tnd.toFixed(3),
        soumis_fodec: l.soumis_fodec,
        tva_id: l.tva_id,
        montant_ttc: l.montant_ttc.toFixed(3)
      }))
    }));
  }

  async getUninvoicedDeliveredQtyByOrderLine(
    tenantId: string,
    orderId: string
  ): Promise<Map<string, bigint>> {
    const blLines = await this.db.deliveryNoteLine.findMany({
      where: {
        tenant_id: tenantId,
        commande_ligne_id: { not: null },
        commande_ligne: {
          tenant_id: tenantId,
          commande_id: orderId
        },
        bon_livraison: {
          tenant_id: tenantId,
          statut: { in: ["VALIDE", "FACTURE_PARTIELLEMENT"] }
        }
      },
      select: {
        commande_ligne_id: true,
        qte_livree: true,
        qte_facturee: true
      }
    });

    const result = new Map<string, bigint>();
    for (const l of blLines) {
      if (!l.commande_ligne_id) continue;
      const liv = tndStringToMillimesBigInt(l.qte_livree.toFixed(3));
      const fac = tndStringToMillimesBigInt(l.qte_facturee.toFixed(3));
      const uninvoiced = liv > fac ? liv - fac : 0n;
      if (uninvoiced > 0n) {
        result.set(l.commande_ligne_id, (result.get(l.commande_ligne_id) ?? 0n) + uninvoiced);
      }
    }
    return result;
  }

  async findUninvoicedDeliveryNoteLinesForOrder(
    tenantId: string,
    orderId: string
  ): Promise<UninvoicedDeliveryNoteLineForOrderRecord[]> {
    const blLines = await this.db.deliveryNoteLine.findMany({
      where: {
        tenant_id: tenantId,
        commande_ligne_id: { not: null },
        commande_ligne: {
          tenant_id: tenantId,
          commande_id: orderId
        },
        bon_livraison: {
          tenant_id: tenantId,
          statut: { in: ["VALIDE", "FACTURE_PARTIELLEMENT"] }
        }
      },
      include: {
        bon_livraison: {
          select: {
            id: true,
            numero_bl: true,
            type_document: true,
            date_livraison: true,
            secteur_zone_id: true
          }
        },
        commande_ligne: {
          select: {
            commande_id: true,
            commande: {
              select: {
                numero_commande: true,
                reference_bc_client: true
              }
            }
          }
        }
      },
      orderBy: [
        { bon_livraison: { date_livraison: "asc" } },
        { bon_livraison: { numero_bl: "asc" } },
        { ordre: "asc" }
      ]
    });

    const result: UninvoicedDeliveryNoteLineForOrderRecord[] = [];
    for (const l of blLines) {
      const liv = tndStringToMillimesBigInt(l.qte_livree.toFixed(3));
      const fac = tndStringToMillimesBigInt(l.qte_facturee.toFixed(3));
      if (liv <= fac) continue;

      result.push({
        id: l.id,
        bon_livraison_id: l.bon_livraison_id,
        numero_bl: l.bon_livraison.numero_bl,
        type_document: l.bon_livraison.type_document,
        date_livraison: l.bon_livraison.date_livraison,
        secteur_zone_id: l.bon_livraison.secteur_zone_id,
        commande_ligne_id: l.commande_ligne_id,
        commande_id: l.commande_ligne?.commande_id ?? orderId,
        numero_commande: l.commande_ligne?.commande.numero_commande ?? null,
        reference_bc_client: l.commande_ligne?.commande.reference_bc_client ?? null,
        ordre: l.ordre,
        article_id: l.article_id,
        code_article_snapshot: l.code_article_snapshot,
        designation_snapshot_fr: l.designation_snapshot_fr,
        designation_snapshot_ar: l.designation_snapshot_ar,
        designation_complementaire: l.designation_complementaire,
        unite_code_snapshot: l.unite_code_snapshot,
        qte_livree: l.qte_livree.toFixed(3),
        qte_facturee: l.qte_facturee.toFixed(3),
        prix_unitaire_ht: l.prix_unitaire_ht.toFixed(3),
        tarif_source: l.tarif_source,
        tarif_source_id: l.tarif_source_id,
        discount_type: l.discount_type,
        taux_remise_pct: l.taux_remise_pct.toFixed(2),
        remise_fixe_tnd: l.remise_fixe_tnd.toFixed(3),
        soumis_fodec: l.soumis_fodec,
        tva_id: l.tva_id,
        montant_ttc: l.montant_ttc.toFixed(3)
      });
    }
    return result;
  }

  async findOrderLinesByIds(
    tenantId: string,
    orderLineIds: string[]
  ): Promise<OrderLineForInvoicingLookupRecord[]> {
    if (orderLineIds.length === 0) return [];
    const rows = await this.db.salesOrderLine.findMany({
      where: {
        tenant_id: tenantId,
        id: { in: orderLineIds }
      },
      include: {
        commande: {
          select: {
            id: true,
            numero_commande: true,
            reference_bc_client: true
          }
        }
      }
    });

    return rows.map((row) => ({
      id: row.id,
      commande_id: row.commande.id,
      numero_commande: row.commande.numero_commande,
      reference_bc_client: row.commande.reference_bc_client,
      qte_commandee: row.qte_commandee.toFixed(3),
      qte_facturee: row.qte_facturee.toFixed(3),
      qte_soldee: row.qte_soldee.toFixed(3),
      montant_ttc: row.montant_ttc.toFixed(3)
    }));
  }

  async isBlRequiredForGoods(tenantId: string): Promise<boolean> {
    const param = await this.db.generalParameter.findFirst({
      where: { tenant_id: tenantId, code: "BL_OBLIGATOIRE_POUR_BIENS" },
      select: { valeur_string: true }
    });
    return param?.valeur_string?.toLowerCase() === "true" || param?.valeur_string === "1";
  }

  async findGoodsArticleIds(tenantId: string, articleIds: string[]): Promise<Set<string>> {
    if (articleIds.length === 0) return new Set();
    const rows = await this.db.articleService.findMany({
      where: {
        tenant_id: tenantId,
        id: { in: articleIds }
      },
      select: {
        id: true,
        famille: { select: { nature: { select: { code: true } } } }
      }
    });
    const goodsCodes = new Set(["BIEN", "MARCHANDISE", "PRODUIT_FINI", "MATERIEL"]);
    const result = new Set<string>();
    for (const r of rows) {
      if (goodsCodes.has(r.famille.nature.code.toUpperCase())) {
        result.add(r.id);
      }
    }
    return result;
  }

  async findQuoteForInvoicing(
    tenantId: string,
    quoteId: string
  ): Promise<QuoteForInvoicingRecord | null> {
    const row = await this.db.salesQuote.findFirst({
      where: { tenant_id: tenantId, id: quoteId },
      include: {
        lignes: {
          orderBy: { ordre: "asc" }
        }
      }
    });
    if (!row) return null;
    return {
      id: row.id,
      tenant_id: row.tenant_id,
      numero_devis: row.numero_devis,
      version_num: row.version_num,
      client_id: row.client_id,
      date_devis: row.date_devis,
      date_expiration: row.date_expiration,
      expiration_debloquee: row.expiration_debloquee,
      modalite_paiement_id: row.modalite_paiement_id,
      statut: row.statut,
      notes: row.notes,
      lignes: row.lignes.map((l) => ({
        id: l.id,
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
        tva_id: l.tva_id
      }))
    };
  }

  async createFromQuoteAtomic(data: CreateInvoiceData, quoteId: string): Promise<InvoiceRecord> {
    return this.db.$transaction(async (tx) => {
      // 1. Lock quote row for update
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "com_devis"
        WHERE "id" = ${quoteId}::uuid AND "tenant_id" = ${data.tenant_id}::uuid
        FOR UPDATE
      `;

      const quoteLines = await tx.salesQuoteLine.findMany({
        where: { tenant_id: data.tenant_id, devis_id: quoteId },
        select: { id: true, quantite: true, qte_commandee: true, qte_facturee_directe: true }
      });

      const lineStateMap = new Map(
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
      for (const fl of data.lignes) {
        if (!fl.devis_ligne_id) continue;
        const st = lineStateMap.get(fl.devis_ligne_id);
        if (!st) {
          throw new AppError(400, "VALIDATION_ERROR", "Ligne de devis introuvable");
        }
        const addQty = tndStringToMillimesBigInt(fl.quantite);
        const nextConsumed =
          st.qte_commandee +
          st.qte_facturee_directe +
          (increments.get(fl.devis_ligne_id) ?? 0n) +
          addQty;
        if (nextConsumed > st.quantite) {
          throw new AppError(
            400,
            "ERR-FAC-EXCEEDS-QUOTE",
            "La quantité facturée dépasse le reliquat disponible sur le devis"
          );
        }
        increments.set(fl.devis_ligne_id, (increments.get(fl.devis_ligne_id) ?? 0n) + addQty);
      }

      for (const [quoteLineId, addQty] of increments.entries()) {
        const st = lineStateMap.get(quoteLineId)!;
        const nextDirectInvoiced = st.qte_facturee_directe + addQty;
        st.qte_facturee_directe = nextDirectInvoiced;
        await tx.salesQuoteLine.update({
          where: { id: quoteLineId },
          data: { qte_facturee_directe: millimesBigIntToTndString(nextDirectInvoiced) }
        });
      }

      const allFullyConverted =
        quoteLines.length > 0 &&
        quoteLines.every((ql) => {
          const st = lineStateMap.get(ql.id)!;
          return st.qte_commandee + st.qte_facturee_directe >= st.quantite;
        });

      const nextQuoteStatus: QuoteStatus = allFullyConverted
        ? "CONVERTI"
        : "CONVERTI_PARTIELLEMENT";

      await tx.salesQuote.update({
        where: { id: quoteId, tenant_id: data.tenant_id },
        data: {
          statut: nextQuoteStatus,
          updated_by: data.user_id,
          version_lock: { increment: 1 }
        }
      });

      const created = await tx.salesInvoice.create({
        data: {
          tenant_id: data.tenant_id,
          reference_facture: data.reference_facture,
          has_legal_number: false,
          exercice_comptable: data.exercice_comptable,
          devis_id: quoteId,
          commande_id: null,
          valant_bl: data.valant_bl ?? false,
          client_id: data.client_id,
          depot_id: data.depot_id ?? null,
          secteur_zone_id: data.secteur_zone_id,
          modalite_paiement_id: data.modalite_paiement_id,
          formule_penalite_id: data.formule_penalite_id,
          date_facture: data.date_facture,
          date_echeance: data.date_echeance,
          nb_jours_retard_penalite: data.nb_jours_retard_penalite,
          penalite_calculee_tnd: data.penalite_calculee_tnd,
          penalite_appliquee_tnd: data.penalite_appliquee_tnd,
          penalite_surchargee: data.penalite_surchargee,
          penalite_motif_surcharge: data.penalite_motif_surcharge,
          montant_brut_ht: data.montant_brut_ht,
          total_remise: data.total_remise,
          montant_ht: data.montant_ht,
          montant_fodec: data.montant_fodec,
          total_base_tva: data.total_base_tva,
          montant_tva: data.montant_tva,
          total_tva_suspendue: data.total_tva_suspendue,
          timbre_fiscal_applique: data.timbre_fiscal_applique,
          timbre_fiscal: data.timbre_fiscal,
          montant_ttc: data.montant_ttc,
          net_a_payer_ttc: data.net_a_payer_ttc,
          montant_avoirs_tnd: "0.000",
          montant_regle_tnd: "0.000",
          reliquat_tnd: "0.000",
          vat_suspension_applied: data.vat_suspension_applied,
          vat_suspension_cert_snapshot: data.vat_suspension_cert_snapshot,
          vat_suspension_po_snapshot: data.vat_suspension_po_snapshot,
          montant_lettres_fr: data.montant_lettres_fr,
          montant_lettres_ar: data.montant_lettres_ar,
          ventilation_tva_json: data.ventilation_tva_json as Prisma.InputJsonValue,
          client_snapshot_json: data.client_snapshot_json as Prisma.InputJsonValue,
          tenant_snapshot_json: data.tenant_snapshot_json as Prisma.InputJsonValue,
          notes: data.notes,
          statut_facture: "EN_COURS",
          statut_reglement: "NON_REGLEE",
          created_by: data.user_id,
          updated_by: data.user_id,
          lignes: {
            create: data.lignes.map((line) => ({
              tenant_id: data.tenant_id,
              devis_ligne_id: line.devis_ligne_id ?? null,
              commande_ligne_id: line.commande_ligne_id,
              bl_ligne_id: line.bl_ligne_id ?? null,
              ordre: line.ordre,
              article_id: line.article_id,
              code_article_snapshot: line.code_article_snapshot,
              designation_snapshot_fr: line.designation_snapshot_fr,
              designation_snapshot_ar: line.designation_snapshot_ar,
              designation_complementaire: line.designation_complementaire,
              unite_code_snapshot: line.unite_code_snapshot,
              quantite: line.quantite,
              prix_unitaire_ht: line.prix_unitaire_ht,
              prix_verrouille: line.prix_verrouille,
              tarif_source: line.tarif_source,
              tarif_source_id: line.tarif_source_id,
              discount_type: line.discount_type,
              taux_remise_pct: line.taux_remise_pct,
              remise_fixe_tnd: line.remise_fixe_tnd,
              remise_depasse_plafond: line.remise_depasse_plafond,
              soumis_fodec: line.soumis_fodec,
              tva_id: line.tva_id,
              tva_code_snapshot: line.tva_code_snapshot,
              taux_tva_theorique: line.taux_tva_theorique,
              taux_tva_effectif: line.taux_tva_effectif,
              brut_ht: line.brut_ht,
              montant_remise: line.montant_remise,
              net_ht: line.net_ht,
              montant_fodec: line.montant_fodec,
              base_tva: line.base_tva,
              montant_tva: line.montant_tva,
              montant_ttc: line.montant_ttc
            }))
          }
        },
        include: invoiceInclude
      });

      return mapInvoice(created);
    });
  }
}
