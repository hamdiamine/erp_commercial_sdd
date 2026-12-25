import type { LinkedDocumentsGroup } from "../../lib/document-links.js";

export type PurchaseOrderStatus =
  | "BROUILLON"
  | "VALIDE"
  | "RECUE_PARTIELLEMENT"
  | "RECUE"
  | "SOLDEE"
  | "ANNULEE";

export type GoodsReceiptStatus =
  | "BROUILLON"
  | "VALIDE"
  | "FACTURE_PARTIELLEMENT"
  | "FACTURE"
  | "ANNULE";

export type SupplierInvoiceStatus =
  | "BROUILLON"
  | "VALIDEE"
  | "PARTIELLEMENT_REGLEE"
  | "REGLEE"
  | "ANNULEE";

export type SupplierCreditNoteStatus = "BROUILLON" | "VALIDEE" | "ANNULEE";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export interface PurchaseOrderLineItem {
  id: string;
  commande_id: string;
  ordre: number;
  article_id: string | null;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  unite_code_snapshot: string;
  qte_commandee: string;
  qte_recue: string;
  qte_restante_a_recevoir: string;
  qte_facturee: string;
  prix_unitaire_ht: string;
  discount_type: "NONE" | "PERCENT" | "FIXED";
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

export interface PurchaseOrderItem {
  id: string;
  numero_commande: string;
  exercice_comptable: number;
  fournisseur_id: string;
  fournisseur: {
    id: string;
    code: string;
    raison_sociale: string;
    regime_tva: "ASSUJETTI" | "NON_ASSUJETTI" | "SUSPENSION";
  };
  depot_id: string | null;
  depot: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  } | null;
  date_commande: string;
  date_livraison_prevue: string | null;
  reference_devis_fournisseur: string | null;
  vat_suspension_applied: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_po_ref: string | null;
  statut: PurchaseOrderStatus;
  total_brut_ht: string;
  total_remise: string;
  total_net_ht: string;
  total_fodec: string;
  total_base_tva: string;
  total_tva: string;
  total_tva_suspendue: string;
  total_ttc: string;
  notes: string | null;
  motif_cloture_annul: string | null;
  version_lock: number;
  lignes: PurchaseOrderLineItem[];
  documentsLies: LinkedDocumentsGroup;
}

export interface GoodsReceiptLineItem {
  id: string;
  bon_reception_id: string;
  commande_ligne_id: string | null;
  ordre: number;
  article_id: string | null;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  unite_code_snapshot: string;
  qte_recue: string;
  qte_facturee: string;
  qte_restante_a_facturer: string;
  prix_unitaire_ht: string;
  discount_type: "NONE" | "PERCENT" | "FIXED";
  taux_remise_pct: string;
  remise_fixe_tnd: string;
  cout_unitaire_net_ht_tnd: string;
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

export interface GoodsReceiptItem {
  id: string;
  numero_br: string;
  has_legal_number: boolean;
  exercice_comptable: number;
  commande_id: string | null;
  commande: {
    id: string;
    numero_commande: string;
    statut: PurchaseOrderStatus;
  } | null;
  fournisseur_id: string;
  fournisseur: {
    id: string;
    code: string;
    raison_sociale: string;
    regime_tva: "ASSUJETTI" | "NON_ASSUJETTI" | "SUSPENSION";
  };
  depot_id: string;
  depot: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  };
  date_reception: string;
  reference_bl_fournisseur: string | null;
  vat_suspension_applied: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_po_ref: string | null;
  statut: GoodsReceiptStatus;
  stock_mouvement_genere: boolean;
  total_brut_ht: string;
  total_remise: string;
  total_net_ht: string;
  total_fodec: string;
  total_base_tva: string;
  total_tva: string;
  total_tva_suspendue: string;
  total_ttc: string;
  notes: string | null;
  version_lock: number;
  lignes: GoodsReceiptLineItem[];
  documentsLies: LinkedDocumentsGroup;
}

export interface SupplierInvoiceLineItem {
  id: string;
  facture_id: string;
  commande_ligne_id: string | null;
  br_ligne_id: string | null;
  ordre: number;
  article_id: string | null;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  unite_code_snapshot: string;
  quantite: string;
  prix_unitaire_ht: string;
  discount_type: "NONE" | "PERCENT" | "FIXED";
  taux_remise_pct: string;
  remise_fixe_tnd: string;
  cout_unitaire_net_ht_tnd: string;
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

export interface SupplierInvoiceItem {
  id: string;
  numero_interne: string;
  has_legal_number: boolean;
  numero_facture_fournisseur: string;
  exercice_comptable: number;
  commande_id: string | null;
  fournisseur_id: string;
  fournisseur: {
    id: string;
    code: string;
    raison_sociale: string;
    regime_tva: "ASSUJETTI" | "NON_ASSUJETTI" | "SUSPENSION";
  };
  depot_id: string | null;
  depot: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  } | null;
  date_facture: string;
  date_echeance: string;
  statut: SupplierInvoiceStatus;
  stock_mouvement_genere: boolean;
  vat_suspension_applied: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_po_ref: string | null;
  timbre_fiscal_applique: boolean;
  timbre_fiscal: string;
  montant_brut_ht: string;
  total_remise: string;
  montant_ht: string;
  montant_fodec: string;
  total_base_tva: string;
  montant_tva: string;
  total_tva_suspendue: string;
  montant_ttc: string;
  net_a_payer_ttc: string;
  reliquat_tnd: string;
  devise: string;
  notes: string | null;
  version_lock: number;
  lignes: SupplierInvoiceLineItem[];
  documentsLies: LinkedDocumentsGroup;
}

export interface SupplierCreditNoteLineItem {
  id: string;
  avoir_id: string;
  facture_ligne_id: string | null;
  ordre: number;
  article_id: string | null;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  unite_code_snapshot: string;
  quantite: string;
  prix_unitaire_ht: string;
  discount_type: "NONE" | "PERCENT" | "FIXED";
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

export interface SupplierCreditNoteItem {
  id: string;
  numero_interne: string;
  has_legal_number: boolean;
  numero_avoir_fournisseur: string | null;
  exercice_comptable: number;
  fournisseur_id: string;
  fournisseur: {
    id: string;
    code: string;
    raison_sociale: string;
    regime_tva: "ASSUJETTI" | "NON_ASSUJETTI" | "SUSPENSION";
  };
  facture_origine_id: string | null;
  facture_origine: {
    id: string;
    numero_interne: string;
    numero_facture_fournisseur: string;
    date_facture: string;
    statut: SupplierInvoiceStatus;
    net_a_payer_ttc: string;
  } | null;
  date_avoir: string;
  motif: string;
  retour_stock: boolean;
  depot_id: string | null;
  depot: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  } | null;
  stock_mouvement_genere: boolean;
  rembourser_timbre: boolean;
  accounting_sign: number;
  vat_suspension_applied: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_po_ref: string | null;
  montant_brut_ht: string;
  total_remise: string;
  montant_ht: string;
  montant_fodec: string;
  total_base_tva: string;
  montant_tva: string;
  total_tva_suspendue: string;
  timbre_fiscal: string;
  montant_ttc: string;
  statut: SupplierCreditNoteStatus;
  version_lock: number;
  lignes: SupplierCreditNoteLineItem[];
  documentsLies: LinkedDocumentsGroup;
}
