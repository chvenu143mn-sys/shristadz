import { DiscoverSkeleton } from "@/lib/ui/Skeleton";
import { colors } from "@/design-system";

export default function DiscoverLoading() {
  return (
    <div role="status" aria-label="Loading discover" style={{ minHeight: "100dvh", background: colors.bg }}>
      <DiscoverSkeleton />
    </div>
  );
}
