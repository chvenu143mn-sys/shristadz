import { cn } from "@/utils/cn";
import "@/features/ui/ui.css";
import { Skeleton } from "./Skeleton";

export function SettingsListSkeleton() {
  return (
    <div className="space-y-4 px-4 pt-3">
      {[0, 1, 2].map((g) => (
        <div key={g} className="rounded-rmd bg-surface-2 p-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex h-[56px] items-center gap-3 px-2">
              <Skeleton width="40px" height="40px" rounded="rsm" />
              <Skeleton width="40%" height="14px" className="flex-1" />
              <Skeleton width="16px" height="16px" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
