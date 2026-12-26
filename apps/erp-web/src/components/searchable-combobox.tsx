import * as React from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Check, ChevronsUpDown, Loader2, Search, X } from "lucide-react";
import { Button, Input, Skeleton, cn } from "@repo/ui";

export interface SearchableComboboxTriggerContext {
  open: boolean;
  disabled: boolean;
  listboxId: string;
  toggle: () => void;
  onKeyDown: React.KeyboardEventHandler<HTMLButtonElement>;
  ref: React.RefCallback<HTMLButtonElement>;
}

export interface SearchableComboboxProps<T> {
  items: readonly T[];
  getItemId: (item: T) => string;
  value: string;
  selectedItem?: T | null | undefined;
  onChange: (value: string, item: T | null) => void;
  renderTriggerValue: (item: T) => React.ReactNode;
  renderOption: (
    item: T,
    state: { isSelected: boolean; isActive: boolean }
  ) => React.ReactNode;
  filterItem?: ((item: T, normalizedQuery: string) => boolean) | undefined;
  searchValue?: string | undefined;
  onSearchChange?: ((query: string) => void) | undefined;
  isLoading?: boolean | undefined;
  allowClear?: boolean | undefined;
  clearLabel?: string | undefined;
  placeholder?: string | undefined;
  searchPlaceholder?: string | undefined;
  emptyLabel?: string | undefined;
  disabled?: boolean | undefined;
  error?: boolean | undefined;
  id?: string | undefined;
  ariaRequired?: boolean | undefined;
  ariaLabel?: string | undefined;
  className?: string | undefined;
  triggerClassName?: string | undefined;
  popoverMinWidth?: number | undefined;
  maxResults?: number | undefined;
  triggerRef?: React.Ref<HTMLButtonElement> | undefined;
  customTrigger?: ((ctx: SearchableComboboxTriggerContext) => React.ReactNode) | undefined;
}

type OptionEntry<T> = { kind: "clear" } | { kind: "item"; item: T };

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

export function SearchableCombobox<T>({
  items,
  getItemId,
  value,
  selectedItem: selectedItemProp,
  onChange,
  renderTriggerValue,
  renderOption,
  filterItem,
  searchValue,
  onSearchChange,
  isLoading = false,
  allowClear = false,
  clearLabel,
  placeholder,
  searchPlaceholder,
  emptyLabel,
  disabled = false,
  error = false,
  id,
  ariaRequired,
  ariaLabel,
  className,
  triggerClassName,
  popoverMinWidth = 300,
  maxResults = 50,
  triggerRef,
  customTrigger
}: SearchableComboboxProps<T>) {
  const { t, i18n } = useTranslation("common");
  const isAr = i18n.language === "ar";
  const listboxId = React.useId();

  const [open, setOpen] = React.useState(false);
  const [internalQuery, setInternalQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [insideDialog, setInsideDialog] = React.useState(false);
  const [popoverStyle, setPopoverStyle] = React.useState<React.CSSProperties>({});

  const isControlledSearch = onSearchChange !== undefined;
  const query = isControlledSearch ? (searchValue ?? "") : internalQuery;

  const setQuery = React.useCallback(
    (next: string) => {
      if (isControlledSearch) {
        onSearchChange?.(next);
      } else {
        setInternalQuery(next);
      }
    },
    [isControlledSearch, onSearchChange]
  );

  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const internalTriggerRef = React.useRef<HTMLButtonElement | null>(null);
  const popoverRef = React.useRef<HTMLDivElement | null>(null);
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const optionRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

  const resolvedClearLabel = clearLabel ?? t("combobox.clearSelection");
  const resolvedPlaceholder =
    placeholder ?? (allowClear && clearLabel ? clearLabel : t("combobox.searchPlaceholder"));
  const resolvedSearchPlaceholder = searchPlaceholder ?? t("combobox.searchPlaceholder");
  const resolvedEmptyLabel = emptyLabel ?? t("combobox.noResults");

  const selected = React.useMemo(() => {
    if (!value) return null;
    if (selectedItemProp && getItemId(selectedItemProp) === value) {
      return selectedItemProp;
    }
    return items.find((item) => getItemId(item) === value) ?? selectedItemProp ?? null;
  }, [items, getItemId, value, selectedItemProp]);

  const filteredItems = React.useMemo(() => {
    if (isControlledSearch || !filterItem) {
      return items.slice(0, maxResults);
    }
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, maxResults);
    return items.filter((item) => filterItem(item, q)).slice(0, maxResults);
  }, [items, isControlledSearch, filterItem, query, maxResults]);

  const options = React.useMemo<Array<OptionEntry<T>>>(() => {
    const list: Array<OptionEntry<T>> = [];
    const q = query.trim().toLowerCase();
    if (allowClear && (!q || resolvedClearLabel.toLowerCase().includes(q))) {
      list.push({ kind: "clear" });
    }
    for (const item of filteredItems) {
      list.push({ kind: "item", item });
    }
    return list;
  }, [allowClear, filteredItems, query, resolvedClearLabel]);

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
    const desiredWidth = Math.min(Math.max(rect.width, popoverMinWidth), viewportW - 16);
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
  }, [popoverMinWidth]);

  const closePopover = React.useCallback(
    (restoreFocus = false) => {
      setOpen(false);
      setQuery("");
      if (restoreFocus) {
        requestAnimationFrame(() => {
          internalTriggerRef.current?.focus();
        });
      }
    },
    [setQuery]
  );

  const openPopover = React.useCallback(() => {
    if (disabled) return;
    updatePopoverPosition();
    setOpen(true);
  }, [disabled, updatePopoverPosition]);

  const togglePopover = React.useCallback(() => {
    if (open) {
      closePopover(false);
    } else {
      openPopover();
    }
  }, [open, closePopover, openPopover]);

  React.useEffect(() => {
    if (!open) return;
    const selectedIdx = options.findIndex(
      (opt) =>
        (opt.kind === "item" && getItemId(opt.item) === value) ||
        (opt.kind === "clear" && !value)
    );
    setActiveIndex(selectedIdx >= 0 ? selectedIdx : 0);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    setActiveIndex(0);
  }, [query, open]);

  React.useEffect(() => {
    if (!open) return;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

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
      onChange("", null);
    } else {
      onChange(getItemId(option.item), option.item);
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
      togglePopover();
    } else if (event.key === "Backspace" && allowClear && value) {
      event.preventDefault();
      onChange("", null);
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

  const mergedRef = mergeRefs(internalTriggerRef, triggerRef);
  const showInlineClear = allowClear && Boolean(value) && !disabled && !customTrigger;

  const popoverContent =
    open && !disabled ? (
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
            className="h-8 pe-7 ps-8 text-xs"
          />
          {isLoading ? (
            <Loader2
              className="pointer-events-none absolute end-2 top-2 h-3.5 w-3.5 animate-spin text-muted-foreground"
              aria-hidden="true"
            />
          ) : null}
        </div>

        <div id={listboxId} role="listbox" className="max-h-60 space-y-0.5 overflow-y-auto">
          {isLoading && filteredItems.length === 0 ? (
            <div className="space-y-1.5 p-1">
              <Skeleton className="h-7 w-full" />
              <Skeleton className="h-7 w-full" />
              <Skeleton className="h-7 w-full" />
            </div>
          ) : options.length === 0 ? (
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
                      "flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-start text-xs italic text-muted-foreground transition-colors",
                      isActive && "bg-muted text-foreground",
                      isSelected && "bg-primary/10 font-medium not-italic text-primary"
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-1.5 truncate">
                      <X className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
                      <span className="truncate">{resolvedClearLabel}</span>
                    </span>
                    {isSelected ? (
                      <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              }

              const itemId = getItemId(opt.item);
              const isSelected = itemId === value;
              return (
                <button
                  key={itemId}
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
                    "flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-start text-xs transition-colors",
                    isActive && "bg-muted",
                    isSelected && "bg-primary/10 text-primary"
                  )}
                >
                  <div className="min-w-0 flex-1">
                    {renderOption(opt.item, { isSelected, isActive })}
                  </div>
                  {isSelected ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                  ) : null}
                </button>
              );
            })
          )}
        </div>
      </div>
    ) : null;

  return (
    <div ref={containerRef} className={cn("relative w-full", className)}>
      {customTrigger ? (
        customTrigger({
          open,
          disabled,
          listboxId,
          toggle: togglePopover,
          onKeyDown: handleTriggerKeyDown,
          ref: mergedRef
        })
      ) : (
        <div className="relative flex w-full items-center">
          <Button
            ref={mergedRef}
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-haspopup="listbox"
            aria-controls={open ? listboxId : undefined}
            aria-required={ariaRequired}
            aria-invalid={error || undefined}
            aria-label={ariaLabel}
            disabled={disabled}
            onClick={togglePopover}
            onKeyDown={handleTriggerKeyDown}
            className={cn(
              "h-9 w-full justify-between px-2.5 text-xs font-normal",
              showInlineClear && "pe-14",
              error && "border-destructive focus-visible:ring-destructive",
              triggerClassName
            )}
          >
            {selected ? (
              <span className="flex min-w-0 flex-1 items-center truncate">
                {renderTriggerValue(selected)}
              </span>
            ) : (
              <span className="truncate text-muted-foreground">{resolvedPlaceholder}</span>
            )}
            <ChevronsUpDown
              className="ms-1.5 h-3.5 w-3.5 shrink-0 opacity-50"
              aria-hidden="true"
            />
          </Button>
          {showInlineClear ? (
            <button
              type="button"
              aria-label={t("combobox.clearAria")}
              onClick={(e) => {
                e.stopPropagation();
                onChange("", null);
              }}
              className="absolute end-7 flex h-5 w-5 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      )}

      {popoverContent
        ? insideDialog
          ? popoverContent
          : createPortal(popoverContent, document.body)
        : null}
    </div>
  );
}
