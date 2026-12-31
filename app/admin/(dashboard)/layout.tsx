import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { signOutAction } from "@/app/admin/actions/auth";
import { AdminNav } from "@/components/admin/AdminNav";
import { siteConfig } from "@/lib/config/site";

export const metadata: Metadata = {
  title: "Studio",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // The proxy redirect is a convenience; this is the actual gate.
  const admin = await requireAdmin();

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-line bg-ink/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-2.5 sm:gap-x-6 sm:gap-y-3 sm:py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/admin" className="group flex min-w-0 items-center gap-2.5">
              <span className="flex size-7 shrink-0 items-center justify-center border border-accent/50 bg-accent/10 font-mono text-[10px] font-bold text-accent transition-all duration-300 group-hover:shadow-glow">
                S
              </span>
              <span className="truncate font-mono text-[0.8125rem] tracking-[0.16em] uppercase sm:text-sm sm:tracking-[0.22em]">
                {siteConfig.name} <span className="text-accent">Studio</span>
              </span>
            </Link>
          </div>

          {/* Nav last on small screens so it takes a full row of its own. */}
          <div className="order-3 w-full sm:order-none sm:w-auto">
            <AdminNav />
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-3 font-mono text-[0.6875rem] tracking-[0.1em] text-fg-dim sm:order-3">
            <Link
              href="/"
              className="uppercase transition-colors duration-200 hover:text-accent-soft"
            >
              View store
            </Link>
            <span className="hidden sm:inline">{admin.email}</span>
            <form action={signOutAction}>
              <button
                type="submit"
                className="border border-line px-3 py-1.5 uppercase transition-all duration-200 hover:border-danger/50 hover:text-danger active:translate-y-px"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
