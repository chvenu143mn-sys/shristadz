import { DiscoverGridSkeleton } from "@/components/ui/Skeleton";

export default function TrendingLoading() {
  return (
    <div role="status" aria-label="Loading trending" style={{ minHeight: "100dvh", background: "#000000" }}>
      <DiscoverGridSkeleton count={6} />
    </div>
  );
}
