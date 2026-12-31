"use client";

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { CheckIcon, ChevronDownIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

export type SelectOption<T extends string> = {
  value: T;
  label: string;
  /** A second line, shown in the menu only. For a choice that needs context. */
  hint?: string;
};

type Props<T extends string> = {
  value: T;
  options: ReadonlyArray<SelectOption<T>>;
  onChange: (value: T) => void;
  /** Names the control when there is no visible label beside it. */
  label?: string;
  /** Points at a visible label element. Use instead of `label`, not as well. */
  labelledBy?: string;
  id?: string;
  className?: string;
  disabled?: boolean;
};

/** Tallest the menu grows before it scrolls, in px. */
const MAX_PANEL = 288;
/** Kept clear of the viewport edges. */
const EDGE = 8;
/** Between the control and its menu. */
const GAP = 4;
/** Narrowest the menu gets, so a short control still shows its longest label. */
const MIN_PANEL = 176;
/** How long consecutive keystrokes count as one typeahead search. */
const TYPE_WINDOW = 700;

type Box = {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
  /** Opens upwards, which also flips the entrance animation's origin. */
  up: boolean;
};

/**
 * A select that looks like the rest of the site on every device.
 *
 * A native `<select>` can be given a border and a font, but not a menu: iOS
 * draws a grey wheel over the bottom of the screen, Android a full-width
 * dialog, and each desktop OS its own list. The control read as part of the
 * page and the thing it opened did not, which is the whole reason this exists.
 *
 * Focus stays on the trigger the entire time and the menu is never focusable —
 * the highlighted row is published through `aria-activedescendant` instead.
 * That is the listbox pattern assistive tech expects, and it means there is no
 * focus to restore when the menu closes, so nothing can strand it on a portalled
 * element that has just been unmounted.
 *
 * Deliberately not a `<select>` with a styled dropdown behind it: two sources of
 * truth for the same value, and the native one wins on the platforms that
 * matter least.
 */
export function Select<T extends string>({
  value,
  options,
  onChange,
  label,
  labelledBy,
  id,
  className,
  disabled,
}: Props<T>) {
  const [open, setOpen] = useState(false);
  /** The highlighted row, which is not the chosen one until it is committed. */
  const [active, setActive] = useState(0);
  const [box, setBox] = useState<Box | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const typed = useRef({ buffer: "", at: 0 });

  const listId = useId();
  const optionId = (index: number) => `${listId}-${index}`;

  const selectedIndex = options.findIndex((option) => option.value === value);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  /*
   * Portalled for the same reason the dialogs are: a z-index only competes
   * inside its own stacking context, and these sit in a filter row inside
   * `main`, which is `relative z-1`. Rendered in place, the menu would open
   * behind the sticky header. Fixed positioning also escapes the horizontally
   * scrolling strips and `overflow` on any ancestor.
   */
  const container = typeof document === "undefined" ? null : document.body;

  const place = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const below = window.innerHeight - rect.bottom - GAP - EDGE;
    const above = rect.top - GAP - EDGE;

    // Downwards unless downwards cannot show as much as upwards could.
    const up = below < Math.min(MAX_PANEL, above);
    const room = up ? above : below;
    const width = Math.min(Math.max(rect.width, MIN_PANEL), window.innerWidth - EDGE * 2);

    setBox({
      width,
      // Widening past the control must not push the menu off the screen.
      left: Math.max(EDGE, Math.min(rect.left, window.innerWidth - width - EDGE)),
      top: up ? undefined : rect.bottom + GAP,
      bottom: up ? window.innerHeight - rect.top + GAP : undefined,
      // A floor, so a control wedged against an edge still opens to something
      // usable and scrolls rather than collapsing to a sliver.
      maxHeight: Math.max(120, Math.min(MAX_PANEL, room)),
      up,
    });
  }, []);

  const openMenu = useCallback(() => {
    if (disabled) return;
    setActive(selectedIndex < 0 ? 0 : selectedIndex);
    // Measured before paint rather than in an effect, so the menu never appears
    // at a stale position and then jumps.
    place();
    setOpen(true);
  }, [disabled, place, selectedIndex]);

  const commit = useCallback(
    (index: number) => {
      const option = options[index];
      if (option) onChange(option.value);
      setOpen(false);
    },
    [onChange, options]
  );

  useEffect(() => {
    if (!open) return;

    function onScroll() {
      const rect = triggerRef.current?.getBoundingClientRect();
      /*
       * Once the control itself has scrolled out of sight, the menu is floating
       * over unrelated content with nothing to explain it. Following the control
       * off the screen is worse still — half a panel hanging off an edge.
       */
      if (rect && (rect.bottom < 0 || rect.top > window.innerHeight)) {
        setOpen(false);
        return;
      }
      place();
    }

    /*
     * Capture, so a scroll in any ancestor is caught and not just the window.
     * The menu is fixed to the viewport, so without this it drifts away from the
     * control it belongs to as soon as anything scrolls.
     */
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", place);

    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      setOpen(false);
    }

    window.addEventListener("pointerdown", onPointerDown);

    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, place]);

  // Keeps the highlight in view when the keyboard moves it past either end of a
  // menu that is taller than its box.
  useEffect(() => {
    if (!open) return;
    panelRef.current
      ?.querySelector<HTMLElement>('[data-active="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;

    const last = options.length - 1;

    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp": {
        event.preventDefault();
        if (!open) {
          openMenu();
          return;
        }
        const step = event.key === "ArrowDown" ? 1 : -1;
        // Clamped rather than wrapping, matching a native select: running off
        // the end and landing back at the top loses people.
        setActive((current) => Math.max(0, Math.min(last, current + step)));
        return;
      }

      case "Home":
      case "End": {
        if (!open) return;
        event.preventDefault();
        setActive(event.key === "Home" ? 0 : last);
        return;
      }

      case "Enter":
      case " ": {
        // Both are swallowed unconditionally: Enter would otherwise submit the
        // form this sits in, and Space would scroll the page.
        event.preventDefault();
        if (open) commit(active);
        else openMenu();
        return;
      }

      case "Escape": {
        if (!open) return;
        /*
         * The lyrics pad, the terms gate and the confirmations all close on
         * Escape too. Only the innermost open thing should answer a press, or
         * one key closes the menu and the dialog behind it together.
         */
        event.stopPropagation();
        setOpen(false);
        return;
      }

      case "Tab":
        // Not prevented — focus should move on, just not with a menu left open
        // over the page.
        setOpen(false);
        return;

      default:
        break;
    }

    // Typeahead. The one native behaviour whose absence gets noticed.
    if (event.key.length !== 1 || event.metaKey || event.ctrlKey || event.altKey) return;

    const now = Date.now();
    const buffer =
      (now - typed.current.at < TYPE_WINDOW ? typed.current.buffer : "") + event.key.toLowerCase();
    typed.current = { buffer, at: now };

    const hit = options.findIndex((option) => option.label.toLowerCase().startsWith(buffer));
    if (hit < 0) return;

    event.preventDefault();
    // Closed, this picks outright, which is what a native select does.
    if (open) setActive(hit);
    else onChange(options[hit].value);
  }

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? optionId(active) : undefined}
        aria-label={label}
        aria-labelledby={labelledBy}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onKeyDown}
        className={cn(
          // Matched to Input in ui/Field so the two sit level in a filter row,
          // including the 16px floor that stops iOS zooming the page on focus.
          "flex h-10 w-full items-center justify-between gap-2 rounded-none border bg-ink-2/80 px-3 font-mono text-base text-fg transition-[border-color,box-shadow,background-color] duration-200 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm",
          open
            ? "border-accent bg-accent/[0.03] shadow-[0_0_20px_-8px_rgb(0_255_106/0.7)]"
            : "border-line hover:border-line-strong",
          "focus-visible:border-accent focus-visible:outline-none",
          className
        )}
      >
        <span className="truncate">{selected?.label ?? ""}</span>
        <ChevronDownIcon
          aria-hidden
          className={cn(
            "size-4 shrink-0 transition-[transform,color] duration-200",
            open ? "rotate-180 text-accent" : "text-fg-dim"
          )}
        />
      </button>

      {open && box && container
        ? createPortal(
            <div
              ref={panelRef}
              role="listbox"
              id={listId}
              aria-label={label}
              aria-labelledby={labelledBy}
              style={{
                left: box.left,
                width: box.width,
                top: box.top,
                bottom: box.bottom,
                maxHeight: box.maxHeight,
                transformOrigin: box.up ? "bottom" : "top",
              }}
              className="fixed z-80 animate-drop overflow-y-auto border border-accent/40 bg-ink/95 py-1 shadow-lift backdrop-blur-xl"
            >
              {options.map((option, index) => {
                const chosen = option.value === value;
                const highlighted = index === active;

                return (
                  <div
                    key={option.value}
                    id={optionId(index)}
                    role="option"
                    aria-selected={chosen}
                    data-active={highlighted}
                    /*
                     * Pointer rather than mouse events, so dragging a finger or a
                     * stylus down the menu moves the highlight the same way a
                     * cursor does.
                     */
                    onPointerMove={() => setActive(index)}
                    onClick={() => commit(index)}
                    className={cn(
                      // Taller rows on a phone, where the target is a fingertip
                      // rather than a cursor. 36px is comfortable to click and
                      // easy to miss with a thumb.
                      "flex cursor-pointer items-start gap-2 px-3 py-3 font-mono text-sm transition-colors duration-100 sm:py-2",
                      highlighted && "bg-accent/[0.12] text-accent",
                      !highlighted && (chosen ? "text-accent-soft" : "text-fg-muted")
                    )}
                  >
                    {/*
                      Always in the layout, invisible when unchosen: the labels
                      would otherwise shift sideways as the selection moved.
                    */}
                    <CheckIcon
                      aria-hidden
                      strokeWidth={3}
                      className={cn("mt-[3px] size-3.5 shrink-0", chosen ? "text-accent" : "opacity-0")}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{option.label}</span>
                      {option.hint ? (
                        <span className="mt-0.5 block text-xs text-fg-dim">{option.hint}</span>
                      ) : null}
                    </span>
                  </div>
                );
              })}
            </div>,
            container
          )
        : null}
    </>
  );
}
