import { useTranslation } from "react-i18next";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Separator
} from "@repo/ui";

export function HomePage() {
  const { t } = useTranslation("common");

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="space-y-1 text-start">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {t("demo.pageTitle")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("demo.pageDescription")}</p>
      </div>

      <Card>
        <CardHeader className="text-start">
          <CardTitle>{t("demo.statusesTitle")}</CardTitle>
          <CardDescription>{t("demo.statusesDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant="success">{t("demo.statusPaid")}</Badge>
            <Badge variant="warning">{t("demo.statusPartial")}</Badge>
            <Badge variant="danger">{t("demo.statusUnpaid")}</Badge>
            <Badge variant="info">{t("demo.statusDraft")}</Badge>
          </div>

          <Separator />

          <div className="space-y-2 text-start">
            <h2 className="text-lg font-medium text-foreground">{t("demo.amountTitle")}</h2>
            <p className="text-sm text-muted-foreground">{t("demo.amountDescription")}</p>
            <div className="mt-3 flex items-baseline justify-between rounded-md border border-border bg-muted/50 px-4 py-3">
              <span className="text-sm font-medium text-muted-foreground">
                {t("demo.amountLabel")}
              </span>
              <span
                dir="ltr"
                className="text-xl font-semibold tracking-tight text-foreground tabular-nums"
              >
                {t("demo.amountSample")}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
