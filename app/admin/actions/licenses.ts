"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { createServerSupabase } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils";

const schema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Name the tier").max(80),
  summary: z.string().trim().max(200).nullable(),
  terms: z.string().trim().max(20000).nullable(),
  defaultPriceCents: z.number().int().min(0).max(10_000_000),
  isExclusive: z.boolean(),
  isActive: z.boolean(),
  sortOrder: z.number().int().min(0).max(1000),
});

export type LicenseTypeInput = z.input<typeof schema>;

export async function saveLicenseType(
  input: LicenseTypeInput
): Promise<{ ok: boolean; error?: string }> {
  await requireAdmin();

  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the tier details" };
  }
  const tier = parsed.data;

  const supabase = await createServerSupabase();

  const row = {
    name: tier.name,
    summary: tier.summary,
    terms: tier.terms,
    default_price_cents: tier.defaultPriceCents,
    is_exclusive: tier.isExclusive,
    is_active: tier.isActive,
    sort_order: tier.sortOrder,
  };

  const { error } = tier.id
    ? await supabase.from("license_types").update(row).eq("id", tier.id)
    : await supabase.from("license_types").insert({ ...row, slug: slugify(tier.name) });

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "A tier with that name already exists." };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/licenses");
  revalidatePath("/licenses");
  revalidatePath("/");
  return { ok: true };
}
