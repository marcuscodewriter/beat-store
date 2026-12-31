"use client";

import Link from "next/link";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { TERMS_VERSION } from "@/lib/legal/terms";

const STORAGE_KEY = "m3-terms-accepted";

/*
 * Read through useSyncExternalStore rather than a hydration effect, matching the
 * cart. The server has no way to know whether this visitor has agreed, so it
 * renders as though they have; the real answer arrives immediately on hydration.
 * Doing it this way keeps every public page statically renderable, which reading
 * a cookie on the server would not.
 */

type Status = "accepted" | "pending";

let state: Status = "accepted";
let known = false;
const listeners = new Set<() => void>();

function read(): Status {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === TERMS_VERSION ? "accepted" : "pending";
  } catch {
    // Private-mode Safari throws. Asking again next time is the safe default.
    return "pending";
  }
}

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);

  if (!known) {
    known = true;
    state = read();
    emit();
  }

  return () => listeners.delete(listener);
}

function accept() {
  state = "accepted";
  try {
    window.localStorage.setItem(STORAGE_KEY, TERMS_VERSION);
  } catch {
    // Not stored, so they will be asked again. Better than blocking the site.
  }
  emit();
}

/**
 * Holds a first-time visitor at the door until they accept the terms.
 *
 * Shown on every public route rather than only the home page, because a shared
 * beat link is how most people arrive and that is exactly the visitor who needs
 * telling that the previews are not free to take.
 */
export function TermsGate() {
  const status = useSyncExternalStore(
    subscribe,
    () => state,
    () => "accepted" as Status
  );

  const agreeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (status !== "pending") return;

    // preventScroll so moving focus into the dialog does not shift the page
    // behind it, which is visible on mobile as a small downward jump.
    agreeRef.current?.focus({ preventScroll: true });

    // Nothing behind the dialog should scroll while it is up.
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, [status]);

  if (status !== "pending") return null;

  return (
    <div
      role="dialog"
      aria-modal
      aria-labelledby="terms-gate-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-ink/85 p-4 backdrop-blur-sm"
    >
      <div className="surface-card max-h-[85dvh] w-full max-w-lg overflow-y-auto p-5 shadow-glow sm:p-6">
        <h2
          id="terms-gate-title"
          className="font-mono text-sm tracking-[0.2em] text-accent uppercase"
        >
          Before you listen
        </h2>

        <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-fg-muted">
          <li className="flex gap-2.5">
            <span aria-hidden className="text-accent">
              &gt;
            </span>
            <span>
              Every beat on this site is my work and my copyright. None of it is free to use.
            </span>
          </li>
          <li className="flex gap-2.5">
            <span aria-hidden className="text-accent">
              &gt;
            </span>
            <span>
              Previews are for listening only. Recording, ripping, downloading or re-uploading a
              beat, or using one in any release without buying a license, is theft and will be
              pursued.
            </span>
          </li>
          <li className="flex gap-2.5">
            <span aria-hidden className="text-accent">
              &gt;
            </span>
            <span>
              Using this site means you agree to the{" "}
              <Link
                href="/terms"
                target="_blank"
                className="text-accent-soft underline decoration-accent/40 underline-offset-2 hover:text-accent"
              >
                Terms
              </Link>{" "}
              and the{" "}
              <Link
                href="/licenses"
                target="_blank"
                className="text-accent-soft underline decoration-accent/40 underline-offset-2 hover:text-accent"
              >
                License terms
              </Link>
              , and that you are bound by them.
            </span>
          </li>
        </ul>

        <Button ref={agreeRef} type="button" onClick={accept} className="mt-5 w-full">
          I agree
        </Button>
      </div>
    </div>
  );
}
