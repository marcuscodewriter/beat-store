"use client";

import { createContext, useContext, useMemo, useState, useSyncExternalStore } from "react";
import { LyricsPad } from "@/components/lyrics/LyricsPad";
import { LYRICS_MAX_CHARS, LYRICS_MAX_NOTES } from "@/lib/lyrics/limits";

const STORAGE_KEY = "m3-lyrics-v1";

/** The beat a note belongs to, enough of it to label the pad. */
export type LyricsTarget = {
  beatId: string;
  title: string;
  slug: string;
};

type LyricNote = {
  text: string;
  updatedAt: number;
};

type LyricsState = {
  notes: Record<string, LyricNote>;
  /**
   * False until localStorage has been read. The server and the first client
   * render both see false, so no button hydrates in the wrong state.
   */
  ready: boolean;
};

type LyricsApi = {
  ready: boolean;
  /** The beat whose pad is open, or null. */
  editing: LyricsTarget | null;
  open: (target: LyricsTarget) => void;
  close: () => void;
  /** Whether this beat already has something written against it. */
  has: (beatId: string) => boolean;
  read: (beatId: string) => string;
  /** False when the browser refused to store it, so the pad can say so. */
  save: (beatId: string, text: string) => boolean;
  clear: (beatId: string) => void;
};

/*
 * Notes live in a module-level store read through useSyncExternalStore, matching
 * the cart. localStorage is an external system and this is the supported way to
 * read one: it survives client-side navigation, keeps every button in step, and
 * needs no hydration effect.
 *
 * Local storage rather than cookies, despite being the same "remember it in the
 * browser" idea. A cookie is capped at about 4KB for the whole site and is sent
 * up with every single request, so lyrics kept there would both run out of room
 * after a couple of songs and make every page load carry them.
 */

const EMPTY: LyricsState = { notes: {}, ready: false };

let state: LyricsState = EMPTY;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

/** Keeps the newest notes when a store has grown past the cap. */
function trim(notes: Record<string, LyricNote>): Record<string, LyricNote> {
  const entries = Object.entries(notes);
  if (entries.length <= LYRICS_MAX_NOTES) return notes;

  return Object.fromEntries(
    entries.sort(([, a], [, b]) => b.updatedAt - a.updatedAt).slice(0, LYRICS_MAX_NOTES)
  );
}

function read(): Record<string, LyricNote> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};

    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};

    const notes: Record<string, LyricNote> = {};
    for (const [beatId, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== "object") continue;
      const note = value as Record<string, unknown>;
      if (typeof note.text !== "string" || !note.text) continue;
      notes[beatId] = {
        text: note.text.slice(0, LYRICS_MAX_CHARS),
        updatedAt: typeof note.updatedAt === "number" ? note.updatedAt : Date.now(),
      };
    }
    return trim(notes);
  } catch {
    // Private-mode Safari throws on localStorage access; no notes is fine.
    return {};
  }
}

function write(notes: Record<string, LyricNote>): boolean {
  state = { notes, ready: true };
  let stored = true;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
  } catch {
    // Out of quota or storage denied. The note is still in memory for this
    // session, but it will not come back, and the pad says so.
    stored = false;
  }
  emit();
  return stored;
}

function onStorage(event: StorageEvent) {
  if (event.key !== null && event.key !== STORAGE_KEY) return;
  state = { notes: read(), ready: true };
  emit();
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(listener);

  if (!state.ready) {
    state = { notes: read(), ready: true };
    // Notify after subscribing so this first read is never missed.
    emit();
  }

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

function getSnapshot(): LyricsState {
  return state;
}

function getServerSnapshot(): LyricsState {
  return EMPTY;
}

function save(beatId: string, text: string): boolean {
  const trimmed = text.slice(0, LYRICS_MAX_CHARS);

  // An emptied note is a deleted note, not a blank one kept forever.
  if (!trimmed.trim()) {
    if (!state.notes[beatId]) return true;
    const rest = { ...state.notes };
    delete rest[beatId];
    return write(rest);
  }

  const existing = state.notes[beatId];
  if (existing?.text === trimmed) return true;

  return write(trim({ ...state.notes, [beatId]: { text: trimmed, updatedAt: Date.now() } }));
}

function clear(beatId: string) {
  if (!state.notes[beatId]) return;
  const rest = { ...state.notes };
  delete rest[beatId];
  write(rest);
}

const LyricsContext = createContext<LyricsApi | null>(null);

export function useLyrics() {
  const context = useContext(LyricsContext);
  if (!context) throw new Error("useLyrics must be used inside LyricsProvider");
  return context;
}

/**
 * Keeps a scratch pad of lyrics per beat, in this browser only.
 *
 * Nothing is uploaded and nothing is tied to an account: whatever gets written
 * against a beat stays on the device it was written on. That is the whole point
 * — somebody trying ideas over a preview should not have to sign up first — but
 * it does mean the notes do not follow them to another browser.
 */
export function LyricsProvider({ children }: { children: React.ReactNode }) {
  const { notes, ready } = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [editing, setEditing] = useState<LyricsTarget | null>(null);

  const api = useMemo<LyricsApi>(
    () => ({
      ready,
      editing,
      open: setEditing,
      close: () => setEditing(null),
      has: (beatId) => Boolean(notes[beatId]),
      read: (beatId) => notes[beatId]?.text ?? "",
      save,
      clear,
    }),
    [editing, notes, ready]
  );

  return (
    <LyricsContext.Provider value={api}>
      {children}
      <LyricsPad />
    </LyricsContext.Provider>
  );
}
