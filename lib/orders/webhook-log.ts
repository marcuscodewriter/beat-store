import { createServiceClient } from "@/lib/supabase/service";
import type { Json, PaymentProvider } from "@/lib/supabase/database.types";

/**
 * Idempotency guard for webhooks.
 *
 * Both providers retry aggressively and can deliver the same event more than
 * once. The unique (provider, event_id) constraint means only the first claim
 * succeeds, so fulfilment runs exactly once per event even if two deliveries
 * arrive concurrently.
 */
export async function claimWebhookEvent(args: {
  provider: PaymentProvider;
  eventId: string;
  eventType: string;
  payload?: Json;
}): Promise<{ claimed: boolean }> {
  const supabase = createServiceClient();

  const { error } = await supabase.from("webhook_events").insert({
    provider: args.provider,
    event_id: args.eventId,
    event_type: args.eventType,
    payload: args.payload ?? null,
  });

  if (error) {
    // 23505: already recorded, so another delivery of this event won the race.
    if (error.code === "23505") return { claimed: false };
    throw new Error(`Could not record webhook event: ${error.message}`);
  }

  return { claimed: true };
}

export async function finishWebhookEvent(
  provider: PaymentProvider,
  eventId: string,
  error?: string
) {
  const supabase = createServiceClient();
  await supabase
    .from("webhook_events")
    .update({ processed_at: new Date().toISOString(), error: error ?? null })
    .eq("provider", provider)
    .eq("event_id", eventId);
}

/**
 * Releases the claim so a retry can be processed again. Used when handling
 * failed part-way through, since a stuck claim would silently drop the order.
 */
export async function releaseWebhookEvent(provider: PaymentProvider, eventId: string) {
  const supabase = createServiceClient();
  await supabase
    .from("webhook_events")
    .delete()
    .eq("provider", provider)
    .eq("event_id", eventId);
}
