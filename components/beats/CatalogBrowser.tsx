"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BeatCard } from "@/components/beats/BeatCard";
import {
  SearchIcon,
  CloseIcon,
  ShuffleIcon,
  SlidersIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@/components/icons";
import { toTrack, usePlayer, type PlayerTrack } from "@/components/player/PlayerProvider";
import { Spinner } from "@/components/ui/Spinner";
import { Input } from "@/components/ui/Field";
import { Select, type SelectOption } from "@/components/ui/Select";
import {
  catalogRequestKey,
  fetchCatalogPage,
  type CatalogRequest,
} from "@/lib/beats/catalog-request";
import type { BeatSummary, CatalogPage, CatalogSort, KeyFacet, TagFacet } from "@/lib/types";
import { cn } from "@/lib/utils";

const sortLabels: Record<CatalogSort, string> = {
  relevance: "Best match",
  shuffle: "Shuffled",
  given: "Recently starred",
  newest: "Newest",
  oldest: "Oldest",
  popular: "Most played",
  "least-played": "Least played",
};

/** Orders that only make sense once something has put them there. */
const IMPLICIT_SORTS: CatalogSort[] = ["relevance", "shuffle", "given"];

/** How long to wait after the last keystroke before asking the server. */
const SEARCH_DEBOUNCE_MS = 250;

/** Nothing typed into any of the boxes, and what Clear puts back. */
const NOTHING_TYPED = { query: "", bpmMin: "", bpmMax: "" };

/**
 * Reads a tempo box, which holds digits rather than a number so that clearing it
 * is a state a visitor can be in. Out-of-range values are clamped server-side.
 */
function tempo(digits: string): number | null {
  const value = Number.parseInt(digits, 10);
  return Number.isFinite(value) ? value : null;
}

/** Keeps a tempo box to something that could be a tempo, as it is typed. */
function digitsOnly(value: string) {
  return value.replace(/\D/g, "").slice(0, 3);
}

/**
 * A fresh shuffle.
 *
 * The database orders by hashing this together with each beat id, so the seed is
 * what makes one shuffle differ from the next while every page of a single
 * shuffle still agrees on the order.
 */
function newSeed() {
  return Math.random().toString(36).slice(2, 10);
}

/** Never a real key, so the first render with no page in hand fetches one. */
const UNLOADED = "\u0000";

/**
 * The storefront grid.
 *
 * Searching, filtering and paging are all answered by the database, so the page
 * weight stays the same whether the library holds fifty beats or five thousand.
 * Pages are fetched rather than navigated to, because a navigation would unmount
 * the player and stop the track the visitor is listening to.
 *
 * Also serves the starred view, which is the same grid narrowed to a list of
 * beats held in the browser. Sharing the component is the point: the two views
 * then cannot drift apart in how they search, order or page.
 */
export function CatalogBrowser({
  initialPage,
  tags,
  keys = [],
  initialTag,
  ids,
  defaultSort = "newest",
  extraSorts,
  emptyLabel = "Nothing yet",
}: {
  /** Omitted when the first page cannot be rendered on the server. */
  initialPage?: CatalogPage;
  tags: TagFacet[];
  /**
   * Keys the catalogue is actually in. Empty hides the filter rather than
   * offering a dropdown that cannot narrow anything.
   */
  keys?: KeyFacet[];
  initialTag?: string;
  /** Restricts the grid to these beats, in this order. */
  ids?: string[];
  defaultSort?: CatalogSort;
  /** Orders to offer that would otherwise be hidden until something sets them. */
  extraSorts?: CatalogSort[];
  emptyLabel?: string;
}) {
  /**
   * The boxes as they stand, and what has settled long enough to be worth
   * asking about. Typed filters share one pause so that a tempo and a word
   * entered together are one question rather than two.
   */
  const [typed, setTyped] = useState(NOTHING_TYPED);
  const [settled, setSettled] = useState(NOTHING_TYPED);

  const [activeTags, setActiveTags] = useState<string[]>(initialTag ? [initialTag] : []);
  /** Picked from a list, so it applies at once rather than after a pause. */
  const [key, setKey] = useState("");
  /**
   * Null until the visitor picks an order themselves, which lets searching
   * default to best-match without overriding a deliberate choice.
   */
  const [chosenSort, setChosenSort] = useState<CatalogSort | null>(null);
  /** Set only by the shuffle button; a new one reshuffles everything. */
  const [seed, setSeed] = useState<string | undefined>(undefined);
  /**
   * The order in force before shuffle took over, so switching shuffle off puts
   * back the order the visitor had chosen rather than the default.
   */
  const [sortBeforeShuffle, setSortBeforeShuffle] = useState<CatalogSort | null>(null);

  const [loaded, setLoaded] = useState(() => ({
    key: initialPage
      ? catalogRequestKey({
          filters: { query: "", tags: initialTag ? [initialTag] : [], sort: defaultSort },
          ids,
        })
      : UNLOADED,
    beats: initialPage?.beats ?? [],
    total: initialPage?.total ?? 0,
    nextOffset: initialPage?.nextOffset ?? null,
  }));
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /*
   * Shuffle starts the music, but the shuffled order comes from the database, so
   * there is nothing to play at the moment the button is pressed. This holds the
   * request key that shuffle is waiting on; the fetch below starts playback when
   * that exact page lands, and ignores every other page.
   */
  const autoplayKey = useRef<string | null>(null);

  /*
   * The player's api object is rebuilt on every progress tick, so depending on
   * it directly would abort and re-run the fetch below several times a second.
   */
  const player = usePlayer();
  const playRef = useRef(player.play);
  useEffect(() => {
    playRef.current = player.play;
  }, [player.play]);

  // Typing a word and getting the newest beat that happens to contain it is not
  // what anybody means by searching, so a search reorders by relevance until
  // the visitor says otherwise.
  const sort: CatalogSort = chosenSort ?? (settled.query.trim() ? "relevance" : defaultSort);

  // Relevance needs a search behind it, shuffled needs the button, and the given
  // order needs a list; each is offered once it applies, and the one in force is
  // always listed so the control can name what it is showing.
  const sortOptions = useMemo<Array<SelectOption<CatalogSort>>>(
    () =>
      (Object.entries(sortLabels) as Array<[CatalogSort, string]>)
        .filter(
          ([value]) =>
            !IMPLICIT_SORTS.includes(value) || sort === value || extraSorts?.includes(value)
        )
        .map(([value, label]) => ({ value, label })),
    [extraSorts, sort]
  );

  // The empty value is "no key filter", which is why it is not a facet.
  const keyOptions = useMemo<Array<SelectOption<string>>>(
    () => [{ value: "", label: "Any" }, ...keys.map((facet) => ({ value: facet.key, label: facet.key }))],
    [keys]
  );

  // What the server has actually been asked, so a half-typed word does not fire
  // a request per keystroke.
  const active = useMemo<CatalogRequest>(
    () => ({
      filters: {
        query: settled.query,
        tags: activeTags,
        sort,
        seed,
        bpmMin: tempo(settled.bpmMin),
        bpmMax: tempo(settled.bpmMax),
        keys: key ? [key] : [],
      },
      ids,
    }),
    [activeTags, ids, key, seed, settled, sort]
  );
  const activeKey = catalogRequestKey(active);
  const pending = activeKey !== loaded.key;

  useEffect(() => {
    const timer = setTimeout(() => setSettled(typed), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  useEffect(() => {
    if (activeKey === loaded.key) return;

    const controller = new AbortController();

    (async () => {
      try {
        const page = await fetchCatalogPage(active, 0, controller.signal);
        setLoaded({ key: activeKey, ...page });
        setError(null);

        if (autoplayKey.current === activeKey) {
          autoplayKey.current = null;
          const tracks = page.beats
            .map(toTrack)
            .filter((track): track is PlayerTrack => track !== null);
          const first = tracks[0];
          // Hand over the whole queue and the query behind it, so playing on from
          // here runs the full shuffle rather than stopping at this first page.
          if (first) playRef.current(first, tracks, { request: active, nextOffset: page.nextOffset });
        }
      } catch (cause) {
        if (controller.signal.aborted) return;
        console.error("Could not load beats", cause);
        /*
         * The failed filters are adopted even though nothing came back. Leaving
         * the previous key in place would keep this read as still in flight —
         * spinner up, results dimmed, forever, since nothing will change to
         * trigger another attempt — and would let paging append the new
         * filters' second page onto the old filters' first.
         */
        setLoaded({ key: activeKey, beats: [], total: 0, nextOffset: null });
        setError("Could not load beats. Try again.");
        // Nothing came back, so there is nothing for a waiting shuffle to play.
        if (autoplayKey.current === activeKey) autoplayKey.current = null;
      }
    })();

    return () => controller.abort();
  }, [active, activeKey, loaded.key]);

  const loadMore = useCallback(async () => {
    const offset = loaded.nextOffset;
    // `pending` means a fresh first page is already on its way, and this offset
    // belongs to the results being replaced.
    if (offset === null || loadingMore || pending) return;

    setLoadingMore(true);
    try {
      const page = await fetchCatalogPage(active, offset);
      setLoaded((current) =>
        // Filters may have changed while this was in flight; that page is stale.
        current.key !== activeKey
          ? current
          : {
              key: current.key,
              beats: [...current.beats, ...page.beats],
              total: page.total,
              nextOffset: page.nextOffset,
            }
      );
      setError(null);
    } catch (cause) {
      console.error("Could not load more beats", cause);
      setError("Could not load more beats. Try again.");
    } finally {
      setLoadingMore(false);
    }
  }, [active, activeKey, loaded.nextOffset, loadingMore, pending]);

  // Fetch the next page as the last row comes into view, so scrolling never
  // stops at a button.
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = sentinel.current;
    if (!node || loaded.nextOffset === null) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) void loadMore();
      },
      { rootMargin: "600px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [loadMore, loaded.nextOffset]);

  const toggleTag = (slug: string) => {
    setActiveTags((current) =>
      current.includes(slug) ? current.filter((entry) => entry !== slug) : [...current, slug]
    );
  };

  const clearFilters = () => {
    // Both halves of the debounce, or the grid would spend a pause still showing
    // results for filters that are visibly gone.
    setTyped(NOTHING_TYPED);
    setSettled(NOTHING_TYPED);
    setActiveTags([]);
    setKey("");
    setChosenSort(null);
    setSeed(undefined);
    setSortBeforeShuffle(null);
    autoplayKey.current = null;
  };

  const shuffling = sort === "shuffle";

  /**
   * Deals a new order and starts playing it, or puts the previous order back.
   *
   * The key of the request being made is worked out here rather than watched for
   * afterwards, so the page that triggers playback is unambiguously this shuffle
   * and not whichever read happens to land next.
   */
  const toggleShuffle = () => {
    if (shuffling) {
      setChosenSort(sortBeforeShuffle);
      setSeed(undefined);
      autoplayKey.current = null;
      return;
    }

    const nextSeed = newSeed();
    autoplayKey.current = catalogRequestKey({
      filters: { ...active.filters, sort: "shuffle", seed: nextSeed },
      ids,
    });

    setSortBeforeShuffle(chosenSort);
    setSeed(nextSeed);
    setChosenSort("shuffle");
  };

  /*
   * What playback should continue with once it runs off the end of the beats
   * loaded here. Without this a queue would stop at whatever the visitor
   * happened to have scrolled to.
   */
  const playbackSource = useMemo(
    () => ({ request: active, nextOffset: loaded.nextOffset }),
    [active, loaded.nextOffset]
  );

  const filtersActive =
    activeTags.length > 0 ||
    typed.query.trim().length > 0 ||
    typed.bpmMin !== "" ||
    typed.bpmMax !== "" ||
    key !== "";

  /*
   * Everything except the search box folds away on a phone, where five stacked
   * rows of controls pushed the beats themselves off the screen. Open to begin
   * with when something arrived pre-filtered, so a narrowed grid never looks
   * unexplained.
   */
  const [toolsOpen, setToolsOpen] = useState(() => Boolean(initialTag));

  // What the toggle has to account for while shut. The search box stays visible,
  // so counting the query here would be reporting something already on screen.
  const foldedFilterCount =
    activeTags.length + (typed.bpmMin !== "" || typed.bpmMax !== "" ? 1 : 0) + (key ? 1 : 0);

  /*
   * A tag arrived at from its own page can sit anywhere along a strip of
   * hundreds, so bring it into view once. Setting scrollLeft rather than calling
   * scrollIntoView, which walks up the ancestors and would move the page itself.
   *
   * Mount only: re-centring on every pick would slide the strip out from under
   * the chip the visitor just tapped, and a chip they can tap is already in view.
   */
  const tagRail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const rail = tagRail.current;
    const chip = rail?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!rail || !chip) return;

    // Measured rather than read off offsetLeft, which counts from the nearest
    // positioned ancestor and not from the rail.
    const railBox = rail.getBoundingClientRect();
    const chipBox = chip.getBoundingClientRect();

    rail.scrollLeft += chipBox.left - railBox.left - (railBox.width - chipBox.width) / 2;
  }, []);

  /*
   * Which ends of the strip have chips past them. One piece of state for both the
   * arrows and the fade, so a spent arrow can never sit beside a faded edge.
   */
  const [railOverflow, setRailOverflow] = useState({ start: false, end: false });

  useEffect(() => {
    const rail = tagRail.current;
    if (!rail) return;

    // An arrow rather than a declaration, so the null check above still narrows
    // inside it — a hoisted function could have run before that check.
    const measure = () => {
      // A pixel of slack at each end: fractional layout leaves scrollLeft just
      // short of its maximum, which would keep an arrow live with nothing to show.
      const remaining = rail.scrollWidth - rail.clientWidth - rail.scrollLeft;
      setRailOverflow({ start: rail.scrollLeft > 1, end: remaining > 1 });
    };

    measure();
    rail.addEventListener("scroll", measure, { passive: true });

    /*
     * Catches the window being resized and the fold opening on a phone, which is
     * the strip going from no box at all to a measurable one. The tag list itself
     * comes from the server and only changes on a navigation, which remounts this.
     */
    const observer = new ResizeObserver(measure);
    observer.observe(rail);

    return () => {
      rail.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, []);

  /** Steps the strip along by most of a screenful, for the arrows. */
  const pageRail = useCallback((direction: 1 | -1) => {
    const rail = tagRail.current;
    if (!rail) return;

    rail.scrollBy({
      // Not a whole width. Leaving part of the outgoing chip in view is what
      // reads as the strip moving along rather than swapping its contents.
      left: direction * rail.clientWidth * 0.85,
      // scrollBy does not consult this itself, and the rest of the site honors it.
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }, []);

  // Whether there is anywhere to scroll at all, which decides if the arrows are
  // in the layout. Only ever changes on a resize, so it cannot jitter mid-scroll.
  const railScrollable = railOverflow.start || railOverflow.end;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {/*
          Uncapped, so it takes whatever the fixed controls beside it leave and the
          row ends level with the strip and the grid below rather than trailing off
          two thirds of the way across.
        */}
        <div className="group relative min-w-0 flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-dim transition-colors duration-200 group-focus-within:text-accent" />
          <Input
            value={typed.query}
            onChange={(event) =>
              setTyped((current) => ({ ...current, query: event.target.value }))
            }
            placeholder="Search"
            aria-label="Search beats"
            className="pl-9"
          />
          {pending ? (
            <Spinner className="absolute top-1/2 right-3 -translate-y-1/2 text-accent" />
          ) : null}
        </div>

        <button
          type="button"
          onClick={toggleShuffle}
          aria-pressed={shuffling}
          title={shuffling ? "Turn off shuffle" : "Shuffle and play"}
          aria-label={shuffling ? "Turn off shuffle" : "Shuffle these beats and play"}
          className={cn(
            "flex size-10 shrink-0 items-center justify-center border transition-all duration-200 active:translate-y-px",
            shuffling
              ? "border-accent bg-accent/15 text-accent shadow-glow"
              : "border-line bg-surface-2 text-fg-muted hover:border-accent/50 hover:text-accent-soft"
          )}
        >
          <ShuffleIcon className="size-4" />
        </button>

        {/* The phone's way into everything below, which is laid out inline from sm up. */}
        <button
          type="button"
          onClick={() => setToolsOpen((open) => !open)}
          aria-expanded={toolsOpen}
          aria-controls="catalog-tools"
          aria-label={toolsOpen ? "Hide search tools" : "Show search tools"}
          className={cn(
            "relative flex size-10 shrink-0 items-center justify-center border transition-all duration-200 active:translate-y-px sm:hidden",
            toolsOpen
              ? "border-accent/50 bg-accent/10 text-accent"
              : "border-line bg-surface-2 text-fg-muted hover:border-accent/50 hover:text-accent-soft"
          )}
        >
          <SlidersIcon className="size-4" />
          {foldedFilterCount > 0 ? (
            <span
              aria-hidden
              className="absolute -top-1.5 -right-1.5 flex size-4 items-center justify-center border border-accent bg-ink font-mono text-[0.5625rem] text-accent"
            >
              {foldedFilterCount}
            </span>
          ) : null}
        </button>

        {/*
          Order, then tempo and key — the two things a writer shops on, since a
          verse sits in one key at one tempo and a beat outside either is not a
          candidate however well it matches the words in the search box.
        */}
        <div
          id="catalog-tools"
          className={cn(
            "w-full flex-wrap items-center gap-x-3 gap-y-2 sm:flex sm:w-auto",
            toolsOpen ? "flex" : "hidden"
          )}
        >
          <Select
            value={sort}
            options={sortOptions}
            onChange={(next) => {
              setChosenSort(next);
              // Leaving the seed behind would keep re-asking for a shuffle that
              // is no longer on screen.
              if (next !== "shuffle") setSeed(undefined);
            }}
            label="Sort beats"
            className="w-36"
          />

          <div className="flex items-center gap-2">
            <span className="label-mono text-fg-dim">BPM</span>
            <Input
              value={typed.bpmMin}
              onChange={(event) =>
                setTyped((current) => ({ ...current, bpmMin: digitsOnly(event.target.value) }))
              }
              inputMode="numeric"
              placeholder="Min"
              aria-label="Minimum BPM"
              className="w-14 px-1 text-center"
            />
            <span aria-hidden className="text-fg-dim">
              &ndash;
            </span>
            <Input
              value={typed.bpmMax}
              onChange={(event) =>
                setTyped((current) => ({ ...current, bpmMax: digitsOnly(event.target.value) }))
              }
              inputMode="numeric"
              placeholder="Max"
              aria-label="Maximum BPM"
              className="w-14 px-1 text-center"
            />
          </div>

          {keys.length > 0 ? (
            <div className="flex items-center gap-2">
              <span className="label-mono text-fg-dim">Key</span>
              <Select
                value={key}
                options={keyOptions}
                onChange={setKey}
                label="Filter by key"
                className="w-28"
              />
            </div>
          ) : null}

          {/* Here rather than with the tag chips, which are not always there. */}
          {filtersActive ? (
            <button
              type="button"
              onClick={clearFilters}
              className="ml-auto flex items-center gap-1 px-1 font-mono text-[0.6875rem] tracking-[0.12em] text-fg-dim uppercase transition-colors duration-200 hover:text-danger"
            >
              <CloseIcon className="size-3" />
              Clear
            </button>
          ) : null}
        </div>
      </div>

      {tags.length > 0 ? (
        <div
          className={cn(
            "items-center sm:flex",
            toolsOpen ? "flex" : "hidden",
            /*
             * Arrows ride in the page's own gutter rather than taking width from
             * the strip, so they cover no chip and the chips still start on the
             * same line as the search box and the grid. The pull matches the
             * sm:px-6 that every page showing this grid uses, and is applied only
             * where an arrow is actually rendered.
             */
            railScrollable && "sm:pointer-fine:-mx-6"
          )}
        >
          {railScrollable ? (
            <RailArrow back live={railOverflow.start} onClick={() => pageRail(-1)} />
          ) : null}

          <div
            ref={tagRail}
            className={cn(
              // min-w-0 so the strip is allowed to be narrower than its chips and
              // scroll, rather than stretching the row.
              "rail min-w-0 flex-1 items-center gap-1.5",
              railOverflow.start && "[--rail-fade-start:1.5rem]",
              railOverflow.end && "[--rail-fade-end:1.5rem]"
            )}
          >
            {tags.map((tag) => {
              const on = activeTags.includes(tag.slug);
              return (
                <button
                  key={tag.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleTag(tag.slug)}
                  className={cn(
                    "shrink-0 border px-3 py-1 font-mono text-[0.6875rem] tracking-[0.12em] whitespace-nowrap uppercase transition-all duration-200 active:translate-y-px",
                    on
                      ? "border-accent bg-accent/15 text-accent shadow-glow"
                      : "border-line bg-surface-2 text-fg-muted hover:border-accent/50 hover:text-accent-soft"
                  )}
                >
                  {tag.name}
                </button>
              );
            })}
          </div>

          {railScrollable ? (
            <RailArrow live={railOverflow.end} onClick={() => pageRail(1)} />
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p className="border border-danger/40 bg-danger/10 px-4 py-3 font-mono text-xs text-danger">
          {error}
        </p>
      ) : null}

      {loaded.beats.length === 0 && !pending ? (
        // Nothing to say when the read failed: "no match" would be a lie, and
        // the message above already explains the empty grid.
        error ? null : (
          <div className="surface-card px-6 py-16 text-center">
            <p className="font-mono text-sm tracking-[0.16em] text-accent-soft uppercase">
              {filtersActive ? "No match" : emptyLabel}
            </p>
          </div>
        )
      ) : (
        <div
          className={cn(
            "grid grid-cols-2 gap-3 transition-opacity duration-200 sm:grid-cols-3 lg:grid-cols-4",
            pending && "opacity-50"
          )}
        >
          {loaded.beats.map((beat: BeatSummary) => (
            <BeatCard key={beat.id} beat={beat} queue={loaded.beats} source={playbackSource} />
          ))}
        </div>
      )}

      <div ref={sentinel} aria-hidden className="h-px" />

      {loaded.nextOffset !== null ? (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => void loadMore()}
            disabled={loadingMore}
            className="border border-line bg-surface-2 px-5 py-2 font-mono text-[0.6875rem] tracking-[0.16em] text-fg-muted uppercase transition-all duration-200 hover:border-accent/50 hover:text-accent-soft disabled:opacity-50"
          >
            {loadingMore ? "Loading" : "More"}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * One end of the tag strip, for pointers that cannot scroll sideways.
 *
 * Only fine pointers get these. A mouse wheel has no horizontal axis, so without
 * them the far tags are reachable only by holding Shift, which nobody who is not
 * already a keyboard user discovers. Touch and trackpad both swipe the strip
 * directly, so there an arrow is a target nobody would reach for.
 *
 * Not offered as a wheel-over-hover handler instead, which was the tempting fix:
 * the strip runs the full width of the page, so a cursor resting anywhere in the
 * middle of the screen passes over it during an ordinary scroll down the page.
 * Turning that into sideways movement stops the page for everyone, to help the
 * few who wanted the tags.
 */
function RailArrow({
  back = false,
  live,
  onClick,
}: {
  /** Points at the start of the strip rather than the end. */
  back?: boolean;
  /** There is something left in this direction. */
  live: boolean;
  onClick: () => void;
}) {
  const Glyph = back ? ChevronLeftIcon : ChevronRightIcon;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!live}
      /*
       * Hidden from assistive tech and skipped by Tab on purpose. Every chip is a
       * button already, and tabbing scrolls each one into view on the way past,
       * so a keyboard visitor has the whole strip without these — they would only
       * be two more stops in front of a list that can run to hundreds.
       */
      aria-hidden
      tabIndex={-1}
      className={cn(
        /*
         * Sized to the gutter it sits in, and bare — a bordered box out in the
         * page margin would read as a chip that had escaped the row. Only shown
         * from sm up, since below that the gutter is narrower than the button and
         * a phone swipes the strip anyway.
         */
        "hidden size-6 shrink-0 items-center justify-center text-fg-dim transition-all duration-200 sm:pointer-fine:flex",
        "hover:text-accent active:translate-y-px",
        // Left in place once spent rather than unmounted, so the strip does not
        // shift sideways by the width of the gutter at either end of its travel.
        !live && "invisible"
      )}
    >
      <Glyph className="size-4" />
    </button>
  );
}
