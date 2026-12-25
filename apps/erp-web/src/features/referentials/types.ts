export type GeneralParameterValueType =
  | "STRING"
  | "INTEGER"
  | "DECIMAL_MILLIMES"
  | "PERCENT"
  | "BOOLEAN";

export interface GeneralParameter {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  type_valeur: GeneralParameterValueType;
  valeur_numerique: string | null;
  valeur_string: string | null;
  modifiable: boolean;
  description: string | null;
  version_lock: number;
}

export interface UpdateGeneralParameterInput {
  id: string;
  valeur_numerique?: string | null;
  valeur_string?: string | null;
  version_lock?: number;
}

export type ActiveStatus = "ACTIF" | "INACTIF";

export interface VocabularyType {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  is_hierarchical: boolean;
  is_system: boolean;
}

export interface VocabularyTypeSummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
}

export interface Vocabulary {
  id: string;
  tenant_id: string;
  type_vocabulaire_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  ordre_affichage: number;
  statut: ActiveStatus;
  children_count: number;
  version_lock: number;
}

export interface VocabularyChildItem extends Vocabulary {
  type_vocabulaire: VocabularyTypeSummary;
  linked_at: string;
}

export interface CreateVocabularyInput {
  type_vocabulaire_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar?: string | null;
  ordre_affichage?: number;
}

export interface UpdateVocabularyInput {
  id: string;
  code?: string;
  libelle_fr?: string;
  libelle_ar?: string | null;
  ordre_affichage?: number;
  version_lock?: number;
}

export interface UpdateVocabularyStatusInput {
  id: string;
  statut: ActiveStatus;
  version_lock?: number;
}

export interface AssociateVocabularyChildrenInput {
  parentId: string;
  childIds: string[];
}

export interface DissociateVocabularyChildInput {
  parentId: string;
  childId: string;
}

export interface SectorEntityTypeSummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
}

export interface SectorZone {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  type_entite_id: string;
  type_entite: SectorEntityTypeSummary;
  parent_id: string | null;
  path: string;
  responsable_user_id: string | null;
  statut: ActiveStatus;
  description: string | null;
  children_count: number;
  is_code_immutable: boolean;
  version_lock: number;
}

export interface SectorZoneTreeNode extends SectorZone {
  children: SectorZoneTreeNode[];
}

export interface CreateSectorZoneInput {
  code: string;
  libelle_fr: string;
  libelle_ar?: string | null;
  type_entite_id: string;
  parent_id?: string | null;
  responsable_user_id?: string | null;
  description?: string | null;
}

export interface UpdateSectorZoneInput {
  id: string;
  code?: string;
  libelle_fr?: string;
  libelle_ar?: string | null;
  type_entite_id?: string;
  parent_id?: string | null;
  responsable_user_id?: string | null;
  description?: string | null;
  version_lock?: number;
}

export interface UpdateSectorZoneStatusInput {
  id: string;
  statut: ActiveStatus;
  version_lock?: number;
}

// ============================================================================
// VAT (Lot 3A — ref_tva)
// ============================================================================
export interface VatRate {
  id: string;
  tenant_id: string;
  code: string;
  taux: string;
  libelle: string;
  libelle_ar: string | null;
  statut: ActiveStatus;
  version_lock: number;
}

export interface CreateVatRateInput {
  code: string;
  taux: string;
  libelle: string;
  libelle_ar?: string | null;
}

export interface UpdateVatRateInput {
  id: string;
  code?: string;
  taux?: string;
  libelle?: string;
  libelle_ar?: string | null;
  version_lock?: number;
}

export interface UpdateVatRateStatusInput {
  id: string;
  statut: ActiveStatus;
  version_lock?: number;
}

// ============================================================================
// Catalog (Lot 3A — Families, Recursive Sub-Families, Articles without price)
// ============================================================================
export type ArticleStatus = "ACTIF" | "INACTIF" | "OBSOLETE";
export type StockManagementMode = "NON_STOCKE" | "QUANTITE" | "SERIE";
export type NegativeStockPolicy = "HERITE_TENANT" | "BLOQUE" | "ALERTE" | "AUTORISE";

export interface CatalogVocabularySummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
}

export interface CatalogVatSummary {
  id: string;
  code: string;
  taux: string;
  libelle: string;
  libelle_ar: string | null;
}

export interface ArticleFamily {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  nature_id: string;
  nature: CatalogVocabularySummary;
  tva_defaut_id: string;
  tva_defaut: CatalogVatSummary;
  compte_produit: string;
  axe_analytique_code: string | null;
  statut: ActiveStatus;
  version_lock: number;
}

export interface ArticleSubFamily {
  id: string;
  tenant_id: string;
  code: string;
  famille_id: string;
  parent_sous_famille_id: string | null;
  path: string;
  libelle_fr: string;
  libelle_ar: string | null;
  remise_max_pct: string | null;
  description: string | null;
  statut: ActiveStatus;
  version_lock: number;
}

export interface ArticleCharacteristic {
  id: string;
  tenant_id: string;
  article_id: string;
  type_caracteristique_id: string;
  type_caracteristique: CatalogVocabularySummary;
  valeur_texte: string | null;
  valeur_vocabulaire_id: string | null;
  valeur_vocabulaire: CatalogVocabularySummary | null;
}

export interface ArticleCharacteristicInput {
  type_caracteristique_id: string;
  valeur_texte?: string | null;
  valeur_vocabulaire_id?: string | null;
}

export interface ArticleService {
  id: string;
  tenant_id: string;
  code: string;
  type_article_id: string;
  type_article: CatalogVocabularySummary;
  marque_id: string | null;
  marque: CatalogVocabularySummary | null;
  modele_id: string | null;
  modele: CatalogVocabularySummary | null;
  designation_fr: string;
  designation_ar: string | null;
  famille_id: string;
  sous_famille_id: string;
  unite_id: string;
  unite: CatalogVocabularySummary;
  type_entite_indexation_id: string | null;
  type_entite_indexation: CatalogVocabularySummary | null;
  soumis_fodec: boolean;
  prix_verrouille_facture: boolean;
  elements_lies_ids: string[];
  mode_gestion_stock?: StockManagementMode;
  politique_stock_negatif?: NegativeStockPolicy;
  seuil_alerte_stock?: string | null;
  stock_securite?: string | null;
  caracteristiques: ArticleCharacteristic[];
  statut: ArticleStatus;
  version_lock: number;
}

export interface CatalogSubFamilyTreeNode extends ArticleSubFamily {
  children: CatalogSubFamilyTreeNode[];
  items: ArticleService[];
}

export interface CatalogFamilyTreeNode extends ArticleFamily {
  sub_families: CatalogSubFamilyTreeNode[];
}

export interface CreateArticleFamilyInput {
  code: string;
  libelle_fr: string;
  libelle_ar?: string | null;
  nature_id: string;
  tva_defaut_id: string;
  compte_produit: string;
  axe_analytique_code?: string | null;
}

export interface UpdateArticleFamilyInput {
  id: string;
  code?: string;
  libelle_fr?: string;
  libelle_ar?: string | null;
  nature_id?: string;
  tva_defaut_id?: string;
  compte_produit?: string;
  axe_analytique_code?: string | null;
  version_lock?: number;
}

export interface CreateArticleSubFamilyInput {
  code: string;
  famille_id: string;
  parent_sous_famille_id?: string | null;
  libelle_fr: string;
  libelle_ar?: string | null;
  remise_max_pct?: string | null;
  description?: string | null;
}

export interface UpdateArticleSubFamilyInput {
  id: string;
  code?: string;
  famille_id?: string;
  parent_sous_famille_id?: string | null;
  libelle_fr?: string;
  libelle_ar?: string | null;
  remise_max_pct?: string | null;
  description?: string | null;
  version_lock?: number;
}

export interface CreateArticleServiceInput {
  code: string;
  type_article_id: string;
  marque_id?: string | null;
  modele_id?: string | null;
  designation_fr: string;
  designation_ar?: string | null;
  famille_id: string;
  sous_famille_id: string;
  unite_id: string;
  type_entite_indexation_id?: string | null;
  soumis_fodec: boolean;
  prix_verrouille_facture: boolean;
  elements_lies_ids: string[];
  mode_gestion_stock?: StockManagementMode;
  politique_stock_negatif?: NegativeStockPolicy;
  seuil_alerte_stock?: string | null;
  stock_securite?: string | null;
  caracteristiques?: ArticleCharacteristicInput[];
}

export interface UpdateArticleServiceInput {
  id: string;
  code?: string;
  type_article_id?: string;
  marque_id?: string | null;
  modele_id?: string | null;
  designation_fr?: string;
  designation_ar?: string | null;
  famille_id?: string;
  sous_famille_id?: string;
  unite_id?: string;
  type_entite_indexation_id?: string | null;
  soumis_fodec?: boolean;
  prix_verrouille_facture?: boolean;
  elements_lies_ids?: string[];
  mode_gestion_stock?: StockManagementMode;
  politique_stock_negatif?: NegativeStockPolicy;
  seuil_alerte_stock?: string | null;
  stock_securite?: string | null;
  caracteristiques?: ArticleCharacteristicInput[];
  version_lock?: number;
}

// ============================================================================
// Characteristic Profiles (ref_profil_caracteristique & lignes)
// ============================================================================
export type CharacteristicSourceLevel = "TYPE_ARTICLE" | "MARQUE" | "MODELE";

export interface CharacteristicProfileVocabularyTypeSummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
}

export interface CharacteristicProfileLine {
  id: string;
  tenant_id: string;
  profil_id: string;
  type_caracteristique_id: string;
  type_caracteristique: CatalogVocabularySummary;
  saisie_libre: boolean;
  type_vocabulaire_id: string | null;
  type_vocabulaire: CharacteristicProfileVocabularyTypeSummary | null;
  obligatoire: boolean;
  ordre_affichage: number;
  unite_affichage: string | null;
  inclure_designation_pdf: boolean;
}

export interface CharacteristicProfileLineInput {
  type_caracteristique_id: string;
  saisie_libre: boolean;
  type_vocabulaire_id?: string | null;
  obligatoire: boolean;
  ordre_affichage: number;
  unite_affichage?: string | null;
  inclure_designation_pdf: boolean;
}

export interface CharacteristicProfile {
  id: string;
  tenant_id: string;
  type_article_id: string;
  type_article: CatalogVocabularySummary;
  marque_id: string | null;
  marque: CatalogVocabularySummary | null;
  modele_id: string | null;
  modele: CatalogVocabularySummary | null;
  heriter_parent: boolean;
  statut: ActiveStatus;
  lignes: CharacteristicProfileLine[];
  lignes_count: number;
  version_lock: number;
  created_at: string;
  updated_at: string;
}

export interface PaginatedCharacteristicProfiles {
  data: CharacteristicProfile[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export interface CreateCharacteristicProfileInput {
  type_article_id: string;
  marque_id?: string | null;
  modele_id?: string | null;
  heriter_parent: boolean;
  lignes: CharacteristicProfileLineInput[];
}

export interface UpdateCharacteristicProfileInput {
  id: string;
  type_article_id?: string;
  marque_id?: string | null;
  modele_id?: string | null;
  heriter_parent?: boolean;
  lignes?: CharacteristicProfileLineInput[];
  version_lock?: number;
}

export interface UpdateCharacteristicProfileStatusInput {
  id: string;
  statut: ActiveStatus;
  version_lock?: number;
}

export interface ResolvedCharacteristicLine {
  type_caracteristique_id: string;
  type_caracteristique: CatalogVocabularySummary;
  saisie_libre: boolean;
  type_vocabulaire_id: string | null;
  type_vocabulaire: CharacteristicProfileVocabularyTypeSummary | null;
  obligatoire: boolean;
  ordre_affichage: number;
  unite_affichage: string | null;
  inclure_designation_pdf: boolean;
  source_level: CharacteristicSourceLevel;
  vocabulary_options: CatalogVocabularySummary[];
}

export interface ResolvedCharacteristicProfile {
  type_article_id: string;
  marque_id: string | null;
  modele_id: string | null;
  lignes: ResolvedCharacteristicLine[];
}

export interface UpdateCatalogActiveStatusInput {
  id: string;
  statut: ActiveStatus;
  version_lock?: number;
}

export interface UpdateArticleStatusInput {
  id: string;
  statut: ArticleStatus;
  version_lock?: number;
}

// ============================================================================
// Pricing (Lot 3B — ref_tarification & ref_tarification_periode)
// ============================================================================
export interface PricingArticleSummary {
  id: string;
  code: string;
  designation_fr: string;
  designation_ar: string | null;
  type_entite_indexation_id: string | null;
  famille_id: string;
  tva_defaut_id: string;
}

export interface PricingSectorSummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  type_entite_id: string;
}

export interface PricingCustomerCategorySummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
}

export interface PricingPeriod {
  id: string;
  tenant_id: string;
  tarification_id: string;
  tva_id: string;
  tva: VatRate;
  prix_unitaire_ht: string;
  date_debut: string;
  date_fin: string | null;
  version_lock: number;
}

export interface AvailablePricingArticle {
  id: string;
  code: string;
  designation_fr: string;
  designation_ar: string | null;
  type_entite_indexation_id: string | null;
  famille_id: string;
  tva_defaut_id: string;
}

export interface PricingItem {
  id: string;
  tenant_id: string;
  article_id: string;
  secteur_zone_id: string | null;
  categorie_client_id: string | null;
  statut: ActiveStatus;
  version_lock: number;
  article: PricingArticleSummary;
  secteur_zone: PricingSectorSummary | null;
  categorie_client: PricingCustomerCategorySummary | null;
  current_period: PricingPeriod | null;
}

export interface PricingDetail extends PricingItem {
  periods: PricingPeriod[];
}

export interface CreatePricingInput {
  article_id: string;
  secteur_zone_id?: string | null;
  categorie_client_id?: string | null;
  tva_id: string;
  prix_unitaire_ht: string;
  date_debut: string;
}

export interface OpenPricingPeriodInput {
  pricingId: string;
  tva_id: string;
  prix_unitaire_ht: string;
  date_debut: string;
}

export interface UpdatePricingStatusInput {
  id: string;
  statut: ActiveStatus;
  version_lock?: number;
}

// ============================================================================
// Payment Terms (Lot 4 — ref_modalite_paiement)
// ============================================================================
export type PaymentMethod = "ESPECES" | "CHEQUE" | "EFFET_TRAITE" | "VIREMENT";
export type DueDateBase = "DATE_FACTURATION" | "DATE_CONVENTION" | "DATE_LIVRAISON";

export interface PaymentTranche {
  pct: number;
  jours: number;
}

export interface PaymentTerm {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  mode_reglement: PaymentMethod;
  base_calcul_echeance: DueDateBase;
  nb_jours: number;
  fin_de_mois: boolean;
  nb_echeances: number;
  tranches_json: PaymentTranche[];
  taux_rs_defaut: string;
  statut: ActiveStatus;
  version_lock: number;
}

export interface CreatePaymentTermInput {
  code: string;
  libelle_fr: string;
  libelle_ar?: string | null;
  mode_reglement: PaymentMethod;
  base_calcul_echeance: DueDateBase;
  nb_jours: number;
  fin_de_mois: boolean;
  nb_echeances: number;
  tranches_json: PaymentTranche[];
  taux_rs_defaut?: string | number;
}

export interface UpdatePaymentTermInput {
  id: string;
  code?: string;
  libelle_fr?: string;
  libelle_ar?: string | null;
  mode_reglement?: PaymentMethod;
  base_calcul_echeance?: DueDateBase;
  nb_jours?: number;
  fin_de_mois?: boolean;
  nb_echeances?: number;
  tranches_json?: PaymentTranche[];
  taux_rs_defaut?: string | number;
  version_lock?: number;
}

export interface UpdatePaymentTermStatusInput {
  id: string;
  statut: ActiveStatus;
  version_lock?: number;
}

// ============================================================================
// Reasons & Dunning (Lot 4 — ref_motif_action)
// ============================================================================
export type ReasonUsageCategory =
  | "MOTIF_RECLAMATION"
  | "MOTIF_SOLDE_CMD"
  | "MOTIF_REJET"
  | "ACTION_RECOUVREMENT"
  | "RESULTAT_RECOUVREMENT";

export type TriggerMode = "AUTOMATIQUE" | "CALENDAIRE" | "MANUEL";

export interface ReasonAction {
  id: string;
  tenant_id: string;
  code: string;
  categorie_usage: ReasonUsageCategory;
  libelle_fr: string;
  libelle_ar: string | null;
  mode_declenchement: TriggerMode;
  delai_apres_echeance_j: number | null;
  ordre_escalade: number | null;
  modele_message_code: string | null;
  statut: ActiveStatus;
  version_lock: number;
}

export interface CreateReasonActionInput {
  code: string;
  categorie_usage: ReasonUsageCategory;
  libelle_fr: string;
  libelle_ar?: string | null;
  mode_declenchement?: TriggerMode;
  delai_apres_echeance_j?: number | null;
  ordre_escalade?: number | null;
  modele_message_code?: string | null;
}

export interface UpdateReasonActionInput {
  id: string;
  code?: string;
  categorie_usage?: ReasonUsageCategory;
  libelle_fr?: string;
  libelle_ar?: string | null;
  mode_declenchement?: TriggerMode;
  delai_apres_echeance_j?: number | null;
  ordre_escalade?: number | null;
  modele_message_code?: string | null;
  version_lock?: number;
}

export interface UpdateReasonActionStatusInput {
  id: string;
  statut: ActiveStatus;
  version_lock?: number;
}

// ============================================================================
// Customer Categories & Customers (Lot 5 — ref_categorie_client & ref_client)
// ============================================================================
export type RiskLevel = "SOLVABLE" | "MOYENNEMENT_SOLVABLE" | "A_RISQUE" | "PONCTUEL";
export type CustomerType = "MORALE" | "PHYSIQUE" | "ADMINISTRATION_PUBLIQUE";
export type CustomerStatus = "ACTIF" | "INACTIF" | "BLOQUE_RECOUVREMENT" | "CONTENTIEUX";

export interface ScenarioRelanceSummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  categorie_usage: ReasonUsageCategory;
  statut: ActiveStatus;
}

export interface CustomerCategory {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  niveau_risque: RiskLevel;
  encours_defaut_tnd: string;
  remise_max_pct: string | null;
  delai_alerte_contentieux_j: number;
  blocage_auto_impaye: boolean;
  scenario_relance_id: string | null;
  scenario_relance: ScenarioRelanceSummary | null;
  statut: ActiveStatus;
  version_lock: number;
}

export interface CreateCustomerCategoryInput {
  code: string;
  libelle_fr: string;
  libelle_ar?: string | null;
  niveau_risque: RiskLevel;
  encours_defaut_tnd: string;
  remise_max_pct?: string | number | null;
  delai_alerte_contentieux_j: number;
  blocage_auto_impaye: boolean;
  scenario_relance_id?: string | null;
}

export interface UpdateCustomerCategoryInput {
  id: string;
  code?: string;
  libelle_fr?: string;
  libelle_ar?: string | null;
  niveau_risque?: RiskLevel;
  encours_defaut_tnd?: string;
  remise_max_pct?: string | number | null;
  delai_alerte_contentieux_j?: number;
  blocage_auto_impaye?: boolean;
  scenario_relance_id?: string | null;
  version_lock?: number;
}

export interface UpdateCustomerCategoryStatusInput {
  id: string;
  statut: ActiveStatus;
  version_lock?: number;
}

export interface CustomerCategorySummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  niveau_risque: RiskLevel;
  encours_defaut_tnd: string;
  statut: ActiveStatus;
}

export interface CustomerSectorSummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  statut: ActiveStatus;
}

export interface CustomerPaymentTermSummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  statut: ActiveStatus;
}

export interface Customer {
  id: string;
  tenant_id: string;
  code_client: string;
  raison_sociale: string;
  type_client: CustomerType;
  matricule_fiscal: string;
  registre_rne: string | null;
  email_facturation: string;
  telephone: string;
  adresse: string;
  categorie_client_id: string;
  categorie_client: CustomerCategorySummary;
  niveau_risque: RiskLevel;
  secteur_zone_id: string;
  secteur_zone: CustomerSectorSummary;
  commercial_user_id: string;
  modalite_paiement_id: string | null;
  modalite_paiement: CustomerPaymentTermSummary | null;
  encours_autorise_tnd: string;
  encours_consomme_tnd: string;
  exonere_tva: boolean;
  fodec_exempt: boolean;
  stamp_duty_exempt: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_po_ref: string | null;
  vat_suspension_valid_from: string | null;
  vat_suspension_valid_until: string | null;
  statut: CustomerStatus;
  version_lock: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export interface PaginatedCustomersResponse {
  data: Customer[];
  meta: PaginationMeta;
}

export interface CreateCustomerInput {
  code_client?: string;
  raison_sociale: string;
  type_client: CustomerType;
  matricule_fiscal: string;
  registre_rne?: string | null;
  email_facturation: string;
  telephone: string;
  adresse: string;
  categorie_client_id: string;
  niveau_risque?: RiskLevel;
  secteur_zone_id: string;
  commercial_user_id: string;
  modalite_paiement_id?: string | null;
  encours_autorise_tnd?: string;
  exonere_tva: boolean;
  fodec_exempt: boolean;
  stamp_duty_exempt: boolean;
  vat_suspension_cert_number?: string | null;
  vat_suspension_po_ref?: string | null;
  vat_suspension_valid_from?: string | null;
  vat_suspension_valid_until?: string | null;
}

export interface UpdateCustomerInput {
  id: string;
  raison_sociale?: string;
  type_client?: CustomerType;
  matricule_fiscal?: string;
  registre_rne?: string | null;
  email_facturation?: string;
  telephone?: string;
  adresse?: string;
  categorie_client_id?: string;
  niveau_risque?: RiskLevel;
  secteur_zone_id?: string;
  commercial_user_id?: string;
  modalite_paiement_id?: string | null;
  encours_autorise_tnd?: string;
  exonere_tva?: boolean;
  fodec_exempt?: boolean;
  stamp_duty_exempt?: boolean;
  vat_suspension_cert_number?: string | null;
  vat_suspension_po_ref?: string | null;
  vat_suspension_valid_from?: string | null;
  vat_suspension_valid_until?: string | null;
  version_lock?: number;
}

export interface UpdateCustomerStatusInput {
  id: string;
  statut: ActiveStatus;
  version_lock?: number;
}

// ============================================================================
// Lot 6 — Price Lists (ref_fiche_tarif, ref_fiche_tarif_ligne)
// ============================================================================

export type PriceListScope = "GLOBAL" | "CATEGORIE_CLIENT" | "CLIENT" | "CONTRAT";
export type PriceListStatus = "BROUILLON" | "ACTIVE" | "ARCHIVEE";

export interface PriceListLineArticleSummary {
  id: string;
  code: string;
  designation_fr: string;
  designation_ar: string | null;
}

export interface PriceListLine {
  id?: string;
  article_id: string;
  qte_min: string;
  qte_max: string;
  prix_unitaire_ht: string;
  taux_remise_pct: string;
  article?: PriceListLineArticleSummary;
}

export interface PriceListClientSummary {
  id: string;
  code_client: string;
  raison_sociale: string;
}

export interface PriceListCategorySummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
}

export interface PriceList {
  id: string;
  tenant_id: string;
  code: string;
  intitule: string;
  portee: PriceListScope;
  client_id: string | null;
  categorie_client_id: string | null;
  devis_origine_id: string | null;
  devise: string;
  date_debut: string;
  date_fin: string;
  statut: PriceListStatus;
  client?: PriceListClientSummary | null;
  categorie_client?: PriceListCategorySummary | null;
  lignes: PriceListLine[];
  version_lock: number;
}

export interface PriceListLineInput {
  article_id: string;
  qte_min: string;
  qte_max: string;
  prix_unitaire_ht: string;
  taux_remise_pct: string;
}

export interface CreatePriceListInput {
  code: string;
  intitule: string;
  portee: PriceListScope;
  client_id?: string | null;
  categorie_client_id?: string | null;
  devise?: "TND";
  date_debut: string;
  date_fin: string;
  statut?: PriceListStatus;
  lignes: PriceListLineInput[];
}

export interface UpdatePriceListInput {
  id: string;
  intitule?: string;
  portee?: PriceListScope;
  client_id?: string | null;
  categorie_client_id?: string | null;
  devise?: "TND";
  date_debut?: string;
  date_fin?: string;
  statut?: PriceListStatus;
  lignes?: PriceListLineInput[];
  version_lock?: number;
}

export interface DuplicatePriceListInput {
  id: string;
  code: string;
  intitule: string;
  date_debut: string;
  date_fin: string;
  revision_pct?: number;
}

// ============================================================================
// Lot 6 — Penalty Formulas (ref_formule_penalite)
// ============================================================================

export interface PenaltyFormula {
  id: string;
  tenant_id: string;
  code: string;
  intitule: string;
  expression: string;
  taux_fixe_pct: string;
  plafond_pct: string;
  jours_franchise: number;
  modifiable_facture: boolean;
  statut: ActiveStatus;
  version_lock: number;
}

export interface CreatePenaltyFormulaInput {
  code: string;
  intitule: string;
  expression: string;
  taux_fixe_pct?: number;
  plafond_pct: number;
  jours_franchise: number;
  modifiable_facture?: boolean;
}

export interface UpdatePenaltyFormulaInput {
  id: string;
  intitule?: string;
  expression?: string;
  taux_fixe_pct?: number;
  plafond_pct?: number;
  jours_franchise?: number;
  modifiable_facture?: boolean;
  version_lock?: number;
}

export interface UpdatePenaltyFormulaStatusInput {
  id: string;
  statut: ActiveStatus;
}

export interface SimulatePenaltyFormulaInput {
  expression: string;
  montant_ht_tnd: string;
  montant_ttc_tnd?: string;
  nb_jours_retard: number;
  taux_fixe_pct?: number;
  plafond_pct?: number;
  jours_franchise?: number;
}

export interface SimulatePenaltyFormulaResponse {
  penalite_tnd: string;
  nb_jours_retard_effectif: number;
}
