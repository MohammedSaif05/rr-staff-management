import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] text-[13px] font-semibold tracking-[-0.005em] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/35 focus-visible:ring-offset-1 active:translate-y-[0.5px] disabled:pointer-events-none disabled:opacity-45 cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-brand text-white hover:bg-brand-hover border border-brand-hover/40 shadow-[0_1px_2px_rgba(36,78,219,0.28),inset_0_1px_0_rgba(255,255,255,0.18)]",
        dark:
          "bg-rail text-white hover:bg-rail-elevated border border-rail shadow-[0_1px_2px_rgba(14,17,22,0.22),inset_0_1px_0_rgba(255,255,255,0.08)]",
        secondary:
          "bg-surface text-foreground border border-border-strong hover:bg-surface-hover hover:border-[#b9c1cf] shadow-[0_1px_1px_rgba(14,17,22,0.04)]",
        ghost: "text-secondary hover:bg-surface-hover hover:text-foreground",
        danger:
          "bg-danger text-white hover:bg-[#912018] border border-[#912018]/40 shadow-[0_1px_2px_rgba(180,35,24,0.22),inset_0_1px_0_rgba(255,255,255,0.14)]",
        "danger-outline":
          "bg-surface text-danger border border-danger-border hover:bg-danger-soft",
        link: "text-brand underline-offset-4 hover:underline p-0 h-auto font-medium",
      },
      size: {
        default: "h-9 px-3.5",
        sm: "h-8 rounded-[6px] px-2.5 text-xs",
        lg: "h-10 rounded-[8px] px-5 text-sm",
        icon: "h-8 w-8 rounded-[6px]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
);
Button.displayName = "Button";
