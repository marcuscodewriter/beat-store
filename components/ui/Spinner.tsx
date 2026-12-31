import { cn } from "@/lib/utils";

/** Three stepping bars, closer to a terminal progress tick than a spinner. */
export function Spinner({ className }: { className?: string }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={cn("inline-flex h-3 items-end gap-[2px] align-middle", className)}
    >
      {[0, 1, 2].map((index) => (
        <span
          key={index}
          className="block h-full w-[2px] origin-bottom animate-bar bg-current"
          style={{ animationDelay: `${index * 130}ms` }}
        />
      ))}
    </span>
  );
}
