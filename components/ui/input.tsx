import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type = "text", ...props }, ref) => (
  <input
    ref={ref}
    type={type}
    className={cn(
      "flex h-9 w-full rounded-[7px] border border-border-strong bg-surface px-3 py-1.5 text-[13px] text-foreground placeholder:text-subtle shadow-[0_1px_1px_rgba(14,17,22,0.025)] transition-colors focus-visible:outline-none focus-visible:border-brand focus-visible:ring-[3px] focus-visible:ring-brand/15 disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted",
      className
    )}
    {...props}
  />
));
Input.displayName = "Input";
