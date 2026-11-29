/**
 * Panel-level loading affordance. SPA navigation between admin routes used to
 * show nothing at all until the destination's data resolved, so clicks felt
 * dropped. This is a static skeleton (no data, safe to prefetch).
 */
export default function PanelLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="flex flex-col gap-2">
        <div className="h-7 w-48 animate-pulse rounded-rsm bg-surface-2" />
        <div className="h-4 w-72 animate-pulse rounded-rsm bg-surface-2" />
      </div>
      <div className="flex flex-col gap-3">
        <div className="h-11 w-full animate-pulse rounded-rlg bg-surface" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-14 w-full animate-pulse rounded-rsm bg-surface" />
        ))}
      </div>
    </div>
  );
}
