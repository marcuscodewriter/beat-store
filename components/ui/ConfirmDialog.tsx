"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";

type Props = {
  /** One line naming what is about to happen. */
  title: string;
  /** What will be lost, and whether anything can bring it back. */
  body: string;
  /** The destructive action, phrased as the verb rather than "OK". */
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * Asks before something irreversible.
 *
 * Rendered by the caller only while it is needed, so mounting is what opens it
 * and there is no open flag to keep in step. Cancel takes focus rather than
 * confirm: the point of the question is that the destructive button should not
 * be one stray Enter away.
 *
 * `window.confirm` would do the job, and still does in the admin — but these
 * are storefront dialogs, where an OS-grey box in the middle of the theme reads
 * as the site breaking rather than as the site asking.
 */
export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  cancelLabel = "Cancel",
  onConfirm,
  onCancel,
}: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const bodyId = useId();

  /*
   * Portalled to the body because a z-index only competes within its own
   * stacking context, and `main` is `relative z-1` — rendered in place from a
   * page, this would sit under the sticky header however high its z-index went.
   *
   * Both halves of this matter. `typeof document` covers the server, where there
   * is no document at all. The truthiness check covers the browser: rendering can
   * run at a moment when there is no attached body to hand, and a hot reload did
   * exactly that, so `createPortal` threw "Target container is not a DOM element"
   * and took the whole page to the error boundary. Rendering nothing for that one
   * pass is the correct answer; a later render puts the dialog up.
   */
  const container = typeof document === "undefined" ? null : document.body;

  useEffect(() => {
    // Nothing is on screen without a container, so there is nothing to focus,
    // and no scroll to lock behind it.
    if (!container) return;

    cancelRef.current?.focus({ preventScroll: true });

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onCancel();
    }

    window.addEventListener("keydown", onKeyDown);

    /*
     * Put back what was there rather than set to a fixed value, because this can
     * open on top of a dialog that already locked scrolling — the lyrics pad
     * does. Restoring the previous value leaves that outer lock standing.
     */
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = overflow;
    };
  }, [container, onCancel]);

  if (!container) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onClick={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
      // Above the lyrics pad at z-90, since it can be asked from inside it.
      className="fixed inset-0 z-[95] flex items-center justify-center bg-ink/85 p-4 backdrop-blur-sm"
    >
      <div className="surface-card w-full max-w-sm animate-rise p-5 shadow-glow">
        <p className="label-mono text-danger">Confirm</p>
        <h2 id={titleId} className="mt-1 font-mono text-sm text-fg">
          {title}
        </h2>
        <p id={bodyId} className="mt-2 text-sm leading-relaxed text-fg-muted">
          {body}
        </p>

        <div className="mt-5 flex items-center justify-end gap-2">
          <Button ref={cancelRef} type="button" size="sm" variant="outline" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button type="button" size="sm" variant="danger" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    container
  );
}
