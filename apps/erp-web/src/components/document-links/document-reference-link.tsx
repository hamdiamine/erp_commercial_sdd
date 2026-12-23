import * as React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Badge, cn } from "@repo/ui";
import { usePermissions } from "../../features/auth/use-permissions.js";
import {
  canAccessDocumentLink,
  DOCUMENT_LINK_REGISTRY,
  getDocumentLinkUrl,
  getDocumentStatusBadgeVariant,
  isCancelledRelation,
  type DocumentLinkItem
} from "../../lib/document-links.js";

export interface DocumentReferenceLinkProps {
  item: DocumentLinkItem;
  showStatusBadge?: boolean;
  showRelationBadge?: boolean;
  showTypePrefix?: boolean;
  compact?: boolean;
  className?: string;
}

export function DocumentReferenceLink({
  item,
  showStatusBadge = true,
  showRelationBadge = true,
  showTypePrefix = false,
  compact = false,
  className
}: DocumentReferenceLinkProps) {
  const { t } = useTranslation("common");
  const { hasAnyPermission } = usePermissions();

  const config = DOCUMENT_LINK_REGISTRY[item.docType];
  const Icon = config.icon;
  const canNavigate = canAccessDocumentLink(item.docType, hasAnyPermission);
  const href = getDocumentLinkUrl(item.docType, item.id);
  const cancelled = isCancelledRelation(item.relationStatut);
  const isEntityLabel = item.docType === "CLIENT" || item.docType === "BANK_ACCOUNT";

  const typeLabel = t(config.labelKey);

  const tooltipParts: string[] = [typeLabel];
  if (item.date) {
    tooltipParts.push(item.date);
  }
  if (item.montantTnd) {
    tooltipParts.push(`${item.montantTnd} TND`);
  }
  if (item.extra?.numeroPiece) {
    tooltipParts.push(item.extra.numeroPiece);
  }
  const titleText = tooltipParts.join(" • ");

  const ariaLabel = canNavigate
    ? t("linkedDocuments.openAria", { type: typeLabel, numero: item.numero })
    : t("linkedDocuments.readOnlyAria", { type: typeLabel, numero: item.numero });

  const statusLabel = item.statut
    ? t(`linkedDocuments.statuses.${item.statut}`, { defaultValue: item.statut })
    : null;

  const relationLabel =
    item.relationStatut && item.relationStatut !== "ACTIF"
      ? t(`linkedDocuments.relations.${item.relationStatut}`, {
          defaultValue: item.relationStatut
        })
      : null;

  const content = (
    <>
      <Icon
        className={cn(
          "h-3.5 w-3.5 shrink-0 text-muted-foreground",
          cancelled && "opacity-60"
        )}
        aria-hidden="true"
      />
      {showTypePrefix ? (
        <span className="text-xs text-muted-foreground">{typeLabel}</span>
      ) : null}
      <span
        dir={isEntityLabel ? undefined : "ltr"}
        className={cn(
          isEntityLabel ? "font-medium" : "font-mono tabular-nums font-medium",
          compact ? "text-xs" : "text-sm",
          cancelled && "line-through text-muted-foreground"
        )}
      >
        {item.numero}
      </span>
      {showStatusBadge && statusLabel ? (
        <Badge
          variant={getDocumentStatusBadgeVariant(item.statut)}
          className={cn("px-1.5 py-0 text-[10px] leading-4", cancelled && "opacity-75")}
        >
          {statusLabel}
        </Badge>
      ) : null}
      {showRelationBadge && relationLabel ? (
        <Badge
          variant={getDocumentStatusBadgeVariant(item.relationStatut)}
          className="px-1.5 py-0 text-[10px] leading-4"
        >
          {relationLabel}
        </Badge>
      ) : null}
    </>
  );

  const baseClassName = cn(
    "inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2 py-1 text-foreground transition-colors",
    cancelled && "border-dashed bg-muted/40 opacity-80",
    className
  );

  if (!canNavigate) {
    return (
      <span
        title={titleText}
        aria-label={ariaLabel}
        data-doc-type={item.docType}
        data-doc-link-readonly="true"
        className={cn(baseClassName, "cursor-default")}
      >
        {content}
      </span>
    );
  }

  return (
    <Link
      to={href}
      title={titleText}
      aria-label={ariaLabel}
      data-doc-type={item.docType}
      className={cn(
        baseClassName,
        "hover:border-primary/50 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      )}
    >
      {content}
    </Link>
  );
}
