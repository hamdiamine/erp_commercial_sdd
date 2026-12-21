import { useTranslation } from "react-i18next";
import { cn } from "@repo/ui";

export function RequiredFieldsLegend({ className }: { className?: string }) {
  const { t } = useTranslation("common");

  return (
    <p className={cn("text-xs text-muted-foreground", className)}>
      <span className="text-destructive me-1" aria-hidden="true">
        *
      </span>
      {t("forms.requiredFieldsLegend")}
    </p>
  );
}
