import { siteConfig } from "@/lib/config/site";
import type { BeatFileKind } from "@/lib/types";

/**
 * What a buyer's file is called, worked out from the beat rather than the upload.
 *
 * Whatever a file was called when it was uploaded is a working name — a DAW
 * bounce, a date, a take number. What lands in the buyer's downloads folder
 * should read the same for every beat and carry the credit, so the name is
 * rebuilt here from the beat's own title, tempo and key.
 */

/** Extension to use when the uploaded name has none to borrow. */
const fallbackExtensions: Record<BeatFileKind, string> = {
  mp3: "mp3",
  wav: "wav",
  stems: "zip",
  other: "",
};

/**
 * Reduces a written key to one token: "E minor" to "Em", "F# major" to "F#".
 *
 * Major is left unmarked because it is the assumption, which is how producers
 * write it. Anything that is not a plain major or minor — a mode, say — is kept
 * as typed, so nothing is silently thrown away.
 */
export function compactKey(raw: string): string {
  const key = raw.trim();
  const match = /^([a-g])\s*([#b♯♭]?)\s*(.*)$/i.exec(key);
  if (!match) return key.replace(/\s+/g, "");

  const [, note, accidental, quality] = match;
  const written = quality.toLowerCase().replace(/\./g, "");

  const suffix =
    written === "" || written.startsWith("maj")
      ? ""
      : /^min(or)?$|^m$/.test(written)
        ? "m"
        : ` ${quality.trim()}`;

  const sign = accidental.replace("♯", "#").replace("♭", "b");
  return `${note.toUpperCase()}${sign}${suffix}`;
}

/** Trims anything that upsets Windows, macOS or zip tooling. */
function safe(value: string): string {
  return value
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/^[\s.]+|[\s.]+$/g, "")
    .trim();
}

function extensionOf(uploadedName: string, kind: BeatFileKind): string {
  const found = /\.([a-z0-9]{1,8})$/i.exec(uploadedName.trim());
  return (found?.[1] ?? fallbackExtensions[kind]).toLowerCase();
}

export type NamedBeat = {
  title: string;
  bpm?: number | null;
  musicalKey?: string | null;
};

export type NamedFile = {
  /** The name the file was uploaded under; only its extension is kept. */
  filename: string;
  kind: BeatFileKind;
};

/**
 * `<title>_<bpm>_<key> [Prod. M3 Beatz].<ext>`
 *
 * A beat with no tempo or key recorded simply drops that part rather than
 * leaving a gap, so an incomplete beat still delivers a sensible name.
 */
export function deliverableName(beat: NamedBeat, file: NamedFile): string {
  const parts = [safe(beat.title) || "beat"];
  if (beat.bpm) parts.push(String(beat.bpm));
  if (beat.musicalKey?.trim()) parts.push(safe(compactKey(beat.musicalKey)));

  const extension = extensionOf(file.filename, file.kind);
  const stem = `${parts.join("_")} [Prod. ${safe(siteConfig.name)}]`;

  return extension ? `${stem}.${extension}` : stem;
}

/**
 * Names every file on one purchased license.
 *
 * Two files of the same type under one tier — two versions of a mix, say — would
 * otherwise be handed over under the same name, so repeats are numbered. The
 * first of a name is left clean, because that is the common case.
 */
export function deliverableNames(beat: NamedBeat, files: NamedFile[]): string[] {
  const used = new Map<string, number>();

  return files.map((file) => {
    const name = deliverableName(beat, file);
    const seen = used.get(name.toLowerCase()) ?? 0;
    used.set(name.toLowerCase(), seen + 1);
    if (seen === 0) return name;

    const dot = name.lastIndexOf(".");
    return dot > 0
      ? `${name.slice(0, dot)} (${seen + 1})${name.slice(dot)}`
      : `${name} (${seen + 1})`;
  });
}
