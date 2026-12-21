import * as React from "react";
import { ChevronDown } from "lucide-react";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  cn
} from "@repo/ui";

export interface SplitButtonMenuItem {
  id: string;
  label: string;
  description?: string;
  icon?: React.ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  separatorBefore?: boolean;
}

export interface SplitButtonProps {
  label: string;
  icon?: React.ReactNode;
  onPrimaryClick: () => void;
  items: readonly SplitButtonMenuItem[];
  disabled?: boolean;
  menuAriaLabel: string;
  className?: string;
  size?: "default" | "sm" | "lg";
}

export function SplitButton({
  label,
  icon,
  onPrimaryClick,
  items,
  disabled = false,
  menuAriaLabel,
  className,
  size = "default"
}: SplitButtonProps) {
  return (
    <div
      className={cn(
        "inline-flex items-stretch rounded-md shadow-xs",
        className
      )}
    >
      <Button
        type="button"
        size={size}
        disabled={disabled}
        onClick={onPrimaryClick}
        className="rounded-e-none border-e border-primary-foreground/20 pe-3"
      >
        {icon && <span className="me-1.5 inline-flex shrink-0 items-center">{icon}</span>}
        <span className="truncate">{label}</span>
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size={size}
            disabled={disabled}
            aria-label={menuAriaLabel}
            className="rounded-s-none px-2"
          >
            <ChevronDown className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-60">
          {items.map((item) => (
            <React.Fragment key={item.id}>
              {item.separatorBefore && <DropdownMenuSeparator />}
              <DropdownMenuItem
                disabled={item.disabled}
                onSelect={() => item.onSelect()}
                className="flex cursor-pointer items-start gap-2.5 py-2"
              >
                {item.icon && (
                  <span className="mt-0.5 inline-flex shrink-0 text-muted-foreground">
                    {item.icon}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium leading-tight">{item.label}</div>
                  {item.description && (
                    <div className="mt-0.5 text-xs text-muted-foreground leading-snug">
                      {item.description}
                    </div>
                  )}
                </div>
              </DropdownMenuItem>
            </React.Fragment>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
