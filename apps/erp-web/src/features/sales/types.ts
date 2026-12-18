export type QuoteStatus =
  | "EN_COURS"
  | "EN_VALIDATION"
  | "VALIDE"
  | "REJETE"
  | "EXPIRE"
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
  versions?: SalesQuoteVersionDto[];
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
  devis_id: string | null;
  client_id: string;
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
  date_commande: string;
  date_livraison_prevue: string;
  modalite_paiement_id: string;
  formule_penalite_id?: string | null;
  notes?: string | null;
  lignes: SalesQuoteLinePayload[];
}

export interface UpdateSalesOrderPayload {
  date_livraison_prevue?: string;
  modalite_paiement_id?: string;
  formule_penalite_id?: string | null;
  notes?: string | null;
  lignes?: SalesQuoteLinePayload[];
  version_lock?: number;
}
