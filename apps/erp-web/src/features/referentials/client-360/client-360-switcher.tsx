import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronsUpDown, Search } from "lucide-react";
import { Button } from "@repo/ui";
import { ClientCombobox } from "../../../components/client-combobox.js";

interface Client360SwitcherProps {
  currentClientId: string;
}

export function Client360Switcher({ currentClientId }: Client360SwitcherProps) {
  const { t } = useTranslation(["referentials", "common"]);
  const navigate = useNavigate();

  const handleSelect = React.useCallback(
    (targetId: string) => {
      if (targetId && targetId !== currentClientId) {
        navigate(`/clients/${encodeURIComponent(targetId)}`);
      }
    },
    [currentClientId, navigate]
  );

  return (
    <ClientCombobox
      value={currentClientId}
      onChange={(nextId) => handleSelect(nextId)}
      searchPlaceholder={t("referentials:client360.switcher.searchPlaceholder")}
      emptyLabel={t("referentials:client360.switcher.empty")}
      className="w-auto"
      customTrigger={({ open, toggle, onKeyDown, ref, listboxId }) => (
        <Button
          ref={ref}
          type="button"
          variant="outline"
          size="sm"
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={open ? listboxId : undefined}
          aria-label={t("referentials:client360.switcher.triggerAria")}
          onClick={toggle}
          onKeyDown={onKeyDown}
          className="gap-1.5"
        >
          <Search className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          <span className="hidden sm:inline">
            {t("referentials:client360.switcher.triggerLabel")}
          </span>
          <ChevronsUpDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
        </Button>
      )}
    />
  );
}
