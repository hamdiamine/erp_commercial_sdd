import * as React from "react";
import { usePermissions } from "./use-permissions.js";

export interface CanProps {
  permission?: string;
  anyOf?: readonly string[];
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

export function Can({ permission, anyOf, fallback = null, children }: CanProps) {
  const { hasPermission, hasAnyPermission } = usePermissions();

  let allowed = true;
  if (permission) {
    allowed = hasPermission(permission);
  } else if (anyOf && anyOf.length > 0) {
    allowed = hasAnyPermission(anyOf);
  }

  return <>{allowed ? children : fallback}</>;
}
