import * as React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ShieldAlert } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Skeleton } from "@repo/ui";
import { usePermissions } from "./use-permissions.js";

export interface ProtectedRouteProps {
  permission?: string;
  anyOf?: readonly string[];
  children: React.ReactNode;
}

export function ProtectedRoute({ permission, anyOf, children }: ProtectedRouteProps) {
  const { t } = useTranslation("common");
  const location = useLocation();
  const { isAuthenticated, isLoading, hasPermission, hasAnyPermission } = usePermissions();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="w-full max-w-md space-y-3">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  const allowed = permission
    ? hasPermission(permission)
    : anyOf && anyOf.length > 0
      ? hasAnyPermission(anyOf)
      : true;

  if (!allowed) {
    return (
      <div className="mx-auto max-w-lg py-12">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <ShieldAlert className="h-6 w-6 text-destructive" />
              <CardTitle>{t("states.forbiddenTitle")}</CardTitle>
            </div>
            <CardDescription>{t("states.forbiddenDescription")}</CardDescription>
          </CardHeader>
          <CardContent />
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
