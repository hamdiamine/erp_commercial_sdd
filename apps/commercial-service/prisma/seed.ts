import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  PrismaClient,
  type CustomerType,
  type DueDateBase,
  type GeneralParameterValueType,
  type PaymentMethod,
  type PriceListScope,
  type PriceListStatus,
  type ReasonUsageCategory,
  type RiskLevel,
  type TreasuryAccountType,
  type TriggerMode
} from "../src/generated/prisma/index.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface VocabularyTypeSeedRecord {
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  is_hierarchical: boolean;
  is_system: boolean;
}

export interface GeneralParameterSeedRecord {
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  type_valeur: GeneralParameterValueType;
  valeur_numerique: string | null;
  valeur_string: string | null;
  modifiable: boolean;
  description: string | null;
}

export function loadVocabularyTypeReferenceData(): VocabularyTypeSeedRecord[] {
  const filePath = path.join(__dirname, "seeds", "vocabulary-types.reference.json");
  return JSON.parse(fs.readFileSync(filePath, "utf-8")) as VocabularyTypeSeedRecord[];
}

export function loadGeneralParameterReferenceData(): GeneralParameterSeedRecord[] {
  const filePath = path.join(__dirname, "seeds", "general-parameters.reference.json");
  return JSON.parse(fs.readFileSync(filePath, "utf-8")) as GeneralParameterSeedRecord[];
}

export interface DemoVocabularySeedRecord {
  type_code: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  ordre_affichage: number;
}

const DEFAULT_ENTITY_TYPE_VOCABULARIES: readonly DemoVocabularySeedRecord[] = [
  {
    type_code: "TYPE_ENTITE",
    code: "DIRECTION_CENTRALE",
    libelle_fr: "Direction Centrale",
    libelle_ar: "الإدارة المركزية",
    ordre_affichage: 1
  },
  {
    type_code: "TYPE_ENTITE",
    code: "DIRECTION_REGIONALE",
    libelle_fr: "Direction Régionale",
    libelle_ar: "الإدارة الجهوية",
    ordre_affichage: 2
  },
  {
    type_code: "TYPE_ENTITE",
    code: "GOUVERNORAT",
    libelle_fr: "Gouvernorat",
    libelle_ar: "ولاية",
    ordre_affichage: 3
  },
  {
    type_code: "TYPE_ENTITE",
    code: "ZONE",
    libelle_fr: "Zone",
    libelle_ar: "منطقة",
    ordre_affichage: 4
  },
  {
    type_code: "TYPE_ENTITE",
    code: "SECTEUR",
    libelle_fr: "Secteur",
    libelle_ar: "قطاع",
    ordre_affichage: 5
  }
];

const DEFAULT_UNIT_VOCABULARIES: readonly DemoVocabularySeedRecord[] = [
  {
    type_code: "UNITE_MESURE",
    code: "UNITE",
    libelle_fr: "Unité",
    libelle_ar: "وحدة",
    ordre_affichage: 1
  },
  {
    type_code: "UNITE_MESURE",
    code: "FORFAIT",
    libelle_fr: "Forfait",
    libelle_ar: "جزافي",
    ordre_affichage: 2
  },
  {
    type_code: "UNITE_MESURE",
    code: "JOUR",
    libelle_fr: "Jour",
    libelle_ar: "يوم",
    ordre_affichage: 3
  },
  {
    type_code: "UNITE_MESURE",
    code: "HEURE",
    libelle_fr: "Heure",
    libelle_ar: "ساعة",
    ordre_affichage: 4
  },
  {
    type_code: "UNITE_MESURE",
    code: "LICENCE",
    libelle_fr: "Licence",
    libelle_ar: "رخصة",
    ordre_affichage: 5
  }
];

const DEFAULT_FAMILY_NATURE_VOCABULARIES: readonly DemoVocabularySeedRecord[] = [
  { type_code: "NATURE_FAMILLE", code: "BIEN", libelle_fr: "Bien", libelle_ar: "سلعة", ordre_affichage: 1 },
  { type_code: "NATURE_FAMILLE", code: "SERVICE", libelle_fr: "Service", libelle_ar: "خدمة", ordre_affichage: 2 },
  { type_code: "NATURE_FAMILLE", code: "LICENCE", libelle_fr: "Licence", libelle_ar: "رخصة", ordre_affichage: 3 },
  { type_code: "NATURE_FAMILLE", code: "FORFAIT", libelle_fr: "Forfait", libelle_ar: "باقة جزافية", ordre_affichage: 4 }
];

const DEFAULT_ARTICLE_TYPE_VOCABULARIES: readonly DemoVocabularySeedRecord[] = [
  { type_code: "TYPE_ARTICLE", code: "SERVICE", libelle_fr: "Prestation de service", libelle_ar: "خدمة", ordre_affichage: 1 },
  { type_code: "TYPE_ARTICLE", code: "LICENCE", libelle_fr: "Licence", libelle_ar: "رخصة", ordre_affichage: 2 },
  { type_code: "TYPE_ARTICLE", code: "BIEN", libelle_fr: "Bien matériel", libelle_ar: "سلعة مادية", ordre_affichage: 3 },
  { type_code: "TYPE_ARTICLE", code: "ELEMENT_FACTURATION", libelle_fr: "Élément de facturation", libelle_ar: "عنصر فوترة", ordre_affichage: 4 }
];

const DEMO_VOCABULARIES: readonly DemoVocabularySeedRecord[] = [
  ...DEFAULT_ENTITY_TYPE_VOCABULARIES,
  ...DEFAULT_UNIT_VOCABULARIES,
  ...DEFAULT_FAMILY_NATURE_VOCABULARIES,
  ...DEFAULT_ARTICLE_TYPE_VOCABULARIES,
  { type_code: "MARQUE", code: "MRQ-01", libelle_fr: "Marque Alpha", libelle_ar: "علامة ألفا", ordre_affichage: 1 },
  { type_code: "MARQUE", code: "MRQ-02", libelle_fr: "Marque Beta", libelle_ar: "علامة بيتا", ordre_affichage: 2 },
  { type_code: "MODELE", code: "MOD-01", libelle_fr: "Modèle Standard", libelle_ar: "موديل قياسي", ordre_affichage: 1 },
  { type_code: "MODELE", code: "MOD-02", libelle_fr: "Modèle Pro", libelle_ar: "موديل احترافي", ordre_affichage: 2 },
  { type_code: "TYPE_CARACTERISTIQUE", code: "FREQUENCE", libelle_fr: "Fréquence", libelle_ar: "التردد", ordre_affichage: 1 },
  { type_code: "TYPE_CARACTERISTIQUE", code: "NORME_IP", libelle_fr: "Norme IP", libelle_ar: "معيار الحماية IP", ordre_affichage: 2 },
  { type_code: "TYPE_CARACTERISTIQUE", code: "COULEUR", libelle_fr: "Couleur", libelle_ar: "اللون", ordre_affichage: 3 },
  { type_code: "TYPE_CARACTERISTIQUE", code: "CAPACITE", libelle_fr: "Capacité", libelle_ar: "السعة", ordre_affichage: 4 },
  { type_code: "COULEURS_STD", code: "NOIR", libelle_fr: "Noir", libelle_ar: "أسود", ordre_affichage: 1 },
  { type_code: "COULEURS_STD", code: "BLANC", libelle_fr: "Blanc", libelle_ar: "أبيض", ordre_affichage: 2 },
  { type_code: "COULEURS_STD", code: "GRIS", libelle_fr: "Gris", libelle_ar: "رمادي", ordre_affichage: 3 },
  { type_code: "CATEGORIE_ARTICLE", code: "ART-CAT-01", libelle_fr: "Services Conseil", libelle_ar: "خدمات استشارية", ordre_affichage: 1 },
  { type_code: "CATEGORIE_ARTICLE", code: "ART-CAT-02", libelle_fr: "Équipements IT", libelle_ar: "معدات إعلامية", ordre_affichage: 2 }
];

export interface DemoSectorSeedRecord {
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  type_entite_code: string;
  parent_code: string | null;
  description: string | null;
}

const DEMO_SECTORS: readonly DemoSectorSeedRecord[] = [
  {
    code: "DC-00",
    libelle_fr: "Direction Centrale",
    libelle_ar: "الإدارة المركزية",
    type_entite_code: "DIRECTION_CENTRALE",
    parent_code: null,
    description: "Siège national et coordination commerciale"
  },
  {
    code: "DR-TUN",
    libelle_fr: "Direction Régionale Tunis",
    libelle_ar: "الإدارة الجهوية تونس",
    type_entite_code: "DIRECTION_REGIONALE",
    parent_code: "DC-00",
    description: "Direction régionale couvrant le Grand Tunis"
  },
  {
    code: "GOV-TUN",
    libelle_fr: "Gouvernorat de Tunis",
    libelle_ar: "ولاية تونس",
    type_entite_code: "GOUVERNORAT",
    parent_code: "DR-TUN",
    description: "Gouvernorat de Tunis"
  },
  {
    code: "SEC-TUN-01",
    libelle_fr: "Secteur Grand Tunis",
    libelle_ar: "قطاع تونس الكبرى",
    type_entite_code: "SECTEUR",
    parent_code: "GOV-TUN",
    description: "Secteur commercial Grand Tunis"
  },
  {
    code: "DR-SFAX",
    libelle_fr: "Direction Régionale Sfax",
    libelle_ar: "الإدارة الجهوية صفاقس",
    type_entite_code: "DIRECTION_REGIONALE",
    parent_code: "DC-00",
    description: "Direction régionale Sud-Est"
  }
];

export interface DemoVatRateSeedRecord {
  code: string;
  taux: string;
  libelle: string;
  libelle_ar: string | null;
}

const DEFAULT_VAT_RATES: readonly DemoVatRateSeedRecord[] = [
  { code: "TVA-0", taux: "0.00", libelle: "TVA Exonérée 0 %", libelle_ar: "أداء معفى 0 %" },
  { code: "TVA-7", taux: "7.00", libelle: "TVA Réduite 7 %", libelle_ar: "أداء مخفض 7 %" },
  { code: "TVA-13", taux: "13.00", libelle: "TVA Intermédiaire 13 %", libelle_ar: "أداء متوسط 13 %" },
  { code: "TVA-19", taux: "19.00", libelle: "TVA Standard 19 %", libelle_ar: "أداء قياسي 19 %" }
];

export interface DemoArticleFamilySeedRecord {
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  nature_code: string;
  tva_defaut_code: string;
  compte_produit: string;
  axe_analytique_code: string | null;
}

const DEMO_ARTICLE_FAMILIES: readonly DemoArticleFamilySeedRecord[] = [
  {
    code: "FAM-SRV",
    libelle_fr: "Prestations & Services",
    libelle_ar: "الخدمات والاستشارات",
    nature_code: "SERVICE",
    tva_defaut_code: "TVA-19",
    compte_produit: "706100",
    axe_analytique_code: "AXE-SRV"
  },
  {
    code: "FAM-BIEN",
    libelle_fr: "Équipements & Matériels",
    libelle_ar: "المعدات والتجهيزات",
    nature_code: "BIEN",
    tva_defaut_code: "TVA-19",
    compte_produit: "707100",
    axe_analytique_code: "AXE-MAT"
  }
];

export interface DemoArticleSubFamilySeedRecord {
  code: string;
  famille_code: string;
  parent_code: string | null;
  libelle_fr: string;
  libelle_ar: string | null;
  remise_max_pct: string | null;
  description: string | null;
}

const DEMO_ARTICLE_SUBFAMILIES: readonly DemoArticleSubFamilySeedRecord[] = [
  {
    code: "SF-AUDIT",
    famille_code: "FAM-SRV",
    parent_code: null,
    libelle_fr: "Audit & Conseil",
    libelle_ar: "التدقيق والاستشارة",
    remise_max_pct: "15.00",
    description: "Prestations d'audit organisationnel et technique"
  },
  {
    code: "SF-AUDIT-SEC",
    famille_code: "FAM-SRV",
    parent_code: "SF-AUDIT",
    libelle_fr: "Audit Sécurité & Conformité",
    libelle_ar: "تدقيق الأمن والمطابقة",
    remise_max_pct: "10.00",
    description: "Sous-sous-famille dédiée aux audits sécurité SI"
  },
  {
    code: "SF-MAT-IT",
    famille_code: "FAM-BIEN",
    parent_code: null,
    libelle_fr: "Matériel Informatique",
    libelle_ar: "معدات إعلامية",
    remise_max_pct: "8.00",
    description: "Serveurs, postes de travail et équipements réseau"
  }
];

export interface DemoArticleServiceSeedRecord {
  code: string;
  type_article_code: string;
  designation_fr: string;
  designation_ar: string | null;
  famille_code: string;
  sous_famille_code: string;
  unite_code: string;
  type_entite_indexation_code: string | null;
  soumis_fodec: boolean;
  prix_verrouille_facture: boolean;
}

const DEMO_ARTICLES: readonly DemoArticleServiceSeedRecord[] = [
  {
    code: "SRV-AUD-01",
    type_article_code: "SERVICE",
    designation_fr: "Journée Audit Commercial & SI",
    designation_ar: "يوم تدقيق تجاري ونظم معلومات",
    famille_code: "FAM-SRV",
    sous_famille_code: "SF-AUDIT",
    unite_code: "JOUR",
    type_entite_indexation_code: "DIRECTION_REGIONALE",
    soumis_fodec: false,
    prix_verrouille_facture: true
  },
  {
    code: "SRV-SEC-01",
    type_article_code: "SERVICE",
    designation_fr: "Forfait Audit Sécurité Applicative",
    designation_ar: "باقة تدقيق أمن التطبيقات",
    famille_code: "FAM-SRV",
    sous_famille_code: "SF-AUDIT-SEC",
    unite_code: "FORFAIT",
    type_entite_indexation_code: null,
    soumis_fodec: false,
    prix_verrouille_facture: true
  },
  {
    code: "MAT-SRV-01",
    type_article_code: "BIEN",
    designation_fr: "Serveur Rack Entreprise 1U",
    designation_ar: "خادم مؤسساتي 1U",
    famille_code: "FAM-BIEN",
    sous_famille_code: "SF-MAT-IT",
    unite_code: "UNITE",
    type_entite_indexation_code: "GOUVERNORAT",
    soumis_fodec: true,
    prix_verrouille_facture: true
  }
];

export interface DefaultPaymentTermSeedRecord {
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  mode_reglement: PaymentMethod;
  base_calcul_echeance: DueDateBase;
  nb_jours: number;
  fin_de_mois: boolean;
  nb_echeances: number;
  tranches_json: Array<{ pct: number; jours: number }>;
  taux_rs_defaut: string;
}

const DEFAULT_PAYMENT_TERMS: readonly DefaultPaymentTermSeedRecord[] = [
  {
    code: "MOD-COMPTANT",
    libelle_fr: "Paiement comptant",
    libelle_ar: "دفع نقدي فوري",
    mode_reglement: "ESPECES",
    base_calcul_echeance: "DATE_FACTURATION",
    nb_jours: 0,
    fin_de_mois: false,
    nb_echeances: 1,
    tranches_json: [{ pct: 100, jours: 0 }],
    taux_rs_defaut: "0.00"
  },
  {
    code: "MOD-VIR45",
    libelle_fr: "Virement bancaire à 45 jours",
    libelle_ar: "تحويل بنكي خلال 45 يوما",
    mode_reglement: "VIREMENT",
    base_calcul_echeance: "DATE_FACTURATION",
    nb_jours: 45,
    fin_de_mois: false,
    nb_echeances: 1,
    tranches_json: [{ pct: 100, jours: 45 }],
    taux_rs_defaut: "1.00"
  },
  {
    code: "MOD-CHQ30FM",
    libelle_fr: "Chèque à 30 jours fin de mois",
    libelle_ar: "شيك خلال 30 يوما نهاية الشهر",
    mode_reglement: "CHEQUE",
    base_calcul_echeance: "DATE_FACTURATION",
    nb_jours: 30,
    fin_de_mois: true,
    nb_echeances: 1,
    tranches_json: [{ pct: 100, jours: 30 }],
    taux_rs_defaut: "1.00"
  },
  {
    code: "MOD-ECH3",
    libelle_fr: "Échelonné 3 tranches (40% / 30% / 30%)",
    libelle_ar: "دفع مقسط على 3 أقساط (40% / 30% / 30%)",
    mode_reglement: "EFFET_TRAITE",
    base_calcul_echeance: "DATE_FACTURATION",
    nb_jours: 90,
    fin_de_mois: false,
    nb_echeances: 3,
    tranches_json: [
      { pct: 40, jours: 30 },
      { pct: 30, jours: 60 },
      { pct: 30, jours: 90 }
    ],
    taux_rs_defaut: "0.00"
  }
];

export interface DefaultReasonActionSeedRecord {
  code: string;
  categorie_usage: ReasonUsageCategory;
  libelle_fr: string;
  libelle_ar: string | null;
  mode_declenchement: TriggerMode;
  delai_apres_echeance_j: number | null;
  ordre_escalade: number | null;
  modele_message_code: string | null;
}

const DEFAULT_REASONS_DUNNING: readonly DefaultReasonActionSeedRecord[] = [
  {
    code: "MRCL-ERR",
    categorie_usage: "MOTIF_RECLAMATION",
    libelle_fr: "Erreur de facturation ou quantité",
    libelle_ar: "خطأ في الفوترة أو الكمية",
    mode_declenchement: "MANUEL",
    delai_apres_echeance_j: null,
    ordre_escalade: null,
    modele_message_code: null
  },
  {
    code: "MSOL-CLI",
    categorie_usage: "MOTIF_SOLDE_CMD",
    libelle_fr: "Solde commande à la demande du client",
    libelle_ar: "إغلاق الطلب بناء على طلب الحريف",
    mode_declenchement: "MANUEL",
    delai_apres_echeance_j: null,
    ordre_escalade: null,
    modele_message_code: null
  },
  {
    code: "MREJ-REM",
    categorie_usage: "MOTIF_REJET",
    libelle_fr: "Remise commerciale hors plafond autorisé",
    libelle_ar: "تخفيض تجاري يتجاوز السقف المسموح به",
    mode_declenchement: "MANUEL",
    delai_apres_echeance_j: null,
    ordre_escalade: null,
    modele_message_code: null
  },
  {
    code: "AREC-REL1",
    categorie_usage: "ACTION_RECOUVREMENT",
    libelle_fr: "Relance amiable niveau 1 (E-mail)",
    libelle_ar: "تذكير ودي المستوى 1 (بريد إلكتروني)",
    mode_declenchement: "AUTOMATIQUE",
    delai_apres_echeance_j: 10,
    ordre_escalade: 1,
    modele_message_code: "TPL-RELANCE-1"
  },
  {
    code: "AREC-REL2",
    categorie_usage: "ACTION_RECOUVREMENT",
    libelle_fr: "Relance ferme niveau 2 (Mise en demeure)",
    libelle_ar: "تذكير حازم المستوى 2 (إنذار بالدفع)",
    mode_declenchement: "AUTOMATIQUE",
    delai_apres_echeance_j: 25,
    ordre_escalade: 2,
    modele_message_code: "TPL-RELANCE-2"
  }
];

export interface DefaultCustomerCategorySeedRecord {
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  niveau_risque: RiskLevel;
  encours_defaut_tnd: string;
  remise_max_pct: string | null;
  delai_alerte_contentieux_j: number;
  blocage_auto_impaye: boolean;
  scenario_relance_code: string | null;
}

const DEFAULT_CUSTOMER_CATEGORIES: readonly DefaultCustomerCategorySeedRecord[] = [
  {
    code: "CAT-GC",
    libelle_fr: "Grands Comptes & Corporate",
    libelle_ar: "الحسابات الكبرى والمؤسسات",
    niveau_risque: "SOLVABLE",
    encours_defaut_tnd: "150000.000",
    remise_max_pct: "15.00",
    delai_alerte_contentieux_j: 90,
    blocage_auto_impaye: false,
    scenario_relance_code: "AREC-REL1"
  },
  {
    code: "CAT-PME",
    libelle_fr: "PME & Entreprises",
    libelle_ar: "المؤسسات الصغرى والمتوسطة",
    niveau_risque: "MOYENNEMENT_SOLVABLE",
    encours_defaut_tnd: "50000.000",
    remise_max_pct: "10.00",
    delai_alerte_contentieux_j: 60,
    blocage_auto_impaye: true,
    scenario_relance_code: "AREC-REL1"
  },
  {
    code: "CAT-RISQ",
    libelle_fr: "Clients sous surveillance",
    libelle_ar: "حرفاء تحت المراقبة",
    niveau_risque: "A_RISQUE",
    encours_defaut_tnd: "5000.000",
    remise_max_pct: "5.00",
    delai_alerte_contentieux_j: 30,
    blocage_auto_impaye: true,
    scenario_relance_code: "AREC-REL2"
  },
  {
    code: "CAT-PONC",
    libelle_fr: "Clients ponctuels / Comptant",
    libelle_ar: "حرفاء عرضيون / نقدي",
    niveau_risque: "PONCTUEL",
    encours_defaut_tnd: "0.000",
    remise_max_pct: "2.00",
    delai_alerte_contentieux_j: 15,
    blocage_auto_impaye: true,
    scenario_relance_code: null
  }
];

export interface DemoCustomerSeedRecord {
  code_client: string;
  raison_sociale: string;
  type_client: CustomerType;
  matricule_fiscal: string;
  registre_rne: string | null;
  email_facturation: string;
  telephone: string;
  adresse: string;
  categorie_code: string;
  secteur_code: string;
  modalite_code: string | null;
  encours_autorise_tnd: string;
  exonere_tva: boolean;
  fodec_exempt: boolean;
  stamp_duty_exempt: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_po_ref: string | null;
  vat_suspension_valid_from: string | null;
  vat_suspension_valid_until: string | null;
}

const DEMO_CUSTOMERS: readonly DemoCustomerSeedRecord[] = [
  {
    code_client: "CL-00001",
    raison_sociale: "Carthage Industries SARL",
    type_client: "MORALE",
    matricule_fiscal: "1234567/A/M/000",
    registre_rne: "B01123452020",
    email_facturation: "facturation@carthage-industries.tn",
    telephone: "+216 71 234 567",
    adresse: "Zone Industrielle Charguia II, 2035 Ariana, Tunisie",
    categorie_code: "CAT-PME",
    secteur_code: "SEC-TUN-01",
    modalite_code: "MOD-VIR45",
    encours_autorise_tnd: "50000.000",
    exonere_tva: false,
    fodec_exempt: false,
    stamp_duty_exempt: false,
    vat_suspension_cert_number: null,
    vat_suspension_po_ref: null,
    vat_suspension_valid_from: null,
    vat_suspension_valid_until: null
  },
  {
    code_client: "CL-00002",
    raison_sociale: "Tunisie Export Tech SA",
    type_client: "MORALE",
    matricule_fiscal: "1456789B/A/M/000",
    registre_rne: "B01987652021",
    email_facturation: "compta@tunisie-export-tech.tn",
    telephone: "+216 71 890 123",
    adresse: "Les Berges du Lac II, 1053 Tunis, Tunisie",
    categorie_code: "CAT-GC",
    secteur_code: "DR-TUN",
    modalite_code: "MOD-CHQ30FM",
    encours_autorise_tnd: "150000.000",
    exonere_tva: true,
    fodec_exempt: true,
    stamp_duty_exempt: false,
    vat_suspension_cert_number: "ATT-TVA-2026-0042",
    vat_suspension_po_ref: "BCV-2026-118",
    vat_suspension_valid_from: "2026-01-01",
    vat_suspension_valid_until: "2026-12-31"
  },
  {
    code_client: "CL-00003",
    raison_sociale: "Sami Ben Ali",
    type_client: "PHYSIQUE",
    matricule_fiscal: "08451236",
    registre_rne: null,
    email_facturation: "sami.benali@example.tn",
    telephone: "+216 98 112 233",
    adresse: "Avenue Habib Bourguiba, 3000 Sfax, Tunisie",
    categorie_code: "CAT-PONC",
    secteur_code: "DR-SFAX",
    modalite_code: "MOD-COMPTANT",
    encours_autorise_tnd: "0.000",
    exonere_tva: false,
    fodec_exempt: false,
    stamp_duty_exempt: false,
    vat_suspension_cert_number: null,
    vat_suspension_po_ref: null,
    vat_suspension_valid_from: null,
    vat_suspension_valid_until: null
  }
];

export interface DemoPriceListLineSeedRecord {
  article_code: string;
  qte_min: string;
  qte_max: string;
  prix_unitaire_ht: string;
  taux_remise_pct: string;
}

export interface DemoPriceListSeedRecord {
  code: string;
  intitule: string;
  portee: PriceListScope;
  categorie_client_code: string | null;
  devise: string;
  date_debut: string;
  date_fin: string;
  statut: PriceListStatus;
  lignes: readonly DemoPriceListLineSeedRecord[];
}

const DEMO_PRICE_LISTS: readonly DemoPriceListSeedRecord[] = [
  {
    code: "TAR-2026-STD",
    intitule: "Tarif Standard Global 2026",
    portee: "GLOBAL",
    categorie_client_code: null,
    devise: "TND",
    date_debut: "2026-01-01",
    date_fin: "2026-12-31",
    statut: "ACTIVE",
    lignes: [
      {
        article_code: "SRV-AUD-01",
        qte_min: "1.000",
        qte_max: "5.000",
        prix_unitaire_ht: "450.000",
        taux_remise_pct: "0.00"
      },
      {
        article_code: "SRV-AUD-01",
        qte_min: "6.000",
        qte_max: "20.000",
        prix_unitaire_ht: "420.000",
        taux_remise_pct: "5.00"
      },
      {
        article_code: "MAT-SRV-01",
        qte_min: "1.000",
        qte_max: "10.000",
        prix_unitaire_ht: "6500.000",
        taux_remise_pct: "0.00"
      }
    ]
  },
  {
    code: "TAR-PUB-2026",
    intitule: "Grille Secteur Public 2026",
    portee: "CATEGORIE_CLIENT",
    categorie_client_code: "CAT-PUB",
    devise: "TND",
    date_debut: "2026-01-01",
    date_fin: "2026-12-31",
    statut: "ACTIVE",
    lignes: [
      {
        article_code: "SRV-AUD-01",
        qte_min: "1.000",
        qte_max: "10.000",
        prix_unitaire_ht: "410.000",
        taux_remise_pct: "3.00"
      },
      {
        article_code: "SRV-SEC-01",
        qte_min: "1.000",
        qte_max: "5.000",
        prix_unitaire_ht: "3200.000",
        taux_remise_pct: "5.00"
      }
    ]
  }
];

export interface DefaultPenaltyFormulaSeedRecord {
  code: string;
  intitule: string;
  expression: string;
  taux_fixe_pct: string;
  plafond_pct: string;
  jours_franchise: number;
  modifiable_facture: boolean;
}

const DEFAULT_PENALTY_FORMULAS: readonly DefaultPenaltyFormulaSeedRecord[] = [
  {
    code: "PEN-PUB-01",
    intitule: "Pénalité Marchés Publics (0,1 %/jour plafonnée à 5 %)",
    expression: "MIN(MONTANT_HT * 0.001 * NB_JOURS_RETARD, MONTANT_HT * 0.05)",
    taux_fixe_pct: "0.1000",
    plafond_pct: "5.00",
    jours_franchise: 0,
    modifiable_facture: true
  },
  {
    code: "PEN-FORF",
    intitule: "Pénalité Forfaitaire + 10 TND/jour",
    expression: "50 + 10 * NB_JOURS_RETARD",
    taux_fixe_pct: "0.0000",
    plafond_pct: "10.00",
    jours_franchise: 5,
    modifiable_facture: true
  }
];

export interface DefaultTreasuryAccountSeedRecord {
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  type_compte: TreasuryAccountType;
  devise: string;
  banque_nom: string | null;
  rib_iban: string | null;
  agence: string | null;
  solde_initial_tnd: string;
  gestion_session_requise: boolean;
}

const DEFAULT_TREASURY_ACCOUNTS: readonly DefaultTreasuryAccountSeedRecord[] = [
  {
    code: "CAISSE-PRINC",
    libelle_fr: "Caisse Principale",
    libelle_ar: "الصندوق الرئيسي",
    type_compte: "CAISSE",
    devise: "TND",
    banque_nom: null,
    rib_iban: null,
    agence: null,
    solde_initial_tnd: "0.000",
    gestion_session_requise: false
  },
  {
    code: "BNQ-PRINC",
    libelle_fr: "Banque Principale",
    libelle_ar: "البنك الرئيسي",
    type_compte: "BANQUE",
    devise: "TND",
    banque_nom: "BIAT",
    rib_iban: "08001000123456789012",
    agence: "Tunis Centre",
    solde_initial_tnd: "0.000",
    gestion_session_requise: false
  }
];

export async function seedTenantReferentials(
  prisma: PrismaClient,
  tenantId: string,
  actorUserId: string
): Promise<{
  vocabularyTypesCount: number;
  demoVocabulariesCount: number;
  parametersCount: number;
  demoSectorsCount: number;
  vatRatesCount: number;
  demoArticleFamiliesCount: number;
  demoArticleSubFamiliesCount: number;
  demoArticlesCount: number;
  paymentTermsCount: number;
  reasonsDunningCount: number;
  customerCategoriesCount: number;
  demoCustomersCount: number;
  demoPriceListsCount: number;
  penaltyFormulasCount: number;
  treasuryAccountsCount: number;
  warehousesCount: number;
}> {
  const vocabularyTypes = loadVocabularyTypeReferenceData();
  const generalParameters = loadGeneralParameterReferenceData();

  await prisma.$transaction(async (tx) => {
    const typeIdByCode = new Map<string, string>();

    for (const vt of vocabularyTypes) {
      const normalizedCode = vt.code.trim().toUpperCase();
      const upsertedType = await tx.vocabularyType.upsert({
        where: {
          tenant_id_code: {
            tenant_id: tenantId,
            code: normalizedCode
          }
        },
        update: {
          libelle_fr: vt.libelle_fr,
          libelle_ar: vt.libelle_ar,
          is_hierarchical: vt.is_hierarchical,
          is_system: vt.is_system,
          updated_by: actorUserId
        },
        create: {
          tenant_id: tenantId,
          code: normalizedCode,
          libelle_fr: vt.libelle_fr,
          libelle_ar: vt.libelle_ar,
          is_hierarchical: vt.is_hierarchical,
          is_system: vt.is_system,
          created_by: actorUserId,
          updated_by: actorUserId
        }
      });
      typeIdByCode.set(normalizedCode, upsertedType.id);
    }

    const entityTypeVocabIdByCode = new Map<string, string>();
    const unitVocabIdByCode = new Map<string, string>();
    const natureVocabIdByCode = new Map<string, string>();
    const articleTypeVocabIdByCode = new Map<string, string>();
    const brandVocabIdByCode = new Map<string, string>();
    const modelVocabIdByCode = new Map<string, string>();
    const charTypeVocabIdByCode = new Map<string, string>();
    for (const demo of DEMO_VOCABULARIES) {
      const typeId = typeIdByCode.get(demo.type_code);
      if (!typeId) continue;
      const normalizedCode = demo.code.trim().toUpperCase();
      const upsertedVocab = await tx.vocabulary.upsert({
        where: {
          tenant_id_type_vocabulaire_id_code: {
            tenant_id: tenantId,
            type_vocabulaire_id: typeId,
            code: normalizedCode
          }
        },
        update: {},
        create: {
          tenant_id: tenantId,
          type_vocabulaire_id: typeId,
          code: normalizedCode,
          libelle_fr: demo.libelle_fr,
          libelle_ar: demo.libelle_ar,
          ordre_affichage: demo.ordre_affichage,
          statut: "ACTIF",
          created_by: actorUserId,
          updated_by: actorUserId
        }
      });
      if (demo.type_code === "TYPE_ENTITE") {
        entityTypeVocabIdByCode.set(normalizedCode, upsertedVocab.id);
      } else if (demo.type_code === "UNITE_MESURE") {
        unitVocabIdByCode.set(normalizedCode, upsertedVocab.id);
      } else if (demo.type_code === "NATURE_FAMILLE") {
        natureVocabIdByCode.set(normalizedCode, upsertedVocab.id);
      } else if (demo.type_code === "TYPE_ARTICLE") {
        articleTypeVocabIdByCode.set(normalizedCode, upsertedVocab.id);
      } else if (demo.type_code === "MARQUE") {
        brandVocabIdByCode.set(normalizedCode, upsertedVocab.id);
      } else if (demo.type_code === "MODELE") {
        modelVocabIdByCode.set(normalizedCode, upsertedVocab.id);
      } else if (demo.type_code === "TYPE_CARACTERISTIQUE") {
        charTypeVocabIdByCode.set(normalizedCode, upsertedVocab.id);
      }
    }

    // Seed demo hierarchy links: TYPE_ARTICLE (BIEN) -> MARQUE (MRQ-01, MRQ-02) -> MODELE (MOD-01, MOD-02)
    const bienTypeId = articleTypeVocabIdByCode.get("BIEN");
    const mrq01Id = brandVocabIdByCode.get("MRQ-01");
    const mrq02Id = brandVocabIdByCode.get("MRQ-02");
    const mod01Id = modelVocabIdByCode.get("MOD-01");
    const mod02Id = modelVocabIdByCode.get("MOD-02");

    const hierarchyPairs: Array<[string | undefined, string | undefined]> = [
      [bienTypeId, mrq01Id],
      [bienTypeId, mrq02Id],
      [mrq01Id, mod01Id],
      [mrq01Id, mod02Id]
    ];
    for (const [parentId, childId] of hierarchyPairs) {
      if (!parentId || !childId) continue;
      await tx.vocabularyHierarchy.upsert({
        where: {
          tenant_id_parent_vocabulaire_id_child_vocabulaire_id: {
            tenant_id: tenantId,
            parent_vocabulaire_id: parentId,
            child_vocabulaire_id: childId
          }
        },
        update: {},
        create: {
          tenant_id: tenantId,
          parent_vocabulaire_id: parentId,
          child_vocabulaire_id: childId,
          created_by: actorUserId
        }
      });
    }

    // Seed demo characteristic profiles (idempotent):
    // Level 1: (BIEN, null, null) -> FREQUENCE (free, unit MHz), COULEUR (COULEURS_STD)
    // Level 2: (BIEN, MRQ-01, null, heriter_parent = true) -> NORME_IP (free)
    const freqCharId = charTypeVocabIdByCode.get("FREQUENCE");
    const couleurCharId = charTypeVocabIdByCode.get("COULEUR");
    const normeIpCharId = charTypeVocabIdByCode.get("NORME_IP");
    const couleursTypeId = typeIdByCode.get("COULEURS_STD");

    if (bienTypeId && freqCharId && couleurCharId && couleursTypeId) {
      const existingBaseProfile = await tx.characteristicProfile.findFirst({
        where: {
          tenant_id: tenantId,
          type_article_id: bienTypeId,
          marque_id: null,
          modele_id: null
        },
        select: { id: true }
      });

      if (!existingBaseProfile) {
        await tx.characteristicProfile.create({
          data: {
            tenant_id: tenantId,
            type_article_id: bienTypeId,
            marque_id: null,
            modele_id: null,
            heriter_parent: true,
            statut: "ACTIF",
            created_by: actorUserId,
            updated_by: actorUserId,
            lignes: {
              create: [
                {
                  tenant_id: tenantId,
                  type_caracteristique_id: freqCharId,
                  saisie_libre: true,
                  type_vocabulaire_id: null,
                  obligatoire: false,
                  ordre_affichage: 10,
                  unite_affichage: "MHz",
                  inclure_designation_pdf: false
                },
                {
                  tenant_id: tenantId,
                  type_caracteristique_id: couleurCharId,
                  saisie_libre: false,
                  type_vocabulaire_id: couleursTypeId,
                  obligatoire: false,
                  ordre_affichage: 20,
                  unite_affichage: null,
                  inclure_designation_pdf: false
                }
              ]
            }
          }
        });
      }

      if (mrq01Id && normeIpCharId) {
        const existingBrandProfile = await tx.characteristicProfile.findFirst({
          where: {
            tenant_id: tenantId,
            type_article_id: bienTypeId,
            marque_id: mrq01Id,
            modele_id: null
          },
          select: { id: true }
        });

        if (!existingBrandProfile) {
          await tx.characteristicProfile.create({
            data: {
              tenant_id: tenantId,
              type_article_id: bienTypeId,
              marque_id: mrq01Id,
              modele_id: null,
              heriter_parent: true,
              statut: "ACTIF",
              created_by: actorUserId,
              updated_by: actorUserId,
              lignes: {
                create: [
                  {
                    tenant_id: tenantId,
                    type_caracteristique_id: normeIpCharId,
                    saisie_libre: true,
                    type_vocabulaire_id: null,
                    obligatoire: false,
                    ordre_affichage: 30,
                    unite_affichage: null,
                    inclure_designation_pdf: false
                  }
                ]
              }
            }
          });
        }
      }
    }

    for (const param of generalParameters) {
      const normalizedCode = param.code.trim().toUpperCase();
      await tx.generalParameter.upsert({
        where: {
          tenant_id_code: {
            tenant_id: tenantId,
            code: normalizedCode
          }
        },
        update: {
          libelle_fr: param.libelle_fr,
          libelle_ar: param.libelle_ar,
          description: param.description,
          modifiable: param.modifiable,
          updated_by: actorUserId
        },
        create: {
          tenant_id: tenantId,
          code: normalizedCode,
          libelle_fr: param.libelle_fr,
          libelle_ar: param.libelle_ar,
          type_valeur: param.type_valeur,
          valeur_numerique: param.valeur_numerique,
          valeur_string: param.valeur_string,
          modifiable: param.modifiable,
          description: param.description,
          created_by: actorUserId,
          updated_by: actorUserId
        }
      });
    }

    const sectorByCode = new Map<string, { id: string; path: string }>();
    for (const sector of DEMO_SECTORS) {
      const normalizedCode = sector.code.trim().toUpperCase();
      const typeEntiteId = entityTypeVocabIdByCode.get(
        sector.type_entite_code.trim().toUpperCase()
      );
      if (!typeEntiteId) continue;

      const parentEntry = sector.parent_code
        ? (sectorByCode.get(sector.parent_code.trim().toUpperCase()) ?? null)
        : null;
      const parentId = parentEntry?.id ?? null;

      const existingSector = await tx.sectorZone.findUnique({
        where: {
          tenant_id_code: {
            tenant_id: tenantId,
            code: normalizedCode
          }
        },
        select: { id: true, path: true }
      });

      if (existingSector) {
        sectorByCode.set(normalizedCode, existingSector);
        continue;
      }

      const newId = crypto.randomUUID();
      const computedPath = parentEntry ? `${parentEntry.path}${newId}/` : `/${newId}/`;

      const createdSector = await tx.sectorZone.create({
        data: {
          id: newId,
          tenant_id: tenantId,
          code: normalizedCode,
          libelle_fr: sector.libelle_fr,
          libelle_ar: sector.libelle_ar,
          type_entite_id: typeEntiteId,
          parent_id: parentId,
          path: computedPath,
          statut: "ACTIF",
          description: sector.description,
          created_by: actorUserId,
          updated_by: actorUserId
        },
        select: { id: true, path: true }
      });
      sectorByCode.set(normalizedCode, createdSector);
    }

    const vatRateIdByCode = new Map<string, string>();
    for (const vat of DEFAULT_VAT_RATES) {
      const normalizedCode = vat.code.trim().toUpperCase();
      const upsertedVat = await tx.vatRate.upsert({
        where: {
          tenant_id_code: {
            tenant_id: tenantId,
            code: normalizedCode
          }
        },
        update: {},
        create: {
          tenant_id: tenantId,
          code: normalizedCode,
          taux: vat.taux,
          libelle: vat.libelle,
          libelle_ar: vat.libelle_ar,
          statut: "ACTIF",
          created_by: actorUserId,
          updated_by: actorUserId
        },
        select: { id: true }
      });
      vatRateIdByCode.set(normalizedCode, upsertedVat.id);
    }

    const familyIdByCode = new Map<string, string>();
    for (const family of DEMO_ARTICLE_FAMILIES) {
      const normalizedCode = family.code.trim().toUpperCase();
      const natureId = natureVocabIdByCode.get(family.nature_code.trim().toUpperCase());
      const tvaDefautId = vatRateIdByCode.get(family.tva_defaut_code.trim().toUpperCase());
      if (!natureId || !tvaDefautId) continue;

      const upsertedFamily = await tx.articleFamily.upsert({
        where: {
          tenant_id_code: {
            tenant_id: tenantId,
            code: normalizedCode
          }
        },
        update: {},
        create: {
          tenant_id: tenantId,
          code: normalizedCode,
          libelle_fr: family.libelle_fr,
          libelle_ar: family.libelle_ar,
          nature_id: natureId,
          tva_defaut_id: tvaDefautId,
          compte_produit: family.compte_produit,
          axe_analytique_code: family.axe_analytique_code,
          statut: "ACTIF",
          created_by: actorUserId,
          updated_by: actorUserId
        },
        select: { id: true }
      });
      familyIdByCode.set(normalizedCode, upsertedFamily.id);
    }

    const subFamilyByCode = new Map<string, { id: string; path: string }>();
    for (const subFamily of DEMO_ARTICLE_SUBFAMILIES) {
      const normalizedCode = subFamily.code.trim().toUpperCase();
      const familleId = familyIdByCode.get(subFamily.famille_code.trim().toUpperCase());
      if (!familleId) continue;

      const existingSubFamily = await tx.articleSubFamily.findUnique({
        where: {
          tenant_id_code: {
            tenant_id: tenantId,
            code: normalizedCode
          }
        },
        select: { id: true, path: true }
      });

      if (existingSubFamily) {
        subFamilyByCode.set(normalizedCode, existingSubFamily);
        continue;
      }

      const parentEntry = subFamily.parent_code
        ? (subFamilyByCode.get(subFamily.parent_code.trim().toUpperCase()) ?? null)
        : null;
      const newId = crypto.randomUUID();
      const computedPath = parentEntry ? `${parentEntry.path}${newId}/` : `/${newId}/`;

      const createdSubFamily = await tx.articleSubFamily.create({
        data: {
          id: newId,
          tenant_id: tenantId,
          code: normalizedCode,
          famille_id: familleId,
          parent_sous_famille_id: parentEntry?.id ?? null,
          path: computedPath,
          libelle_fr: subFamily.libelle_fr,
          libelle_ar: subFamily.libelle_ar,
          remise_max_pct: subFamily.remise_max_pct,
          description: subFamily.description,
          statut: "ACTIF",
          created_by: actorUserId,
          updated_by: actorUserId
        },
        select: { id: true, path: true }
      });
      subFamilyByCode.set(normalizedCode, createdSubFamily);
    }

    const articleIdByCode = new Map<string, string>();
    for (const article of DEMO_ARTICLES) {
      const normalizedCode = article.code.trim().toUpperCase();
      const familleId = familyIdByCode.get(article.famille_code.trim().toUpperCase());
      const subFamilyEntry = subFamilyByCode.get(article.sous_famille_code.trim().toUpperCase());
      const typeArticleId = articleTypeVocabIdByCode.get(
        article.type_article_code.trim().toUpperCase()
      );
      const uniteId = unitVocabIdByCode.get(article.unite_code.trim().toUpperCase());
      const indexEntityId = article.type_entite_indexation_code
        ? (entityTypeVocabIdByCode.get(article.type_entite_indexation_code.trim().toUpperCase()) ??
          null)
        : null;
      if (!familleId || !subFamilyEntry || !typeArticleId || !uniteId) continue;

      const upsertedArticle = await tx.articleService.upsert({
        where: {
          tenant_id_code: {
            tenant_id: tenantId,
            code: normalizedCode
          }
        },
        update: {},
        create: {
          tenant_id: tenantId,
          code: normalizedCode,
          type_article_id: typeArticleId,
          designation_fr: article.designation_fr,
          designation_ar: article.designation_ar,
          famille_id: familleId,
          sous_famille_id: subFamilyEntry.id,
          unite_id: uniteId,
          type_entite_indexation_id: indexEntityId,
          soumis_fodec: article.soumis_fodec,
          prix_verrouille_facture: article.prix_verrouille_facture,
          elements_lies_ids: [],
          statut: "ACTIF",
          created_by: actorUserId,
          updated_by: actorUserId
        },
        select: { id: true }
      });
      articleIdByCode.set(normalizedCode, upsertedArticle.id);
    }

    const paymentTermIdByCode = new Map<string, string>();
    for (const term of DEFAULT_PAYMENT_TERMS) {
      const normalizedCode = term.code.trim().toUpperCase();
      const upsertedTerm = await tx.paymentTerm.upsert({
        where: {
          tenant_id_code: {
            tenant_id: tenantId,
            code: normalizedCode
          }
        },
        update: {},
        create: {
          tenant_id: tenantId,
          code: normalizedCode,
          libelle_fr: term.libelle_fr,
          libelle_ar: term.libelle_ar,
          mode_reglement: term.mode_reglement,
          base_calcul_echeance: term.base_calcul_echeance,
          nb_jours: term.nb_jours,
          fin_de_mois: term.fin_de_mois,
          nb_echeances: term.nb_echeances,
          tranches_json: term.tranches_json,
          taux_rs_defaut: term.taux_rs_defaut,
          statut: "ACTIF",
          created_by: actorUserId,
          updated_by: actorUserId
        },
        select: { id: true }
      });
      paymentTermIdByCode.set(normalizedCode, upsertedTerm.id);
    }

    const reasonActionIdByCode = new Map<string, string>();
    for (const item of DEFAULT_REASONS_DUNNING) {
      const normalizedCode = item.code.trim().toUpperCase();
      const upsertedReason = await tx.reasonAction.upsert({
        where: {
          tenant_id_code: {
            tenant_id: tenantId,
            code: normalizedCode
          }
        },
        update: {},
        create: {
          tenant_id: tenantId,
          code: normalizedCode,
          categorie_usage: item.categorie_usage,
          libelle_fr: item.libelle_fr,
          libelle_ar: item.libelle_ar,
          mode_declenchement: item.mode_declenchement,
          delai_apres_echeance_j: item.delai_apres_echeance_j,
          ordre_escalade: item.ordre_escalade,
          modele_message_code: item.modele_message_code,
          statut: "ACTIF",
          created_by: actorUserId,
          updated_by: actorUserId
        },
        select: { id: true }
      });
      reasonActionIdByCode.set(normalizedCode, upsertedReason.id);
    }

    const customerCategoryByCode = new Map<string, { id: string; niveau_risque: RiskLevel }>();
    for (const cat of DEFAULT_CUSTOMER_CATEGORIES) {
      const normalizedCode = cat.code.trim().toUpperCase();
      const scenarioId = cat.scenario_relance_code
        ? (reasonActionIdByCode.get(cat.scenario_relance_code.trim().toUpperCase()) ?? null)
        : null;
      const upsertedCat = await tx.customerCategory.upsert({
        where: {
          tenant_id_code: {
            tenant_id: tenantId,
            code: normalizedCode
          }
        },
        update: {},
        create: {
          tenant_id: tenantId,
          code: normalizedCode,
          libelle_fr: cat.libelle_fr,
          libelle_ar: cat.libelle_ar,
          niveau_risque: cat.niveau_risque,
          encours_defaut_tnd: cat.encours_defaut_tnd,
          remise_max_pct: cat.remise_max_pct,
          delai_alerte_contentieux_j: cat.delai_alerte_contentieux_j,
          blocage_auto_impaye: cat.blocage_auto_impaye,
          scenario_relance_id: scenarioId,
          statut: "ACTIF",
          created_by: actorUserId,
          updated_by: actorUserId
        },
        select: { id: true, niveau_risque: true }
      });
      customerCategoryByCode.set(normalizedCode, upsertedCat);
    }

    for (const cust of DEMO_CUSTOMERS) {
      const normalizedCode = cust.code_client.trim().toUpperCase();
      const catEntry = customerCategoryByCode.get(cust.categorie_code.trim().toUpperCase());
      const sectorEntry = sectorByCode.get(cust.secteur_code.trim().toUpperCase());
      if (!catEntry || !sectorEntry) continue;

      const modaliteId = cust.modalite_code
        ? (paymentTermIdByCode.get(cust.modalite_code.trim().toUpperCase()) ?? null)
        : null;

      await tx.customer.upsert({
        where: {
          tenant_id_code_client: {
            tenant_id: tenantId,
            code_client: normalizedCode
          }
        },
        update: {},
        create: {
          tenant_id: tenantId,
          code_client: normalizedCode,
          raison_sociale: cust.raison_sociale,
          type_client: cust.type_client,
          matricule_fiscal: cust.matricule_fiscal.trim().toUpperCase(),
          registre_rne: cust.registre_rne,
          email_facturation: cust.email_facturation,
          telephone: cust.telephone,
          adresse: cust.adresse,
          categorie_client_id: catEntry.id,
          niveau_risque: catEntry.niveau_risque,
          secteur_zone_id: sectorEntry.id,
          commercial_user_id: actorUserId,
          modalite_paiement_id: modaliteId,
          encours_autorise_tnd: cust.encours_autorise_tnd,
          encours_consomme_tnd: "0.000",
          exonere_tva: cust.exonere_tva,
          fodec_exempt: cust.fodec_exempt,
          stamp_duty_exempt: cust.stamp_duty_exempt,
          vat_suspension_cert_number: cust.vat_suspension_cert_number,
          vat_suspension_po_ref: cust.vat_suspension_po_ref,
          vat_suspension_valid_from: cust.vat_suspension_valid_from
            ? new Date(`${cust.vat_suspension_valid_from}T00:00:00.000Z`)
            : null,
          vat_suspension_valid_until: cust.vat_suspension_valid_until
            ? new Date(`${cust.vat_suspension_valid_until}T00:00:00.000Z`)
            : null,
          statut: "ACTIF",
          created_by: actorUserId,
          updated_by: actorUserId
        }
      });
    }

    for (const pl of DEMO_PRICE_LISTS) {
      const normalizedCode = pl.code.trim().toUpperCase();
      const categoryId = pl.categorie_client_code
        ? (customerCategoryByCode.get(pl.categorie_client_code.trim().toUpperCase())?.id ?? null)
        : null;
      if (pl.portee === "CATEGORIE_CLIENT" && !categoryId) continue;

      const resolvedLines = pl.lignes
        .map((line) => {
          const articleId = articleIdByCode.get(line.article_code.trim().toUpperCase());
          if (!articleId) return null;
          return {
            tenant_id: tenantId,
            article_id: articleId,
            qte_min: line.qte_min,
            qte_max: line.qte_max,
            prix_unitaire_ht: line.prix_unitaire_ht,
            taux_remise_pct: line.taux_remise_pct
          };
        })
        .filter((l): l is NonNullable<typeof l> => l !== null);

      await tx.priceList.upsert({
        where: {
          tenant_id_code: {
            tenant_id: tenantId,
            code: normalizedCode
          }
        },
        update: {},
        create: {
          tenant_id: tenantId,
          code: normalizedCode,
          intitule: pl.intitule,
          portee: pl.portee,
          client_id: null,
          categorie_client_id: categoryId,
          devise: pl.devise,
          date_debut: new Date(`${pl.date_debut}T00:00:00.000Z`),
          date_fin: new Date(`${pl.date_fin}T00:00:00.000Z`),
          statut: pl.statut,
          created_by: actorUserId,
          updated_by: actorUserId,
          lignes: {
            create: resolvedLines
          }
        }
      });
    }

    for (const formula of DEFAULT_PENALTY_FORMULAS) {
      const normalizedCode = formula.code.trim().toUpperCase();
      await tx.penaltyFormula.upsert({
        where: {
          tenant_id_code: {
            tenant_id: tenantId,
            code: normalizedCode
          }
        },
        update: {},
        create: {
          tenant_id: tenantId,
          code: normalizedCode,
          intitule: formula.intitule,
          expression: formula.expression,
          taux_fixe_pct: formula.taux_fixe_pct,
          plafond_pct: formula.plafond_pct,
          jours_franchise: formula.jours_franchise,
          modifiable_facture: formula.modifiable_facture,
          statut: "ACTIF",
          created_by: actorUserId,
          updated_by: actorUserId
        }
      });
    }

    for (const account of DEFAULT_TREASURY_ACCOUNTS) {
      const normalizedCode = account.code.trim().toUpperCase();
      await tx.treasuryAccount.upsert({
        where: {
          tenant_id_code: {
            tenant_id: tenantId,
            code: normalizedCode
          }
        },
        update: {},
        create: {
          tenant_id: tenantId,
          code: normalizedCode,
          libelle_fr: account.libelle_fr,
          libelle_ar: account.libelle_ar,
          type_compte: account.type_compte,
          devise: account.devise,
          banque_nom: account.banque_nom,
          rib_iban: account.rib_iban,
          agence: account.agence,
          solde_initial_tnd: account.solde_initial_tnd,
          solde_courant_tnd: account.solde_initial_tnd,
          gestion_session_requise: account.gestion_session_requise,
          statut: "ACTIF",
          created_by: actorUserId,
          updated_by: actorUserId
        }
      });
    }

    // Seed default warehouse (DEP-PRINCIPAL) if tenant has no default warehouse yet
    const existingDefaultWarehouse = await tx.warehouse.findFirst({
      where: {
        tenant_id: tenantId,
        est_defaut: true
      },
      select: { id: true }
    });

    await tx.warehouse.upsert({
      where: {
        tenant_id_code: {
          tenant_id: tenantId,
          code: "DEP-PRINCIPAL"
        }
      },
      update: {},
      create: {
        tenant_id: tenantId,
        code: "DEP-PRINCIPAL",
        libelle_fr: "Dépôt Principal",
        libelle_ar: "المستودع الرئيسي",
        adresse: null,
        type_depot: "PRINCIPAL",
        est_defaut: existingDefaultWarehouse === null,
        statut: "ACTIF",
        created_by: actorUserId,
        updated_by: actorUserId
      }
    });
  });

  return {
    vocabularyTypesCount: vocabularyTypes.length,
    demoVocabulariesCount: DEMO_VOCABULARIES.length,
    parametersCount: generalParameters.length,
    demoSectorsCount: DEMO_SECTORS.length,
    vatRatesCount: DEFAULT_VAT_RATES.length,
    demoArticleFamiliesCount: DEMO_ARTICLE_FAMILIES.length,
    demoArticleSubFamiliesCount: DEMO_ARTICLE_SUBFAMILIES.length,
    demoArticlesCount: DEMO_ARTICLES.length,
    paymentTermsCount: DEFAULT_PAYMENT_TERMS.length,
    reasonsDunningCount: DEFAULT_REASONS_DUNNING.length,
    customerCategoriesCount: DEFAULT_CUSTOMER_CATEGORIES.length,
    demoCustomersCount: DEMO_CUSTOMERS.length,
    demoPriceListsCount: DEMO_PRICE_LISTS.length,
    penaltyFormulasCount: DEFAULT_PENALTY_FORMULAS.length,
    treasuryAccountsCount: DEFAULT_TREASURY_ACCOUNTS.length,
    warehousesCount: 1
  };
}

const DEFAULT_DEMO_TENANT_ID = "00000000-0000-4000-8000-000000000001";
const DEFAULT_SYSTEM_USER_ID = "00000000-0000-4000-8000-000000000000";

async function main(): Promise<void> {
  const tenantId = process.env["SEED_TENANT_ID"] ?? DEFAULT_DEMO_TENANT_ID;
  const actorUserId = process.env["SEED_USER_ID"] ?? DEFAULT_SYSTEM_USER_ID;

  const prisma = new PrismaClient();
  try {
    const result = await seedTenantReferentials(prisma, tenantId, actorUserId);
    console.log("============================================================");
    console.log("[commercial-service:seed] Référentiels initialisés :");
    console.log(`  Tenant ID              : ${tenantId}`);
    console.log(`  Types de vocabulaires  : ${String(result.vocabularyTypesCount)}`);
    console.log(`  Paramètres généraux    : ${String(result.parametersCount)}`);
    console.log(`  Secteurs / Directions  : ${String(result.demoSectorsCount)}`);
    console.log(`  Familles d'articles    : ${String(result.demoArticleFamiliesCount)}`);
    console.log(`  Sous-familles articles : ${String(result.demoArticleSubFamiliesCount)}`);
    console.log(`  Articles / Services    : ${String(result.demoArticlesCount)}`);
    console.log(`  Modalités de paiement  : ${String(result.paymentTermsCount)}`);
    console.log(`  Motifs & Relances      : ${String(result.reasonsDunningCount)}`);
    console.log(`  Catégories clients     : ${String(result.customerCategoriesCount)}`);
    console.log(`  Clients de démo        : ${String(result.demoCustomersCount)}`);
    console.log(`  Fiches tarifs de démo  : ${String(result.demoPriceListsCount)}`);
    console.log(`  Formules de pénalité   : ${String(result.penaltyFormulasCount)}`);
    console.log("============================================================");
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((error: unknown) => {
    console.error("[commercial-service:seed] Failed:", error);
    process.exit(1);
  });
}
