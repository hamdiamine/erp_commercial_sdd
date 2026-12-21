import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertCircle, Lock } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label
} from "@repo/ui";
import { LanguageThemeControls } from "../components/language-theme-controls.js";
import { RequiredFieldsLegend } from "../components/required-fields-legend.js";
import { useLoginMutation, usePermissions } from "../features/auth/use-permissions.js";
import { getApiErrorTranslationKey } from "../lib/api-client.js";

const loginSchema = z.object({
  email: z.string().email("errors:validation.email"),
  password: z.string().min(8, "errors:validation.minLength"),
  tenant_tax_id: z.string().optional()
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { t } = useTranslation(["auth", "common", "errors"]);
  const navigate = useNavigate();
  const { isAuthenticated } = usePermissions();
  const loginMutation = useLoginMutation();

  const {
    register,
    handleSubmit,
    formState: { errors }
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
      tenant_tax_id: ""
    }
  });

  React.useEffect(() => {
    if (isAuthenticated) {
      navigate("/", { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const onSubmit = async (values: LoginFormValues) => {
    try {
      await loginMutation.mutateAsync({
        email: values.email,
        password: values.password,
        ...(values.tenant_tax_id ? { tenant_tax_id: values.tenant_tax_id } : {})
      });
      navigate("/", { replace: true });
    } catch {
      // Handled via loginMutation.error
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex h-14 items-center justify-between border-b border-border bg-card px-4">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-primary" />
          <span className="text-sm font-semibold text-foreground">{t("common:app.name")}</span>
        </div>
        <LanguageThemeControls />
      </header>

      <main className="flex flex-1 items-center justify-center p-6">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="text-2xl font-semibold tracking-tight">
              {t("auth:login.title")}
            </CardTitle>
            <CardDescription>{t("auth:login.subtitle")}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              {loginMutation.isError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{t(getApiErrorTranslationKey(loginMutation.error))}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="login-email" required>
                  {t("auth:login.emailLabel")}
                </Label>
                <Input
                  id="login-email"
                  type="email"
                  dir="ltr"
                  autoComplete="email"
                  placeholder={t("auth:login.emailPlaceholder")}
                  aria-required="true"
                  aria-invalid={Boolean(errors.email)}
                  {...register("email")}
                />
                {errors.email?.message && (
                  <p className="text-xs text-destructive">{t(errors.email.message)}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="login-password" required>
                  {t("auth:login.passwordLabel")}
                </Label>
                <Input
                  id="login-password"
                  type="password"
                  dir="ltr"
                  autoComplete="current-password"
                  placeholder={t("auth:login.passwordPlaceholder")}
                  aria-required="true"
                  aria-invalid={Boolean(errors.password)}
                  {...register("password")}
                />
                {errors.password?.message && (
                  <p className="text-xs text-destructive">
                    {t(errors.password.message, { min: 8 })}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="login-tax-id">{t("auth:login.taxIdLabel")}</Label>
                <Input
                  id="login-tax-id"
                  type="text"
                  dir="ltr"
                  className="tabular-nums"
                  placeholder={t("auth:login.taxIdPlaceholder")}
                  {...register("tenant_tax_id")}
                />
              </div>

              <RequiredFieldsLegend />

              <Button type="submit" className="w-full" disabled={loginMutation.isPending}>
                {loginMutation.isPending ? t("auth:login.submitting") : t("auth:login.submit")}
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
