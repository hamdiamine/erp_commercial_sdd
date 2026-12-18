import { FiscalCalculationError } from "./errors.js";

export type AmountWordsLocale = "fr" | "ar";

// ============================================================================
// French (Tunisian legal invoice convention)
// ============================================================================

const FR_UNITS = [
  "zéro",
  "un",
  "deux",
  "trois",
  "quatre",
  "cinq",
  "six",
  "sept",
  "huit",
  "neuf",
  "dix",
  "onze",
  "douze",
  "treize",
  "quatorze",
  "quinze",
  "seize",
  "dix-sept",
  "dix-huit",
  "dix-neuf"
] as const;

const FR_TENS = [
  "",
  "dix",
  "vingt",
  "trente",
  "quarante",
  "cinquante",
  "soixante",
  "soixante",
  "quatre-vingt",
  "quatre-vingt"
] as const;

function frenchUnder100(n: number, allowPluralVingt: boolean): string {
  if (n < 20) {
    return FR_UNITS[n]!;
  }
  const ten = Math.floor(n / 10);
  const unit = n % 10;

  if (ten === 7) {
    if (unit === 1) return "soixante et onze";
    return `soixante-${FR_UNITS[10 + unit]!}`;
  }

  if (ten === 8) {
    if (unit === 0) return allowPluralVingt ? "quatre-vingts" : "quatre-vingt";
    return `quatre-vingt-${FR_UNITS[unit]!}`;
  }

  if (ten === 9) {
    return `quatre-vingt-${FR_UNITS[10 + unit]!}`;
  }

  const tenWord = FR_TENS[ten]!;
  if (unit === 0) return tenWord;
  if (unit === 1) return `${tenWord} et un`;
  return `${tenWord}-${FR_UNITS[unit]!}`;
}

function frenchUnder1000(n: number, allowPluralEnd: boolean): string {
  if (n < 100) {
    return frenchUnder100(n, allowPluralEnd);
  }
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  const hundredPrefix =
    hundreds === 1
      ? "cent"
      : `${FR_UNITS[hundreds]!} cent${rest === 0 && allowPluralEnd ? "s" : ""}`;
  if (rest === 0) {
    return hundredPrefix;
  }
  return `${hundredPrefix} ${frenchUnder100(rest, allowPluralEnd)}`;
}

function frenchIntegerToWords(n: bigint): string {
  if (n === 0n) return "zéro";

  const parts: string[] = [];
  const billions = Number(n / 1_000_000_000n);
  const millions = Number((n % 1_000_000_000n) / 1_000_000n);
  const thousands = Number((n % 1_000_000n) / 1_000n);
  const remainder = Number(n % 1_000n);

  if (billions > 0) {
    const label = billions === 1 ? "milliard" : "milliards";
    parts.push(`${frenchUnder1000(billions, false)} ${label}`);
  }
  if (millions > 0) {
    const label = millions === 1 ? "million" : "millions";
    parts.push(`${frenchUnder1000(millions, false)} ${label}`);
  }
  if (thousands > 0) {
    if (thousands === 1) {
      parts.push("mille");
    } else {
      parts.push(`${frenchUnder1000(thousands, false)} mille`);
    }
  }
  if (remainder > 0) {
    parts.push(frenchUnder1000(remainder, true));
  }

  return parts.join(" ");
}

function capitalizeFirst(s: string): string {
  if (s.length === 0) return s;
  return s[0]!.toUpperCase() + s.slice(1);
}

function formatFrenchTnd(dinars: bigint, millimes: bigint): string {
  if (dinars === 0n && millimes === 0n) {
    return "Zéro dinar";
  }

  const segments: string[] = [];

  if (dinars > 0n) {
    const dinarWords = frenchIntegerToWords(dinars);
    const needsDe = dinars >= 1_000_000n && dinars % 1_000_000n === 0n;
    const unit = dinars === 1n ? "dinar" : needsDe ? "de dinars" : "dinars";
    segments.push(`${dinarWords} ${unit}`);
  }

  if (millimes > 0n) {
    const millimeWords = frenchIntegerToWords(millimes);
    const unit = millimes === 1n ? "millime" : "millimes";
    segments.push(`${millimeWords} ${unit}`);
  }

  return capitalizeFirst(segments.join(" et "));
}

// ============================================================================
// Arabic (Tunisian legal invoice convention — MSA)
// ============================================================================

const AR_UNITS = [
  "",
  "واحد",
  "اثنان",
  "ثلاثة",
  "أربعة",
  "خمسة",
  "ستة",
  "سبعة",
  "ثمانية",
  "تسعة"
] as const;

const AR_TEENS = [
  "عشرة",
  "أحد عشر",
  "اثنا عشر",
  "ثلاثة عشر",
  "أربعة عشر",
  "خمسة عشر",
  "ستة عشر",
  "سبعة عشر",
  "ثمانية عشر",
  "تسعة عشر"
] as const;

const AR_TENS = [
  "",
  "عشرة",
  "عشرون",
  "ثلاثون",
  "أربعون",
  "خمسون",
  "ستون",
  "سبعون",
  "ثمانون",
  "تسعون"
] as const;

const AR_HUNDREDS = [
  "",
  "مئة",
  "مئتان",
  "ثلاثمئة",
  "أربعمئة",
  "خمسمئة",
  "ستمئة",
  "سبعمئة",
  "ثمانمئة",
  "تسعمئة"
] as const;

function arabicUnder1000(n: number): string {
  if (n === 0) return "";
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];

  if (h > 0) {
    parts.push(AR_HUNDREDS[h]!);
  }

  if (rem > 0) {
    if (rem < 10) {
      parts.push(AR_UNITS[rem]!);
    } else if (rem < 20) {
      parts.push(AR_TEENS[rem - 10]!);
    } else {
      const u = rem % 10;
      const t = Math.floor(rem / 10);
      if (u === 0) {
        parts.push(AR_TENS[t]!);
      } else {
        parts.push(`${AR_UNITS[u]!} و${AR_TENS[t]!}`);
      }
    }
  }

  return parts.join(" و");
}

function arabicGroupScale(
  count: number,
  singular: string,
  dual: string,
  pluralFew: string,
  singularAccusative: string
): string {
  if (count === 1) return singular;
  if (count === 2) return dual;
  const lastTwo = count % 100;
  if (lastTwo >= 3 && lastTwo <= 10) {
    return `${arabicUnder1000(count)} ${pluralFew}`;
  }
  return `${arabicUnder1000(count)} ${singularAccusative}`;
}

function arabicIntegerToWords(n: bigint): string {
  if (n === 0n) return "صفر";

  const parts: string[] = [];
  const billions = Number(n / 1_000_000_000n);
  const millions = Number((n % 1_000_000_000n) / 1_000_000n);
  const thousands = Number((n % 1_000_000n) / 1_000n);
  const remainder = Number(n % 1_000n);

  if (billions > 0) {
    parts.push(arabicGroupScale(billions, "مليار", "ملياران", "مليارات", "مليار"));
  }
  if (millions > 0) {
    parts.push(arabicGroupScale(millions, "مليون", "مليونان", "ملايين", "مليون"));
  }
  if (thousands > 0) {
    parts.push(arabicGroupScale(thousands, "ألف", "ألفان", "آلاف", "ألف"));
  }
  if (remainder > 0) {
    parts.push(arabicUnder1000(remainder));
  }

  return parts.join(" و");
}

function arabicCurrencyUnit(
  n: bigint,
  singular: string,
  dual: string,
  pluralFew: string,
  accusative: string
): string {
  if (n === 1n) return `${singular} واحد`;
  if (n === 2n) return dual;
  const lastTwo = Number(n % 100n);
  const words = arabicIntegerToWords(n);
  if (lastTwo >= 3 && lastTwo <= 10) {
    return `${words} ${pluralFew}`;
  }
  if (lastTwo >= 11 && lastTwo <= 99) {
    return `${words} ${accusative}`;
  }
  return `${words} ${singular}`;
}

function formatArabicTnd(dinars: bigint, millimes: bigint): string {
  if (dinars === 0n && millimes === 0n) {
    return "صفر دينار";
  }

  const segments: string[] = [];
  if (dinars > 0n) {
    segments.push(arabicCurrencyUnit(dinars, "دينار", "ديناران", "دنانير", "ديناراً"));
  }
  if (millimes > 0n) {
    segments.push(arabicCurrencyUnit(millimes, "مليم", "مليمان", "مليمات", "مليماً"));
  }

  return segments.join(" و");
}

// ============================================================================
// Public API
// ============================================================================

/**
 * Converts an exact amount in Tunisian Millimes (1 TND = 1000 millimes)
 * to legal words in French ("fr") or Arabic ("ar").
 * Pure, deterministic, zero runtime dependencies.
 */
export function amountToWordsTnd(
  millimes: number | bigint,
  locale: AmountWordsLocale
): string {
  let value: bigint;
  if (typeof millimes === "bigint") {
    if (millimes < 0n) {
      throw new FiscalCalculationError(
        "INVALID_MILLIMES",
        "Amount in millimes must be non-negative"
      );
    }
    value = millimes;
  } else {
    if (!Number.isSafeInteger(millimes) || millimes < 0) {
      throw new FiscalCalculationError(
        "INVALID_MILLIMES",
        `Amount in millimes must be a non-negative safe integer (received ${String(millimes)})`
      );
    }
    value = BigInt(millimes);
  }

  const dinars = value / 1000n;
  const remMillimes = value % 1000n;

  return locale === "ar"
    ? formatArabicTnd(dinars, remMillimes)
    : formatFrenchTnd(dinars, remMillimes);
}
