import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronDown, ChevronUp, Link2 } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  cn
} from "@repo/ui";
import { usePermissions } from "../../features/auth/use-permissions.js";
import {
  canAccessDocumentLink,
  DOCUMENT_LINK_REGISTRY,
  getDocumentLinkUrl,
  isCancelledRelation,
  type DocumentLinkItem,
  type LinkedDocumentsGroup
} from "../../lib/document-links.js";
import { DocumentReferenceLink } from "./document-reference-link.js";

const INLINE_LIMIT = 4;

export interface LinkedDocumentsBarProps {
  documentsLies?: LinkedDocumentsGroup | null;
  defaultOpen?: boolean;
  className?: string;
}

interface CategoryDescriptor {
  key: keyof LinkedDocumentsGroup;
  labelKey: string;
  items: DocumentLinkItem[];
}

export function LinkedDocumentsBar({
  documentsLies,
  defaultOpen = true,
  className
}: LinkedDocumentsBarProps) {
  const { t } = useTranslation("common");
  const navigate = useNavigate();
  const { hasAnyPermission } = usePermissions();
  const [open, setOpen] = React.useState(defaultOpen);

  if (!documentsLies) {
    return null;
  }

  const allCategories: CategoryDescriptor[] = [
    { key: "amont", labelKey: "linkedDocuments.groups.amont", items: documentsLies.amont ?? [] },
    { key: "aval", labelKey: "linkedDocuments.groups.aval", items: documentsLies.aval ?? [] },
    {
      key: "tresorerie",
      labelKey: "linkedDocuments.groups.tresorerie",
      items: documentsLies.tresorerie ?? []
    },
    { key: "tiers", labelKey: "linkedDocuments.groups.tiers", items: documentsLies.tiers ?? [] }
  ];
  const categories = allCategories.filter((cat) => cat.items.length > 0);

  const totalCount = categories.reduce((acc, cat) => acc + cat.items.length, 0);
  if (totalCount === 0) {
    return null;
  }

  return (
    <Card className={cn("border-border bg-card", className)}>
      <div className="flex items-center justify-between gap-2 px-4 py-2.5">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          className="inline-flex items-center gap-2 text-start text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-sm"
        >
          <Link2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <span>{t("linkedDocuments.title")}</span>
          <Badge variant="secondary" className="px-1.5 py-0 text-xs tabular-nums">
            {totalCount}
          </Badge>
          {open ? (
            <ChevronUp className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          )}
        </button>

        {!open ? (
          <div className="hidden sm:flex flex-wrap items-center gap-1.5">
            {categories.map((cat) => (
              <Badge key={cat.key} variant="outline" className="text-xs">
                {t(cat.labelKey)} ({cat.items.length})
              </Badge>
            ))}
          </div>
        ) : null}
      </div>

      {open ? (
        <CardContent className="border-t border-border px-4 py-3">
          <div className="flex flex-col gap-3">
            {categories.map((cat) => {
              const visibleItems = cat.items.slice(0, INLINE_LIMIT);
              const overflowItems = cat.items.slice(INLINE_LIMIT);

              return (
                <div
                  key={cat.key}
                  className="flex flex-wrap items-center gap-2"
                >
                  <span className="min-w-[130px] text-xs font-medium text-muted-foreground">
                    {t(cat.labelKey)}
                    <span className="ms-1 tabular-nums">({cat.items.length})</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {visibleItems.map((item) => (
                      <DocumentReferenceLink
                        key={`${item.docType}-${item.id}-${item.relationStatut ?? ""}`}
                        item={item}
                        compact
                      />
                    ))}
                    {overflowItems.length > 0 ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-xs"
                          >
                            {t("linkedDocuments.moreCount", { count: overflowItems.length })}
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="max-h-72 overflow-y-auto">
                          {overflowItems.map((item) => {
                            const cfg = DOCUMENT_LINK_REGISTRY[item.docType];
                            const Icon = cfg.icon;
                            const canNav = canAccessDocumentLink(item.docType, hasAnyPermission);
                            const cancelled = isCancelledRelation(item.relationStatut);
                            return (
                              <DropdownMenuItem
                                key={`${item.docType}-${item.id}-${item.relationStatut ?? ""}`}
                                disabled={!canNav}
                                onSelect={() => {
                                  if (canNav) {
                                    navigate(getDocumentLinkUrl(item.docType, item.id));
                                  }
                                }}
                                className="flex items-center justify-between gap-3"
                              >
                                <span className="inline-flex items-center gap-1.5">
                                  <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                                  <span
                                    dir="ltr"
                                    className={cn(
                                      "font-mono text-xs tabular-nums",
                                      cancelled && "line-through text-muted-foreground"
                                    )}
                                  >
                                    {item.numero}
                                  </span>
                                </span>
                                {item.montantTnd ? (
                                  <span
                                    dir="ltr"
                                    className="font-mono text-xs text-muted-foreground tabular-nums"
                                  >
                                    {item.montantTnd} TND
                                  </span>
                                ) : null}
                              </DropdownMenuItem>
                            );
                          })}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      ) : null}
    </Card>
  );
}
