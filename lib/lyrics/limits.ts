/**
 * Ceilings on what a visitor's notes can grow to.
 *
 * Notes live in the browser's own storage, which is a shared ~5MB per origin for
 * everything this site keeps — the cart and terms acceptance included. Left
 * uncapped, one pasted novel could fill it and start breaking writes elsewhere,
 * so both the length of a note and the number of them are bounded well inside
 * that budget.
 */
export const LYRICS_MAX_CHARS = 10_000;

/** Oldest notes are dropped first once this many beats have one. */
export const LYRICS_MAX_NOTES = 200;
