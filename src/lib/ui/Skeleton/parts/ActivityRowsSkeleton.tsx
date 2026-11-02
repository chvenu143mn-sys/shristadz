import { cn } from "@/utils/cn";
import "@/features/ui/ui.css";
import { Skeleton } from "./Skeleton";

export function ActivityRowsSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="space-y-2 px-4 pt-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex h-[64px] items-center gap-3">
          <Skeleton width="40px" height="40px" rounded="full" />
          <div className="flex-1 space-y-1.5">
            <Skeleton width="70%" height="13px" />
            <Skeleton width="45%" height="11px" />
          </div>
          <Skeleton width="40px" height="40px" rounded="rsm" />
        </div>
      ))}
    </div>
  );
}
