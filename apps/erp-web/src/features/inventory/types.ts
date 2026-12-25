import type { ActiveStatus, NegativeStockPolicy, StockManagementMode } from "../referentials/types.js";

export type SupplierCategory = "LOCAL" | "ETRANGER" | "ETAT" | "AUTRE";
export type SupplierVatRegime = "ASSUJETTI" | "NON_ASSUJETTI" | "SUSPENSION";

export interface SupplierPaymentTermSummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
}

export interface Supplier {
  id: string;
  tenant_id: string;
  code: string;
  raison_sociale: string;
  matricule_fiscal: string | null;
  registre_rne: string | null;
  categorie_fournisseur: SupplierCategory;
  regime_tva: SupplierVatRegime;
  delai_paiement_jours: number;
  devise_defaut: string;
  modalite_paiement_id: string | null;
  modalite_paiement: SupplierPaymentTermSummary | null;
  email: string | null;
  telephone: string | null;
  adresse: string | null;
  ville: string | null;
  code_postal: string | null;
  pays: string | null;
  notes: string | null;
  contacts_json: unknown[];
  statut: ActiveStatus;
  version_lock: number;
}

export interface PaginatedSuppliersResponse {
  data: Supplier[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export interface CreateSupplierInput {
  code: string;
  raison_sociale: string;
  matricule_fiscal?: string | null;
  registre_rne?: string | null;
  categorie_fournisseur: SupplierCategory;
  regime_tva: SupplierVatRegime;
  delai_paiement_jours: number;
  devise_defaut?: string;
  modalite_paiement_id?: string | null;
  email?: string | null;
  telephone?: string | null;
  adresse?: string | null;
  ville?: string | null;
  code_postal?: string | null;
  pays?: string | null;
  notes?: string | null;
}

export interface UpdateSupplierInput extends Partial<CreateSupplierInput> {
  id: string;
  version_lock?: number;
}

export type WarehouseType = "PRINCIPAL" | "SAV" | "DEMO" | "TRANSIT" | "AUTRE";

export interface Warehouse {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  adresse: string | null;
  type_depot: WarehouseType;
  est_defaut: boolean;
  statut: ActiveStatus;
  version_lock: number;
}

export interface CreateWarehouseInput {
  code: string;
  libelle_fr: string;
  libelle_ar?: string | null;
  adresse?: string | null;
  type_depot: WarehouseType;
  est_defaut?: boolean;
}

export interface UpdateWarehouseInput {
  id: string;
  code?: string;
  libelle_fr?: string;
  libelle_ar?: string | null;
  adresse?: string | null;
  type_depot?: WarehouseType;
  version_lock?: number;
}

export type StockAlertStatus = "OK" | "SOUS_SEUIL" | "RUPTURE" | "NEGATIF";

export interface StockLevelItem {
  id: string;
  tenant_id: string;
  depot_id: string;
  depot: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  };
  article_id: string;
  article: {
    id: string;
    code: string;
    designation_fr: string;
    designation_ar: string | null;
    mode_gestion_stock: StockManagementMode;
    politique_stock_negatif: NegativeStockPolicy;
    seuil_alerte_stock: string | null;
    stock_securite: string | null;
    unite_code: string;
  };
  qte_physique: string;
  qte_reservee: string;
  qte_disponible: string;
  cump_tnd: string;
  valeur_stock_tnd: string;
  statut_alerte: StockAlertStatus;
  derniere_entree_at: string | null;
  derniere_sortie_at: string | null;
  updated_at: string;
  qte_initiale?: string;
  total_entrees?: string;
  total_sorties?: string;
  qte_finale?: string;
  valeur_finale_tnd?: string;
}

export interface StockLevelsResponse {
  data: StockLevelItem[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
  total_valeur_stock_tnd: string;
  kpis: {
    nb_articles_stockes: number;
    nb_sous_seuil: number;
    nb_rupture_ou_negatif: number;
  };
  exercice?: number;
}

export type StockMovementType =
  | "INITIALISATION"
  | "ENTREE_ACHAT"
  | "RETOUR_CLIENT"
  | "TRANSFERT_ENTREE"
  | "INVENTAIRE_PLUS"
  | "ANNULATION_SORTIE"
  | "AJUSTEMENT_ENTREE"
  | "LIVRAISON"
  | "CONSOMMATION"
  | "RETOUR_FOURNISSEUR"
  | "TRANSFERT_SORTIE"
  | "INVENTAIRE_MOINS"
  | "ANNULATION_ENTREE"
  | "AJUSTEMENT_SORTIE";

export type ManualStockMovementType =
  | "INITIALISATION"
  | "CONSOMMATION"
  | "AJUSTEMENT_ENTREE"
  | "AJUSTEMENT_SORTIE";

export type StockMovementDirection = "ENTREE" | "SORTIE";

export interface StockMovementItem {
  id: string;
  tenant_id: string;
  depot_id: string;
  depot: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  };
  article_id: string;
  article: {
    id: string;
    code: string;
    designation_fr: string;
    designation_ar: string | null;
  };
  type_mouvement: StockMovementType;
  sens: StockMovementDirection;
  quantite: string;
  cout_unitaire_tnd: string;
  valeur_totale_tnd: string;
  cump_apres_tnd: string;
  stock_apres: string;
  source_doc_type: string;
  source_doc_id: string | null;
  source_doc_numero: string | null;
  mouvement_origine_id: string | null;
  beneficiaire_ref: string | null;
  reversed_by_movement_id: string | null;
  motif: string | null;
  date_mouvement: string;
  created_at: string;
  created_by: string;
}

export interface StockMovementsResponse {
  data: StockMovementItem[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export interface StockWarning {
  code: string;
  article_id: string;
  depot_id: string;
  stock_apres: string;
}

export interface CreateManualStockMovementInput {
  depot_id: string;
  article_id: string;
  type_mouvement: ManualStockMovementType;
  quantite: string;
  cout_unitaire_tnd?: string;
  motif?: string | null;
  beneficiaire_ref?: string | null;
  date_mouvement?: string | null;
}

export interface ReverseStockMovementInput {
  motif: string;
  date_mouvement?: string | null;
}

export interface StockMovementMutationResponse {
  movement: StockMovementItem;
  warnings: StockWarning[];
}

export type StockTransferStatus = "BROUILLON" | "VALIDE" | "ANNULE";

export interface StockTransferLine {
  id: string;
  transfert_id: string;
  ordre: number;
  article_id: string;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  unite_code_snapshot: string;
  quantite: string;
  cout_unitaire_tnd: string;
  valeur_totale_tnd: string;
}

export interface StockTransferMovementSummary {
  id: string;
  depot_id: string;
  depot_code: string;
  depot_libelle_fr: string;
  depot_libelle_ar: string | null;
  article_id: string;
  article_code: string;
  type_mouvement: StockMovementType;
  sens: StockMovementDirection;
  quantite: string;
  cout_unitaire_tnd: string;
  valeur_totale_tnd: string;
  cump_apres_tnd: string;
  stock_apres: string;
  date_mouvement: string;
}

export interface StockTransfer {
  id: string;
  tenant_id: string;
  numero_transfert: string;
  has_legal_number: boolean;
  exercice_comptable: number;
  depot_source_id: string;
  depot_source: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  };
  depot_destination_id: string;
  depot_destination: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  };
  date_transfert: string;
  statut: StockTransferStatus;
  motif: string | null;
  notes: string | null;
  validated_at: string | null;
  validated_by: string | null;
  cancelled_at: string | null;
  cancelled_by: string | null;
  motif_annulation: string | null;
  created_at: string;
  version_lock: number;
  lignes: StockTransferLine[];
  movements?: StockTransferMovementSummary[];
}

export interface StockTransfersResponse {
  data: StockTransfer[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export interface CreateStockTransferInput {
  depot_source_id: string;
  depot_destination_id: string;
  date_transfert: string;
  motif?: string | null;
  notes?: string | null;
  lignes: Array<{ article_id: string; quantite: string }>;
}

export interface UpdateStockTransferInput extends CreateStockTransferInput {
  id: string;
  version_lock?: number;
}

export interface ValidateStockTransferResponse {
  transfer: StockTransfer;
  warnings: StockWarning[];
}

export type StockInventoryStatus = "BROUILLON" | "EN_COURS" | "VALIDE" | "ANNULE";
export type StockInventoryScope = "COMPLET" | "PARTIEL";

export interface StockInventoryLine {
  id: string;
  inventaire_id: string;
  ordre: number;
  article_id: string;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  unite_code_snapshot: string;
  qte_theorique: string;
  qte_comptee: string | null;
  ecart: string | null;
  cump_reference_tnd: string;
  cout_unitaire_tnd: string | null;
  valeur_ecart_tnd: string | null;
  motif_ecart: string | null;
}

export interface StockInventoryMovementSummary {
  id: string;
  depot_id: string;
  article_id: string;
  article_code: string;
  type_mouvement: StockMovementType;
  sens: StockMovementDirection;
  quantite: string;
  cout_unitaire_tnd: string;
  valeur_totale_tnd: string;
  cump_apres_tnd: string;
  stock_apres: string;
  date_mouvement: string;
}

export interface StockInventory {
  id: string;
  tenant_id: string;
  numero_inventaire: string;
  has_legal_number: boolean;
  exercice_comptable: number;
  depot_id: string;
  depot: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  };
  portee: StockInventoryScope;
  date_inventaire: string;
  statut: StockInventoryStatus;
  notes: string | null;
  validated_at: string | null;
  validated_by: string | null;
  cancelled_at: string | null;
  cancelled_by: string | null;
  motif_annulation: string | null;
  created_at: string;
  version_lock: number;
  lignes: StockInventoryLine[];
  movements?: StockInventoryMovementSummary[];
}

export interface StockInventoriesResponse {
  data: StockInventory[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export interface CreateStockInventoryInput {
  depot_id: string;
  date_inventaire: string;
  portee: StockInventoryScope;
  article_ids?: string[];
  notes?: string | null;
}

export interface UpdateInventoryCountsInput {
  lignes: Array<{
    article_id: string;
    qte_comptee: string;
    cout_unitaire_tnd?: string | null;
    motif_ecart?: string | null;
  }>;
}

export interface StockClosingSummary {
  exercice: number;
  date_cloture: string;
  nb_lignes: number;
  valeur_totale_tnd: string;
  cloture_at: string;
  cloture_by: string;
}

export interface StockClosingLine {
  id: string;
  tenant_id: string;
  exercice: number;
  date_cloture: string;
  depot_id: string;
  depot: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  };
  article_id: string;
  article: {
    id: string;
    code: string;
    designation_fr: string;
    designation_ar: string | null;
    unite_code: string;
  };
  qte_cloture: string;
  cump_cloture_tnd: string;
  valeur_cloture_tnd: string;
  cloture_at: string;
  cloture_by: string;
}

export interface StockClosingsListResponse {
  date_verrouillage_stock: string | null;
  data: StockClosingSummary[];
}

export interface StockClosingDetailResponse {
  summary: StockClosingSummary;
  data: StockClosingLine[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}
