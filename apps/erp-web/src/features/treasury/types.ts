import type { LinkedDocumentsGroup } from "../../lib/document-links.js";

export type TreasuryAccountType = "CAISSE" | "BANQUE";
export type ActiveStatus = "ACTIF" | "INACTIF";
export type PaymentMethod = "ESPECES" | "VIREMENT" | "CHEQUE" | "EFFET_TRAITE";
export type PaymentStatus =
  | "BROUILLON"
  | "EN_PORTEFEUILLE"
  | "REMIS_EN_BANQUE"
  | "ENCAISSE"
  | "IMPAYE"
  | "REGULARISE"
  | "ANNULE";
export type WithholdingTaxBase = "TTC" | "HT";
export type WithholdingCertStatus = "EN_ATTENTE" | "RECU" | "ANNULE";
export type UnpaidHandlingPolicy = "SUIVI_PIECE" | "REOUVERTURE_FACTURE";
export type RemittanceType = "CHEQUE" | "EFFET_ENCAISSEMENT" | "EFFET_ESCOMPTE";
export type RemittanceStatus = "BROUILLON" | "REMIS" | "CLOTURE";
export type RemittanceLineStatus = "EN_ATTENTE" | "ENCAISSE" | "IMPAYE";
export type PortfolioTabStatus =
  | "EN_PORTEFEUILLE"
  | "REMIS_EN_BANQUE"
  | "IMPAYE"
  | "REGULARISE"
  | "ENCAISSE"
  | "TOUS";
export type DueFilter = "ALL" | "DUE_TODAY" | "THIS_WEEK" | "OVERDUE";
export type TreasuryMovementType =
  | "ENCAISSEMENT"
  | "REMISE_BANQUE"
  | "FRAIS_BANCAIRES"
  | "REJET_IMPAYE"
  | "APPOINT_ENTREE"
  | "RETRAIT_TRANSFERT"
  | "ECART_CAISSE";
export type TreasuryMovementDirection = "ENTREE" | "SORTIE";

export interface TreasuryAccountDto {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  type_compte: TreasuryAccountType;
  devise: string;
  banque_nom: string | null;
  rib_iban: string | null;
  agence: string | null;
  solde_initial_tnd: string;
  solde_courant_tnd: string;
  gestion_session_requise: boolean;
  statut: ActiveStatus;
  created_at: string;
  updated_at: string;
  version_lock: number;
}

export interface TreasuryAccountsListResponse {
  data: TreasuryAccountDto[];
  kpis: {
    total_caisses_tnd: string;
    total_banques_tnd: string;
    total_tresorerie_tnd: string;
    count_caisses: number;
    count_banques: number;
  };
}

export interface TreasuryMovementDto {
  id: string;
  compte_tresorerie_id: string;
  reglement_id: string | null;
  type_mouvement: TreasuryMovementType;
  sens: TreasuryMovementDirection;
  montant_tnd: string;
  solde_avant_tnd: string;
  solde_apres_tnd: string;
  date_mouvement: string;
  reference_externe: string | null;
  motif: string | null;
  created_at: string;
}

export interface PaginatedTreasuryMovementsResponse {
  data: TreasuryMovementDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export interface CustomerPaymentAllocationDto {
  id: string;
  facture_id: string;
  facture_reference: string;
  facture_date: string;
  facture_echeance: string;
  facture_net_a_payer_ttc: string;
  facture_reliquat_tnd: string;
  echeance_id: string | null;
  montant_impute_tnd: string;
  date_lettrage: string;
  statut: "ACTIF" | "ANNULE";
  cancelled_at: string | null;
  motif_annulation: string | null;
}

export interface CustomerPaymentDto {
  id: string;
  tenant_id: string;
  numero_reglement: string;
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
  date_reglement: string;
  mode_reglement: PaymentMethod;
  compte_tresorerie_id: string | null;
  compte: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
    type_compte: TreasuryAccountType;
    gestion_session_requise: boolean;
    statut: ActiveStatus;
    solde_courant_tnd: string;
  } | null;
  session_caisse_id: string | null;
  montant_encaisse_tnd: string;
  montant_rs_tnd: string;
  montant_total_tnd: string;
  montant_lettre_tnd: string;
  solde_non_lettre_tnd: string;
  reference_piece: string | null;
  banque_emettrice: string | null;
  tireur: string | null;
  date_echeance_piece: string | null;
  statut: PaymentStatus;
  alerte_plafond_especes: boolean;
  encours_libere_tnd: string;
  date_encaissement: string | null;
  politique_impaye_appliquee: UnpaidHandlingPolicy | null;
  reliquat_impaye_tnd: string;
  nb_rejets: number;
  motif_rejet_id: string | null;
  motif_rejet: string | null;
  date_rejet: string | null;
  frais_rejet_tnd: string;
  notes: string | null;
  montant_lettres_fr: string | null;
  montant_lettres_ar: string | null;
  withholding_tax: {
    id: string;
    taux_rs_pct: string;
    assiette_type: WithholdingTaxBase;
    montant_assiette_tnd: string;
    montant_rs_tnd: string;
    numero_certificat_rs: string | null;
    date_certificat_rs: string | null;
    statut_certificat: WithholdingCertStatus;
    cancelled_at: string | null;
    motif_annulation: string | null;
  } | null;
  allocations: CustomerPaymentAllocationDto[];
  regularizations_out?: Array<{
    id: string;
    reglement_regularisation_id: string;
    reglement_impaye_id: string;
    numero_reglement_lie: string;
    montant_impute_tnd: string;
    date_imputation: string;
    statut: "ACTIF" | "ANNULE";
    motif_annulation: string | null;
  }>;
  regularizations_in?: Array<{
    id: string;
    reglement_regularisation_id: string;
    reglement_impaye_id: string;
    numero_reglement_lie: string;
    montant_impute_tnd: string;
    date_imputation: string;
    statut: "ACTIF" | "ANNULE";
    motif_annulation: string | null;
  }>;
  remittances_history?: Array<{
    id: string;
    bordereau_id: string;
    numero_bordereau: string;
    type_bordereau: RemittanceType;
    statut_bordereau: RemittanceStatus;
    date_remise: string;
    reglement_id: string;
    montant_tnd: string;
    est_representation: boolean;
    statut_ligne: RemittanceLineStatus;
    date_sort: string | null;
    frais_bancaires_tnd: string;
  }>;
  documentsLies?: LinkedDocumentsGroup;
  created_at: string;
  updated_at: string;
  version_lock: number;
}

export interface PaginatedPaymentsResponse {
  data: CustomerPaymentDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
  kpis: {
    encaisse_mois_tnd: string;
    en_portefeuille_tnd: string;
    en_portefeuille_count: number;
    avances_non_lettrees_tnd: string;
    avances_non_lettrees_count: number;
    total_rs_tnd: string;
    rs_en_attente_count: number;
  };
}

export interface CustomerUnpaidInvoiceItem {
  id: string;
  reference_facture: string;
  date_facture: string;
  date_echeance: string;
  echue: boolean;
  jours_retard: number;
  montant_ht: string;
  timbre_fiscal: string;
  total_ttc_hors_timbre_tnd: string;
  montant_ttc: string;
  net_a_payer_ttc: string;
  montant_avoirs_tnd: string;
  montant_regle_tnd: string;
  reliquat_tnd: string;
  base_rs_deja_retenue_tnd: string;
  montant_rs_deja_retenu_tnd: string;
  statut_reglement: string;
  has_retained_withholding_tax?: boolean;
  modalite_paiement: {
    id: string;
    code: string;
    libelle_fr: string;
    mode_reglement: PaymentMethod;
    taux_rs_defaut: string;
  };
}

export interface BouncedPaymentSummaryItem {
  id: string;
  numero_reglement: string;
  mode_reglement: "CHEQUE" | "EFFET_TRAITE";
  reference_piece: string;
  banque_emettrice: string | null;
  date_rejet: string | null;
  motif_rejet: string | null;
  montant_encaisse_tnd: string;
  reliquat_impaye_tnd: string;
  nb_rejets: number;
}

export interface CustomerUnpaidSummaryResponse {
  customer: CustomerPaymentDto["client"];
  politique_traitement_impaye: UnpaidHandlingPolicy;
  invoices: CustomerUnpaidInvoiceItem[];
  bounced_payments: BouncedPaymentSummaryItem[];
  advances: CustomerPaymentDto[];
  total_unpaid_tnd: string;
  total_overdue_tnd: string;
  total_bounced_reliquat_tnd: string;
  total_open_receivable_tnd: string;
  total_advances_tnd: string;
}

export interface PortfolioKpis {
  en_portefeuille_count: number;
  en_portefeuille_tnd: string;
  echus_a_remettre_count: number;
  echus_a_remettre_tnd: string;
  remis_en_banque_count: number;
  remis_en_banque_tnd: string;
  impayes_ouverts_count: number;
  impayes_ouverts_tnd: string;
  encaisses_periode_count: number;
  encaisses_periode_tnd: string;
}

export interface PortfolioPaymentDto {
  id: string;
  tenant_id: string;
  numero_reglement: string;
  exercice_comptable: number;
  client_id: string;
  client: {
    id: string;
    code_client: string;
    raison_sociale: string;
    matricule_fiscal: string;
  };
  date_reglement: string;
  mode_reglement: PaymentMethod;
  compte_tresorerie_id: string | null;
  compte: {
    id: string;
    code: string;
    libelle_fr: string;
    banque_nom: string | null;
    rib_iban: string | null;
  } | null;
  montant_encaisse_tnd: string;
  montant_rs_tnd: string;
  montant_total_tnd: string;
  reference_piece: string | null;
  banque_emettrice: string | null;
  tireur: string | null;
  date_echeance_piece: string | null;
  statut: PaymentStatus;
  date_encaissement: string | null;
  politique_impaye_appliquee: UnpaidHandlingPolicy | null;
  reliquat_impaye_tnd: string;
  nb_rejets: number;
  motif_rejet: string | null;
  date_rejet: string | null;
  frais_rejet_tnd: string;
  withholding_tax: {
    id: string;
    montant_rs_tnd: string;
    statut_certificat: WithholdingCertStatus;
  } | null;
  active_remittance: {
    bordereau_id: string;
    numero_bordereau: string;
    statut_bordereau: RemittanceStatus;
  } | null;
  version_lock: number;
}

export interface PaginatedPortfolioResponse {
  data: PortfolioPaymentDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
  kpis: PortfolioKpis;
}

export interface BankRemittanceLineDto {
  id: string;
  bordereau_id: string;
  numero_bordereau: string;
  reglement_id: string;
  montant_tnd: string;
  est_representation: boolean;
  statut_ligne: RemittanceLineStatus;
  date_sort: string | null;
  frais_bancaires_tnd: string;
  reglement: {
    id: string;
    numero_reglement: string;
    mode_reglement: PaymentMethod;
    reference_piece: string | null;
    banque_emettrice: string | null;
    tireur: string | null;
    date_echeance_piece: string | null;
    statut: PaymentStatus;
    politique_impaye_appliquee: UnpaidHandlingPolicy | null;
    reliquat_impaye_tnd: string;
    nb_rejets: number;
    client: {
      id: string;
      code_client: string;
      raison_sociale: string;
    };
    withholding_tax: {
      id: string;
      montant_rs_tnd: string;
      statut_certificat: WithholdingCertStatus;
    } | null;
  };
}

export interface BankRemittanceDto {
  id: string;
  tenant_id: string;
  numero_bordereau: string;
  exercice_comptable: number;
  compte_banque_id: string;
  compte_banque: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
    banque_nom: string | null;
    agence: string | null;
    rib_iban: string | null;
  };
  type_bordereau: RemittanceType;
  date_remise: string;
  statut: RemittanceStatus;
  nb_pieces: number;
  montant_total_tnd: string;
  montant_lettres_fr: string | null;
  montant_lettres_ar: string | null;
  notes: string | null;
  submitted_at: string | null;
  submitted_by: string | null;
  closed_at: string | null;
  lignes: BankRemittanceLineDto[];
  documentsLies?: LinkedDocumentsGroup;
  created_at: string;
  updated_at: string;
  version_lock: number;
}

export interface PaginatedBankRemittancesResponse {
  data: BankRemittanceDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}
