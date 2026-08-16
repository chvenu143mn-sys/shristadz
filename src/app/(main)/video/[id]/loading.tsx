import { Skeleton } from "@/components/ui/Skeleton";

export default function VideoLoading() {
  return (
    <div
      role="status"
      aria-label="Loading video"
      className="relative h-[100dvh] w-full bg-bg"
    >
      <Skeleton className="absolute inset-0" rounded="rsm" />
      <div className="absolute inset-x-0 bottom-0 z-chrome flex items-end justify-between gap-3 p-4 pb-[calc(76px+env(safe-area-inset-bottom))]">
        <div className="flex-1 space-y-3">
          <div className="flex items-center gap-2.5">
            <Skeleton width="38px" height="38px" rounded="full" />
            <div className="space-y-1.5">
              <Skeleton width="120px" height="14px" />
              <Skeleton width="80px" height="11px" />
            </div>
          </div>
          <Skeleton width="240px" height="14px" />
          <Skeleton width="200px" height="44px" rounded="rlg" />
        </div>
        <div className="flex flex-col items-center gap-5">
          {[30, 28, 26, 27].map((s, i) => (
            <div key={i} className="flex flex-col items-center gap-1.5">
              <Skeleton width={`${s}px`} height={`${s}px`} rounded="full" />
              <Skeleton width="32px" height="10px" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
