import type { TFunction } from "i18next";
import { toast } from "sonner";
import { ApiError } from "../../lib/api-client.js";
import type { SalesStockWarningDto } from "./types.js";

/**
 * Formats API errors with rich details for stock errors (`ERR-STK-INSUFFICIENT-STOCK`,
 * `ERR-STK-PERIOD-LOCKED`, etc.) in FR/AR.
 */
export function formatSalesApiError(err: unknown, t: TFunction): string {
  if (err instanceof ApiError) {
    if (err.code === "ERR-STK-INSUFFICIENT-STOCK" && Array.isArray(err.details)) {
      const byField = new Map(err.details.map((d) => [d.field, d.reason]));
      const disponible = byField.get("disponible");
      const demande = byField.get("demande");
      const manquant = byField.get("manquant");
      if (disponible && demande && manquant) {
        return t("sales:stock.insufficientStockDetail", {
          disponible,
          demande,
          manquant
        });
      }
    }
    const key = `errors:api.${err.code}`;
    const translated = t(key);
    return translated !== key ? translated : err.message;
  }
  return t("errors:api.UNKNOWN");
}

/**
 * Displays a non-blocking warning toast if validation succeeded under ALERTE negative stock policy.
 */
export function notifyStockWarnings(
  warnings: readonly SalesStockWarningDto[] | undefined,
  t: TFunction
): void {
  if (!warnings || warnings.length === 0) return;
  toast.warning(t("sales:stock.negativeWarningTitle"), {
    description: t("sales:stock.negativeWarningDescription", {
      count: warnings.length,
      stock: warnings[0]?.stock_apres ?? ""
    })
  });
}
