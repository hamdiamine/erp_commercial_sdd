import * as React from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AlertCircle, ArrowLeft, Eye, Save, Users } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Skeleton,
  Switch,
  Textarea,
  cn
} from "@repo/ui";
import { ErrorState } from "../../components/page-states.js";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import { Can } from "../../features/auth/can.js";
import { usePermissions } from "../../features/auth/use-permissions.js";
import { useCustomerCategoriesQuery } from "../../features/referentials/customer-categories-hooks.js";
import {
  useCreateCustomerMutation,
  useCustomerQuery,
  useUpdateCustomerMutation
} from "../../features/referentials/customers-hooks.js";
import { usePaymentTermsQuery } from "../../features/referentials/payment-terms-hooks.js";
import { useSectorsListQuery } from "../../features/referentials/sectors-hooks.js";
import { ApiError } from "../../lib/api-client.js";

const TND_AMOUNT_REGEX = /^\d+([.,]\d{1,3})?$/;

function normalizeToMillimes(raw: string): string {
  const trimmed = raw.trim().replace(",", ".");
  const [intPart = "0", decPart = ""] = trimmed.split(".");
  return `${intPart}.${decPart.padEnd(3, "0").slice(0, 3)}`;
}

type FormTab = "identityFiscal" | "financial" | "contacts";

const customerFormSchema = z.object({
  code_client: z.string().trim().max(20).optional(),
  type_client: z.enum(["MORALE", "PHYSIQUE", "ADMINISTRATION_PUBLIQUE"]),
  raison_sociale: z.string().trim().min(2).max(200),
  matricule_fiscal: z.string().trim().min(1).max(30),
  registre_rne: z.string().trim().max(40).optional(),
  email_facturation: z.string().trim().email().max(150),
  telephone: z.string().trim().min(4).max(30),
  adresse: z.string().trim().min(2).max(1000),
  categorie_client_id: z.string().uuid(),
  niveau_risque: z.enum(["SOLVABLE", "MOYENNEMENT_SOLVABLE", "A_RISQUE", "PONCTUEL"]),
  secteur_zone_id: z.string().uuid(),
  commercial_user_id: z.string().uuid(),
  modalite_paiement_id: z.string().optional(),
  encours_autorise_tnd: z.string().trim().regex(TND_AMOUNT_REGEX),
  exonere_tva: z.boolean(),
  fodec_exempt: z.boolean(),
  stamp_duty_exempt: z.boolean(),
  vat_suspension_cert_number: z.string().trim().max(80).optional(),
  vat_suspension_po_ref: z.string().trim().max(80).optional(),
  vat_suspension_valid_from: z.string().optional(),
  vat_suspension_valid_until: z.string().optional()
});

type CustomerFormValues = z.infer<typeof customerFormSchema>;

const FIELD_TAB_MAP: Record<keyof CustomerFormValues, FormTab> = {
  code_client: "identityFiscal",
  type_client: "identityFiscal",
  raison_sociale: "identityFiscal",
  matricule_fiscal: "identityFiscal",
  registre_rne: "identityFiscal",
  exonere_tva: "identityFiscal",
  fodec_exempt: "identityFiscal",
  stamp_duty_exempt: "identityFiscal",
  vat_suspension_cert_number: "identityFiscal",
  vat_suspension_po_ref: "identityFiscal",
  vat_suspension_valid_from: "identityFiscal",
  vat_suspension_valid_until: "identityFiscal",
  categorie_client_id: "financial",
  niveau_risque: "financial",
  secteur_zone_id: "financial",
  commercial_user_id: "financial",
  modalite_paiement_id: "financial",
  encours_autorise_tnd: "financial",
  email_facturation: "contacts",
  telephone: "contacts",
  adresse: "contacts"
};

export function CustomerFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEditMode = Boolean(id);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { t, i18n } = useTranslation(["referentials", "common", "errors"]);
  const isAr = i18n.language === "ar";
  const { user } = usePermissions();

  const locationState = location.state as { from?: string } | null;
  const isFrom360 = searchParams.get("from") === "360" || locationState?.from === "360";
  const view360Url = id ? `/clients/${encodeURIComponent(id)}` : null;
  const returnUrl = isEditMode && isFrom360 && view360Url ? view360Url : "/referentials/clients";

  const [activeTab, setActiveTab] = React.useState<FormTab>("identityFiscal");
  const [apiError, setApiError] = React.useState<string | null>(null);
  const initializedCreateRef = React.useRef(false);

  const customerQuery = useCustomerQuery(isEditMode ? (id ?? null) : null);
  const categoriesQuery = useCustomerCategoriesQuery({ statut: "ACTIF" });
  const sectorsQuery = useSectorsListQuery({ statut: "ACTIF" });
  const paymentTermsQuery = usePaymentTermsQuery({ statut: "ACTIF" });

  const categories = React.useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);
  const sectors = React.useMemo(() => sectorsQuery.data ?? [], [sectorsQuery.data]);
  const paymentTerms = React.useMemo(() => paymentTermsQuery.data ?? [], [paymentTermsQuery.data]);

  const createMut = useCreateCustomerMutation();
  const updateMut = useUpdateCustomerMutation();

  const form = useForm<CustomerFormValues>({
    resolver: zodResolver(customerFormSchema),
    defaultValues: {
      code_client: "",
      type_client: "MORALE",
      raison_sociale: "",
      matricule_fiscal: "",
      registre_rne: "",
      email_facturation: "",
      telephone: "",
      adresse: "",
      categorie_client_id: "",
      niveau_risque: "MOYENNEMENT_SOLVABLE",
      secteur_zone_id: "",
      commercial_user_id: user?.id ?? "",
      modalite_paiement_id: "",
      encours_autorise_tnd: "0.000",
      exonere_tva: false,
      fodec_exempt: false,
      stamp_duty_exempt: false,
      vat_suspension_cert_number: "",
      vat_suspension_po_ref: "",
      vat_suspension_valid_from: "",
      vat_suspension_valid_until: ""
    }
  });

  // Populate form when editing an existing customer
  React.useEffect(() => {
    const item = customerQuery.data;
    if (!isEditMode || !item) return;
    form.reset({
      code_client: item.code_client,
      type_client: item.type_client,
      raison_sociale: item.raison_sociale,
      matricule_fiscal: item.matricule_fiscal,
      registre_rne: item.registre_rne ?? "",
      email_facturation: item.email_facturation,
      telephone: item.telephone,
      adresse: item.adresse,
      categorie_client_id: item.categorie_client_id,
      niveau_risque: item.niveau_risque,
      secteur_zone_id: item.secteur_zone_id,
      commercial_user_id: item.commercial_user_id,
      modalite_paiement_id: item.modalite_paiement_id ?? "",
      encours_autorise_tnd: item.encours_autorise_tnd,
      exonere_tva: item.exonere_tva,
      fodec_exempt: item.fodec_exempt,
      stamp_duty_exempt: item.stamp_duty_exempt,
      vat_suspension_cert_number: item.vat_suspension_cert_number ?? "",
      vat_suspension_po_ref: item.vat_suspension_po_ref ?? "",
      vat_suspension_valid_from: item.vat_suspension_valid_from ?? "",
      vat_suspension_valid_until: item.vat_suspension_valid_until ?? ""
    });
  }, [isEditMode, customerQuery.data, form]);

  // Pre-select defaults on create once referentials load
  React.useEffect(() => {
    if (isEditMode || initializedCreateRef.current) return;
    if (categories.length === 0 && sectors.length === 0) return;

    const firstCat = categories[0];
    const firstSector = sectors[0];
    if (firstCat && !form.getValues("categorie_client_id")) {
      form.setValue("categorie_client_id", firstCat.id);
      form.setValue("niveau_risque", firstCat.niveau_risque);
      form.setValue("encours_autorise_tnd", firstCat.encours_defaut_tnd);
    }
    if (firstSector && !form.getValues("secteur_zone_id")) {
      form.setValue("secteur_zone_id", firstSector.id);
    }
    if (user?.id && !form.getValues("commercial_user_id")) {
      form.setValue("commercial_user_id", user.id);
    }
    if (firstCat && firstSector) {
      initializedCreateRef.current = true;
    }
  }, [isEditMode, categories, sectors, user?.id, form]);

  const watchedCategoryId = form.watch("categorie_client_id");
  const watchedExonereTva = form.watch("exonere_tva");

  // Inherit default risk level & authorized credit from selected category on creation
  React.useEffect(() => {
    if (isEditMode || !watchedCategoryId) return;
    const selectedCat = categories.find((c) => c.id === watchedCategoryId);
    if (selectedCat) {
      form.setValue("niveau_risque", selectedCat.niveau_risque);
      form.setValue("encours_autorise_tnd", selectedCat.encours_defaut_tnd);
    }
  }, [watchedCategoryId, categories, isEditMode, form]);

  const resolveApiError = React.useCallback(
    (err: unknown): string => {
      if (err instanceof ApiError) {
        const key = `errors:api.${err.code}`;
        const translated = t(key);
        return translated !== key ? translated : err.message;
      }
      return t("errors:api.UNKNOWN");
    },
    [t]
  );

  const onSubmit = form.handleSubmit(
    async (values) => {
      setApiError(null);
      const commonPayload = {
        raison_sociale: values.raison_sociale.trim(),
        type_client: values.type_client,
        matricule_fiscal: values.matricule_fiscal.trim().toUpperCase(),
        registre_rne: values.registre_rne?.trim() ? values.registre_rne.trim() : null,
        email_facturation: values.email_facturation.trim(),
        telephone: values.telephone.trim(),
        adresse: values.adresse.trim(),
        categorie_client_id: values.categorie_client_id,
        niveau_risque: values.niveau_risque,
        secteur_zone_id: values.secteur_zone_id,
        commercial_user_id: values.commercial_user_id,
        modalite_paiement_id: values.modalite_paiement_id ? values.modalite_paiement_id : null,
        encours_autorise_tnd: normalizeToMillimes(values.encours_autorise_tnd),
        exonere_tva: values.exonere_tva,
        fodec_exempt: values.fodec_exempt,
        stamp_duty_exempt: values.stamp_duty_exempt,
        vat_suspension_cert_number: values.vat_suspension_cert_number?.trim()
          ? values.vat_suspension_cert_number.trim()
          : null,
        vat_suspension_po_ref: values.vat_suspension_po_ref?.trim()
          ? values.vat_suspension_po_ref.trim()
          : null,
        vat_suspension_valid_from: values.vat_suspension_valid_from
          ? values.vat_suspension_valid_from
          : null,
        vat_suspension_valid_until: values.vat_suspension_valid_until
          ? values.vat_suspension_valid_until
          : null
      };

      try {
        if (isEditMode && customerQuery.data) {
          await updateMut.mutateAsync({
            id: customerQuery.data.id,
            ...commonPayload,
            version_lock: customerQuery.data.version_lock
          });
          toast.success(t("referentials:customers.toasts.updated"));
          navigate(returnUrl, { replace: true });
        } else {
          await createMut.mutateAsync({
            ...(values.code_client?.trim()
              ? { code_client: values.code_client.trim().toUpperCase() }
              : {}),
            ...commonPayload
          });
          toast.success(t("referentials:customers.toasts.created"));
          navigate("/referentials/clients", { replace: true });
        }
      } catch (err) {
        setApiError(resolveApiError(err));
      }
    },
    (errors) => {
      const errorKeys = Object.keys(errors) as Array<keyof CustomerFormValues>;
      if (errorKeys.length === 0) return;

      const fieldLabelMap: Partial<Record<keyof CustomerFormValues, string>> = {
        raison_sociale: t("referentials:customers.sheet.nameLabel"),
        matricule_fiscal: t("referentials:customers.sheet.taxIdLabel"),
        categorie_client_id: t("referentials:customers.sheet.categoryLabel"),
        secteur_zone_id: t("referentials:customers.sheet.sectorLabel"),
        encours_autorise_tnd: t("referentials:customers.sheet.creditAuthorizedLabel"),
        commercial_user_id: t("referentials:customers.sheet.commercialUserLabel"),
        email_facturation: t("referentials:customers.sheet.emailLabel"),
        telephone: t("referentials:customers.sheet.phoneLabel"),
        adresse: t("referentials:customers.sheet.addressLabel")
      };

      const firstErrorField = errorKeys[0]!;
      const targetTab = FIELD_TAB_MAP[firstErrorField];
      if (targetTab && targetTab !== activeTab) {
        setActiveTab(targetTab);
      }

      const labels = errorKeys.map((k) => fieldLabelMap[k] ?? String(k));
      const msg = `${t("errors:api.VALIDATION_ERROR")} : ${labels.join(", ")}`;
      setApiError(msg);
      toast.error(msg);
    }
  );

  if (isEditMode && customerQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (isEditMode && (customerQuery.isError || !customerQuery.data)) {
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

  const editingCustomer = isEditMode ? customerQuery.data : null;
  const isSaving = createMut.isPending || updateMut.isPending;

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <Button
            asChild
            variant="ghost"
            size="icon"
            className="mt-0.5 shrink-0"
            aria-label={
              isFrom360
                ? t("referentials:customers.form.backTo360")
                : t("referentials:client360.backToList")
            }
          >
            <Link to={returnUrl}>
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            </Link>
          </Button>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Users className="h-5 w-5 text-primary" aria-hidden="true" />
              <h1 className="truncate text-2xl font-semibold tracking-tight text-foreground">
                {editingCustomer
                  ? t("referentials:customers.sheet.editTitle")
                  : t("referentials:customers.sheet.createTitle")}
              </h1>
              {editingCustomer ? (
                <Badge variant="outline" dir="ltr" className="font-mono text-xs tabular-nums">
                  {editingCustomer.code_client}
                </Badge>
              ) : null}
            </div>
            <p className="text-sm text-muted-foreground">
              {t("referentials:customers.sheet.description")}
            </p>
          </div>
        </div>

        {isEditMode && view360Url ? (
          <Can
            anyOf={[
              "referentials:read",
              "customers:manage",
              "sales:read",
              "sales.invoices.read",
              "treasury:read"
            ]}
          >
            <Button asChild variant="outline" size="sm" className="gap-1.5 self-start sm:self-auto">
              <Link to={view360Url}>
                <Eye className="h-4 w-4" aria-hidden="true" />
                <span>{t("referentials:customers.actions.open360")}</span>
              </Link>
            </Button>
          </Can>
        ) : null}
      </div>

      {/* Form Card */}
      <Card className="border-border bg-card">
        <CardHeader className="space-y-3 pb-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base font-semibold">
                {editingCustomer
                  ? editingCustomer.raison_sociale
                  : t("referentials:customers.sheet.createTitle")}
              </CardTitle>
              <CardDescription>{t("referentials:customers.form.subtitle")}</CardDescription>
            </div>
            <RequiredFieldsLegend />
          </div>

          {/* Tabs Navigation */}
          <div
            role="tablist"
            className="grid grid-cols-3 gap-1 rounded-md border border-border bg-muted/40 p-1"
          >
            {(["identityFiscal", "financial", "contacts"] as const).map((tabKey) => {
              const hasTabError = (
                Object.keys(form.formState.errors) as Array<keyof CustomerFormValues>
              ).some((field) => FIELD_TAB_MAP[field] === tabKey);
              return (
                <button
                  key={tabKey}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tabKey}
                  onClick={() => setActiveTab(tabKey)}
                  className={cn(
                    "inline-flex items-center justify-center gap-1.5 rounded-sm px-2.5 py-2 text-xs font-medium transition-colors sm:text-sm",
                    activeTab === tabKey
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                    hasTabError && "text-destructive"
                  )}
                >
                  <span>{t(`referentials:customers.tabs.${tabKey}`)}</span>
                  {hasTabError ? (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-destructive"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        </CardHeader>

        <CardContent>
          <form onSubmit={onSubmit} noValidate className="space-y-6">
            {apiError ? (
              <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{apiError}</span>
              </div>
            ) : null}

            {/* Tab 1: Identity & Fiscal / VAT Suspension */}
            <div className={cn("space-y-4", activeTab !== "identityFiscal" && "hidden")}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cust-code">{t("referentials:customers.sheet.codeLabel")}</Label>
                  <Input
                    id="cust-code"
                    dir="ltr"
                    disabled={Boolean(editingCustomer)}
                    className="font-mono uppercase tabular-nums"
                    placeholder={t("referentials:customers.sheet.codePlaceholder")}
                    {...form.register("code_client")}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cust-type" required>
                    {t("referentials:customers.sheet.typeLabel")}
                  </Label>
                  <select
                    id="cust-type"
                    aria-required="true"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    {...form.register("type_client")}
                  >
                    {(["MORALE", "PHYSIQUE", "ADMINISTRATION_PUBLIQUE"] as const).map((tp) => (
                      <option key={tp} value={tp}>
                        {t(`referentials:customers.types.${tp}`)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cust-name" required>
                  {t("referentials:customers.sheet.nameLabel")}
                </Label>
                <Input
                  id="cust-name"
                  aria-required="true"
                  placeholder={t("referentials:customers.sheet.namePlaceholder")}
                  className={cn(form.formState.errors.raison_sociale && "border-destructive")}
                  {...form.register("raison_sociale")}
                />
                {form.formState.errors.raison_sociale ? (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.raison_sociale.message}
                  </p>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cust-mf" required>
                    {t("referentials:customers.sheet.taxIdLabel")}
                  </Label>
                  <Input
                    id="cust-mf"
                    dir="ltr"
                    aria-required="true"
                    className={cn(
                      "font-mono uppercase tabular-nums",
                      form.formState.errors.matricule_fiscal && "border-destructive"
                    )}
                    placeholder={t("referentials:customers.sheet.taxIdPlaceholder")}
                    {...form.register("matricule_fiscal")}
                  />
                  {form.formState.errors.matricule_fiscal ? (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.matricule_fiscal.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cust-rne">{t("referentials:customers.sheet.rneLabel")}</Label>
                  <Input
                    id="cust-rne"
                    dir="ltr"
                    className="font-mono uppercase tabular-nums"
                    placeholder={t("referentials:customers.sheet.rnePlaceholder")}
                    {...form.register("registre_rne")}
                  />
                </div>
              </div>

              {/* Fiscal Switches & VAT Suspension */}
              <div className="space-y-3 rounded-md border border-border p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("referentials:customers.sheet.fiscalSectionTitle")}
                </p>

                <div className="flex items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <Label htmlFor="cust-vat-exempt">
                      {t("referentials:customers.sheet.vatExemptLabel")}
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      {t("referentials:customers.sheet.vatExemptHint")}
                    </p>
                  </div>
                  <Switch
                    id="cust-vat-exempt"
                    checked={watchedExonereTva}
                    onCheckedChange={(checked) => form.setValue("exonere_tva", checked)}
                  />
                </div>

                {watchedExonereTva ? (
                  <div className="space-y-3 rounded-md border border-border bg-muted/30 p-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="cust-cert" required={watchedExonereTva}>
                          {t("referentials:customers.sheet.certNumberLabel")}
                        </Label>
                        <Input
                          id="cust-cert"
                          dir="ltr"
                          aria-required={watchedExonereTva}
                          className="font-mono tabular-nums"
                          placeholder={t("referentials:customers.sheet.certNumberPlaceholder")}
                          {...form.register("vat_suspension_cert_number")}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="cust-poref">
                          {t("referentials:customers.sheet.poRefLabel")}
                        </Label>
                        <Input
                          id="cust-poref"
                          dir="ltr"
                          className="font-mono tabular-nums"
                          placeholder={t("referentials:customers.sheet.poRefPlaceholder")}
                          {...form.register("vat_suspension_po_ref")}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="cust-valid-from" required={watchedExonereTva}>
                          {t("referentials:customers.sheet.validFromLabel")}
                        </Label>
                        <Input
                          id="cust-valid-from"
                          type="date"
                          dir="ltr"
                          aria-required={watchedExonereTva}
                          className="tabular-nums"
                          {...form.register("vat_suspension_valid_from")}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="cust-valid-until" required={watchedExonereTva}>
                          {t("referentials:customers.sheet.validUntilLabel")}
                        </Label>
                        <Input
                          id="cust-valid-until"
                          type="date"
                          dir="ltr"
                          aria-required={watchedExonereTva}
                          className="tabular-nums"
                          {...form.register("vat_suspension_valid_until")}
                        />
                      </div>
                    </div>
                  </div>
                ) : null}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="space-y-0.5">
                    <Label htmlFor="cust-fodec-exempt">
                      {t("referentials:customers.sheet.fodecExemptLabel")}
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      {t("referentials:customers.sheet.fodecExemptHint")}
                    </p>
                  </div>
                  <Switch
                    id="cust-fodec-exempt"
                    checked={form.watch("fodec_exempt")}
                    onCheckedChange={(checked) => form.setValue("fodec_exempt", checked)}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="space-y-0.5">
                    <Label htmlFor="cust-stamp-exempt">
                      {t("referentials:customers.sheet.stampExemptLabel")}
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      {t("referentials:customers.sheet.stampExemptHint")}
                    </p>
                  </div>
                  <Switch
                    id="cust-stamp-exempt"
                    checked={form.watch("stamp_duty_exempt")}
                    onCheckedChange={(checked) => form.setValue("stamp_duty_exempt", checked)}
                  />
                </div>
              </div>
            </div>

            {/* Tab 2: Financial & Credit Limits */}
            <div className={cn("space-y-4", activeTab !== "financial" && "hidden")}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cust-category" required>
                    {t("referentials:customers.sheet.categoryLabel")}
                  </Label>
                  <select
                    id="cust-category"
                    aria-required="true"
                    className={cn(
                      "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      form.formState.errors.categorie_client_id && "border-destructive"
                    )}
                    {...form.register("categorie_client_id")}
                  >
                    <option value="">
                      {t("referentials:customers.sheet.categoryPlaceholder")}
                    </option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.code} — {isAr && cat.libelle_ar ? cat.libelle_ar : cat.libelle_fr}
                      </option>
                    ))}
                  </select>
                  {form.formState.errors.categorie_client_id ? (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.categorie_client_id.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cust-risk" required>
                    {t("referentials:customers.sheet.riskLevelLabel")}
                  </Label>
                  <select
                    id="cust-risk"
                    aria-required="true"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    {...form.register("niveau_risque")}
                  >
                    {(["SOLVABLE", "MOYENNEMENT_SOLVABLE", "A_RISQUE", "PONCTUEL"] as const).map(
                      (risk) => (
                        <option key={risk} value={risk}>
                          {t(`referentials:customerCategories.riskLevels.${risk}`)}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cust-sector" required>
                    {t("referentials:customers.sheet.sectorLabel")}
                  </Label>
                  <select
                    id="cust-sector"
                    aria-required="true"
                    className={cn(
                      "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      form.formState.errors.secteur_zone_id && "border-destructive"
                    )}
                    {...form.register("secteur_zone_id")}
                  >
                    <option value="">
                      {t("referentials:customers.sheet.sectorPlaceholder")}
                    </option>
                    {sectors.map((sec) => (
                      <option key={sec.id} value={sec.id}>
                        {sec.code} — {isAr && sec.libelle_ar ? sec.libelle_ar : sec.libelle_fr}
                      </option>
                    ))}
                  </select>
                  {form.formState.errors.secteur_zone_id ? (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.secteur_zone_id.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cust-payment-term">
                    {t("referentials:customers.sheet.paymentTermLabel")}
                  </Label>
                  <select
                    id="cust-payment-term"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    {...form.register("modalite_paiement_id")}
                  >
                    <option value="">{t("referentials:customers.sheet.paymentTermNone")}</option>
                    {paymentTerms.map((pt) => (
                      <option key={pt.id} value={pt.id}>
                        {pt.code} — {isAr && pt.libelle_ar ? pt.libelle_ar : pt.libelle_fr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cust-credit-auth" required>
                    {t("referentials:customers.sheet.creditAuthorizedLabel")}
                  </Label>
                  <Input
                    id="cust-credit-auth"
                    type="text"
                    inputMode="decimal"
                    dir="ltr"
                    aria-required="true"
                    className={cn(
                      "font-mono tabular-nums",
                      form.formState.errors.encours_autorise_tnd && "border-destructive"
                    )}
                    {...form.register("encours_autorise_tnd")}
                  />
                  {form.formState.errors.encours_autorise_tnd ? (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.encours_autorise_tnd.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cust-credit-consumed">
                    {t("referentials:customers.sheet.creditConsumedLabel")}
                  </Label>
                  <Input
                    id="cust-credit-consumed"
                    type="text"
                    dir="ltr"
                    readOnly
                    disabled
                    value={editingCustomer?.encours_consomme_tnd ?? "0.000"}
                    className="font-mono tabular-nums"
                  />
                  <p className="text-xs text-muted-foreground">
                    {t("referentials:customers.sheet.creditConsumedHint")}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cust-commercial-user" required>
                  {t("referentials:customers.sheet.commercialUserLabel")}
                </Label>
                <Input
                  id="cust-commercial-user"
                  dir="ltr"
                  aria-required="true"
                  className={cn(
                    "font-mono text-xs tabular-nums",
                    form.formState.errors.commercial_user_id && "border-destructive"
                  )}
                  {...form.register("commercial_user_id")}
                />
                {form.formState.errors.commercial_user_id ? (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.commercial_user_id.message}
                  </p>
                ) : null}
              </div>
            </div>

            {/* Tab 3: Contacts & Address */}
            <div className={cn("space-y-4", activeTab !== "contacts" && "hidden")}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cust-email" required>
                    {t("referentials:customers.sheet.emailLabel")}
                  </Label>
                  <Input
                    id="cust-email"
                    type="email"
                    dir="ltr"
                    aria-required="true"
                    placeholder={t("referentials:customers.sheet.emailPlaceholder")}
                    className={cn(form.formState.errors.email_facturation && "border-destructive")}
                    {...form.register("email_facturation")}
                  />
                  {form.formState.errors.email_facturation ? (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.email_facturation.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cust-phone" required>
                    {t("referentials:customers.sheet.phoneLabel")}
                  </Label>
                  <Input
                    id="cust-phone"
                    type="tel"
                    dir="ltr"
                    aria-required="true"
                    className={cn(
                      "font-mono tabular-nums",
                      form.formState.errors.telephone && "border-destructive"
                    )}
                    placeholder={t("referentials:customers.sheet.phonePlaceholder")}
                    {...form.register("telephone")}
                  />
                  {form.formState.errors.telephone ? (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.telephone.message}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cust-address" required>
                  {t("referentials:customers.sheet.addressLabel")}
                </Label>
                <Textarea
                  id="cust-address"
                  rows={3}
                  aria-required="true"
                  placeholder={t("referentials:customers.sheet.addressPlaceholder")}
                  className={cn(form.formState.errors.adresse && "border-destructive")}
                  {...form.register("adresse")}
                />
                {form.formState.errors.adresse ? (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.adresse.message}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
              <Button asChild type="button" variant="outline">
                <Link to={returnUrl}>{t("common:actions.cancel")}</Link>
              </Button>
              <Button type="submit" disabled={isSaving} className="gap-1.5">
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>{isSaving ? t("common:actions.saving") : t("common:actions.save")}</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
