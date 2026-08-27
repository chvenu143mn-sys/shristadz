import { DiscoverGridSkeleton } from "@/components/ui/Skeleton";

export default function TrendingLoading() {
  return (
    <div role="status" aria-label="Loading trending" style={{ minHeight: "100dvh", background: "#0B0D10" }}>
      <DiscoverGridSkeleton count={6} />
    </div>
  );
}
