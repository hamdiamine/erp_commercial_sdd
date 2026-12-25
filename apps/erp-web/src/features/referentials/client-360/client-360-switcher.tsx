import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { Button, Input, Skeleton, cn } from "@repo/ui";
import { useCustomersQuery } from "../customers-hooks.js";

interface Client360SwitcherProps {
  currentClientId: string;
}

export function Client360Switcher({ currentClientId }: Client360SwitcherProps) {
  const { t } = useTranslation(["referentials", "common"]);
  const navigate = useNavigate();

  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const containerRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const customersQuery = useCustomersQuery({
    ...(search.trim() ? { search: search.trim() } : {}),
    page: 1,
    limit: 12
  });

  // Focus search input when opening
  React.useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 0);
    } else {
      setSearch("");
    }
  }, [open]);

  // Close on click outside or Escape
  React.useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const items = customersQuery.data?.data ?? [];

  const handleSelect = (targetId: string) => {
    setOpen(false);
    if (targetId !== currentClientId) {
      navigate(`/clients/${encodeURIComponent(targetId)}`);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <Button
        type="button"
        variant="outline"
        size="sm"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={t("referentials:client360.switcher.triggerAria")}
        onClick={() => setOpen((prev) => !prev)}
        className="gap-1.5"
      >
        <Search className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
        <span className="hidden sm:inline">
          {t("referentials:client360.switcher.triggerLabel")}
        </span>
        <ChevronsUpDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
      </Button>

      {open ? (
        <div
          role="dialog"
          aria-label={t("referentials:client360.switcher.triggerAria")}
          className="absolute end-0 top-full z-50 mt-1.5 w-80 rounded-md border border-border bg-card p-2 shadow-lg sm:w-96"
        >
          <div className="relative mb-2">
            <Search
              className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              ref={inputRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("referentials:client360.switcher.searchPlaceholder")}
              aria-label={t("referentials:client360.switcher.searchPlaceholder")}
              className="h-8 ps-8 text-xs"
            />
          </div>

          <div
            role="listbox"
            className="max-h-64 space-y-0.5 overflow-y-auto"
          >
            {customersQuery.isLoading ? (
              <div className="space-y-1.5 p-1">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            ) : items.length === 0 ? (
              <p className="px-2 py-4 text-center text-xs text-muted-foreground">
                {t("referentials:client360.switcher.empty")}
              </p>
            ) : (
              items.map((item) => {
                const isCurrent = item.id === currentClientId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={isCurrent}
                    onClick={() => handleSelect(item.id)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-start text-xs transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isCurrent && "bg-primary/10 text-primary"
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          dir="ltr"
                          className="shrink-0 font-mono text-[11px] font-semibold tabular-nums"
                        >
                          {item.code_client}
                        </span>
                        <span className="truncate font-medium text-foreground">
                          {item.raison_sociale}
                        </span>
                      </div>
                      <span
                        dir="ltr"
                        className="block truncate font-mono text-[11px] text-muted-foreground tabular-nums"
                      >
                        {item.matricule_fiscal}
                      </span>
                    </div>
                    {isCurrent ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
