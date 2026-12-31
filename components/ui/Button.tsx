import type { Route } from "next";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "outline" | "volt" | "danger";
type Size = "sm" | "md" | "lg";

const base =
  "group/btn relative inline-flex items-center justify-center gap-2 rounded-none font-mono text-[0.8125rem] font-medium tracking-[0.14em] uppercase transition-[color,background-color,border-color,box-shadow,transform] duration-200 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0";

const variants: Record<Variant, string> = {
  // Black text on matrix green: the loudest thing on the page, used once per view.
  primary:
    "bg-accent text-ink hover:bg-accent-soft hover:shadow-[0_0_26px_-4px_rgb(0_255_106/0.65)]",
  secondary:
    "border border-line-strong bg-surface-2 text-fg hover:border-accent/60 hover:text-accent-soft hover:shadow-glow",
  ghost: "text-fg-muted hover:bg-surface-2 hover:text-accent-soft",
  outline:
    "border border-accent/45 text-accent-soft hover:border-accent hover:bg-accent/10 hover:shadow-glow",
  volt: "border border-volt/50 bg-volt/12 text-volt-soft hover:bg-volt/22 hover:shadow-glow-volt",
  danger: "border border-danger/45 bg-danger/12 text-danger hover:bg-danger/22",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-[0.6875rem]",
  md: "h-10 px-5",
  lg: "h-12 px-7 text-sm",
};

export function buttonClasses(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

type ButtonProps = ComponentProps<"button"> & {
  variant?: Variant;
  size?: Size;
  children: ReactNode;
};

export function Button({ variant, size, className, children, ...props }: ButtonProps) {
  return (
    <button className={buttonClasses(variant, size, className)} {...props}>
      {children}
    </button>
  );
}

// Generic over the route so typedRoutes still checks hrefs through this wrapper.
type ButtonLinkProps<T extends string> = Omit<ComponentProps<typeof Link>, "href"> & {
  href: Route<T>;
  variant?: Variant;
  size?: Size;
};

export function ButtonLink<T extends string>({
  variant,
  size,
  className,
  ...props
}: ButtonLinkProps<T>) {
  return <Link className={buttonClasses(variant, size, className)} {...props} />;
}
