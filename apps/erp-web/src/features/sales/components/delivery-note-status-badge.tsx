import { useTranslation } from "react-i18next";
import { Badge } from "@repo/ui";
import type { DeliveryNoteStatus, DeliveryNoteType } from "../types.js";

const STATUS_VARIANTS: Record<
  DeliveryNoteStatus,
  "default" | "secondary" | "success" | "warning" | "danger" | "outline"
> = {
  BROUILLON: "secondary",
  VALIDE: "warning",
  FACTURE_PARTIELLEMENT: "warning",
  FACTURE: "success",
  ANNULE: "danger"
};

export function DeliveryNoteStatusBadge({ status }: { status: DeliveryNoteStatus }) {
  const { t } = useTranslation("sales");
  return (
    <Badge variant={STATUS_VARIANTS[status]}>
      {t(`deliveryNotes.statuses.${status}`)}
    </Badge>
  );
}

export function DeliveryNoteTypeBadge({ type }: { type: DeliveryNoteType }) {
  const { t } = useTranslation("sales");
  return (
    <Badge variant={type === "PV_RECEPTION" ? "outline" : "default"}>
      {type === "PV_RECEPTION"
        ? t("deliveryNotes.types.shortPv")
        : t("deliveryNotes.types.shortBl")}
    </Badge>
  );
}
