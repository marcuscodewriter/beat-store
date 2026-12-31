"use client";

import { createContext, useContext, useMemo, useSyncExternalStore } from "react";
import { CART_MAX_ITEMS } from "@/lib/cart/limits";

const STORAGE_KEY = "m3-cart-v1";

export type CartEntry = {
  beatSlug: string;
  licenseId: string;
  addedAt: number;
};

export type AddToCartResult = "added" | "switched" | "unchanged" | "full";

type CartState = {
  entries: CartEntry[];
  /**
   * False until localStorage has been read. The server and the first client
   * render both see false, so counts never hydrate to the wrong number.
   */
  ready: boolean;
};

type CartApi = CartState & {
  count: number;
  /** The license chosen for a beat, or null when the beat is not in the cart. */
  licenseFor: (beatSlug: string) => string | null;
  /**
   * One beat can only be in the cart once. Adding a second license for a beat
   * already in the cart swaps the license in place instead of duplicating it,
   * so nobody ends up buying the same beat under two tiers.
   */
  add: (beatSlug: string, licenseId: string) => AddToCartResult;
  remove: (beatSlug: string) => void;
  clear: () => void;
};

/*
 * The cart lives in a module-level store read through useSyncExternalStore
 * rather than in component state. localStorage is an external system, and this
 * is the supported way to read one: it survives client-side navigation, keeps
 * every consumer in step, and needs no hydration effect.
 */

const EMPTY: CartState = { entries: [], ready: false };

let state: CartState = EMPTY;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function isEntry(value: unknown): value is CartEntry {
  if (!value || typeof value !== "object") return false;
  const entry = value as Record<string, unknown>;
  return typeof entry.beatSlug === "string" && typeof entry.licenseId === "string";
}

/** First occurrence per beat wins, so the stored order is preserved. */
function dedupe(entries: CartEntry[]): CartEntry[] {
  const seen = new Set<string>();
  return entries.filter((entry) => {
    if (seen.has(entry.beatSlug)) return false;
    seen.add(entry.beatSlug);
    return true;
  });
}

function read(): CartEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const entries = parsed.filter(isEntry).map((entry) => ({
      beatSlug: entry.beatSlug,
      licenseId: entry.licenseId,
      addedAt: typeof entry.addedAt === "number" ? entry.addedAt : Date.now(),
    }));
    return dedupe(entries).slice(0, CART_MAX_ITEMS);
  } catch {
    // Private-mode Safari throws on localStorage access; an empty cart is fine.
    return [];
  }
}

function write(entries: CartEntry[]) {
  state = { entries, ready: true };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Nothing to do: the cart still works for this tab.
  }
  emit();
}

function onStorage(event: StorageEvent) {
  // A second tab editing the cart should not leave this one showing stale items.
  if (event.key !== null && event.key !== STORAGE_KEY) return;
  state = { entries: read(), ready: true };
  emit();
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(listener);

  if (!state.ready) {
    state = { entries: read(), ready: true };
    // Notify after subscribing so this first read is never missed.
    emit();
  }

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

function getSnapshot(): CartState {
  return state;
}

function getServerSnapshot(): CartState {
  return EMPTY;
}

function add(beatSlug: string, licenseId: string): AddToCartResult {
  const current = state.entries;
  const index = current.findIndex((entry) => entry.beatSlug === beatSlug);

  if (index >= 0) {
    const existing = current[index];
    if (!existing || existing.licenseId === licenseId) return "unchanged";
    const next = [...current];
    // Position and addedAt are kept so switching a license does not reshuffle
    // the cart under the visitor.
    next[index] = { ...existing, licenseId };
    write(next);
    return "switched";
  }

  if (current.length >= CART_MAX_ITEMS) return "full";
  write([...current, { beatSlug, licenseId, addedAt: Date.now() }]);
  return "added";
}

function remove(beatSlug: string) {
  const next = state.entries.filter((entry) => entry.beatSlug !== beatSlug);
  if (next.length !== state.entries.length) write(next);
}

function clear() {
  if (state.entries.length > 0) write([]);
}

const CartContext = createContext<CartApi | null>(null);

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside CartProvider");
  return context;
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { entries, ready } = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const api = useMemo<CartApi>(
    () => ({
      entries,
      ready,
      count: entries.length,
      licenseFor: (beatSlug) =>
        entries.find((entry) => entry.beatSlug === beatSlug)?.licenseId ?? null,
      add,
      remove,
      clear,
    }),
    [entries, ready]
  );

  return <CartContext.Provider value={api}>{children}</CartContext.Provider>;
}
