import { stripeAdapter } from "@/lib/payments/stripe";
import { paypalAdapter } from "@/lib/payments/paypal";
import type { PaymentAdapter } from "@/lib/payments/types";
import type { PaymentProvider } from "@/lib/supabase/database.types";

const adapters: Record<PaymentProvider, PaymentAdapter> = {
  stripe: stripeAdapter,
  paypal: paypalAdapter,
};

export function getPaymentAdapter(provider: PaymentProvider): PaymentAdapter {
  return adapters[provider];
}

/** Only providers with credentials configured are offered at checkout. */
export function listAvailableProviders(): Array<{
  id: PaymentProvider;
  label: string;
}> {
  return Object.values(adapters)
    .filter((adapter) => adapter.isConfigured())
    .map((adapter) => ({ id: adapter.id, label: adapter.label }));
}
