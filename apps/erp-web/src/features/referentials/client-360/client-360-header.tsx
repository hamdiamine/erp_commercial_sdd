import * as React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  ArrowLeft,
  Building2,
  ClipboardList,
  CreditCard,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Mail,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Tag
} from "lucide-react";
import { Badge, Button, cn } from "@repo/ui";
import { Can } from "../../auth/can.js";
import { Client360Switcher } from "./client-360-switcher.js";
import { downloadClientStatementPdf } from "./hooks.js";
import type { Client360DashboardResponse, CustomerRiskBadgeStatus } from "./types.js";

const riskBadgeVariant: Record<
  CustomerRiskBadgeStatus,
  "success" | "warning" | "danger"
> = {
  SAIN: "success",
  SURVEILLANCE: "warning",
  PLAFOND_ATTEINT: "danger",
  IMPAYES_ACTIFS: "danger"
};

const statusBadgeVariant: Record<string, "success" | "secondary" | "warning" | "danger"> = {
  ACTIF: "success",
  INACTIF: "secondary",
  BLOQUE_RECOUVREMENT: "warning",
  CONTENTIEUX: "danger"
};

interface Client360HeaderProps {
  profil: Client360DashboardResponse["profil"];
  isRefreshing: boolean;
  onRefresh: () => void;
}

export function Client360Header({
  profil,
  isRefreshing,
  onRefresh
}: Client360HeaderProps) {
  const { t, i18n } = useTranslation(["referentials", "common"]);
  const isAr = i18n.language === "ar";
  const lang: "fr" | "ar" = isAr ? "ar" : "fr";
  const [isExportingPdf, setIsExportingPdf] = React.useState(false);

  const handleExportPdf = async () => {
    setIsExportingPdf(true);
    try {
      await downloadClientStatementPdf({ clientId: profil.id, lang });
    } catch {
      toast.error(t("referentials:client360.statement.exportPdfError"));
    } finally {
      setIsExportingPdf(false);
    }
  };

  const categoryLabel =
    isAr && profil.categorieClient.libelleAr
      ? profil.categorieClient.libelleAr
      : profil.categorieClient.libelleFr;
  const entiteLabel =
    isAr && profil.entite.libelleAr ? profil.entite.libelleAr : profil.entite.libelleFr;

  const clientQuery = `?clientId=${encodeURIComponent(profil.id)}`;
  const editProfileUrl = `/referentials/clients/${encodeURIComponent(profil.id)}/edit?from=360`;

  return (
    <header className="sticky top-0 z-20 -mx-4 border-b border-border bg-background/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/85 sm:-mx-6 sm:px-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <Button
            asChild
            variant="ghost"
            size="icon"
            className="mt-0.5 shrink-0"
            aria-label={t("referentials:client360.backToList")}
          >
            <Link to="/clients">
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            </Link>
          </Button>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                {profil.raisonSociale}
              </h1>
              <Badge
                variant="outline"
                dir="ltr"
                className="font-mono text-xs tabular-nums"
              >
                {profil.code}
              </Badge>
              <Badge variant={statusBadgeVariant[profil.statut] ?? "secondary"}>
                {t(`referentials:customers.statuses.${profil.statut}`, {
                  defaultValue: profil.statut
                })}
              </Badge>
              <Badge variant={riskBadgeVariant[profil.statutRisque]}>
                {t(`referentials:client360.riskBadge.${profil.statutRisque}`)}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <span>{t("referentials:client360.profile.taxId")}:</span>
                <span dir="ltr" className="font-mono font-medium text-foreground tabular-nums">
                  {profil.matriculeFiscal}
                </span>
              </span>
              <span className="inline-flex items-center gap-1">
                <Tag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{categoryLabel}</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{entiteLabel}</span>
              </span>
              {profil.telephone ? (
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span dir="ltr" className="tabular-nums">
                    {profil.telephone}
                  </span>
                </span>
              ) : null}
              {profil.emailFacturation ? (
                <span className="hidden items-center gap-1 xl:inline-flex">
                  <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span dir="ltr">{profil.emailFacturation}</span>
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Client360Switcher currentClientId={profil.id} />

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label={t("common:actions.refresh")}
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")}
              aria-hidden="true"
            />
          </Button>

          <Can
            anyOf={[
              "referentials:read",
              "customers:manage",
              "sales:read",
              "sales.invoices.read",
              "treasury:read",
              "payment:create",
              "payment:allocate"
            ]}
          >
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isExportingPdf}
              onClick={() => void handleExportPdf()}
              className="text-muted-foreground hover:text-foreground"
            >
              {isExportingPdf ? (
                <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
              )}
              {t("referentials:client360.statement.exportPdfShort")}
            </Button>
          </Can>

          <Can permission="customers:manage">
            <Button asChild size="sm" variant="ghost" className="text-muted-foreground hover:text-foreground">
              <Link to={editProfileUrl} state={{ from: "360" }}>
                <Pencil className="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
                {t("referentials:customers.actions.editProfile")}
              </Link>
            </Button>
          </Can>

          <Can permission="quote:create">
            <Button asChild size="sm" variant="outline">
              <Link to={`/sales/quotes/new${clientQuery}`}>
                <Plus className="me-1 h-3.5 w-3.5" aria-hidden="true" />
                <FileText className="me-1 h-3.5 w-3.5" aria-hidden="true" />
                {t("referentials:client360.quickActions.newQuote")}
              </Link>
            </Button>
          </Can>

          <Can anyOf={["order:create", "sales.orders.write"]}>
            <Button asChild size="sm" variant="outline">
              <Link to={`/sales/orders/new${clientQuery}`}>
                <Plus className="me-1 h-3.5 w-3.5" aria-hidden="true" />
                <ClipboardList className="me-1 h-3.5 w-3.5" aria-hidden="true" />
                {t("referentials:client360.quickActions.newOrder")}
              </Link>
            </Button>
          </Can>

          <Can anyOf={["invoice:create", "sales.invoices.write"]}>
            <Button asChild size="sm" variant="outline">
              <Link to={`/sales/invoices/new${clientQuery}`}>
                <Plus className="me-1 h-3.5 w-3.5" aria-hidden="true" />
                <FileSpreadsheet className="me-1 h-3.5 w-3.5" aria-hidden="true" />
                {t("referentials:client360.quickActions.newInvoice")}
              </Link>
            </Button>
          </Can>

          <Can permission="payment:create">
            <Button asChild size="sm">
              <Link to={`/treasury/payments/new${clientQuery}`}>
                <Plus className="me-1 h-3.5 w-3.5" aria-hidden="true" />
                <CreditCard className="me-1 h-3.5 w-3.5" aria-hidden="true" />
                {t("referentials:client360.quickActions.newPayment")}
              </Link>
            </Button>
          </Can>
        </div>
      </div>
    </header>
  );
}
