import Link from "next/link";
import { Pill } from "@/components/ui/Pill";
import { EmptyState } from "@/components/admin/StatCard";
import { listOrders } from "@/lib/orders/queries";
import { formatDateTime, formatPrice } from "@/lib/utils";
import type { OrderStatus } from "@/lib/types";

const statusTone: Record<OrderStatus, "mint" | "warn" | "danger" | "neutral"> = {
  paid: "mint",
  pending: "warn",
  failed: "danger",
  refunded: "neutral",
  expired: "neutral",
  disputed: "danger",
};

export default async function AdminOrdersPage() {
  const orders = await listOrders(200);
  const paid = orders.filter((order) => order.status === "paid");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-bold tracking-[0.12em] uppercase">Orders</h1>
        <p className="text-xs text-fg-dim">
          {paid.length} paid ·{" "}
          {formatPrice(paid.reduce((sum, order) => sum + order.amountCents, 0))} collected
        </p>
      </div>

      {orders.length === 0 ? (
        <EmptyState
          title="No orders yet"
          description="Every checkout appears here, including ones that were never completed."
        />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-card border border-line">
          {orders.map((order) => (
            <li key={order.id}>
              <Link
                href={`/admin/orders/${order.id}`}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-surface px-4 py-3 transition-colors hover:bg-surface-2"
              >
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm text-fg">
                      {order.items.map((item) => item.beatTitle).join(", ") || "—"}
                    </span>
                    <span className="font-mono text-[11px] text-fg-dim">{order.orderNumber}</span>
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-fg-dim">
                    {order.customerEmail} · {order.items[0]?.licenseName ?? "—"} ·{" "}
                    {formatDateTime(order.createdAt)}
                  </span>
                </span>

                <span className="text-xs uppercase tracking-wide text-fg-dim">
                  {order.provider}
                </span>
                <span className="text-sm text-fg-muted">{formatPrice(order.amountCents)}</span>
                <Pill tone={statusTone[order.status]}>{order.status}</Pill>
                {order.status === "paid" && !order.deliveredAt ? (
                  <Pill tone="danger">not delivered</Pill>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
