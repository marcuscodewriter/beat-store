"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  manuallyFulfill,
  markRefunded,
  resendDelivery,
  type OrderActionResult,
} from "@/app/admin/actions/orders";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import type { OrderStatus } from "@/lib/types";

export function OrderActions({
  orderId,
  status,
  delivered,
}: {
  orderId: string;
  status: OrderStatus;
  delivered: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<OrderActionResult | null>(null);

  function run(action: () => Promise<OrderActionResult>, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setFeedback(null);
    startTransition(async () => {
      setFeedback(await action());
      router.refresh();
    });
  }

  return (
    <section className="surface-card space-y-3 p-4">
      <h2 className="text-sm font-semibold">Actions</h2>

      {status === "paid" ? (
        <Button
          variant="secondary"
          disabled={pending}
          className="w-full"
          onClick={() => run(() => resendDelivery(orderId))}
        >
          {pending ? <Spinner className="size-3.5" /> : null}
          {delivered ? "Resend download email" : "Send download email"}
        </Button>
      ) : (
        <Button
          disabled={pending}
          className="w-full"
          onClick={() =>
            run(
              () => manuallyFulfill(orderId),
              "Mark this order paid and email the files? Only do this if you have confirmed the payment in Stripe or PayPal."
            )
          }
        >
          {pending ? <Spinner className="size-3.5" /> : null}
          Fulfill manually
        </Button>
      )}

      {status === "paid" ? (
        <Button
          variant="danger"
          disabled={pending}
          className="w-full"
          onClick={() =>
            run(
              () => markRefunded(orderId),
              "Mark as refunded and revoke the download links? Refund the money in the provider dashboard separately."
            )
          }
        >
          Mark refunded
        </Button>
      ) : null}

      {feedback ? (
        <p className={feedback.ok ? "text-xs text-mint" : "text-xs text-danger"}>
          {feedback.message ?? feedback.error}
        </p>
      ) : null}

      <p className="text-xs text-fg-dim">
        Resending creates a brand new link. Older links for this order keep working until they
        expire.
      </p>
    </section>
  );
}
