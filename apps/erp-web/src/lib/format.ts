import type { SupportedLanguage } from "../i18n/config.js";

/**
 * Formats an ISO date string (YYYY-MM-DD) in fr-TN or ar-TN
 * ALWAYS using Western Latin digits (0-9) per ui-i18n-theming.md.
 */
export function formatLocalizedDate(isoDate: string, lang: SupportedLanguage): string {
  const date = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate;

  const locale = lang === "ar" ? "ar-TN-u-nu-latn" : "fr-TN";
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC"
  }).format(date);
}
