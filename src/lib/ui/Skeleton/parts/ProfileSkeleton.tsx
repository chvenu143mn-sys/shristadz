import { cn } from "@/utils/cn";
import "@/features/ui/ui.css";
import { Skeleton } from "./Skeleton";

export function ProfileSkeleton() {
  return (
    <div className="px-4 pt-6">
      <div className="flex flex-col items-center">
        <Skeleton width="80px" height="80px" rounded="full" />
        <Skeleton width="140px" height="16px" className="mt-3" />
        <Skeleton width="100px" height="12px" className="mt-1.5" />
        <Skeleton width="220px" height="12px" className="mt-3" />
        <Skeleton width="180px" height="12px" className="mt-1.5" />
      </div>
      <div className="mt-5 flex justify-center gap-6">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col items-center gap-1">
            <Skeleton width="36px" height="16px" />
            <Skeleton width="48px" height="11px" />
          </div>
        ))}
      </div>
      <div className="mt-5 flex justify-center">
        <Skeleton width="64px" height="32px" rounded="full" />
      </div>
      <div className="mt-5 grid grid-cols-3 gap-0.5 lg:grid-cols-4">
        {Array.from({ length: 9 }).map((_, i) => (
          <Skeleton key={i} className="aspect-[3/4]" rounded="rsm" />
        ))}
      </div>
    </div>
  );
}
