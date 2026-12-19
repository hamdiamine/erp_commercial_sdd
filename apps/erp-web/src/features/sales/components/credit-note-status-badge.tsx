import { useTranslation } from "react-i18next";
import { Badge } from "@repo/ui";
import type { CreditNoteStatus, CreditNoteType } from "../types.js";

const STATUS_VARIANT: Record<
  CreditNoteStatus,
  "info" | "warning" | "success" | "danger"
> = {
  EN_COURS: "info",
  EN_VALIDATION: "warning",
  VALIDEE: "success",
  ANNULEE: "danger"
};

export function CreditNoteStatusBadge({ status }: { status: CreditNoteStatus }) {
  const { t } = useTranslation("sales");
  return (
    <Badge variant={STATUS_VARIANT[status]} className="whitespace-nowrap">
      {t(`creditNotes.status.${status}`)}
    </Badge>
  );
}

export function CreditNoteTypeBadge({ type }: { type: CreditNoteType }) {
  const { t } = useTranslation("sales");
  return (
    <Badge
      variant={type === "FULL" ? "danger" : "secondary"}
      className="whitespace-nowrap font-medium"
    >
      {t(`creditNotes.type.${type}`)}
    </Badge>
  );
}
