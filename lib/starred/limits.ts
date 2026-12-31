/**
 * How many beats one browser may star.
 *
 * The list is sent to the server on every page of the starred view, and it is
 * what the search runs against, so it cannot be unbounded. High enough that
 * nobody collecting beats will meet it; low enough that the request stays small.
 * Past the cap the oldest star is dropped.
 */
export const STARRED_MAX = 300;
