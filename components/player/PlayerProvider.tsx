"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { PlayerBar } from "@/components/player/PlayerBar";
import { fetchCatalogPage, type CatalogRequest } from "@/lib/beats/catalog-request";
import type { BeatSummary } from "@/lib/types";

export type PlayerTrack = {
  id: string;
  slug: string;
  title: string;
  previewUrl: string;
  coverUrl: string | null;
  durationSeconds: number | null;
};

/** A beat with no preview cannot be queued. */
export function toTrack(beat: BeatSummary): PlayerTrack | null {
  if (!beat.previewUrl) return null;
  return {
    id: beat.id,
    slug: beat.slug,
    title: beat.title,
    previewUrl: beat.previewUrl,
    coverUrl: beat.coverUrl,
    durationSeconds: beat.durationSeconds,
  };
}

/**
 * How to keep a queue going past the tracks handed over with it.
 *
 * The grid only holds the pages somebody has actually scrolled to, so a queue
 * built from it would stop at the bottom of the loaded set. Carrying the query
 * that produced those beats means playback can fetch the next page itself and
 * run to the end of the whole result, scrolled or not.
 */
export type PlayerQueueSource = {
  request: CatalogRequest;
  /** Offset to continue from; null once the catalogue has no more matches. */
  nextOffset: number | null;
};

/**
 * How far into a track the previous button stops meaning "go back" and starts
 * meaning "start this one over" — the same grace period a car stereo gives you.
 */
export const RESTART_THRESHOLD_SECONDS = 3;

type PlayerApi = {
  current: PlayerTrack | null;
  isPlaying: boolean;
  progress: number;
  duration: number;
  volume: number;
  muted: boolean;
  loop: boolean;
  hasNext: boolean;
  hasPrevious: boolean;
  /** Starts a track. Pass the surrounding list to enable next/previous. */
  play: (track: PlayerTrack, queue?: PlayerTrack[], source?: PlayerQueueSource) => void;
  toggle: (track?: PlayerTrack, queue?: PlayerTrack[], source?: PlayerQueueSource) => void;
  pause: () => void;
  seek: (seconds: number) => void;
  next: () => void;
  /** Steps back near the start of a track, restarts it after that. */
  previous: () => void;
  setVolume: (value: number) => void;
  toggleMute: () => void;
  toggleLoop: () => void;
};

const PlayerContext = createContext<PlayerApi | null>(null);

export function usePlayer() {
  const context = useContext(PlayerContext);
  if (!context) throw new Error("usePlayer must be used inside PlayerProvider");
  return context;
}

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const countedRef = useRef<Set<string>>(new Set());

  /*
   * The queue, the position in it and the source are mirrored into refs.
   *
   * Loading the next page is async, and by the time it lands the state read at
   * the start of it is stale. The refs are what the async paths read and write,
   * so two overlapping skips cannot both decide they are appending to the same
   * end of the same queue.
   */
  const [queue, setQueueState] = useState<PlayerTrack[]>([]);
  const queueRef = useRef<PlayerTrack[]>([]);
  const [index, setIndexState] = useState(-1);
  const indexRef = useRef(-1);
  const [source, setSourceState] = useState<PlayerQueueSource | null>(null);
  const sourceRef = useRef<PlayerQueueSource | null>(null);
  const extendingRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(1);
  const [muted, setMuted] = useState(false);
  const [loop, setLoop] = useState(false);

  const setQueue = useCallback((next: PlayerTrack[]) => {
    queueRef.current = next;
    setQueueState(next);
  }, []);

  const setIndex = useCallback((next: number) => {
    indexRef.current = next;
    setIndexState(next);
  }, []);

  const setSource = useCallback((next: PlayerQueueSource | null) => {
    sourceRef.current = next;
    setSourceState(next);
  }, []);

  const current = index >= 0 ? (queue[index] ?? null) : null;

  /** Counted once per track per session, only when playback really begins. */
  const registerPlay = useCallback((beatId: string) => {
    if (countedRef.current.has(beatId)) return;
    countedRef.current.add(beatId);
    void getBrowserSupabase()
      .rpc("register_beat_play", { target_beat_id: beatId })
      .then(() => undefined);
  }, []);

  const play = useCallback(
    (track: PlayerTrack, nextQueue?: PlayerTrack[], nextSource?: PlayerQueueSource) => {
      const resolvedQueue = nextQueue?.length ? nextQueue : [track];
      const position = Math.max(
        resolvedQueue.findIndex((entry) => entry.id === track.id),
        0
      );
      setQueue(resolvedQueue);
      setIndex(position);
      // Cleared when absent, so a single-track panel cannot inherit the grid's
      // query and quietly start playing the rest of the catalogue.
      setSource(nextSource ?? null);
      setIsPlaying(true);
      registerPlay(track.id);
    },
    [registerPlay, setIndex, setQueue, setSource]
  );

  const pause = useCallback(() => {
    audioRef.current?.pause();
    setIsPlaying(false);
  }, []);

  const toggle = useCallback(
    (track?: PlayerTrack, nextQueue?: PlayerTrack[], nextSource?: PlayerQueueSource) => {
      if (!track || track.id === current?.id) {
        if (!current) return;
        if (isPlaying) pause();
        else {
          setIsPlaying(true);
          void audioRef.current?.play().catch(() => setIsPlaying(false));
        }
        return;
      }
      play(track, nextQueue, nextSource);
    },
    [current, isPlaying, pause, play]
  );

  const jumpTo = useCallback(
    (position: number) => {
      const track = queueRef.current[position];
      if (!track) return;
      setIndex(position);
      setIsPlaying(true);
      registerPlay(track.id);
    },
    [registerPlay, setIndex]
  );

  /**
   * Appends the next page of matching beats. Returns how many were added.
   *
   * A failure retires the source rather than leaving it to be retried on every
   * skip, so a broken endpoint costs one request instead of one per press.
   */
  const extendQueue = useCallback(async (): Promise<number> => {
    const from = sourceRef.current;
    if (!from || from.nextOffset === null || extendingRef.current) return 0;

    extendingRef.current = true;
    try {
      const page = await fetchCatalogPage(from.request, from.nextOffset);
      const tracks = page.beats.flatMap((beat) => {
        const track = toTrack(beat);
        return track ? [track] : [];
      });

      // The grid may already have supplied some of these.
      const known = new Set(queueRef.current.map((entry) => entry.id));
      const fresh = tracks.filter((track) => !known.has(track.id));

      if (fresh.length) setQueue([...queueRef.current, ...fresh]);
      setSource({ request: from.request, nextOffset: page.nextOffset });

      return fresh.length;
    } catch (cause) {
      console.error("Could not load more beats to play", cause);
      setSource({ ...from, nextOffset: null });
      return 0;
    } finally {
      extendingRef.current = false;
    }
  }, [setQueue, setSource]);

  /** Moves to the next track, fetching more of the catalogue if need be. */
  const advance = useCallback(async (): Promise<boolean> => {
    const at = indexRef.current;
    if (at < 0) return false;

    if (at < queueRef.current.length - 1) {
      jumpTo(at + 1);
      return true;
    }

    // Where the first new track will land, read before anything is appended.
    const target = queueRef.current.length;
    const added = await extendQueue();
    if (added === 0) return false;

    jumpTo(target);
    return true;
  }, [extendQueue, jumpTo]);

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = seconds;
    setProgress(seconds);
  }, []);

  /**
   * Steps back only in the first few seconds of a track. Past that, the button
   * restarts what is playing, so a mid-track press cannot lose your place.
   */
  const previous = useCallback(() => {
    if (index > 0 && progress < RESTART_THRESHOLD_SECONDS) {
      jumpTo(index - 1);
      return;
    }
    seek(0);
    setIsPlaying(true);
    void audioRef.current?.play().catch(() => setIsPlaying(false));
  }, [index, jumpTo, progress, seek]);

  const setVolume = useCallback((value: number) => {
    setVolumeState(value);
    setMuted(value === 0);
  }, []);

  // Load a new source whenever the current track changes.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !current) return;
    if (audio.src !== current.previewUrl) {
      audio.src = current.previewUrl;
      setProgress(0);
      setDuration(current.durationSeconds ?? 0);
    }
    if (isPlaying) {
      void audio.play().catch(() => setIsPlaying(false));
    }
  }, [current, isPlaying]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume;
    audio.muted = muted;
    // Looping is left to the element: it repeats without a gap, and `ended`
    // never fires, so the queue cannot advance out from under a repeat.
    audio.loop = loop;
  }, [loop, muted, volume]);

  // Space bar toggles playback unless the visitor is typing.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.code !== "Space" || !current) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName))
      ) {
        return;
      }
      event.preventDefault();
      toggle();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [current, toggle]);

  const api = useMemo<PlayerApi>(
    () => ({
      current,
      isPlaying,
      progress,
      duration,
      volume,
      muted,
      loop,
      // True while the catalogue has more matches, even before they are fetched.
      hasNext: index >= 0 && (index < queue.length - 1 || source?.nextOffset != null),
      hasPrevious: index > 0,
      play,
      toggle,
      pause,
      seek,
      next: () => void advance(),
      previous,
      setVolume,
      toggleMute: () => setMuted((value) => !value),
      toggleLoop: () => setLoop((value) => !value),
    }),
    [
      advance,
      current,
      duration,
      index,
      isPlaying,
      loop,
      muted,
      pause,
      play,
      previous,
      progress,
      queue.length,
      seek,
      setVolume,
      source?.nextOffset,
      toggle,
      volume,
    ]
  );

  return (
    <PlayerContext.Provider value={api}>
      {children}
      {/* Kept outside the page tree so playback survives navigation. */}
      <audio
        ref={audioRef}
        preload="metadata"
        onTimeUpdate={(event) => setProgress(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => {
          const value = event.currentTarget.duration;
          if (Number.isFinite(value)) setDuration(value);
        }}
        onEnded={() => {
          void advance().then((moved) => {
            if (!moved) setIsPlaying(false);
          });
        }}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
      />
      <PlayerBar />
    </PlayerContext.Provider>
  );
}
