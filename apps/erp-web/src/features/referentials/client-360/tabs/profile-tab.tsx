import * as React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  Building2,
  Check,
  Copy,
  CreditCard,
  Mail,
  MapPin,
  Pencil,
  Phone,
  ShieldCheck,
  Tag
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Skeleton
} from "@repo/ui";
import { ErrorState } from "../../../../components/page-states.js";
import { Can } from "../../../auth/can.js";
import { useCustomerQuery } from "../../customers-hooks.js";
import type { CustomerStatus, RiskLevel } from "../../types.js";

const riskLevelBadgeVariant: Record<RiskLevel, "success" | "info" | "warning" | "secondary"> = {
  SOLVABLE: "success",
  MOYENNEMENT_SOLVABLE: "info",
  A_RISQUE: "warning",
  PONCTUEL: "secondary"
};

const statusBadgeVariant: Record<CustomerStatus, "success" | "secondary" | "warning" | "danger"> = {
  ACTIF: "success",
  INACTIF: "secondary",
  BLOQUE_RECOUVREMENT: "warning",
  CONTENTIEUX: "danger"
};

interface ProfileTabProps {
  clientId: string;
  enabled: boolean;
}

function CopyButton({
  value,
  label,
  copiedMessage
}: {
  value: string;
  label: string;
  copiedMessage: string;
}) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(copiedMessage);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in non-secure context
    }
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
      onClick={() => void handleCopy()}
      title={label}
      aria-label={label}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      )}
    </Button>
  );
}

function InfoRow({
  label,
  children
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="text-sm text-foreground">{children}</dd>
    </div>
  );
}

export function ProfileTab({ clientId, enabled }: ProfileTabProps) {
  const { t, i18n } = useTranslation(["referentials", "common"]);
  const isAr = i18n.language === "ar";
  const customerQuery = useCustomerQuery(enabled ? clientId : null);

  if (customerQuery.isLoading) {
    return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-44 w-full lg:col-span-2" />
      </div>
    );
  }

  if (customerQuery.isError || !customerQuery.data) {
    return (
      <ErrorState
        title={t("common:errors.loadFailed")}
        description={
          customerQuery.error instanceof Error
            ? customerQuery.error.message
            : t("common:errors.generic")
        }
        onRetry={() => void customerQuery.refetch()}
      />
    );
  }

  const customer = customerQuery.data;
  const editProfileUrl = `/referentials/clients/${encodeURIComponent(customer.id)}/edit?from=360`;

  const categoryLabel =
    isAr && customer.categorie_client.libelle_ar
      ? customer.categorie_client.libelle_ar
      : customer.categorie_client.libelle_fr;
  const sectorLabel =
    isAr && customer.secteur_zone.libelle_ar
      ? customer.secteur_zone.libelle_ar
      : customer.secteur_zone.libelle_fr;
  const paymentTermLabel = customer.modalite_paiement
    ? `${customer.modalite_paiement.code} — ${
        isAr && customer.modalite_paiement.libelle_ar
          ? customer.modalite_paiement.libelle_ar
          : customer.modalite_paiement.libelle_fr
      }`
    : "—";

  const copyLabel = t("referentials:client360.profile.copyValue");
  const copiedMessage = t("referentials:client360.profile.copied");

  return (
    <div className="space-y-4">
      {/* Read-only banner & contextual bridge to CRUD */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            {t("referentials:client360.tabs.profile")}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t("referentials:client360.profile.readOnlyHint")}
          </p>
        </div>

        <Can permission="customers:manage">
          <Button asChild size="sm" variant="outline" className="gap-1.5 self-start sm:self-auto">
            <Link to={editProfileUrl} state={{ from: "360" }}>
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t("referentials:customers.actions.editProfile")}</span>
            </Link>
          </Button>
        </Can>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Card 1: Legal Identity & Tunisian Fiscal Regime */}
        <Card className="border-border bg-card">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{t("referentials:client360.profile.legalIdentityTitle")}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <InfoRow label={t("referentials:customers.columns.code")}>
                <div className="flex items-center gap-1.5">
                  <span dir="ltr" className="font-mono font-semibold tabular-nums">
                    {customer.code_client}
                  </span>
                  <CopyButton
                    value={customer.code_client}
                    label={copyLabel}
                    copiedMessage={copiedMessage}
                  />
                </div>
              </InfoRow>

              <InfoRow label={t("referentials:customers.columns.status")}>
                <Badge variant={statusBadgeVariant[customer.statut]}>
                  {t(`referentials:customers.statuses.${customer.statut}`)}
                </Badge>
              </InfoRow>

              <InfoRow label={t("referentials:customers.columns.name")}>
                <span className="font-medium">{customer.raison_sociale}</span>
              </InfoRow>

              <InfoRow label={t("referentials:customers.sheet.typeLabel")}>
                <span>{t(`referentials:customers.types.${customer.type_client}`)}</span>
              </InfoRow>

              <InfoRow label={t("referentials:client360.profile.taxId")}>
                <div className="flex items-center gap-1.5">
                  <span dir="ltr" className="font-mono tabular-nums">
                    {customer.matricule_fiscal}
                  </span>
                  <CopyButton
                    value={customer.matricule_fiscal}
                    label={copyLabel}
                    copiedMessage={copiedMessage}
                  />
                </div>
              </InfoRow>

              <InfoRow label={t("referentials:client360.profile.rne")}>
                <span dir="ltr" className="font-mono tabular-nums">
                  {customer.registre_rne || "—"}
                </span>
              </InfoRow>
            </dl>

            <div className="space-y-2 border-t border-border pt-3">
              <p className="text-xs font-medium text-muted-foreground">
                {t("referentials:customers.columns.fiscal")}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {customer.exonere_tva ? (
                  <Badge variant="info">{t("referentials:customers.badges.vatSuspended")}</Badge>
                ) : null}
                {customer.fodec_exempt ? (
                  <Badge variant="outline">{t("referentials:customers.badges.fodecExempt")}</Badge>
                ) : null}
                {customer.stamp_duty_exempt ? (
                  <Badge variant="outline">{t("referentials:customers.badges.stampExempt")}</Badge>
                ) : null}
                {!customer.exonere_tva &&
                !customer.fodec_exempt &&
                !customer.stamp_duty_exempt ? (
                  <Badge variant="secondary">
                    {t("referentials:client360.profile.standardFiscalRegime")}
                  </Badge>
                ) : null}
              </div>

              {customer.exonere_tva ? (
                <dl className="mt-2 grid grid-cols-1 gap-2 rounded-md border border-border bg-muted/30 p-3 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">
                      {t("referentials:customers.sheet.certNumberLabel")}
                    </dt>
                    <dd dir="ltr" className="font-mono font-medium text-foreground tabular-nums">
                      {customer.vat_suspension_cert_number || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">
                      {t("referentials:customers.sheet.poRefLabel")}
                    </dt>
                    <dd dir="ltr" className="font-mono font-medium text-foreground tabular-nums">
                      {customer.vat_suspension_po_ref || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">
                      {t("referentials:customers.sheet.validFromLabel")}
                    </dt>
                    <dd dir="ltr" className="font-mono text-foreground tabular-nums">
                      {customer.vat_suspension_valid_from || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">
                      {t("referentials:customers.sheet.validUntilLabel")}
                    </dt>
                    <dd dir="ltr" className="font-mono text-foreground tabular-nums">
                      {customer.vat_suspension_valid_until || "—"}
                    </dd>
                  </div>
                </dl>
              ) : null}
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Commercial Classification, Credit Limit & Payment Terms */}
        <Card className="border-border bg-card">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <CreditCard className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{t("referentials:client360.profile.commercialCreditTitle")}</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <InfoRow label={t("referentials:client360.profile.pricingCategory")}>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline" className="gap-1">
                    <Building2 className="h-3 w-3" aria-hidden="true" />
                    <span>{sectorLabel}</span>
                  </Badge>
                  <Badge variant="secondary" className="gap-1">
                    <Tag className="h-3 w-3" aria-hidden="true" />
                    <span>{categoryLabel}</span>
                  </Badge>
                </div>
              </InfoRow>

              <InfoRow label={t("referentials:customers.sheet.riskLevelLabel")}>
                <Badge variant={riskLevelBadgeVariant[customer.niveau_risque]}>
                  {t(`referentials:customerCategories.riskLevels.${customer.niveau_risque}`)}
                </Badge>
              </InfoRow>

              <InfoRow label={t("referentials:client360.profile.creditLimit")}>
                <span dir="ltr" className="font-mono font-semibold tabular-nums">
                  {customer.encours_autorise_tnd} TND
                </span>
              </InfoRow>

              <InfoRow label={t("referentials:client360.profile.creditConsumed")}>
                <span dir="ltr" className="font-mono text-muted-foreground tabular-nums">
                  {customer.encours_consomme_tnd} TND
                </span>
              </InfoRow>

              <div className="sm:col-span-2">
                <InfoRow label={t("referentials:client360.profile.paymentTerms")}>
                  <span>{paymentTermLabel}</span>
                </InfoRow>
              </div>
            </dl>
          </CardContent>
        </Card>

        {/* Card 3: Contact Details & Address */}
        <Card className="border-border bg-card lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{t("referentials:client360.profile.contactsAddressTitle")}</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <InfoRow label={t("referentials:customers.sheet.phoneLabel")}>
                <div className="flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <a
                    href={`tel:${customer.telephone}`}
                    dir="ltr"
                    className="font-mono text-primary hover:underline tabular-nums"
                  >
                    {customer.telephone}
                  </a>
                  <CopyButton
                    value={customer.telephone}
                    label={copyLabel}
                    copiedMessage={copiedMessage}
                  />
                </div>
              </InfoRow>

              <InfoRow label={t("referentials:customers.sheet.emailLabel")}>
                <div className="flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <a
                    href={`mailto:${customer.email_facturation}`}
                    dir="ltr"
                    className="truncate text-primary hover:underline"
                  >
                    {customer.email_facturation}
                  </a>
                  <CopyButton
                    value={customer.email_facturation}
                    label={copyLabel}
                    copiedMessage={copiedMessage}
                  />
                </div>
              </InfoRow>

              <InfoRow label={t("referentials:customers.sheet.addressLabel")}>
                <span className="whitespace-pre-line">{customer.adresse}</span>
              </InfoRow>
            </dl>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
