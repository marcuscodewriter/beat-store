import { ButtonLink } from "@/components/ui/Button";

export default function StoreNotFound() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-24 text-center sm:px-6">
      <p className="label-mono text-accent">Error 404</p>
      <h1 className="mt-4 font-mono text-2xl font-bold tracking-[0.04em] uppercase sm:text-3xl">
        <span className="caret">Nothing playing here</span>
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-fg-muted">
        This beat may have been unpublished, renamed, or sold exclusively. Everything currently
        available is in the catalog.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <ButtonLink href="/">Browse beats</ButtonLink>
        <ButtonLink href="/orders/lookup" variant="outline">
          Find my downloads
        </ButtonLink>
      </div>
    </div>
  );
}
