import { DiscoverGridSkeleton } from "@/components/ui/Skeleton";

export default function TrendingLoading() {
  return (
    <div role="status" aria-label="Loading trending" className="min-h-[100dvh] bg-bg">
      <DiscoverGridSkeleton count={6} />
    </div>
  );
}
