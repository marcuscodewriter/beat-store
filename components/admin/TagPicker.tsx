"use client";

import { useMemo, useState } from "react";
import { CloseIcon, PlusIcon } from "@/components/icons";
import { Input } from "@/components/ui/Field";
import type { TagSummary } from "@/lib/types";

/**
 * Tags are edited as plain names. Any name that does not exist yet is created
 * when the beat is saved, so there is no separate "manage tags" step.
 */
export function TagPicker({
  available,
  value,
  onChange,
}: {
  available: TagSummary[];
  value: string[];
  onChange: (tags: string[]) => void;
}) {
  const [draft, setDraft] = useState("");

  const selectedLower = useMemo(
    () => new Set(value.map((tag) => tag.toLowerCase())),
    [value]
  );

  const suggestions = useMemo(() => {
    const query = draft.trim().toLowerCase();
    return available
      .filter((tag) => !selectedLower.has(tag.name.toLowerCase()))
      .filter((tag) => (query ? tag.name.toLowerCase().includes(query) : true))
      .slice(0, 8);
  }, [available, draft, selectedLower]);

  function add(name: string) {
    const clean = name.trim().replace(/\s+/g, " ");
    if (!clean || selectedLower.has(clean.toLowerCase()) || value.length >= 20) return;
    onChange([...value, clean]);
    setDraft("");
  }

  return (
    <div className="space-y-2">
      {value.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {value.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 border border-accent/40 bg-accent/12 px-2.5 py-1 font-mono text-[10px] tracking-[0.1em] text-accent uppercase"
            >
              {tag}
              <button
                type="button"
                aria-label={`Remove ${tag}`}
                onClick={() => onChange(value.filter((entry) => entry !== tag))}
                className="transition-colors hover:text-fg"
              >
                <CloseIcon className="size-3" />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      <Input
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === ",") {
            event.preventDefault();
            add(draft);
          }
          if (event.key === "Backspace" && draft === "" && value.length > 0) {
            onChange(value.slice(0, -1));
          }
        }}
        placeholder="trap, dark, drill, Travis Scott type…"
      />

      {draft.trim() || suggestions.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {draft.trim() &&
          !available.some((tag) => tag.name.toLowerCase() === draft.trim().toLowerCase()) ? (
            <button
              type="button"
              onClick={() => add(draft)}
              className="inline-flex items-center gap-1 border border-line bg-surface-2 px-2.5 py-1 font-mono text-[10px] tracking-[0.1em] text-fg-muted uppercase transition-colors duration-200 hover:border-accent/50 hover:text-accent-soft"
            >
              <PlusIcon className="size-3" />
              Create “{draft.trim()}”
            </button>
          ) : null}

          {suggestions.map((tag) => (
            <button
              key={tag.id}
              type="button"
              onClick={() => add(tag.name)}
              className="border border-line bg-surface-2 px-2.5 py-1 font-mono text-[10px] tracking-[0.1em] text-fg-muted uppercase transition-colors duration-200 hover:border-accent/50 hover:text-accent-soft"
            >
              {tag.name}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
