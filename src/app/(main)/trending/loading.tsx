import { DiscoverGridSkeleton } from "@/lib/ui/Skeleton";
import { colors } from "@/design-system";

export default function TrendingLoading() {
  return (
    <div role="status" aria-label="Loading trending" style={{ minHeight: "100dvh", background: colors.bg }}>
      <DiscoverGridSkeleton count={6} />
    </div>
  );
}
