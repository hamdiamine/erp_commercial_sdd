import * as React from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Check, ChevronsUpDown, Search, X } from "lucide-react";
import { Badge, Button, Input, cn } from "@repo/ui";

export interface ArticleComboboxItem {
  id: string;
  code: string;
  designation_fr: string;
  designation_ar?: string | null;
  statut?: string;
  mode_gestion_stock?: string;
  marque?: { code?: string; libelle_fr?: string; libelle_ar?: string | null } | null;
  modele?: { code?: string; libelle_fr?: string; libelle_ar?: string | null } | null;
}

export interface ArticleComboboxProps<T extends ArticleComboboxItem = ArticleComboboxItem> {
  articles: readonly T[];
  value: string;
  onSelect: (article: T) => void;
  onClear?: () => void;
  allowClear?: boolean;
  clearLabel?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  showStockModeBadge?: boolean;
  filterActiveOnly?: boolean;
  disabled?: boolean;
  id?: string;
  ariaRequired?: boolean;
  ariaLabel?: string;
  className?: string | undefined;
  triggerRef?: React.Ref<HTMLButtonElement> | undefined;
}

type OptionEntry<T extends ArticleComboboxItem> =
  | { kind: "clear" }
  | { kind: "article"; article: T };

function mergeRefs<T>(
  ...refs: Array<React.Ref<T> | undefined>
): React.RefCallback<T> {
  return (node) => {
    for (const ref of refs) {
      if (!ref) continue;
      if (typeof ref === "function") {
        ref(node);
      } else {
        (ref as React.MutableRefObject<T | null>).current = node;
      }
    }
  };
}

function getStockModeBadgeVariant(mode: string): "secondary" | "outline" | "default" {
  if (mode === "QUANTITE") return "secondary";
  if (mode === "SERIE") return "default";
  return "outline";
}

export function ArticleCombobox<T extends ArticleComboboxItem = ArticleComboboxItem>({
  articles,
  value,
  onSelect,
  onClear,
  allowClear = false,
  clearLabel,
  placeholder,
  searchPlaceholder,
  emptyLabel,
  showStockModeBadge = false,
  filterActiveOnly = true,
  disabled = false,
  id,
  ariaRequired,
  ariaLabel,
  className,
  triggerRef
}: ArticleComboboxProps<T>) {
  const { t, i18n } = useTranslation("common");
  const isAr = i18n.language === "ar";
  const listboxId = React.useId();

  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [insideDialog, setInsideDialog] = React.useState(false);
  const [popoverStyle, setPopoverStyle] = React.useState<React.CSSProperties>({});

  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const internalTriggerRef = React.useRef<HTMLButtonElement | null>(null);
  const popoverRef = React.useRef<HTMLDivElement | null>(null);
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const optionRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

  const resolvedPlaceholder =
    placeholder ?? (allowClear && clearLabel ? clearLabel : t("articleCombobox.selectPlaceholder"));
  const resolvedSearchPlaceholder = searchPlaceholder ?? t("articleCombobox.searchPlaceholder");
  const resolvedEmptyLabel = emptyLabel ?? t("articleCombobox.noResults");
  const resolvedClearLabel = clearLabel ?? t("articleCombobox.clearSelection");

  const selected = React.useMemo(
    () => articles.find((a) => a.id === value) ?? null,
    [articles, value]
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = filterActiveOnly
      ? articles.filter((a) => !a.statut || a.statut === "ACTIF")
      : articles;
    if (!q) return base.slice(0, 50);
    return base
      .filter((a) => {
        if (a.code.toLowerCase().includes(q)) return true;
        if (a.designation_fr.toLowerCase().includes(q)) return true;
        if (a.designation_ar?.toLowerCase().includes(q)) return true;
        if (a.marque?.libelle_fr?.toLowerCase().includes(q)) return true;
        if (a.marque?.libelle_ar?.toLowerCase().includes(q)) return true;
        if (a.marque?.code?.toLowerCase().includes(q)) return true;
        if (a.modele?.libelle_fr?.toLowerCase().includes(q)) return true;
        if (a.modele?.libelle_ar?.toLowerCase().includes(q)) return true;
        if (a.modele?.code?.toLowerCase().includes(q)) return true;
        return false;
      })
      .slice(0, 50);
  }, [articles, query, filterActiveOnly]);

  const options = React.useMemo<Array<OptionEntry<T>>>(() => {
    const list: Array<OptionEntry<T>> = [];
    const q = query.trim().toLowerCase();
    if (allowClear && onClear && (!q || resolvedClearLabel.toLowerCase().includes(q))) {
      list.push({ kind: "clear" });
    }
    for (const article of filtered) {
      list.push({ kind: "article", article });
    }
    return list;
  }, [allowClear, onClear, filtered, query, resolvedClearLabel]);

  const updatePopoverPosition = React.useCallback(() => {
    const triggerEl = internalTriggerRef.current;
    if (!triggerEl) return;

    const inDialog = Boolean(triggerEl.closest('[role="dialog"]'));
    setInsideDialog(inDialog);
    if (inDialog) {
      setPopoverStyle({});
      return;
    }

    const rect = triggerEl.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const desiredWidth = Math.min(Math.max(rect.width, 340), viewportW - 16);
    const isRtl = document.documentElement.dir === "rtl";

    let left = isRtl ? rect.right - desiredWidth : rect.left;
    if (left + desiredWidth > viewportW - 8) {
      left = viewportW - desiredWidth - 8;
    }
    if (left < 8) {
      left = 8;
    }

    const spaceBelow = viewportH - rect.bottom;
    const spaceAbove = rect.top;
    const openUpward = spaceBelow < 290 && spaceAbove > spaceBelow;

    if (openUpward) {
      setPopoverStyle({
        position: "fixed",
        left,
        bottom: viewportH - rect.top + 4,
        width: desiredWidth,
        zIndex: 60
      });
    } else {
      setPopoverStyle({
        position: "fixed",
        left,
        top: rect.bottom + 4,
        width: desiredWidth,
        zIndex: 60
      });
    }
  }, []);

  const closePopover = React.useCallback((restoreFocus = false) => {
    setOpen(false);
    setQuery("");
    if (restoreFocus) {
      requestAnimationFrame(() => {
        internalTriggerRef.current?.focus();
      });
    }
  }, []);

  const openPopover = React.useCallback(() => {
    if (disabled) return;
    updatePopoverPosition();
    setOpen(true);
  }, [disabled, updatePopoverPosition]);

  // Focus input & initialize active index on open
  React.useEffect(() => {
    if (!open) return;
    const selectedIdx = options.findIndex(
      (opt) => (opt.kind === "article" && opt.article.id === value) || (opt.kind === "clear" && !value)
    );
    setActiveIndex(selectedIdx >= 0 ? selectedIdx : 0);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }, [open]);

  // Reset activeIndex when query changes
  React.useEffect(() => {
    if (!open) return;
    setActiveIndex(0);
  }, [query, open]);

  // Keep active option scrolled into view
  React.useEffect(() => {
    if (!open) return;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  // Outside click & viewport repositioning
  React.useEffect(() => {
    if (!open) return;

    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        containerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      closePopover(false);
    };

    const handleReposition = () => updatePopoverPosition();

    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [open, closePopover, updatePopoverPosition]);

  const handleSelectOption = (option: OptionEntry<T>) => {
    if (option.kind === "clear") {
      onClear?.();
    } else {
      onSelect(option.article);
    }
    closePopover(true);
  };

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (
      event.key === "ArrowDown" ||
      event.key === "ArrowUp" ||
      event.key === "Enter" ||
      event.key === " "
    ) {
      event.preventDefault();
      if (open) {
        closePopover(false);
      } else {
        openPopover();
      }
    }
  };

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closePopover(true);
      return;
    }
    if (event.key === "Tab") {
      closePopover(false);
      return;
    }
    if (options.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % options.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + options.length) % options.length);
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = options[activeIndex];
      if (target) {
        handleSelectOption(target);
      }
    }
  };

  const getStockModeLabel = (mode: string): string => {
    const key = `articleCombobox.stockModes.${mode}`;
    const translated = t(key);
    return translated !== key ? translated : mode;
  };

  const popoverContent = open && !disabled ? (
    <div
      ref={popoverRef}
      style={popoverStyle}
      dir={isAr ? "rtl" : "ltr"}
      className={cn(
        "rounded-md border border-border bg-popover p-2 text-popover-foreground shadow-lg",
        insideDialog && "absolute start-0 top-full z-50 mt-1 w-full min-w-[280px]"
      )}
    >
      <div className="relative mb-2">
        <Search
          className="pointer-events-none absolute start-2.5 top-2 h-3.5 w-3.5 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleSearchKeyDown}
          placeholder={resolvedSearchPlaceholder}
          aria-label={resolvedSearchPlaceholder}
          aria-controls={listboxId}
          aria-activedescendant={
            options.length > 0 ? `${listboxId}-opt-${activeIndex}` : undefined
          }
          className="h-8 ps-8 text-xs"
        />
      </div>

      <div
        id={listboxId}
        role="listbox"
        className="max-h-60 overflow-y-auto"
      >
        {options.length === 0 ? (
          <p className="px-2 py-3 text-center text-xs text-muted-foreground">
            {resolvedEmptyLabel}
          </p>
        ) : (
          options.map((opt, idx) => {
            const isActive = idx === activeIndex;
            if (opt.kind === "clear") {
              const isSelected = !value;
              return (
                <button
                  key="__clear__"
                  id={`${listboxId}-opt-${idx}`}
                  ref={(el) => {
                    optionRefs.current[idx] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => handleSelectOption(opt)}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-start text-xs italic text-muted-foreground",
                    isActive && "bg-muted text-foreground",
                    isSelected && "bg-primary/10 text-primary not-italic font-medium"
                  )}
                >
                  <span className="flex min-w-0 items-center gap-1.5 truncate">
                    <X className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
                    <span className="truncate">{resolvedClearLabel}</span>
                  </span>
                  {isSelected && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                </button>
              );
            }

            const { article } = opt;
            const isSelected = article.id === value;
            const label =
              isAr && article.designation_ar ? article.designation_ar : article.designation_fr;
            const stockMode = article.mode_gestion_stock;

            return (
              <button
                key={article.id}
                id={`${listboxId}-opt-${idx}`}
                ref={(el) => {
                  optionRefs.current[idx] = el;
                }}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => handleSelectOption(opt)}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-start text-xs",
                  isActive && "bg-muted",
                  isSelected && "bg-primary/10 text-primary"
                )}
              >
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <span dir="ltr" className="shrink-0 font-mono font-semibold tabular-nums">
                    {article.code}
                  </span>
                  <span className="truncate">{label}</span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {showStockModeBadge && stockMode ? (
                    <Badge
                      variant={getStockModeBadgeVariant(stockMode)}
                      className="px-1.5 py-0 text-[10px] font-normal"
                    >
                      {getStockModeLabel(stockMode)}
                    </Badge>
                  ) : null}
                  {isSelected && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  ) : null;

  return (
    <div ref={containerRef} className={cn("relative w-full", className)}>
      <Button
        ref={mergeRefs(internalTriggerRef, triggerRef)}
        id={id}
        type="button"
        variant="outline"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? listboxId : undefined}
        aria-required={ariaRequired}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? closePopover(false) : openPopover())}
        onKeyDown={handleTriggerKeyDown}
        className="h-9 w-full justify-between px-2.5 text-xs font-normal"
      >
        {selected ? (
          <span className="flex min-w-0 items-center gap-1.5 truncate">
            <span dir="ltr" className="shrink-0 font-mono font-semibold text-primary tabular-nums">
              {selected.code}
            </span>
            <span className="truncate text-foreground">
              {isAr && selected.designation_ar ? selected.designation_ar : selected.designation_fr}
            </span>
          </span>
        ) : (
          <span className="truncate text-muted-foreground">{resolvedPlaceholder}</span>
        )}
        <ChevronsUpDown className="ms-1.5 h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden="true" />
      </Button>

      {popoverContent
        ? insideDialog
          ? popoverContent
          : createPortal(popoverContent, document.body)
        : null}
    </div>
  );
}
