import type {
  InvoiceLinkedPaymentItem,
  LinkedDocumentsGroup
} from "../../lib/document-links.js";

export type QuoteStatus =
  | "EN_COURS"
  | "EN_VALIDATION"
  | "VALIDE"
  | "REJETE"
  | "EXPIRE"
  | "CONVERTI_PARTIELLEMENT"
  | "CONVERTI";

export type TariffSource =
  | "FICHE_CLIENT"
  | "FICHE_CATEGORIE"
  | "FICHE_GLOBAL"
  | "TARIF_ENTITE_CAT"
  | "TARIF_ENTITE"
  | "TARIF_CAT"
  | "TARIF_GLOBAL"
  | "MANUEL";

export type LineDiscountType = "NONE" | "PERCENT" | "FIXED";
export type VatSuspensionStatus = "NONE" | "VALID" | "EXPIRED" | "NOT_YET_VALID";

export interface LinkedArticleResolution {
  article_id: string;
  code: string;
  designation_fr: string;
  designation_ar: string | null;
  prix_unitaire_ht: string | null;
}

export interface SalesPricingResolveRequest {
  client_id: string;
  article_id: string;
  date_document: string;
  quantite: string;
}

export interface SalesPricingResolveResponse {
  prix_resolu: boolean;
  tarif_source: TariffSource;
  tarif_source_id: string | null;
  prix_unitaire_ht: string | null;
  taux_remise_pct: string;
  remise_max_pct: string | null;
  prix_verrouille_facture: boolean;
  soumis_fodec: boolean;
  tva_id: string;
  tva_code: string;
  taux_tva: string;
  vat_suspension_status: VatSuspensionStatus;
  designation_fr: string;
  designation_ar: string | null;
  unite_code: string;
  elements_lies: LinkedArticleResolution[];
}

export interface VatBreakdownItemDto {
  vat_code: string;
  theoretical_vat_rate_bps: number;
  effective_vat_rate_bps: number;
  vat_base_tnd: string;
  vat_tnd: string;
  theoretical_vat_tnd: string;
}

export interface SalesQuoteLineDto {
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
  qte_facturee_directe?: string;
  qte_reliquat: string;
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

export interface SalesQuoteVersionDto {
  id: string;
  numero_devis: string;
  version_num: number;
  statut: QuoteStatus;
  date_devis: string;
  total_ttc: string;
  created_at: string;
}

export interface SalesQuoteConvertedOrderDto {
  id: string;
  numero_commande: string;
  reference_bc_client: string | null;
  date_commande: string;
  statut: OrderStatus;
  total_ttc: string;
}

export interface SalesQuoteDto {
  id: string;
  tenant_id: string;
  numero_devis: string;
  version_num: number;
  parent_devis_id: string | null;
  client_id: string;
  date_devis: string;
  duree_validite_jours: number;
  date_expiration: string;
  date_livraison_prevue: string;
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
  validated_at: string | null;
  expiration_debloquee: boolean;
  debloque_expiration_par: string | null;
  debloque_expiration_at: string | null;
  motif_deblocage_expiration: string | null;
  is_expired: boolean;
  notes: string | null;
  total_brut_ht: string;
  total_remise: string;
  total_net_ht: string;
  total_fodec: string;
  total_base_tva: string;
  total_tva: string;
  total_tva_suspendue: string;
  total_ttc: string;
  vat_breakdown: VatBreakdownItemDto[];
  vat_suspension_status: VatSuspensionStatus;
  client?: {
    id: string;
    code_client: string;
    raison_sociale: string;
    matricule_fiscal: string;
    adresse: string;
    telephone: string;
    niveau_risque: string;
    encours_autorise_tnd: string;
    encours_consomme_tnd: string;
    exonere_tva: boolean;
    fodec_exempt: boolean;
    stamp_duty_exempt: boolean;
    vat_suspension_cert_number: string | null;
    vat_suspension_po_ref: string | null;
    vat_suspension_valid_from: string | null;
    vat_suspension_valid_until: string | null;
  };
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
  lignes: SalesQuoteLineDto[];
  commandes: SalesQuoteConvertedOrderDto[];
  versions?: SalesQuoteVersionDto[];
  documentsLies?: LinkedDocumentsGroup;
  created_at: string;
  updated_at: string;
  version_lock: number;
}

export interface SalesQuoteKpisDto {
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

export interface PaginatedSalesQuotesResponse {
  data: SalesQuoteDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
  kpis: SalesQuoteKpisDto;
}

export interface SalesQuoteLinePayload {
  article_id: string;
  designation_complementaire?: string | null;
  quantite: string;
  prix_unitaire_ht?: string;
  discount_type: LineDiscountType;
  taux_remise_pct: number;
  remise_fixe_tnd?: string;
  tva_id?: string;
}

export interface CreateSalesQuotePayload {
  client_id: string;
  date_devis: string;
  duree_validite_jours: number;
  date_livraison_prevue: string;
  modalite_paiement_id: string;
  convertir_fiche_tarif: boolean;
  notes?: string | null;
  lignes: SalesQuoteLinePayload[];
}

export interface UpdateSalesQuotePayload {
  date_devis?: string;
  duree_validite_jours?: number;
  date_livraison_prevue?: string;
  modalite_paiement_id?: string;
  convertir_fiche_tarif?: boolean;
  notes?: string | null;
  lignes?: SalesQuoteLinePayload[];
  version_lock?: number;
}

export type OrderStatus =
  | "EN_COURS"
  | "BLOQUEE_ENCOURS"
  | "LIVREE_PARTIELLEMENT"
  | "LIVREE"
  | "SOLDEE"
  | "EN_ANNULATION"
  | "ANNULEE";

export interface DuplicateOrderAlertDto {
  commande_id: string;
  numero_commande: string;
  article_id: string;
  code_article: string;
  qte_restante: string;
}

export interface SalesOrderLineDto {
  id: string;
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
  qte_reliquat: string;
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

export interface SalesOrderDto {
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
  date_commande: string;
  date_livraison_prevue: string;
  modalite_paiement_id: string;
  responsable_suivi_id: string;
  formule_penalite_id: string | null;
  statut: OrderStatus;
  statut_avant_annulation: OrderStatus | null;
  est_bloquee_encours: boolean;
  depassement_encours_tnd: string | null;
  debloquee_par_user_id: string | null;
  debloquee_at: string | null;
  motif_deblocage: string | null;
  motif_solde_annul_id: string | null;
  demandeur_annulation_id: string | null;
  valideur_annulation_id: string | null;
  commentaire_cycle: string | null;
  commandes_doublons: DuplicateOrderAlertDto[];
  notes: string | null;
  total_brut_ht: string;
  total_remise: string;
  total_net_ht: string;
  total_fodec: string;
  total_base_tva: string;
  total_tva: string;
  total_tva_suspendue: string;
  total_ttc: string;
  vat_breakdown: VatBreakdownItemDto[];
  vat_suspension_status: VatSuspensionStatus;
  devis?: {
    id: string;
    numero_devis: string;
    version_num: number;
  } | null;
  client?: {
    id: string;
    code_client: string;
    raison_sociale: string;
    matricule_fiscal: string;
    adresse: string;
    telephone: string;
    niveau_risque: string;
    statut: string;
    encours_autorise_tnd: string;
    encours_consomme_tnd: string;
    exonere_tva: boolean;
    fodec_exempt: boolean;
    stamp_duty_exempt: boolean;
    vat_suspension_cert_number: string | null;
    vat_suspension_po_ref: string | null;
    vat_suspension_valid_from: string | null;
    vat_suspension_valid_until: string | null;
  };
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
  lignes: SalesOrderLineDto[];
  billing_summary?: {
    delivered_pct: number;
    uninvoiced_delivery_notes: Array<{
      id: string;
      numero_bl: string;
      date_livraison: string;
    }>;
    has_uninvoiced_delivered_lines: boolean;
    has_direct_remaining_lines: boolean;
  };
  documentsLies?: LinkedDocumentsGroup;
  created_at: string;
  updated_at: string;
  version_lock: number;
}

export interface SalesOrderKpisDto {
  total_count: number;
  en_cours_count: number;
  bloquees_encours_count: number;
  livrees_part_count: number;
  en_annulation_count: number;
  soldees_annulees_count: number;
  montant_en_cours_tnd: string;
  montant_mois_tnd: string;
}

export interface PaginatedSalesOrdersResponse {
  data: SalesOrderDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
  kpis: SalesOrderKpisDto;
}

export interface CreateSalesOrderPayload {
  client_id: string;
  depot_id?: string | null;
  reference_bc_client?: string | null;
  date_commande: string;
  date_livraison_prevue: string;
  modalite_paiement_id: string;
  formule_penalite_id?: string | null;
  notes?: string | null;
  lignes: SalesQuoteLinePayload[];
}

export interface ConvertQuoteToOrderPayload {
  reference_bc_client?: string | null;
  date_commande?: string;
  lines?: Array<{
    devisLigneId: string;
    quantite: number;
  }>;
}

export interface UpdateSalesOrderPayload {
  depot_id?: string | null;
  reference_bc_client?: string | null;
  date_livraison_prevue?: string;
  modalite_paiement_id?: string;
  formule_penalite_id?: string | null;
  notes?: string | null;
  lignes?: SalesQuoteLinePayload[];
  version_lock?: number;
}

// ============================================================================
// Sales Invoices (Lot 3)
// ============================================================================

export type InvoiceStatus =
  | "EN_COURS"
  | "EN_VALIDATION"
  | "VALIDEE"
  | "ANNULEE"
  | "ANNULEE_PAR_AVOIR";

export type PaymentSettlementStatus =
  | "NON_REGLEE"
  | "REGLEE_PARTIELLEMENT"
  | "REGLEE_TOTALEMENT"
  | "ANNULEE_PAR_AVOIR";

export type PaymentScheduleStatus =
  | "EN_ATTENTE"
  | "REGLEE_PARTIELLEMENT"
  | "REGLEE"
  | "ANNULEE";

export interface SalesInvoiceLineDto {
  id: string;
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
  qte_commandee: string;
  qte_facturee_directe?: string;
  qte_reliquat: string;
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

export interface PaymentScheduleDto {
  id: string;
  numero_tranche: number;
  pourcentage: string;
  date_echeance: string;
  montant_tnd: string;
  montant_regle_tnd: string;
  statut: PaymentScheduleStatus;
}

export interface InvoiceCreditNoteLinkDto {
  id: string;
  avoir_id: string;
  reference_avoir: string;
  date_avoir: string;
  type_avoir: CreditNoteType;
  statut: CreditNoteStatus;
  montant_impute_tnd: string;
}

export interface InvoicePaymentTermSummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  nb_jours: number;
  fin_de_mois: boolean;
  nb_echeances: number;
  tranches_json: Array<{ pct: number; jours: number }>;
}

export interface InvoicePenaltyFormulaSummary {
  id: string;
  code: string;
  intitule: string;
  expression: string;
  taux_fixe_pct: string;
  plafond_pct: string;
  jours_franchise: number;
  modifiable_facture: boolean;
}

export interface SalesStockWarningDto {
  code: "WARN-STK-NEGATIVE-STOCK";
  article_id: string;
  depot_id: string;
  stock_apres: string;
}

export interface SalesInvoiceDto {
  id: string;
  tenant_id: string;
  reference_facture: string;
  has_legal_number: boolean;
  exercice_comptable: number;
  devis_id: string | null;
  commande_id: string | null;
  valant_bl: boolean;
  client_id: string;
  depot_id?: string | null;
  depot?: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  } | null;
  stock_mouvement_genere?: boolean;
  warnings?: SalesStockWarningDto[];
  secteur_zone_id: string;
  modalite_paiement_id: string;
  formule_penalite_id: string | null;
  date_facture: string;
  date_echeance: string;
  est_echue: boolean;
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
  ventilation_tva: VatBreakdownItemDto[];
  client_snapshot: {
    code_client: string;
    raison_sociale: string;
    matricule_fiscal: string;
    registre_rne: string | null;
    adresse: string;
    telephone: string;
    email_facturation: string;
    exonere_tva: boolean;
    fodec_exempt: boolean;
    stamp_duty_exempt: boolean;
    vat_suspension_cert_number: string | null;
    vat_suspension_po_ref: string | null;
    vat_suspension_valid_from: string | null;
    vat_suspension_valid_until: string | null;
  };
  notes: string | null;
  statut_facture: InvoiceStatus;
  statut_reglement: PaymentSettlementStatus;
  validated_by: string | null;
  validated_at: string | null;
  motif_annulation_validation: string | null;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  version_lock: number;
  devis?: {
    id: string;
    numero_devis: string;
    version_num: number;
  } | null;
  commande?: {
    id: string;
    numero_commande: string;
    reference_bc_client?: string | null;
    statut: OrderStatus;
  } | null;
  commandes_liees?: Array<{
    id: string;
    numero_commande: string;
    reference_bc_client?: string | null;
    statut: OrderStatus;
  }>;
  references_bc_client?: string[];
  client?: {
    id: string;
    code_client: string;
    raison_sociale: string;
    matricule_fiscal: string;
    adresse: string;
    telephone: string;
    email_facturation: string;
    statut: string;
    encours_autorise_tnd: string;
    encours_consomme_tnd: string;
    exonere_tva: boolean;
    fodec_exempt: boolean;
    stamp_duty_exempt: boolean;
    vat_suspension_cert_number: string | null;
    vat_suspension_po_ref: string | null;
    vat_suspension_valid_from: string | null;
    vat_suspension_valid_until: string | null;
  };
  modalite_paiement?: InvoicePaymentTermSummary;
  formule_penalite?: InvoicePenaltyFormulaSummary | null;
  lignes: SalesInvoiceLineDto[];
  echeancier: PaymentScheduleDto[];
  avoirs?: InvoiceCreditNoteLinkDto[];
  delivery_notes?: Array<{
    bon_livraison_id: string;
    numero_bl: string;
    type_document: DeliveryNoteType;
    date_livraison: string;
  }>;
  reglementsLies?: InvoiceLinkedPaymentItem[];
  documentsLies?: LinkedDocumentsGroup;
}

export interface SalesInvoiceKpisDto {
  en_cours_count: number;
  en_validation_count: number;
  ca_valide_mois_ttc: string;
  reliquat_impaye_echu_tnd: string;
  annulees_par_avoir_count: number;
}

export interface PaginatedSalesInvoicesResponse {
  data: SalesInvoiceDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
  kpis: SalesInvoiceKpisDto;
}

export interface SalesInvoiceLinePayload extends SalesQuoteLinePayload {
  devis_ligne_id?: string | null;
  commande_ligne_id?: string | null;
  include_linked_elements?: boolean;
}

export interface CreateSalesInvoicePayload {
  client_id: string;
  depot_id?: string | null;
  date_facture: string;
  modalite_paiement_id: string;
  formule_penalite_id?: string | null;
  nb_jours_retard_penalite?: number;
  penalite_appliquee_tnd?: string;
  penalite_motif_surcharge?: string | null;
  valant_bl?: boolean;
  notes?: string | null;
  lignes: SalesInvoiceLinePayload[];
}

export type InvoiceFromOrderMode = "DELIVERED_ONLY" | "ORDER_REMAINING";

export interface CreateInvoiceFromOrderPayload {
  mode?: InvoiceFromOrderMode;
  date_facture?: string;
  modalite_paiement_id?: string;
  formule_penalite_id?: string | null;
  nb_jours_retard_penalite?: number;
  valant_bl?: boolean;
  notes?: string | null;
  lignes?: Array<{
    commande_ligne_id: string;
    quantite: string;
    designation_complementaire?: string | null;
  }>;
}

export interface CreateInvoiceFromQuotePayload {
  date_facture?: string;
  modalite_paiement_id?: string;
  valant_bl?: boolean;
  notes?: string | null;
  lignes?: Array<{
    devis_ligne_id: string;
    quantite: string;
    designation_complementaire?: string | null;
  }>;
}

export interface UpdateSalesInvoicePayload {
  depot_id?: string | null;
  date_facture?: string;
  modalite_paiement_id?: string;
  formule_penalite_id?: string | null;
  nb_jours_retard_penalite?: number;
  penalite_appliquee_tnd?: string | null;
  penalite_motif_surcharge?: string | null;
  valant_bl?: boolean;
  notes?: string | null;
  lignes?: SalesInvoiceLinePayload[];
  version_lock?: number;
}

// ============================================================================
// Sales Credit Notes (Lot 4)
// ============================================================================

export type CreditNoteType = "FULL" | "PARTIAL";
export type CreditNoteNature = "QUANTITATIF" | "FINANCIER";
export type CreditNoteStatus = "EN_COURS" | "EN_VALIDATION" | "VALIDEE" | "ANNULEE";

export interface SalesCreditNoteLineDto {
  id: string;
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
  qte_commandee: string;
  qte_facturee_directe?: string;
  qte_reliquat: string;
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

export interface CreditNoteLinkedDeliveryNoteDto {
  id: string;
  numero_bl: string;
  date_livraison: string;
  statut: DeliveryNoteStatus;
  type_document: DeliveryNoteType;
}

export interface CreditNoteLinkedOrderDto {
  id: string;
  numero_commande: string;
  reference_bc_client: string | null;
  statut: OrderStatus;
}

export interface CreditNoteLinkedQuoteDto {
  id: string;
  numero_devis: string;
  version_num: number;
  statut: QuoteStatus;
}

export interface CreditNoteInvoiceLinkDto {
  id: string;
  facture_id: string;
  montant_impute_tnd: string;
  reference_facture: string | null;
  date_facture: string | null;
  montant_ttc: string | null;
  net_a_payer_ttc: string | null;
  reliquat_tnd: string | null;
  statut_facture: InvoiceStatus | null;
  statut_reglement: PaymentSettlementStatus | null;
  has_reopenable_source?: boolean;
  delivery_notes?: CreditNoteLinkedDeliveryNoteDto[];
  orders?: CreditNoteLinkedOrderDto[];
  quotes?: CreditNoteLinkedQuoteDto[];
}

export interface SalesCreditNoteDto {
  id: string;
  tenant_id: string;
  reference_avoir: string;
  has_legal_number: boolean;
  exercice_comptable: number;
  client_id: string;
  client: {
    id: string;
    code_client: string;
    raison_sociale: string;
    matricule_fiscal: string;
    encours_autorise_tnd: string;
    encours_consomme_tnd: string;
  };
  type_avoir: CreditNoteType;
  nature_avoir: CreditNoteNature;
  date_avoir: string;
  motif_id: string;
  motif: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  };
  commentaire_motif: string | null;
  rembourser_timbre: boolean;
  reintegrer_stock?: boolean;
  reintegrerStock?: boolean;
  depot_id?: string | null;
  depot?: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  } | null;
  stock_mouvement_genere?: boolean;
  reouvrir_source_pour_refacturation: boolean;
  reouvrirSourcePourRefacturation?: boolean;
  sources_reouvertes?: boolean;
  sources_reouvertes_at?: string | null;
  sources_reouvertes_par?: string | null;
  motif_reouverture_sources?: string | null;
  canReopenSources?: boolean;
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
  ventilation_tva: VatBreakdownItemDto[];
  client_snapshot: SalesInvoiceDto["client_snapshot"];
  notes: string | null;
  statut: CreditNoteStatus;
  validated_by: string | null;
  validated_at: string | null;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  version_lock: number;
  lignes: SalesCreditNoteLineDto[];
  factures: CreditNoteInvoiceLinkDto[];
  documentsLies?: LinkedDocumentsGroup;
}

export interface SalesCreditNoteKpisDto {
  en_cours_count: number;
  en_validation_count: number;
  total_valides_mois_tnd: string;
  full_count: number;
  partial_count: number;
}

export interface PaginatedSalesCreditNotesResponse {
  data: SalesCreditNoteDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  kpis: SalesCreditNoteKpisDto;
}

export interface CreditNoteAllocationPayload {
  facture_id: string;
  montant_impute_tnd: string;
}

export interface CreditNoteLinePayload {
  facture_id?: string | null;
  facture_ligne_id?: string | null;
  article_id?: string | null;
  code_article_snapshot?: string;
  designation_snapshot_fr?: string;
  designation_snapshot_ar?: string | null;
  designation_complementaire?: string | null;
  unite_code_snapshot?: string;
  quantite: string;
  prix_unitaire_ht: string;
  discount_type?: LineDiscountType;
  taux_remise_pct?: string;
  remise_fixe_tnd?: string;
  soumis_fodec?: boolean;
  tva_id: string;
}

export interface CreateSalesCreditNotePayload {
  client_id: string;
  date_avoir: string;
  type_avoir: CreditNoteType;
  nature_avoir: CreditNoteNature;
  motif_id: string;
  commentaire_motif?: string | null;
  rembourser_timbre?: boolean;
  reintegrer_stock?: boolean;
  reintegrerStock?: boolean;
  depot_id?: string | null;
  depotId?: string | null;
  reouvrir_source_pour_refacturation?: boolean;
  reouvrirSourcePourRefacturation?: boolean;
  notes?: string | null;
  allocations: CreditNoteAllocationPayload[];
  lignes: CreditNoteLinePayload[];
}

export interface CreateCreditNoteFromInvoicePayload {
  type_avoir?: CreditNoteType;
  nature_avoir?: CreditNoteNature;
  date_avoir?: string;
  motif_id: string;
  commentaire_motif?: string | null;
  rembourser_timbre?: boolean;
  reintegrer_stock?: boolean;
  reintegrerStock?: boolean;
  depot_id?: string | null;
  depotId?: string | null;
  reouvrir_source_pour_refacturation?: boolean;
  reouvrirSourcePourRefacturation?: boolean;
  notes?: string | null;
  lignes?: Array<{
    facture_ligne_id: string;
    quantite: string;
  }>;
}

export interface UpdateSalesCreditNotePayload {
  date_avoir?: string;
  type_avoir?: CreditNoteType;
  nature_avoir?: CreditNoteNature;
  motif_id?: string;
  commentaire_motif?: string | null;
  rembourser_timbre?: boolean;
  reintegrer_stock?: boolean;
  reintegrerStock?: boolean;
  depot_id?: string | null;
  depotId?: string | null;
  reouvrir_source_pour_refacturation?: boolean;
  reouvrirSourcePourRefacturation?: boolean;
  notes?: string | null;
  allocations?: CreditNoteAllocationPayload[];
  lignes?: CreditNoteLinePayload[];
  version_lock?: number;
}

// ============================================================================
// Sales Flow Lot 5 — Delivery Notes & PV de Réception
// ============================================================================

export type DeliveryNoteType = "BON_LIVRAISON" | "PV_RECEPTION";
export type DeliveryNoteStatus =
  | "BROUILLON"
  | "VALIDE"
  | "FACTURE_PARTIELLEMENT"
  | "FACTURE"
  | "ANNULE";

export interface DeliverableOrderLineDto {
  commande_ligne_id: string;
  commande_id: string;
  numero_commande: string;
  reference_bc_client: string | null;
  date_commande: string;
  statut_commande: string;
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
  discount_type: LineDiscountType;
  taux_remise_pct: string;
  remise_fixe_tnd: string;
  soumis_fodec: boolean;
  tva_id: string;
  tva_code_snapshot: string;
  taux_tva_theorique: string;
  taux_tva_effectif: string;
}

export interface DeliveryNoteLineDto {
  id: string;
  ordre: number;
  commande_ligne_id: string | null;
  commande_id?: string | null;
  numero_commande?: string | null;
  reference_bc_client?: string | null;
  article_id: string;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  designation_complementaire: string | null;
  unite_code_snapshot: string;
  qte_livree: string;
  qte_facturee: string;
  qte_restante_a_facturer: string;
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

export interface DeliveryNoteDto {
  id: string;
  tenant_id: string;
  numero_bl: string;
  has_legal_number: boolean;
  exercice_comptable: number;
  type_document: DeliveryNoteType;
  commande_id: string | null;
  commande: {
    id: string;
    numero_commande: string;
    reference_bc_client?: string | null;
    statut: string;
  } | null;
  commandes_liees?: Array<{
    id: string;
    numero_commande: string;
    reference_bc_client?: string | null;
    statut: string;
  }>;
  client_id: string;
  client: {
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
  } | null;
  depot_id?: string | null;
  depot?: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  } | null;
  stock_mouvement_genere?: boolean;
  warnings?: SalesStockWarningDto[];
  secteur_zone_id: string;
  date_livraison: string;
  adresse_livraison: string | null;
  transporteur: string | null;
  immatriculation_vehicule: string | null;
  nom_chauffeur: string | null;
  observations: string | null;
  imprimer_valorise: boolean;
  statut: DeliveryNoteStatus;
  validated_by: string | null;
  validated_at: string | null;
  motif_annulation: string | null;
  cancelled_by: string | null;
  cancelled_at: string | null;
  montant_brut_ht: string;
  total_remise: string;
  montant_ht: string;
  montant_fodec: string;
  total_base_tva: string;
  montant_tva: string;
  total_tva_suspendue: string;
  montant_ttc: string;
  ventilation_tva: VatBreakdownItemDto[];
  client_snapshot: Record<string, unknown>;
  lignes: DeliveryNoteLineDto[];
  factures_liees: Array<{
    facture_id: string;
    reference_facture: string;
    date_facture: string;
    statut_facture: string;
    net_a_payer_ttc: string;
  }>;
  documentsLies?: LinkedDocumentsGroup;
  created_at: string;
  updated_at: string;
  version_lock: number;
}

export interface DeliveryNoteKpisDto {
  nb_brouillons: number;
  nb_valides_a_facturer: number;
  nb_factures_partiels: number;
  nb_factures_mois: number;
  nb_pv_reception: number;
  montant_ht_non_facture_tnd: string;
  montant_ttc_non_facture_tnd: string;
}

export interface PaginatedDeliveryNotesResponse {
  data: DeliveryNoteDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  kpis: DeliveryNoteKpisDto;
}

export interface DeliveryNoteLinePayload {
  article_id: string;
  commande_ligne_id?: string | null;
  designation_complementaire?: string | null;
  qte_livree: string;
  prix_unitaire_ht?: string;
  discount_type?: LineDiscountType;
  taux_remise_pct?: number;
  remise_fixe_tnd?: string;
  tva_id?: string;
  numero_serie_lot?: string | null;
}

export interface CreateDeliveryNotePayload {
  type_document: DeliveryNoteType;
  client_id: string;
  depot_id?: string | null;
  secteur_zone_id?: string;
  date_livraison: string;
  adresse_livraison?: string | null;
  transporteur?: string | null;
  immatriculation_vehicule?: string | null;
  nom_chauffeur?: string | null;
  observations?: string | null;
  imprimer_valorise?: boolean;
  lignes: DeliveryNoteLinePayload[];
}

export interface CreateDeliveryNoteFromOrderPayload {
  type_document?: DeliveryNoteType;
  date_livraison?: string;
  adresse_livraison?: string | null;
  transporteur?: string | null;
  immatriculation_vehicule?: string | null;
  nom_chauffeur?: string | null;
  observations?: string | null;
  imprimer_valorise?: boolean;
  lignes?: Array<{
    commande_ligne_id: string;
    qte_livree: string;
    numero_serie_lot?: string | null;
    designation_complementaire?: string | null;
  }>;
}

export interface UpdateDeliveryNotePayload {
  type_document?: DeliveryNoteType;
  depot_id?: string | null;
  date_livraison?: string;
  adresse_livraison?: string | null;
  transporteur?: string | null;
  immatriculation_vehicule?: string | null;
  nom_chauffeur?: string | null;
  observations?: string | null;
  imprimer_valorise?: boolean;
  lignes?: DeliveryNoteLinePayload[];
  version_lock?: number;
}

export interface CreateInvoiceFromDeliveryNotesPayload {
  deliveryNoteIds: string[];
  dateFacture?: string;
  modalitePaiementId?: string;
  notes?: string | null;
  lignes?: Array<{
    bl_ligne_id: string;
    quantite: string;
    designation_complementaire?: string | null;
  }>;
}
