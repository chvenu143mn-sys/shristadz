import { DiscoverSkeleton } from "@/components/ui/Skeleton";

export default function DiscoverLoading() {
  return (
    <div role="status" aria-label="Loading discover" style={{ minHeight: "100dvh", background: "#0B0D10" }}>
      <DiscoverSkeleton />
    </div>
  );
}
