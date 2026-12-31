"use client";

import { Checkbox, Input } from "@/components/ui/Field";
import { Pill } from "@/components/ui/Pill";
import type { DeliverableDraft } from "@/components/admin/DeliverablesField";
import type { LicenseType } from "@/lib/types";
import { cn } from "@/lib/utils";

export type LicenseDraft = {
  licenseTypeId: string;
  isActive: boolean;
  /** Dollars as typed, converted to cents on save. */
  price: string;
  fileKeys: string[];
};

export function LicenseEditor({
  licenseTypes,
  files,
  value,
  onChange,
}: {
  licenseTypes: LicenseType[];
  files: DeliverableDraft[];
  value: LicenseDraft[];
  onChange: (next: LicenseDraft[]) => void;
}) {
  function update(licenseTypeId: string, patch: Partial<LicenseDraft>) {
    onChange(
      value.map((draft) =>
        draft.licenseTypeId === licenseTypeId ? { ...draft, ...patch } : draft
      )
    );
  }

  return (
    <div className="space-y-3">
      {licenseTypes.map((type) => {
        const draft = value.find((entry) => entry.licenseTypeId === type.id);
        if (!draft) return null;

        return (
          <div
            key={type.id}
            className={cn(
              "rounded-card border p-4 transition-colors",
              draft.isActive ? "border-line-strong bg-surface" : "border-line bg-ink-2"
            )}
          >
            <div className="flex flex-wrap items-start gap-3">
              <label className="flex flex-1 cursor-pointer items-start gap-3">
                <Checkbox
                  className="mt-0.5"
                  checked={draft.isActive}
                  onChange={(event) => update(type.id, { isActive: event.target.checked })}
                />
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-fg">{type.name}</span>
                    {type.isExclusive ? <Pill tone="warn">Removes beat from sale</Pill> : null}
                  </span>
                  {type.summary ? (
                    <span className="mt-0.5 block text-xs text-fg-dim">{type.summary}</span>
                  ) : null}
                </span>
              </label>

              <div className="flex items-center gap-1.5">
                <span className="text-sm text-fg-dim">$</span>
                <Input
                  type="number"
                  min="0"
                  step="1"
                  inputMode="decimal"
                  aria-label={`${type.name} price in dollars`}
                  value={draft.price}
                  disabled={!draft.isActive}
                  onChange={(event) => update(type.id, { price: event.target.value })}
                  className="h-9 w-24"
                />
              </div>
            </div>

            {draft.isActive ? (
              <div className="mt-3 border-t border-line pt-3">
                <p className="mb-2 text-xs font-medium tracking-wide text-fg-muted">
                  Files included with this tier
                </p>
                {files.length === 0 ? (
                  <p className="text-xs text-fg-dim">
                    Upload deliverables above, then choose which ones this tier includes.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {files.map((file) => {
                      const checked = draft.fileKeys.includes(file.key);
                      return (
                        <label
                          key={file.key}
                          className={cn(
                            "flex cursor-pointer items-center gap-2 border px-2.5 py-1 text-xs transition-colors duration-200",
                            checked
                              ? "border-accent/50 bg-accent/12 text-accent-soft"
                              : "border-line bg-surface-2 text-fg-muted hover:border-accent/40"
                          )}
                        >
                          <Checkbox
                            className="size-3.5"
                            checked={checked}
                            onChange={(event) =>
                              update(type.id, {
                                fileKeys: event.target.checked
                                  ? [...draft.fileKeys, file.key]
                                  : draft.fileKeys.filter((key) => key !== file.key),
                              })
                            }
                          />
                          <span className="max-w-40 truncate">{file.filename}</span>
                          <span className="uppercase opacity-60">{file.kind}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
