import { DiscoverGridSkeleton } from "@/components/ui/Skeleton";

export default function DiscoverLoading() {
  return (
    <div role="status" aria-label="Loading discover" className="min-h-[100dvh] bg-bg">
      <DiscoverGridSkeleton count={6} />
    </div>
  );
}
