"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useLyrics, type LyricsTarget } from "@/components/lyrics/LyricsProvider";
import { CloseIcon } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Textarea } from "@/components/ui/Field";
import { LYRICS_MAX_CHARS } from "@/lib/lyrics/limits";
import { cn } from "@/lib/utils";

/** How long after the last keystroke the note is written to storage. */
const SAVE_DEBOUNCE_MS = 500;

/** Warn about the ceiling only once it is actually in sight. */
const COUNT_VISIBLE_FROM = LYRICS_MAX_CHARS - 1_000;

type Status = "idle" | "saving" | "saved" | "failed";

function Pad({ target }: { target: LyricsTarget }) {
  const { close, read, save, clear } = useLyrics();

  const [draft, setDraft] = useState(() => read(target.beatId));
  const [status, setStatus] = useState<Status>("idle");
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  // What is on disk, and what is on screen, for the flush on the way out.
  const storedRef = useRef(draft);
  const draftRef = useRef(draft);

  const inputRef = useRef<HTMLTextAreaElement>(null);

  /*
   * Read by the Escape handler below, which is registered once and must not be
   * rebuilt whenever this changes: that effect also moves focus, so re-running
   * it would pull focus out of the confirmation the instant it appeared.
   */
  const confirmingRef = useRef(false);

  useEffect(() => {
    confirmingRef.current = confirmingDelete;
  }, [confirmingDelete]);

  useEffect(() => {
    draftRef.current = draft;
    if (draft === storedRef.current) return;

    setStatus("saving");
    const timer = setTimeout(() => {
      const ok = save(target.beatId, draft);
      storedRef.current = draft;
      setStatus(ok ? "saved" : "failed");
    }, SAVE_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [draft, save, target.beatId]);

  // Closing mid-debounce must not lose the last few words.
  useEffect(
    () => () => {
      if (draftRef.current !== storedRef.current) save(target.beatId, draftRef.current);
    },
    [save, target.beatId]
  );

  useEffect(() => {
    // preventScroll matters on mobile: focusing the textarea otherwise scrolls it
    // into view, which nudges the page behind the pad down a little every time.
    inputRef.current?.focus({ preventScroll: true });

    function onKeyDown(event: KeyboardEvent) {
      // The confirmation has its own Escape handler; without this guard one
      // press would dismiss the question and close the pad behind it.
      if (event.key === "Escape" && !confirmingRef.current) close();
    }

    window.addEventListener("keydown", onKeyDown);

    // Nothing behind the pad should scroll while it is up.
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = overflow;
    };
  }, [close]);

  const label =
    status === "failed"
      ? "Not saved — this browser is blocking storage"
      : status === "saving"
        ? "Saving"
        : status === "saved"
          ? "Saved on this device"
          : draft
            ? "Saved on this device"
            : "Nothing written yet";

  return (
    <div
      role="dialog"
      aria-modal
      aria-labelledby="lyrics-pad-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-ink/85 p-3 backdrop-blur-sm sm:p-4"
    >
      <div className="surface-card flex max-h-[88dvh] w-full max-w-2xl flex-col shadow-glow">
        <div className="flex items-start gap-3 border-b border-line p-4 sm:p-5">
          <div className="min-w-0 flex-1">
            <p className="label-mono text-accent">Lyrics</p>
            <h2 id="lyrics-pad-title" className="mt-1 truncate font-mono text-sm text-fg">
              <Link
                href={`/beats/${target.slug}`}
                onClick={close}
                className="transition-colors duration-200 hover:text-accent-soft"
              >
                {target.title}
              </Link>
            </h2>
          </div>

          <button
            type="button"
            onClick={close}
            aria-label="Close lyrics"
            className="-m-1 p-1 text-fg-muted transition-colors duration-200 hover:text-accent"
          >
            <CloseIcon className="size-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          <Textarea
            ref={inputRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value.slice(0, LYRICS_MAX_CHARS))}
            placeholder="Write to the beat..."
            aria-label={`Lyrics for ${target.title}`}
            spellCheck={false}
            className="h-[42dvh] min-h-40 resize-none leading-relaxed sm:h-[42dvh]"
          />
        </div>

        <div className="flex items-center gap-3 border-t border-line p-4 sm:p-5">
          <p
            aria-live="polite"
            className={cn(
              "label-mono min-w-0 flex-1 truncate",
              status === "failed" ? "text-danger" : "text-fg-dim"
            )}
          >
            {label}
            {draft.length >= COUNT_VISIBLE_FROM
              ? ` · ${LYRICS_MAX_CHARS - draft.length} left`
              : ""}
          </p>

          {draft ? (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              className="font-mono text-[0.6875rem] tracking-[0.14em] text-fg-dim uppercase transition-colors duration-200 hover:text-danger"
            >
              Delete
            </button>
          ) : null}

          <Button type="button" size="sm" variant="outline" onClick={close}>
            Done
          </Button>
        </div>
      </div>

      {/*
        Nested here only in the React tree — it portals to the body, so it is not
        inside this backdrop on the page. A click in it still bubbles through
        React to the handler above, which the target check there already ignores.
      */}
      {confirmingDelete ? (
        <ConfirmDialog
          title={`Delete your lyrics for ${target.title}?`}
          body="These notes only exist in this browser, so there is no copy to restore them from."
          confirmLabel="Delete lyrics"
          onConfirm={() => {
            clear(target.beatId);
            storedRef.current = "";
            setDraft("");
            setStatus("idle");
            setConfirmingDelete(false);
            inputRef.current?.focus({ preventScroll: true });
          }}
          onCancel={() => {
            setConfirmingDelete(false);
            inputRef.current?.focus({ preventScroll: true });
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * The notepad itself, mounted once for the whole site.
 *
 * Keyed on the beat so switching from one beat's notes to another's resets the
 * editor rather than carrying the previous draft across.
 */
export function LyricsPad() {
  const { editing } = useLyrics();
  if (!editing) return null;
  return <Pad key={editing.beatId} target={editing} />;
}
