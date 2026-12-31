import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/app/admin/login/LoginForm";
import { LockIcon } from "@/components/icons";
import { siteConfig } from "@/lib/config/site";

export const metadata: Metadata = {
  title: "Studio sign in",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <Link
          href="/"
          className="mb-8 flex items-center justify-center gap-2 font-mono text-xs tracking-[0.32em] text-fg-dim uppercase transition-colors duration-200 hover:text-accent-soft"
        >
          {siteConfig.name}
        </Link>

        <div className="surface-card p-6 shadow-lift">
          <div className="mb-6 flex items-center gap-3">
            <span className="flex size-9 items-center justify-center border border-accent/40 bg-accent/10 text-accent">
              <LockIcon className="size-4" />
            </span>
            <div>
              <h1 className="font-mono text-sm tracking-[0.14em] uppercase">Studio sign in</h1>
              <p className="mt-0.5 text-xs text-fg-dim">Store management for the owner only.</p>
            </div>
          </div>

          <LoginForm next={next} />
        </div>
      </div>
    </div>
  );
}
