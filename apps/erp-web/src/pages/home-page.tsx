import { useTranslation } from "react-i18next";
import { Building2, CalendarRange, ShieldCheck } from "lucide-react";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton
} from "@repo/ui";
import { usePermissions } from "../features/auth/use-permissions.js";
import { useFiscalYearsQuery } from "../features/company/hooks.js";

export function HomePage() {
  const { t } = useTranslation(["common", "referentials"]);
  const { user, tenant, permissions, isLoading } = usePermissions();
  const fiscalYearsQuery = useFiscalYearsQuery(Boolean(user));

  const defaultFy =
    fiscalYearsQuery.data?.find((fy) => fy.is_default) ?? fiscalYearsQuery.data?.[0] ?? null;

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="space-y-1 text-start">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {t("home.title")}
        </h1>
        {user && (
          <p className="text-sm text-muted-foreground">
            {t("home.welcome", { name: `${user.first_name} ${user.last_name}` })}
          </p>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium">{t("home.companyCardTitle")}</CardTitle>
              <Building2 className="h-4 w-4 text-muted-foreground" />
            </div>
            <CardDescription>{tenant?.company_name}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">{t("home.taxIdLabel")}</span>
              <span dir="ltr" className="font-medium tabular-nums text-foreground">
                {tenant?.tax_id}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">{t("home.currencyLabel")}</span>
              <Badge variant="info">{tenant?.default_currency ?? "TND"}</Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium">
                {t("home.fiscalYearCardTitle")}
              </CardTitle>
              <CalendarRange className="h-4 w-4 text-muted-foreground" />
            </div>
          </CardHeader>
          <CardContent>
            {fiscalYearsQuery.isLoading ? (
              <Skeleton className="h-6 w-24" />
            ) : defaultFy ? (
              <div className="flex items-center gap-2">
                <span dir="ltr" className="text-lg font-semibold tabular-nums">
                  {defaultFy.label}
                </span>
                <Badge variant={defaultFy.status === "OPEN" ? "success" : "secondary"}>
                  {t(`referentials:fiscalYears.status.${defaultFy.status}`)}
                </Badge>
              </div>
            ) : (
              <span className="text-sm text-muted-foreground">{t("fiscalYear.none")}</span>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium">
                {t("home.permissionsCardTitle")}
              </CardTitle>
              <ShieldCheck className="h-4 w-4 text-muted-foreground" />
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-sm font-medium text-foreground">
              {t("home.permissionsCount", { count: permissions.length })}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
