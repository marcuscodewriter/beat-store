"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { createServerSupabase } from "@/lib/supabase/server";
import { HERO_KEY } from "@/lib/settings/queries";

const heroSchema = z.object({
  eyebrow: z.string().trim().max(80),
  title: z.string().trim().min(1, "The headline cannot be empty").max(120),
  subtitle: z.string().trim().max(400),
});

export type HeroInput = z.input<typeof heroSchema>;

export async function saveHero(input: HeroInput): Promise<{ ok: boolean; error?: string }> {
  await requireAdmin();

  const parsed = heroSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the hero copy" };
  }

  const supabase = await createServerSupabase();
  const { error } = await supabase
    .from("site_settings")
    .upsert({ key: HERO_KEY, value: parsed.data }, { onConflict: "key" });

  if (error) return { ok: false, error: error.message };

  revalidatePath("/");
  revalidatePath("/admin/settings");
  return { ok: true };
}
