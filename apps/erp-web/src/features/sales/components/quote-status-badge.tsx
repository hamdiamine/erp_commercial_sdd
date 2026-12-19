import { useTranslation } from "react-i18next";
import { Badge, type BadgeProps } from "@repo/ui";
import type { QuoteStatus } from "../types.js";

const STATUS_VARIANT_MAP: Record<QuoteStatus, BadgeProps["variant"]> = {
  EN_COURS: "secondary",
  EN_VALIDATION: "warning",
  VALIDE: "success",
  REJETE: "danger",
  EXPIRE: "outline",
  CONVERTI_PARTIELLEMENT: "warning",
  CONVERTI: "success"
};

export function QuoteStatusBadge({ status }: { status: QuoteStatus }) {
  const { t } = useTranslation("sales");
  return <Badge variant={STATUS_VARIANT_MAP[status]}>{t(`quotes.statuses.${status}`)}</Badge>;
}
