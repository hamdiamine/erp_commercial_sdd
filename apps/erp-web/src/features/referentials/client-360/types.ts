import type { DocumentLinkItem, DocumentLinkType } from "../../../lib/document-links.js";

export type CustomerRiskBadgeStatus =
  | "SAIN"
  | "SURVEILLANCE"
  | "PLAFOND_ATTEINT"
  | "IMPAYES_ACTIFS";

export type StatementMovementType =
  | "FACTURE"
  | "AVOIR"
  | "REGLEMENT"
  | "REGULARISATION_IMPAYE"
  | "REJET_IMPAYE"
  | "ENCAISSEMENT_REPRESENTATION";

export interface Client360AgingBucket {
  montantTnd: string;
  count: number;
}

export interface Client360DashboardResponse {
  profil: {
    id: string;
    code: string;
    raisonSociale: string;
    matriculeFiscal: string;
    emailFacturation: string;
    telephone: string;
    statut: string;
    actif: boolean;
    niveauRisque: string;
    statutRisque: CustomerRiskBadgeStatus;
    categorieClient: {
      id: string;
      code: string;
      libelleFr: string;
      libelleAr: string | null;
    };
    entite: {
      id: string;
      code: string;
      libelleFr: string;
      libelleAr: string | null;
    };
  };
  periode: {
    dateFrom: string;
    dateTo: string;
    previousDateFrom: string;
    previousDateTo: string;
  };
  kpis: {
    caNetPeriodeTnd: string | null;
    caNetPeriodePrecedenteTnd: string | null;
    caVariationPct: string | null;
    creanceOuverteTnd: string;
    echuEnRetardTnd: string;
    dontImpayesTnd: string;
    portefeuilleEnCoursTnd: string | null;
    nbPiecesPortefeuille: number | null;
    plafondCreditTnd: string;
    encoursConsommeTnd: string;
    encoursDisponibleTnd: string;
    tauxUtilisationPlafond: number;
    encoursLiberationMode: "A_LA_RECEPTION" | "A_L_ENCAISSEMENT";
    rsEnAttenteTnd: string | null;
    nbCertificatsRsEnAttente: number | null;
  };
  compteurs: {
    devis: number | null;
    commandes: number | null;
    bonsLivraison: number | null;
    factures: number | null;
    avoirs: number | null;
    reglements: number | null;
    portefeuille: number | null;
    certificatsRs: number | null;
  };
  alertes: {
    impayesOuverts: { nb: number; montantTnd: string };
    blNonFactures: { nb: number; montantEstimeTnd: string };
    devisExpirantBientot: { nb: number; montantTnd: string };
    certificatsRsEnAttente: { nb: number; montantTnd: string };
    alertePlafond: { active: boolean; ratioPct: number; niveau: "NONE" | "WARNING" | "CRITICAL" };
  };
  balanceAgee: {
    nonEchuTnd: string;
    j0_30Tnd: string;
    j31_60Tnd: string;
    j61_90Tnd: string;
    plus90Tnd: string;
    totalTnd: string;
    tranches: {
      nonEchu: Client360AgingBucket;
      j0_30: Client360AgingBucket;
      j31_60: Client360AgingBucket;
      j61_90: Client360AgingBucket;
      plus90: Client360AgingBucket;
    };
  };
  activiteRecente: DocumentLinkItem[];
  permissionsScope: {
    sales: boolean;
    treasury: boolean;
  };
}

export interface Client360StatementLine {
  id: string;
  docType: DocumentLinkType;
  docId: string;
  numero: string;
  date: string;
  typeMouvement: StatementMovementType;
  libelle: string;
  statut: string;
  note: string | null;
  debitTnd: string;
  creditTnd: string;
  soldeProgressifTnd: string;
}

export interface Client360StatementResponse {
  clientId: string;
  dateFrom: string | null;
  dateTo: string | null;
  soldeInitialTnd: string;
  totalDebitTnd: string;
  totalCreditTnd: string;
  soldeFinalTnd: string;
  creanceOuverteActuelleTnd: string;
  avancesNonLettreesTnd: string;
  isReconciled: boolean;
  lignes: Client360StatementLine[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export type Client360AnalyticsPeriod = "12m" | "current_year" | "all";

export interface Client360MonthlyCaPoint {
  mois: string;
  caNetNTnd: string;
  caNetN1Tnd: string;
  nbFacturesN: number;
  nbAvoirsN: number;
}

export interface Client360TopArticleItem {
  articleId: string;
  code: string;
  designation: string;
  designationAr: string | null;
  quantiteNette: string;
  caNetHtTnd: string;
  caNetTtcTnd: string;
  partCaPourcent: number;
  derniereDateAchat: string;
}

export interface Client360AnalyticsResponse {
  clientId: string;
  period: Client360AnalyticsPeriod;
  evolutionCaMensuel: Client360MonthlyCaPoint[];
  totalCaNetNTnd: string;
  totalCaNetN1Tnd: string;
  variationPourcent: string | null;
  topArticles: Client360TopArticleItem[];
  comportementPaiement: {
    dsoReelJours: number | null;
    delaiContractuelJours: number | null;
    ecartDsoJours: number | null;
    tauxPaiementATempsPourcent: number | null;
    retardMoyenJours: number | null;
    nbFacturesAnalysees: number;
    nbIncidentsImpayes12m: number;
    montantIncidentsImpayes12mTnd: string;
  };
}

export type Client360TabId =
  | "overview"
  | "analytics"
  | "statement"
  | "sales"
  | "billing"
  | "treasury"
  | "profile";

export type SalesSubTab = "quotes" | "orders" | "deliveryNotes";
export type BillingSubTab = "invoices" | "creditNotes";
export type TreasurySubTab = "payments" | "portfolio" | "withholding";
