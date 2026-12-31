import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { EmptyState, StatCard } from "@/components/admin/StatCard";
import { getDashboardStats, listOrders } from "@/lib/orders/queries";
import { formatDateTime, formatPrice } from "@/lib/utils";

export default async function AdminOverviewPage() {
  const [stats, orders] = await Promise.all([getDashboardStats(), listOrders(8)]);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h1 className="text-lg font-bold tracking-[0.12em] uppercase">Overview</h1>
          <p className="text-xs text-fg-dim">
            {stats.publishedBeats} live · {stats.draftBeats} draft
          </p>
        </div>
        <ButtonLink href="/admin/beats/new">Upload a beat</ButtonLink>
      </div>

      {stats.unavailable ? (
        <p className="surface-card border-warn/40 bg-warn/[0.04] px-4 py-3 text-sm text-warn">
          {stats.unavailable}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Revenue (all time)"
          value={formatPrice(stats.revenueCents)}
          detail={`${stats.paidOrders} paid order${stats.paidOrders === 1 ? "" : "s"}`}
        />
        <StatCard
          label="Revenue (30 days)"
          value={formatPrice(stats.revenue30dCents)}
        />
        <StatCard
          label="Plays"
          value={stats.totalPlays.toLocaleString("en-US")}
          detail="Preview starts across the store"
        />
        <StatCard
          label="Awaiting payment"
          value={stats.pendingOrders}
          detail="Checkouts started but not completed"
        />
      </div>

      <p className="text-xs text-fg-dim">
        Which beats those plays turned into sales is on{" "}
        <Link href="/admin/analytics" className="text-accent-soft hover:underline">
          Analytics
        </Link>
        .
      </p>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Recent orders</h2>
          <Link href="/admin/orders" className="text-xs text-accent-soft hover:underline">
            All orders
          </Link>
        </div>

        {orders.length === 0 ? (
          <EmptyState
            title="No orders yet"
            description="Once a beat sells, the order and its delivery status show up here."
          />
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-card border border-line">
            {orders.map((order) => (
              <li key={order.id}>
                <Link
                  href={`/admin/orders/${order.id}`}
                  className="flex flex-wrap items-center gap-3 bg-surface px-4 py-3 transition-colors hover:bg-surface-2"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-fg">
                      {order.items[0]?.beatTitle ?? "—"}
                      {order.items.length > 1 ? ` +${order.items.length - 1}` : ""}
                    </span>
                    <span className="block truncate text-xs text-fg-dim">
                      {order.customerEmail} · {formatDateTime(order.createdAt)}
                    </span>
                  </span>
                  <span className="text-sm text-fg-muted">{formatPrice(order.amountCents)}</span>
                  <Pill
                    tone={
                      order.status === "paid"
                        ? "mint"
                        : order.status === "pending"
                          ? "warn"
                          : "danger"
                    }
                  >
                    {order.status}
                  </Pill>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {stats.topBeats.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Most played</h2>
          <ul className="divide-y divide-line overflow-hidden rounded-card border border-line">
            {stats.topBeats.map((beat) => (
              <li
                key={beat.slug}
                className="flex items-center gap-3 bg-surface px-4 py-2.5 text-sm"
              >
                <span className="min-w-0 flex-1 truncate">{beat.title}</span>
                <span className="text-xs text-fg-dim">
                  {beat.playCount.toLocaleString("en-US")} plays
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
