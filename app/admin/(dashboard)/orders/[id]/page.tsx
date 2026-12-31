import Link from "next/link";
import { notFound } from "next/navigation";
import { Pill } from "@/components/ui/Pill";
import { DisputeEvidence } from "@/components/admin/DisputeEvidence";
import { OrderActions } from "@/components/admin/OrderActions";
import { evidenceText, getOrderEvidence } from "@/lib/orders/evidence";
import { getAdminOrder } from "@/lib/orders/queries";
import { formatBytes, formatDateTime, formatPrice } from "@/lib/utils";

export default async function AdminOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [order, evidence] = await Promise.all([getAdminOrder(id), getOrderEvidence(id)]);
  if (!order) notFound();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex-1">
          <Link href="/admin/orders" className="text-xs text-fg-dim hover:text-fg-muted">
            &larr; Orders
          </Link>
          <h1 className="mt-1 font-mono text-lg font-semibold">{order.orderNumber}</h1>
          <p className="text-xs text-fg-dim">{formatDateTime(order.createdAt)}</p>
        </div>
        <Pill
          tone={order.status === "paid" ? "mint" : order.status === "pending" ? "warn" : "danger"}
        >
          {order.status}
        </Pill>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Items</h2>
          <ul className="space-y-3">
            {order.items.map((item) => (
              <li key={item.id} className="surface-card p-4">
                <div className="flex flex-wrap items-baseline gap-2">
                  <p className="flex-1 text-sm font-medium text-fg">{item.beatTitle}</p>
                  <p className="text-sm text-fg-muted">{formatPrice(item.unitPriceCents)}</p>
                </div>
                <p className="mt-0.5 text-xs text-fg-dim">
                  {item.licenseName} · /beats/{item.beatSlug}
                </p>

                <div className="mt-3 border-t border-line pt-3">
                  <p className="mb-1.5 text-xs font-medium text-fg-muted">Files delivered</p>
                  {item.files.length === 0 ? (
                    <p className="text-xs text-danger">
                      No files were attached to this item. Check the tier configuration.
                    </p>
                  ) : (
                    <ul className="space-y-1">
                      {item.files.map((file) => (
                        <li
                          key={file.path}
                          className="flex items-center gap-2 text-xs text-fg-dim"
                        >
                          <span className="rounded bg-surface-2 px-1.5 py-0.5 uppercase">
                            {file.kind}
                          </span>
                          <span className="min-w-0 flex-1 truncate">{file.filename}</span>
                          <span>{formatBytes(file.sizeBytes)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <aside className="space-y-4">
          <OrderActions
            orderId={order.id}
            status={order.status}
            delivered={Boolean(order.deliveredAt)}
          />

          <section className="surface-card space-y-2 p-4 text-sm">
            <h2 className="text-sm font-semibold">Buyer</h2>
            <p className="break-all text-fg-muted">{order.customerEmail}</p>
            {order.customerName ? <p className="text-fg-muted">{order.customerName}</p> : null}
          </section>

          {evidence ? (
            <section className="surface-card space-y-2 p-4 text-sm">
              <h2 className="text-sm font-semibold">Agreement</h2>
              {evidence.acceptance.at ? (
                <dl className="space-y-1 text-xs text-fg-dim">
                  <div className="flex justify-between gap-2">
                    <dt>Terms</dt>
                    <dd className="text-fg-muted">{evidence.acceptance.version ?? "—"}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Accepted</dt>
                    <dd className="text-fg-muted">{formatDateTime(evidence.acceptance.at)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>From</dt>
                    <dd className="font-mono text-fg-muted">{evidence.acceptance.ip ?? "—"}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Downloads</dt>
                    <dd className="text-fg-muted">{evidence.downloadCount}</dd>
                  </div>
                </dl>
              ) : (
                <p className="text-xs text-fg-dim">
                  Placed before acceptance was recorded, so there is no signature to show for this
                  one.
                </p>
              )}
            </section>
          ) : null}

          {evidence ? <DisputeEvidence text={evidenceText(evidence)} /> : null}

          <section className="surface-card space-y-2 p-4 text-sm">
            <h2 className="text-sm font-semibold">Payment</h2>
            <dl className="space-y-1 text-xs text-fg-dim">
              <div className="flex justify-between gap-2">
                <dt>Total</dt>
                <dd className="text-fg-muted">{formatPrice(order.amountCents, order.currency)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Provider</dt>
                <dd className="text-fg-muted capitalize">{order.provider}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Paid</dt>
                <dd className="text-fg-muted">
                  {order.paidAt ? formatDateTime(order.paidAt) : "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Delivered</dt>
                <dd className="text-fg-muted">
                  {order.deliveredAt ? formatDateTime(order.deliveredAt) : "—"}
                </dd>
              </div>
              {order.providerRef ? (
                <div className="pt-1">
                  <dt>Reference</dt>
                  <dd className="mt-0.5 break-all font-mono text-[11px] text-fg-muted">
                    {order.providerRef}
                  </dd>
                </div>
              ) : null}
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}
