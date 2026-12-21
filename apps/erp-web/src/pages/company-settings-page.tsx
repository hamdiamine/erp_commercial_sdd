import * as React from "react";
import { useTranslation } from "react-i18next";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Input,
  Label,
  Skeleton,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea
} from "@repo/ui";
import { EmptyState, ErrorState } from "../components/page-states.js";
import { RequiredFieldsLegend } from "../components/required-fields-legend.js";
import { Can } from "../features/auth/can.js";
import { usePermissions } from "../features/auth/use-permissions.js";
import {
  useCreateFiscalYearMutation,
  useCurrentTenantQuery,
  useFiscalYearsQuery,
  useUpdateTenantMutation
} from "../features/company/hooks.js";
import type { SupportedLanguage } from "../i18n/config.js";
import { getApiErrorTranslationKey } from "../lib/api-client.js";
import { formatLocalizedDate } from "../lib/format.js";

const companySchema = z.object({
  company_name: z.string().min(2, "errors:validation.minLength"),
  tax_id: z.string().min(5, "errors:validation.minLength"),
  rne_number: z.string().max(32).optional(),
  bank_rib: z
    .string()
    .refine((v) => v === "" || /^\d{20}$/.test(v), "errors:validation.ribFormat")
    .optional(),
  address: z.string().optional(),
  logo_url: z
    .string()
    .refine((v) => v === "" || /^https?:\/\/.+/.test(v), "errors:validation.url")
    .optional()
});

type CompanyFormValues = z.infer<typeof companySchema>;

const fiscalYearSchema = z
  .object({
    label: z.string().min(2, "errors:validation.minLength"),
    start_date: z.string().min(1, "errors:validation.required"),
    end_date: z.string().min(1, "errors:validation.required"),
    is_default: z.boolean()
  })
  .refine((data) => data.end_date > data.start_date, {
    message: "errors:validation.endDateAfterStart",
    path: ["end_date"]
  });

type FiscalYearFormValues = z.infer<typeof fiscalYearSchema>;

export function CompanySettingsPage() {
  const { t, i18n } = useTranslation(["referentials", "common", "errors"]);
  const lang: SupportedLanguage = i18n.language === "ar" ? "ar" : "fr";
  const { hasPermission } = usePermissions();
  const canEditTenant = hasPermission("tenant:settings");

  const tenantQuery = useCurrentTenantQuery();
  const updateTenantMutation = useUpdateTenantMutation();
  const fiscalYearsQuery = useFiscalYearsQuery();
  const createFyMutation = useCreateFiscalYearMutation();

  const [fyDialogOpen, setFyDialogOpen] = React.useState(false);

  const companyForm = useForm<CompanyFormValues>({
    resolver: zodResolver(companySchema),
    defaultValues: {
      company_name: "",
      tax_id: "",
      rne_number: "",
      bank_rib: "",
      address: "",
      logo_url: ""
    }
  });

  React.useEffect(() => {
    if (tenantQuery.data) {
      companyForm.reset({
        company_name: tenantQuery.data.company_name,
        tax_id: tenantQuery.data.tax_id,
        rne_number: tenantQuery.data.rne_number ?? "",
        bank_rib: tenantQuery.data.bank_rib ?? "",
        address: tenantQuery.data.address ?? "",
        logo_url: tenantQuery.data.logo_url ?? ""
      });
    }
  }, [tenantQuery.data, companyForm]);

  const fyForm = useForm<FiscalYearFormValues>({
    resolver: zodResolver(fiscalYearSchema),
    defaultValues: {
      label: "",
      start_date: "",
      end_date: "",
      is_default: false
    }
  });

  const onSaveCompany = async (values: CompanyFormValues) => {
    try {
      await updateTenantMutation.mutateAsync({
        company_name: values.company_name.trim(),
        tax_id: values.tax_id.trim(),
        rne_number: values.rne_number?.trim() ? values.rne_number.trim() : null,
        bank_rib: values.bank_rib?.trim() ? values.bank_rib.trim() : null,
        address: values.address?.trim() ? values.address.trim() : null,
        logo_url: values.logo_url?.trim() ? values.logo_url.trim() : null
      });
      toast.success(t("referentials:company.toasts.updated"));
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  const onCreateFiscalYear = async (values: FiscalYearFormValues) => {
    try {
      await createFyMutation.mutateAsync({
        label: values.label.trim(),
        start_date: values.start_date,
        end_date: values.end_date,
        is_default: values.is_default
      });
      toast.success(t("referentials:fiscalYears.toasts.created"));
      fyForm.reset();
      setFyDialogOpen(false);
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="space-y-1 text-start">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {t("referentials:company.title")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("referentials:company.subtitle")}</p>
      </div>

      {/* Section 1: Company Legal Settings */}
      {tenantQuery.isLoading ? (
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-56" />
            <Skeleton className="h-4 w-80" />
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      ) : tenantQuery.isError ? (
        <ErrorState onRetry={() => void tenantQuery.refetch()} />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-medium">
              {t("referentials:company.legalSectionTitle")}
            </CardTitle>
            <CardDescription>{t("referentials:company.legalSectionDescription")}</CardDescription>
            {!canEditTenant && (
              <p className="text-xs text-muted-foreground">
                {t("referentials:company.readOnlyNotice")}
              </p>
            )}
          </CardHeader>
          <CardContent>
            <form onSubmit={companyForm.handleSubmit(onSaveCompany)} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="company-name" required>
                    {t("referentials:company.fields.companyName")}
                  </Label>
                  <Input
                    id="company-name"
                    disabled={!canEditTenant}
                    aria-required="true"
                    aria-invalid={Boolean(companyForm.formState.errors.company_name)}
                    {...companyForm.register("company_name")}
                  />
                  {companyForm.formState.errors.company_name?.message && (
                    <p className="text-xs text-destructive">
                      {t(companyForm.formState.errors.company_name.message, { min: 2 })}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="company-tax-id" required>
                    {t("referentials:company.fields.taxId")}
                  </Label>
                  <Input
                    id="company-tax-id"
                    dir="ltr"
                    className="tabular-nums"
                    disabled={!canEditTenant}
                    aria-required="true"
                    aria-invalid={Boolean(companyForm.formState.errors.tax_id)}
                    {...companyForm.register("tax_id")}
                  />
                  {companyForm.formState.errors.tax_id?.message && (
                    <p className="text-xs text-destructive">
                      {t(companyForm.formState.errors.tax_id.message, { min: 5 })}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="company-rne">{t("referentials:company.fields.rneNumber")}</Label>
                  <Input
                    id="company-rne"
                    dir="ltr"
                    className="tabular-nums"
                    disabled={!canEditTenant}
                    {...companyForm.register("rne_number")}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="company-rib">{t("referentials:company.fields.bankRib")}</Label>
                  <Input
                    id="company-rib"
                    dir="ltr"
                    className="tabular-nums"
                    maxLength={20}
                    disabled={!canEditTenant}
                    aria-invalid={Boolean(companyForm.formState.errors.bank_rib)}
                    {...companyForm.register("bank_rib")}
                  />
                  {companyForm.formState.errors.bank_rib?.message && (
                    <p className="text-xs text-destructive">
                      {t(companyForm.formState.errors.bank_rib.message)}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="company-logo">{t("referentials:company.fields.logoUrl")}</Label>
                  <Input
                    id="company-logo"
                    dir="ltr"
                    disabled={!canEditTenant}
                    aria-invalid={Boolean(companyForm.formState.errors.logo_url)}
                    {...companyForm.register("logo_url")}
                  />
                  {companyForm.formState.errors.logo_url?.message && (
                    <p className="text-xs text-destructive">
                      {t(companyForm.formState.errors.logo_url.message)}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="company-address">
                    {t("referentials:company.fields.address")}
                  </Label>
                  <Textarea
                    id="company-address"
                    disabled={!canEditTenant}
                    {...companyForm.register("address")}
                  />
                </div>
              </div>

              <Can permission="tenant:settings">
                <div className="flex items-center justify-between gap-4">
                  <RequiredFieldsLegend />
                  <Button type="submit" disabled={updateTenantMutation.isPending}>
                    {updateTenantMutation.isPending
                      ? t("common:actions.saving")
                      : t("common:actions.save")}
                  </Button>
                </div>
              </Can>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Section 2: Fiscal Years */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div className="space-y-1">
            <CardTitle className="text-lg font-medium">
              {t("referentials:fiscalYears.title")}
            </CardTitle>
            <CardDescription>{t("referentials:fiscalYears.description")}</CardDescription>
          </div>

          <Can permission="fiscal_years:manage">
            <Dialog open={fyDialogOpen} onOpenChange={setFyDialogOpen}>
              <DialogTrigger asChild>
                <Button type="button" size="sm">
                  <Plus className="me-2 h-4 w-4" />
                  <span>{t("referentials:fiscalYears.newFiscalYear")}</span>
                </Button>
              </DialogTrigger>
              <DialogContent closeLabel={t("common:actions.close")}>
                <DialogHeader>
                  <DialogTitle>{t("referentials:fiscalYears.createTitle")}</DialogTitle>
                  <DialogDescription>
                    {t("referentials:fiscalYears.createDescription")}
                  </DialogDescription>
                </DialogHeader>
                <form
                  onSubmit={fyForm.handleSubmit(onCreateFiscalYear)}
                  className="space-y-4"
                  noValidate
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="fy-label" required>
                      {t("referentials:fiscalYears.fields.label")}
                    </Label>
                    <Input
                      id="fy-label"
                      dir="ltr"
                      className="tabular-nums"
                      placeholder={t("referentials:fiscalYears.fields.labelPlaceholder")}
                      aria-required="true"
                      aria-invalid={Boolean(fyForm.formState.errors.label)}
                      {...fyForm.register("label")}
                    />
                    {fyForm.formState.errors.label?.message && (
                      <p className="text-xs text-destructive">
                        {t(fyForm.formState.errors.label.message, { min: 2 })}
                      </p>
                    )}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="fy-start" required>
                        {t("referentials:fiscalYears.fields.startDate")}
                      </Label>
                      <Input
                        id="fy-start"
                        type="date"
                        dir="ltr"
                        className="tabular-nums"
                        aria-required="true"
                        aria-invalid={Boolean(fyForm.formState.errors.start_date)}
                        {...fyForm.register("start_date")}
                      />
                      {fyForm.formState.errors.start_date?.message && (
                        <p className="text-xs text-destructive">
                          {t(fyForm.formState.errors.start_date.message)}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="fy-end" required>
                        {t("referentials:fiscalYears.fields.endDate")}
                      </Label>
                      <Input
                        id="fy-end"
                        type="date"
                        dir="ltr"
                        className="tabular-nums"
                        aria-required="true"
                        aria-invalid={Boolean(fyForm.formState.errors.end_date)}
                        {...fyForm.register("end_date")}
                      />
                      {fyForm.formState.errors.end_date?.message && (
                        <p className="text-xs text-destructive">
                          {t(fyForm.formState.errors.end_date.message)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-md border border-border p-3">
                    <Label htmlFor="fy-default" className="cursor-pointer">
                      {t("referentials:fiscalYears.fields.isDefault")}
                    </Label>
                    <Controller
                      control={fyForm.control}
                      name="is_default"
                      render={({ field }) => (
                        <Switch
                          id="fy-default"
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      )}
                    />
                  </div>

                  <RequiredFieldsLegend />

                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setFyDialogOpen(false)}
                    >
                      {t("common:actions.cancel")}
                    </Button>
                    <Button type="submit" disabled={createFyMutation.isPending}>
                      {createFyMutation.isPending
                        ? t("common:actions.saving")
                        : t("common:actions.create")}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </Can>
        </CardHeader>

        <CardContent>
          {fiscalYearsQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : fiscalYearsQuery.isError ? (
            <ErrorState onRetry={() => void fiscalYearsQuery.refetch()} />
          ) : !fiscalYearsQuery.data || fiscalYearsQuery.data.length === 0 ? (
            <EmptyState
              title={t("referentials:fiscalYears.emptyTitle")}
              description={t("referentials:fiscalYears.emptyDescription")}
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("referentials:fiscalYears.columns.label")}</TableHead>
                  <TableHead>{t("referentials:fiscalYears.columns.startDate")}</TableHead>
                  <TableHead>{t("referentials:fiscalYears.columns.endDate")}</TableHead>
                  <TableHead>{t("referentials:fiscalYears.columns.status")}</TableHead>
                  <TableHead>{t("referentials:fiscalYears.columns.default")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fiscalYearsQuery.data.map((fy) => (
                  <TableRow key={fy.id}>
                    <TableCell dir="ltr" className="font-medium tabular-nums">
                      {fy.label}
                    </TableCell>
                    <TableCell dir="ltr" className="tabular-nums">
                      {formatLocalizedDate(fy.start_date, lang)}
                    </TableCell>
                    <TableCell dir="ltr" className="tabular-nums">
                      {formatLocalizedDate(fy.end_date, lang)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={fy.status === "OPEN" ? "success" : "secondary"}>
                        {t(`referentials:fiscalYears.status.${fy.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {fy.is_default ? (
                        <Badge variant="info">
                          {t("referentials:fiscalYears.defaultBadge")}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
