import * as React from "react";
import { cn } from "@/lib/utils";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "flex min-h-[84px] w-full rounded-[7px] border border-border-strong bg-surface px-3 py-2 text-[13px] text-foreground placeholder:text-subtle shadow-[0_1px_1px_rgba(14,17,22,0.025)] transition-colors focus-visible:outline-none focus-visible:border-brand focus-visible:ring-[3px] focus-visible:ring-brand/15 disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted",
      className
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";
