import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Tone = "neutral" | "accent" | "mint" | "volt" | "warn" | "danger";

const tones: Record<Tone, string> = {
  neutral: "border-line bg-surface-2 text-fg-muted",
  accent: "border-accent/45 bg-accent/10 text-accent-soft",
  mint: "border-accent/45 bg-accent/10 text-accent",
  volt: "border-volt/50 bg-volt/12 text-volt-soft",
  warn: "border-warn/40 bg-warn/10 text-warn",
  danger: "border-danger/45 bg-danger/10 text-danger",
};

export function Pill({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 border px-1.5 py-0.5 font-mono text-[10px] tracking-[0.14em] uppercase",
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}
