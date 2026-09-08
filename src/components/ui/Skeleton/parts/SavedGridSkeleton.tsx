import { cn } from "@/utils/cn";
import "@/features/ui/ui.css";
import { Skeleton } from "./Skeleton";

export function SavedGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-3 gap-1.5 px-4 pt-2 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="aspect-[9/14] rounded-rmd bg-surface-2">
          <Skeleton className="h-[140px] w-full" rounded="rmd" />
          <div className="space-y-1.5 p-2">
            <Skeleton width="80%" height="12px" />
            <Skeleton width="50%" height="10px" />
          </div>
        </div>
      ))}
    </div>
  );
}
