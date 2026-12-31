/**
 * The version of the terms and licence currently published.
 *
 * One constant shared by the door gate, the checkout agreement, the legal pages
 * and the acceptance recorded against every order, so all five are talking about
 * the same document. Raising it re-asks every visitor to agree, and makes older
 * orders continue to point at the wording that was actually shown to them.
 *
 * Bump it whenever the terms or the licence change in a way that alters what a
 * buyer is agreeing to. Do not bump it for a typo.
 */
export const TERMS_VERSION = "2026-08";

/** How that version is written where a person will read it. */
export const TERMS_UPDATED = "August 2026";
