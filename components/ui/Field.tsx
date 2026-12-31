import type { ComponentProps, ReactNode } from "react";
import { CheckIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

/*
 * text-base below sm is load-bearing, not cosmetic: iOS Safari zooms the whole
 * page when a focused control's text is under 16px, which is what made tapping
 * a field on a phone jump the layout. Desktop keeps the tighter 14px.
 */
const controlClasses =
  "w-full rounded-none border border-line bg-ink-2/80 px-3 py-2 font-mono text-base text-fg placeholder:text-fg-dim transition-[border-color,box-shadow,background-color] duration-200 hover:border-line-strong focus:border-accent focus:bg-accent/[0.03] focus:shadow-[0_0_20px_-8px_rgb(0_255_106/0.7)] focus:outline-none disabled:opacity-50 sm:text-sm";

/*
 * There is no Select here. It cannot be styled past its own border on a phone,
 * so it lives in ui/Select as a listbox built from scratch — which needs state
 * and a portal, and so cannot sit in this shared, mostly-presentational module.
 */

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(controlClasses, "h-10", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(controlClasses, "min-h-24 resize-y", className)} {...props} />;
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="label-mono block text-fg-dim">
        {label}
        {required ? <span className="ml-1 text-accent">*</span> : null}
      </label>
      {children}
      {error ? (
        <p className="font-mono text-xs text-danger">{error}</p>
      ) : hint ? (
        <p className="text-xs text-fg-dim">{hint}</p>
      ) : null}
    </div>
  );
}

/**
 * The tick is a real element rather than a background image: a data-URL SVG in
 * a utility class contains spaces, which the class attribute splits on, and
 * tailwind-merge treats two background utilities on the same element as a
 * conflict and drops one. Both failure modes are silent, and both leave the box
 * looking unchecked when it is checked.
 */
export function Checkbox({ className, ...props }: ComponentProps<"input">) {
  return (
    <span className={cn("relative inline-flex size-4 shrink-0", className)}>
      <input
        type="checkbox"
        className="peer size-full cursor-pointer appearance-none rounded-none border border-line-strong bg-ink-2 transition-[background-color,border-color,box-shadow] duration-200 hover:border-accent/60 checked:border-accent checked:bg-accent checked:shadow-[0_0_14px_-3px_rgb(0_255_106/0.8)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent/70 disabled:cursor-not-allowed disabled:opacity-50"
        {...props}
      />
      <CheckIcon
        aria-hidden
        strokeWidth={3.25}
        className="pointer-events-none absolute inset-0 size-full text-ink opacity-0 transition-opacity duration-200 peer-checked:opacity-100"
      />
    </span>
  );
}
