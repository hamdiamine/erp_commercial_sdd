import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import frCommon from "./locales/fr/common.json";
import arCommon from "./locales/ar/common.json";
import frAuth from "./locales/fr/auth.json";
import arAuth from "./locales/ar/auth.json";
import frReferentials from "./locales/fr/referentials.json";
import arReferentials from "./locales/ar/referentials.json";
import frSales from "./locales/fr/sales.json";
import arSales from "./locales/ar/sales.json";
import frTreasury from "./locales/fr/treasury.json";
import arTreasury from "./locales/ar/treasury.json";
import frPayments from "./locales/fr/payments.json";
import arPayments from "./locales/ar/payments.json";
import frInventory from "./locales/fr/inventory.json";
import arInventory from "./locales/ar/inventory.json";
import frPurchasing from "./locales/fr/purchasing.json";
import arPurchasing from "./locales/ar/purchasing.json";
import frErrors from "./locales/fr/errors.json";
import arErrors from "./locales/ar/errors.json";

export type SupportedLanguage = "fr" | "ar";

const LANG_COOKIE = "erp_lang";

function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const entry = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : undefined;
}

function writeCookie(name: string, value: string): void {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; SameSite=Lax`;
}

export function getDirection(lang: SupportedLanguage): "ltr" | "rtl" {
  return lang === "ar" ? "rtl" : "ltr";
}

export function applyDocumentLanguage(lang: SupportedLanguage): void {
  if (typeof document === "undefined") return;
  document.documentElement.lang = lang;
  document.documentElement.dir = getDirection(lang);
  writeCookie(LANG_COOKIE, lang);
}

const initialLanguage: SupportedLanguage = readCookie(LANG_COOKIE) === "ar" ? "ar" : "fr";

void i18n.use(initReactI18next).init({
  resources: {
    fr: {
      common: frCommon,
      auth: frAuth,
      referentials: frReferentials,
      sales: frSales,
      treasury: frTreasury,
      payments: frPayments,
      inventory: frInventory,
      purchasing: frPurchasing,
      errors: frErrors
    },
    ar: {
      common: arCommon,
      auth: arAuth,
      referentials: arReferentials,
      sales: arSales,
      treasury: arTreasury,
      payments: arPayments,
      inventory: arInventory,
      purchasing: arPurchasing,
      errors: arErrors
    }
  },
  lng: initialLanguage,
  fallbackLng: "fr",
  defaultNS: "common",
  ns: ["common", "auth", "referentials", "sales", "treasury", "payments", "inventory", "purchasing", "errors"],
  interpolation: {
    escapeValue: false
  }
});

applyDocumentLanguage(initialLanguage);

i18n.on("languageChanged", (lng) => {
  const normalized: SupportedLanguage = lng === "ar" ? "ar" : "fr";
  applyDocumentLanguage(normalized);
});

export default i18n;
