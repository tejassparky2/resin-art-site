import * as React from "react";
import { Slot } from "radix-ui";
import { cn } from "@/lib/utils";

const VARIANTS = {
  primary:
    "y3d-btn-primary bg-primary text-primary-foreground shadow-[0_6px_16px_-8px_rgb(17_18_20/0.55)] hover:bg-primary-hover",
  accent: "bg-accent text-white shadow-[0_6px_16px_-8px_rgb(126_102_56/0.55)] hover:brightness-110",
  outline: "y3d-btn-outline border border-border bg-surface text-foreground hover:bg-muted",
  soft: "bg-primary-soft text-primary hover:bg-[#e6d8bb]",
  ghost: "text-foreground hover:bg-muted",
  whatsapp: "bg-whatsapp text-white hover:brightness-95",
  danger: "bg-destructive text-white hover:brightness-95",
} as const;

const SIZES = {
  sm: "h-9 px-3.5 text-sm gap-1.5",
  md: "h-11 px-5 text-[15px] gap-2",
  lg: "h-13 px-7 text-base gap-2.5",
  icon: "size-10",
} as const;

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  asChild?: boolean;
};

export function buttonClass(variant: keyof typeof VARIANTS = "primary", size: keyof typeof SIZES = "md") {
  return cn(
    "y3d-btn inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full font-semibold whitespace-nowrap transition-all duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
    VARIANTS[variant],
    SIZES[size],
  );
}

export function Button({ className, variant = "primary", size = "md", asChild, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp className={cn(buttonClass(variant, size), className)} {...props} />;
}
