"use client";

import { createContext, useContext, useMemo, useSyncExternalStore } from "react";
import { STARRED_MAX } from "@/lib/starred/limits";

const STORAGE_KEY = "m3-starred-v1";

type StarredState = {
  /** Beat id to when it was starred, in milliseconds. */
  starred: Record<string, number>;
  /**
   * False until localStorage has been read. The server and the first client
   * render both see false, so no star hydrates in the wrong state.
   */
  ready: boolean;
};

type StarredApi = {
  ready: boolean;
  /** Beat ids, most recently starred first. */
  ids: string[];
  count: number;
  has: (beatId: string) => boolean;
  toggle: (beatId: string) => void;
  /**
   * Forgets stars the store no longer has. `checked` is what was asked about and
   * `available` is what came back, so anything asked about and not returned goes.
   */
  dropMissing: (checked: string[], available: string[]) => void;
  clear: () => void;
};

/*
 * Stars live in a module-level store read through useSyncExternalStore, matching
 * the cart and the lyrics pad. localStorage is an external system and this is
 * the supported way to read one: it survives client-side navigation, keeps every
 * star on the page in step, and needs no hydration effect.
 *
 * Local storage rather than cookies. A cookie is capped at about 4KB for the
 * whole site and is sent up with every request, so a list of a few hundred beat
 * ids kept there would both run out of room and make every page load carry it.
 */

const EMPTY: StarredState = { starred: {}, ready: false };

let state: StarredState = EMPTY;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

/** Keeps the most recent stars when the list has grown past the cap. */
function trim(starred: Record<string, number>): Record<string, number> {
  const entries = Object.entries(starred);
  if (entries.length <= STARRED_MAX) return starred;
  return Object.fromEntries(entries.sort(([, a], [, b]) => b - a).slice(0, STARRED_MAX));
}

function read(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};

    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};

    const starred: Record<string, number> = {};
    for (const [beatId, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value !== "number" || !Number.isFinite(value)) continue;
      starred[beatId] = value;
    }
    return trim(starred);
  } catch {
    // Private-mode Safari throws on localStorage access; no stars is fine.
    return {};
  }
}

function write(starred: Record<string, number>) {
  state = { starred, ready: true };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(starred));
  } catch {
    // Out of quota or storage denied. The star holds for this session and then
    // is gone; there is nothing useful to say about it on a star button.
  }
  emit();
}

function onStorage(event: StorageEvent) {
  if (event.key !== null && event.key !== STORAGE_KEY) return;
  state = { starred: read(), ready: true };
  emit();
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(listener);

  if (!state.ready) {
    state = { starred: read(), ready: true };
    // Notify after subscribing so this first read is never missed.
    emit();
  }

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

function getSnapshot(): StarredState {
  return state;
}

function getServerSnapshot(): StarredState {
  return EMPTY;
}

function toggle(beatId: string) {
  if (state.starred[beatId]) {
    const rest = { ...state.starred };
    delete rest[beatId];
    write(rest);
    return;
  }
  write(trim({ ...state.starred, [beatId]: Date.now() }));
}

/*
 * Takes both lists rather than just the survivors, so a star can only be dropped
 * if it was one of the ids actually asked about. A beat starred in another tab
 * mid-request, or one the server truncated past the cap, is therefore left alone
 * instead of being read as deleted.
 */
function dropMissing(checked: string[], available: string[]) {
  const survived = new Set(available);
  const next = { ...state.starred };

  let dropped = false;
  for (const beatId of checked) {
    if (survived.has(beatId) || next[beatId] === undefined) continue;
    delete next[beatId];
    dropped = true;
  }

  if (dropped) write(next);
}

const StarredContext = createContext<StarredApi | null>(null);

export function useStarred() {
  const context = useContext(StarredContext);
  if (!context) throw new Error("useStarred must be used inside StarredProvider");
  return context;
}

/**
 * Keeps the beats a visitor has starred, in this browser only.
 *
 * Nothing is uploaded and nothing is tied to an account, so a list can be
 * started without signing up — and so it does not follow anybody to another
 * browser. The starred view sends the list up to be searched and paged, which is
 * the only time it leaves the device.
 */
export function StarredProvider({ children }: { children: React.ReactNode }) {
  const { starred, ready } = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const api = useMemo<StarredApi>(() => {
    const ids = Object.entries(starred)
      // Newest first, which is the order the starred view browses in.
      .sort(([, a], [, b]) => b - a)
      .map(([beatId]) => beatId);

    return {
      ready,
      ids,
      count: ids.length,
      has: (beatId) => Boolean(starred[beatId]),
      toggle,
      dropMissing,
      clear: () => write({}),
    };
  }, [ready, starred]);

  return <StarredContext.Provider value={api}>{children}</StarredContext.Provider>;
}
