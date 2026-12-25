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
