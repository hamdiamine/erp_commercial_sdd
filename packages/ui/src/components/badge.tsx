import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../lib/utils.js";

const badgeVariants = cva(
  "inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        outline: "border-border text-foreground",
        success:
          "border-emerald-600/25 bg-emerald-600/10 text-emerald-600 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-400",
        warning:
          "border-amber-600/25 bg-amber-600/10 text-amber-600 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-400",
        danger:
          "border-rose-600/25 bg-rose-600/10 text-rose-600 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-400",
        info:
          "border-sky-600/25 bg-sky-600/10 text-sky-600 dark:border-sky-400/25 dark:bg-sky-400/10 dark:text-sky-400"
      }
    },
    defaultVariants: {
      variant: "default"
    }
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
