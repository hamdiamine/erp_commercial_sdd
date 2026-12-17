export type SectorEntityType =
  | "DIRECTION_CENTRALE"
  | "DIRECTION_REGIONALE"
  | "ZONE"
  | "SECTEUR";

export type SectorStatus = "ACTIF" | "INACTIF";

export const SECTOR_ENTITY_TYPES: readonly SectorEntityType[] = [
  "DIRECTION_CENTRALE",
  "DIRECTION_REGIONALE",
  "ZONE",
  "SECTEUR"
] as const;

export interface TunisianGovernorate {
  readonly value: string;
  readonly labelFr: string;
  readonly labelAr: string;
}

/**
 * Liste canonique des 24 gouvernorats de la République Tunisienne (FR / AR).
 */
export const TUNISIAN_GOVERNORATES: readonly TunisianGovernorate[] = [
  { value: "Ariana", labelFr: "Ariana", labelAr: "أريانة" },
  { value: "Béja", labelFr: "Béja", labelAr: "باجة" },
  { value: "Ben Arous", labelFr: "Ben Arous", labelAr: "بن عروس" },
  { value: "Bizerte", labelFr: "Bizerte", labelAr: "بنزرت" },
  { value: "Gabès", labelFr: "Gabès", labelAr: "قابس" },
  { value: "Gafsa", labelFr: "Gafsa", labelAr: "قفصة" },
  { value: "Jendouba", labelFr: "Jendouba", labelAr: "جندوبة" },
  { value: "Kairouan", labelFr: "Kairouan", labelAr: "القيروان" },
  { value: "Kasserine", labelFr: "Kasserine", labelAr: "القصرين" },
  { value: "Kébili", labelFr: "Kébili", labelAr: "قبلي" },
  { value: "Le Kef", labelFr: "Le Kef", labelAr: "الكاف" },
  { value: "Mahdia", labelFr: "Mahdia", labelAr: "المهدية" },
  { value: "La Manouba", labelFr: "La Manouba", labelAr: "منوبة" },
  { value: "Médenine", labelFr: "Médenine", labelAr: "مدنين" },
  { value: "Monastir", labelFr: "Monastir", labelAr: "المنستير" },
  { value: "Nabeul", labelFr: "Nabeul", labelAr: "نابل" },
  { value: "Sfax", labelFr: "Sfax", labelAr: "صفاقس" },
  { value: "Sidi Bouzid", labelFr: "Sidi Bouzid", labelAr: "سيدي بوزيد" },
  { value: "Siliana", labelFr: "Siliana", labelAr: "سليانة" },
  { value: "Sousse", labelFr: "Sousse", labelAr: "سوسة" },
  { value: "Tataouine", labelFr: "Tataouine", labelAr: "تطاوين" },
  { value: "Tozeur", labelFr: "Tozeur", labelAr: "توزر" },
  { value: "Tunis", labelFr: "Tunis", labelAr: "تونس" },
  { value: "Zaghouan", labelFr: "Zaghouan", labelAr: "زغوان" }
] as const;

export function getGovernorateLabel(value: string, isArabic: boolean): string {
  const match = TUNISIAN_GOVERNORATES.find(
    (g) => g.value.toLowerCase() === value.trim().toLowerCase()
  );
  if (!match) return value;
  return isArabic ? match.labelAr : match.labelFr;
}

export function getSuggestedChildType(parentType: SectorEntityType): SectorEntityType {
  switch (parentType) {
    case "DIRECTION_CENTRALE":
      return "DIRECTION_REGIONALE";
    case "DIRECTION_REGIONALE":
      return "ZONE";
    case "ZONE":
      return "SECTEUR";
    case "SECTEUR":
      return "SECTEUR";
  }
}
