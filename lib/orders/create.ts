import { createServiceClient } from "@/lib/supabase/service";
import { dedupeByBeat, type CartRequestItem } from "@/lib/cart/resolve";
import type { OrderFileSnapshot, PaymentProvider } from "@/lib/types";

export type PendingOrderLine = {
  beatSlug: string;
  beatTitle: string;
  licenseName: string;
  amountCents: number;
  coverPath: string | null;
};

export type PendingOrder = {
  id: string;
  orderNumber: string;
  amountCents: number;
  currency: string;
  lines: PendingOrderLine[];
};

type CreateArgs = {
  items: CartRequestItem[];
  email: string;
  name: string | null;
  provider: PaymentProvider;
  /**
   * The buyer's acceptance of the licence and terms, taken at the moment they
   * pressed pay. Required, because a licence nobody can show was agreed to is a
   * licence that is awkward to enforce and useless as an answer to a chargeback.
   */
  acceptance: {
    version: string;
    ip: string;
    userAgent: string | null;
  };
};

export type CreateOrderResult =
  | { ok: true; order: PendingOrder }
  | { ok: false; error: string };

type PreparedItem = {
  beatId: string;
  beatSlug: string;
  beatTitle: string;
  coverPath: string | null;
  licenseId: string;
  licenseTypeId: string;
  licenseName: string;
  licenseTerms: string | null;
  priceCents: number;
  currency: string;
  isExclusive: boolean;
  files: OrderFileSnapshot[];
};

/**
 * How long a buyer keeps the sole right to complete an exclusive purchase.
 *
 * Enough to finish a checkout that is already open, and short enough that an
 * abandoned one barely takes the beat off the market. A buyer who is slower than
 * this and still pays is not turned away: the hold only gates who may *start*
 * paying, and fulfilment honours whoever's payment actually clears first.
 */
const EXCLUSIVE_HOLD_MINUTES = 3;

/**
 * Creates the pending order.
 *
 * Prices, license terms and the file list are all resolved from the database
 * here rather than taken from the request, so a tampered client cannot pick its
 * own price or receive files it did not buy. The files are snapshotted onto each
 * order item so later edits to a beat never change what was sold.
 *
 * Every lookup is batched, so a twenty-beat cart costs the same handful of
 * queries as a single beat.
 */
export async function createPendingOrder({
  items,
  email,
  name,
  provider,
  acceptance,
}: CreateArgs): Promise<CreateOrderResult> {
  const wanted = dedupeByBeat(items);
  if (wanted.length === 0) return { ok: false, error: "Your cart is empty." };

  const supabase = createServiceClient();

  const { data: beatRows } = await supabase
    .from("beats")
    .select("id, title, slug, currency, status, sold_exclusive_at, cover_path")
    .in("slug", wanted.map((item) => item.beatSlug));

  const beatsBySlug = new Map((beatRows ?? []).map((beat) => [beat.slug, beat]));

  const { data: licenseRows } = await supabase
    .from("beat_licenses")
    .select("id, beat_id, price_cents, license_type_id, is_active")
    .in("id", wanted.map((item) => item.licenseId));

  const licensesById = new Map((licenseRows ?? []).map((license) => [license.id, license]));

  const typeIds = [...new Set((licenseRows ?? []).map((license) => license.license_type_id))];
  const { data: typeRows } = typeIds.length
    ? await supabase
        .from("license_types")
        .select("id, name, terms, is_exclusive, is_active")
        .in("id", typeIds)
    : { data: [] };

  const typesById = new Map((typeRows ?? []).map((type) => [type.id, type]));

  const { data: licenseFileRows } = await supabase
    .from("beat_license_files")
    .select("beat_license_id, beat_file_id")
    .in("beat_license_id", wanted.map((item) => item.licenseId));

  const fileIds = [...new Set((licenseFileRows ?? []).map((row) => row.beat_file_id))];
  const { data: fileRows } = fileIds.length
    ? await supabase
        .from("beat_files")
        .select("id, storage_path, filename, kind, size_bytes")
        .in("id", fileIds)
    : { data: [] };

  const filesById = new Map((fileRows ?? []).map((file) => [file.id, file]));
  const fileIdsByLicense = new Map<string, string[]>();
  for (const row of licenseFileRows ?? []) {
    const existing = fileIdsByLicense.get(row.beat_license_id);
    if (existing) existing.push(row.beat_file_id);
    else fileIdsByLicense.set(row.beat_license_id, [row.beat_file_id]);
  }

  const prepared: PreparedItem[] = [];

  for (const item of wanted) {
    const beat = beatsBySlug.get(item.beatSlug);
    if (!beat || beat.status !== "published") {
      return { ok: false, error: "One of those beats is not available any more." };
    }

    if (beat.sold_exclusive_at) {
      return { ok: false, error: `“${beat.title}” has been sold exclusively.` };
    }

    const license = licensesById.get(item.licenseId);
    if (!license?.is_active || license.beat_id !== beat.id) {
      return { ok: false, error: `That license is no longer offered for “${beat.title}”.` };
    }

    const licenseType = typesById.get(license.license_type_id);
    if (!licenseType?.is_active) {
      return { ok: false, error: `That license is no longer offered for “${beat.title}”.` };
    }

    const files = (fileIdsByLicense.get(license.id) ?? []).flatMap((id) => {
      const file = filesById.get(id);
      return file
        ? [
            {
              path: file.storage_path,
              filename: file.filename,
              kind: file.kind,
              sizeBytes: file.size_bytes,
            } satisfies OrderFileSnapshot,
          ]
        : [];
    });

    if (files.length === 0) {
      return {
        ok: false,
        error: `“${beat.title}” has no files attached to that tier yet. Please try another.`,
      };
    }

    prepared.push({
      beatId: beat.id,
      beatSlug: beat.slug,
      beatTitle: beat.title,
      coverPath: beat.cover_path,
      licenseId: license.id,
      licenseTypeId: licenseType.id,
      licenseName: licenseType.name,
      licenseTerms: licenseType.terms,
      priceCents: license.price_cents,
      currency: beat.currency,
      isExclusive: licenseType.is_exclusive,
      files,
    });
  }

  const currency = prepared[0]?.currency ?? "USD";
  if (prepared.some((item) => item.currency !== currency)) {
    return {
      ok: false,
      error: "Those beats are priced in different currencies and have to be bought separately.",
    };
  }

  const amountCents = prepared.reduce((total, item) => total + item.priceCents, 0);

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .insert({
      customer_email: email,
      customer_name: name,
      amount_cents: amountCents,
      currency,
      provider,
      status: "pending",
      terms_version: acceptance.version,
      terms_accepted_at: new Date().toISOString(),
      terms_accepted_ip: acceptance.ip,
      terms_accepted_user_agent: acceptance.userAgent?.slice(0, 400) ?? null,
      metadata: {
        items: prepared.map((item) => ({
          beatSlug: item.beatSlug,
          licenseId: item.licenseId,
        })),
      },
    })
    .select("id, order_number")
    .single();

  if (orderError || !order) {
    return { ok: false, error: "Could not start the order. Please try again." };
  }

  const { error: itemError } = await supabase.from("order_items").insert(
    prepared.map((item) => ({
      order_id: order.id,
      beat_id: item.beatId,
      beat_license_id: item.licenseId,
      license_type_id: item.licenseTypeId,
      beat_title: item.beatTitle,
      beat_slug: item.beatSlug,
      license_name: item.licenseName,
      license_terms: item.licenseTerms,
      unit_price_cents: item.priceCents,
      files: item.files,
    }))
  );

  if (itemError) {
    return { ok: false, error: "Could not start the order. Please try again." };
  }

  /*
   * An exclusive can only be sold once, so the buyer takes the beat off the
   * market for the length of the checkout. Without this both buyers would be
   * charged and only one could be served, since the sold flag is not stamped
   * until the payment clears.
   */
  for (const item of prepared.filter((entry) => entry.isExclusive)) {
    const { data: reserved, error: reserveError } = await supabase.rpc("reserve_exclusive", {
      target_beat_id: item.beatId,
      holder_order_id: order.id,
      hold_minutes: EXCLUSIVE_HOLD_MINUTES,
    });

    if (reserveError || !reserved) {
      await supabase.from("orders").delete().eq("id", order.id);
      return {
        ok: false,
        error: reserveError
          ? "Could not start the order. Please try again."
          : `Somebody is checking out with the exclusive rights to “${item.beatTitle}” right now. Try again in a few minutes.`,
      };
    }
  }

  // Kept for a future mailing list; consent is not implied by a purchase.
  await supabase
    .from("subscribers")
    .upsert({ email, source: "checkout", marketing_consent: false }, { onConflict: "email" });

  return {
    ok: true,
    order: {
      id: order.id,
      orderNumber: order.order_number,
      amountCents,
      currency,
      lines: prepared.map((item) => ({
        beatSlug: item.beatSlug,
        beatTitle: item.beatTitle,
        licenseName: item.licenseName,
        amountCents: item.priceCents,
        coverPath: item.coverPath,
      })),
    },
  };
}
