import { Skeleton, SkeletonRows } from "@/components/admin/Skeleton";

/**
 * Panel-level loading affordance. SPA navigation between admin routes used to
 * show nothing at all until the destination's data resolved, so clicks felt
 * dropped. This is a static skeleton (no data, safe to prefetch) built from the
 * same primitives the in-page loading states use, so route and data loads look
 * like one system.
 */
export default function PanelLoading() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2" aria-hidden="true">
        <Skeleton className="h-7 w-48 rounded-rmd" />
        <Skeleton className="h-4 w-72" />
      </div>
      <SkeletonRows label="Loading page…" rows={6} />
    </div>
  );
}
