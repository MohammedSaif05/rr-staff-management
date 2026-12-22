import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-[5px] border px-2 py-[2px] text-[11px] font-semibold tracking-[0.01em] whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "border-border bg-surface-muted text-secondary",
        brand: "border-brand-border bg-brand-soft text-brand",
        success: "border-success-border bg-success-soft text-success",
        warning: "border-warning-border bg-warning-soft text-warning",
        danger: "border-danger-border bg-danger-soft text-danger",
        dark: "border-rail bg-rail text-white",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

const dotColors: Record<string, string> = {
  default: "bg-subtle",
  brand: "bg-brand",
  success: "bg-success",
  warning: "bg-[#d97706]",
  danger: "bg-danger",
  dark: "bg-[#60a5fa]",
};

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  dot?: boolean;
}

export function Badge({
  className,
  variant = "default",
  dot = false,
  children,
  ...props
}: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {dot && (
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full shrink-0",
            dotColors[variant ?? "default"]
          )}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}
