import { useTranslation } from "react-i18next";
import { Badge, type BadgeProps } from "@repo/ui";
import type { OrderStatus } from "../types.js";

const ORDER_STATUS_VARIANT_MAP: Record<OrderStatus, BadgeProps["variant"]> = {
  EN_COURS: "secondary",
  BLOQUEE_ENCOURS: "danger",
  LIVREE_PARTIELLEMENT: "warning",
  LIVREE: "success",
  SOLDEE: "outline",
  EN_ANNULATION: "warning",
  ANNULEE: "danger"
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const { t } = useTranslation("sales");
  return <Badge variant={ORDER_STATUS_VARIANT_MAP[status]}>{t(`orders.statuses.${status}`)}</Badge>;
}
