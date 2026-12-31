import type { Metadata } from "next";
import { CartView } from "@/components/cart/CartView";
import { readRememberedBuyer } from "@/lib/checkout/buyer";
import { listAvailableProviders } from "@/lib/payments";

export const metadata: Metadata = {
  title: "Cart",
  robots: { index: false, follow: false },
};

export default async function CartPage({
  searchParams,
}: {
  searchParams: Promise<{ cancelled?: string }>;
}) {
  const { cancelled } = await searchParams;
  const providers = listAvailableProviders();
  const buyer = await readRememberedBuyer();

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12">
      <h1 className="font-mono text-2xl font-bold tracking-[0.08em] uppercase sm:text-3xl">Cart</h1>

      <div className="mt-6">
        <CartView
          providers={providers}
          cancelled={Boolean(cancelled)}
          defaultEmail={buyer.email}
          defaultName={buyer.name}
        />
      </div>
    </div>
  );
}
