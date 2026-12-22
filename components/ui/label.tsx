import * as React from "react";
import { cn } from "@/lib/utils";

export function Label({
  className,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn(
        "block text-[12px] font-semibold tracking-[-0.005em] text-secondary",
        className
      )}
      {...props}
    />
  );
}
