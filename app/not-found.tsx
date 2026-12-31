import { ButtonLink } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <p className="label-mono text-accent">Error 404</p>
      <h1 className="mt-4 font-mono text-2xl font-bold tracking-[0.04em] uppercase sm:text-4xl">
        <span className="caret">Nothing playing here</span>
      </h1>
      <p className="mt-3 max-w-sm text-sm leading-relaxed text-fg-muted">
        This page moved, or the beat was unpublished or sold exclusively. The catalog has plenty
        more.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <ButtonLink href="/">Browse beats</ButtonLink>
        <ButtonLink href="/orders/lookup" variant="outline">
          Find my downloads
        </ButtonLink>
      </div>
    </main>
  );
}
