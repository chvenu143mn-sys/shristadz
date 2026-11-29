export default function PanelNotFound() {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-3 text-center">
      <p className="text-micro font-semibold uppercase tracking-wide text-ink-3">404</p>
      <h1 className="text-headline font-bold text-ink">This screen doesn&rsquo;t exist</h1>
      <p className="max-w-[380px] text-label text-ink-2">
        The route may have been renamed or the record was removed. Nothing is broken — use the
        sidebar, or head back to the dashboard.
      </p>
      <a
        href="/dashboard"
        className="mt-2 inline-flex h-9 items-center justify-center rounded-full bg-accent px-4 text-label font-semibold text-accent-ink transition-colors hover:brightness-110"
      >
        Back to dashboard
      </a>
    </div>
  );
}
