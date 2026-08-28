import { cn } from "@/utils/cn";
import "@/features/ui/ui.css";
import { Skeleton } from "./Skeleton";

export function SearchRowsSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="space-y-2 px-4 pt-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex h-[72px] items-center gap-3">
          <Skeleton width="48px" height="48px" rounded="rsm" />
          <div className="flex-1 space-y-1.5">
            <Skeleton width="60%" height="14px" />
            <Skeleton width="40%" height="11px" />
          </div>
          <Skeleton width="64px" height="28px" rounded="full" />
        </div>
      ))}
    </div>
  );
}
