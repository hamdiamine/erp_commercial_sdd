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
