import { createHash, randomBytes } from "node:crypto";
import { createServiceClient } from "@/lib/supabase/service";
import { downloadConfig } from "@/lib/config/env";
import { parseFileSnapshots } from "@/lib/beats/mappers";
import { deliverableNames } from "@/lib/orders/filenames";
import type { Order, OrderFileSnapshot } from "@/lib/types";

/**
 * Emailed download links carry a random secret; only its SHA-256 is stored, so a
 * leaked database dump cannot be turned back into working download links.
 */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

export type MintOptions = {
  ttlHours?: number;
  maxUses?: number;
  /**
   * Retires links for this order that nobody has used yet.
   *
   * A token's secret cannot be recovered from its hash, so a replacement link
   * can never be the same string. Without this, a delivery email that fails and
   * is retried leaves a live link behind on every attempt and the download
   * budget quietly multiplies. A link that has already been used is left alone,
   * because somebody is holding it.
   */
  replaceUnused?: boolean;
};

export async function mintDownloadToken(
  orderId: string,
  options: MintOptions = {}
): Promise<string> {
  const supabase = createServiceClient();
  const token = generateToken();

  const ttlHours = options.ttlHours ?? downloadConfig.ttlHours;
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);

  if (options.replaceUnused) {
    await supabase
      .from("download_tokens")
      .update({ revoked_at: new Date().toISOString() })
      .eq("order_id", orderId)
      .eq("use_count", 0)
      .is("revoked_at", null);
  }

  const { error } = await supabase.from("download_tokens").insert({
    order_id: orderId,
    token_hash: hashToken(token),
    expires_at: expiresAt.toISOString(),
    max_uses: options.maxUses ?? downloadConfig.maxUses,
  });

  if (error) throw new Error(`Could not create a download link: ${error.message}`);
  return token;
}

/**
 * A purchased file, plus the name it is handed over under.
 *
 * `filename` is what it was uploaded as and stays on the snapshot as a record of
 * that; `downloadName` is what the buyer actually receives, rebuilt from the
 * beat so every delivery is named the same way.
 */
export type DeliverableFile = OrderFileSnapshot & { downloadName: string };

export type ResolvedDownload = {
  tokenId: string;
  order: Pick<Order, "id" | "orderNumber" | "customerEmail" | "customerName" | "createdAt">;
  items: Array<{
    id: string;
    beatTitle: string;
    beatSlug: string;
    licenseName: string;
    licenseTerms: string | null;
    files: DeliverableFile[];
  }>;
  expiresAt: string;
  remainingUses: number;
};

export type DownloadFailure =
  | "not-found"
  | "expired"
  | "revoked"
  | "exhausted"
  | "unpaid";

export async function resolveDownloadToken(
  token: string
): Promise<{ ok: true; data: ResolvedDownload } | { ok: false; reason: DownloadFailure }> {
  if (!token || token.length < 20) return { ok: false, reason: "not-found" };

  const supabase = createServiceClient();

  const { data: row } = await supabase
    .from("download_tokens")
    .select("*")
    .eq("token_hash", hashToken(token))
    .maybeSingle();

  if (!row) return { ok: false, reason: "not-found" };
  if (row.revoked_at) return { ok: false, reason: "revoked" };
  if (new Date(row.expires_at).getTime() < Date.now()) return { ok: false, reason: "expired" };
  if (row.use_count >= row.max_uses) return { ok: false, reason: "exhausted" };

  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, customer_email, customer_name, status, created_at")
    .eq("id", row.order_id)
    .maybeSingle();

  if (!order) return { ok: false, reason: "not-found" };
  if (order.status !== "paid") return { ok: false, reason: "unpaid" };

  const { data: items } = await supabase
    .from("order_items")
    .select("id, beat_id, beat_title, beat_slug, license_name, license_terms, files")
    .eq("order_id", order.id);

  /*
   * Tempo and key are read from the beat rather than the order, because they are
   * not part of what was sold — they only spell the file's name. An order whose
   * beat has since been deleted still delivers, under a name built from the
   * title alone.
   */
  const beatIds = [...new Set((items ?? []).map((item) => item.beat_id).filter(Boolean))];
  const { data: beatRows } = beatIds.length
    ? await supabase.from("beats").select("id, bpm, musical_key").in("id", beatIds as string[])
    : { data: [] };

  const beatsById = new Map((beatRows ?? []).map((beat) => [beat.id, beat]));

  return {
    ok: true,
    data: {
      tokenId: row.id,
      order: {
        id: order.id,
        orderNumber: order.order_number,
        customerEmail: order.customer_email,
        customerName: order.customer_name,
        createdAt: order.created_at,
      },
      items: (items ?? []).map((item) => {
        const files = parseFileSnapshots(item.files);
        const beat = item.beat_id ? beatsById.get(item.beat_id) : null;
        const names = deliverableNames(
          { title: item.beat_title, bpm: beat?.bpm, musicalKey: beat?.musical_key },
          files
        );

        return {
          id: item.id,
          beatTitle: item.beat_title,
          beatSlug: item.beat_slug,
          licenseName: item.license_name,
          licenseTerms: item.license_terms,
          files: files.map((file, index) => ({
            ...file,
            downloadName: names[index] ?? file.filename,
          })),
        };
      }),
      expiresAt: row.expires_at,
      remainingUses: row.max_uses - row.use_count,
    },
  };
}

/**
 * Spends one use of a link and logs what was delivered.
 *
 * Returns false when the budget is gone, which the caller must treat as a
 * refusal: the increment and the limit check happen in the same statement in
 * the database, so simultaneous downloads cannot each spend the last use.
 */
async function spendUse(
  tokenId: string,
  events: Array<{ orderItemId: string | null; filePath: string }>,
  ip: string | null,
  userAgent: string | null
): Promise<boolean> {
  const supabase = createServiceClient();

  const { data: remaining, error } = await supabase.rpc("consume_download_use", {
    target_token_id: tokenId,
  });

  if (error) {
    console.error("Could not spend a download use", error);
    return false;
  }
  if (remaining === null) return false;

  if (events.length > 0) {
    await supabase.from("download_events").insert(
      events.map((event) => ({
        token_id: tokenId,
        order_item_id: event.orderItemId,
        file_path: event.filePath,
        ip,
        user_agent: userAgent,
      }))
    );
  }

  return true;
}

/** Records a download against the token's usage budget. */
export function recordDownload(args: {
  tokenId: string;
  orderItemId: string | null;
  filePath: string;
  ip: string | null;
  userAgent: string | null;
}): Promise<boolean> {
  return spendUse(
    args.tokenId,
    [{ orderItemId: args.orderItemId, filePath: args.filePath }],
    args.ip,
    args.userAgent
  );
}

/**
 * Records a whole-order archive against the token's budget.
 *
 * One archive is one use however many files it holds, otherwise a three-beat
 * order would burn three of the buyer's downloads for a single click. Each file
 * still gets its own event row so the admin can see what was delivered.
 */
export function recordZipDownload(args: {
  tokenId: string;
  files: Array<{ orderItemId: string | null; filePath: string }>;
  ip: string | null;
  userAgent: string | null;
}): Promise<boolean> {
  return spendUse(args.tokenId, args.files, args.ip, args.userAgent);
}

/** Confirms a requested path was actually part of the order behind the token. */
export function findFileInOrder(data: ResolvedDownload, path: string) {
  for (const item of data.items) {
    const file = item.files.find((entry) => entry.path === path);
    if (file) return { item, file };
  }
  return null;
}
