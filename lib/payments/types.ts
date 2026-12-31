import type { PaymentProvider } from "@/lib/supabase/database.types";

export type CheckoutLineItem = {
  name: string;
  description?: string;
  amountCents: number;
  currency: string;
  imageUrl?: string | null;
};

export type CreateCheckoutArgs = {
  orderId: string;
  orderNumber: string;
  email: string;
  /** One entry per beat in the cart. Always at least one. */
  items: CheckoutLineItem[];
  /** Sum of the items, computed server-side from database prices. */
  amountCents: number;
  currency: string;
  successUrl: string;
  cancelUrl: string;
};

export type CheckoutSession = {
  /** Where the browser is sent to pay. */
  url: string;
  /** Provider-side id stored on the order so webhooks can find it again. */
  providerRef: string;
};

/**
 * Both providers are reached through this shape, which keeps the checkout route
 * provider-agnostic and makes adding another processor (a crypto gateway, say)
 * a matter of writing one adapter.
 */
export type PaymentAdapter = {
  id: PaymentProvider;
  label: string;
  isConfigured: () => boolean;
  createCheckout: (args: CreateCheckoutArgs) => Promise<CheckoutSession>;
};
