import { optionalEnv } from "@/lib/config/env";
import { siteConfig } from "@/lib/config/site";

/**
 * The details the terms, licence and privacy notice have to name to mean
 * anything: who the agreement is with, where to send a legal notice, and whose
 * law governs it.
 *
 * Kept in environment variables rather than written into the pages because they
 * are the parts nobody else can guess. A jurisdiction is what makes a
 * governing-law clause point somewhere, and an unenforceable choice of law is
 * worse than none: it invites an argument about which court hears a dispute
 * before anyone reaches the merits.
 *
 * Where a value is missing the pages say so in place, and the preflight check
 * refuses to call the store launch-ready. That is deliberate — a plausible
 * default here would read like a real answer while being wrong.
 */
export function getLegalConfig() {
  return {
    /** The person or company the buyer is contracting with. */
    entity: optionalEnv("LEGAL_ENTITY") ?? siteConfig.name,
    /** Where notices, complaints and data requests go. */
    contactEmail: optionalEnv("LEGAL_CONTACT_EMAIL") ?? optionalEnv("EMAIL_REPLY_TO") ?? null,
    /** e.g. "the State of Georgia, USA". Read straight into a sentence. */
    jurisdiction: optionalEnv("LEGAL_JURISDICTION") ?? null,
  };
}

export type LegalConfig = ReturnType<typeof getLegalConfig>;
