import { cn } from "@/utils/cn";
import "@/features/ui/ui.css";
import { Skeleton } from "./Skeleton";

export function DiscoverSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="px-4 pt-2" role="status" aria-label="Loading discover">
      <div className="flex gap-2 pb-2">
        {[80, 96, 72, 88, 64].map((w, i) => (
          <Skeleton key={i} width={`${w}px`} height="32px" rounded="full" className="shrink-0" />
        ))}
      </div>
      <div className="flex gap-1 border-b border-line py-2">
        {[88, 104, 76, 80].map((w, i) => (
          <Skeleton key={i} width={`${w}px`} height="32px" rounded="full" className="shrink-0" />
        ))}
      </div>
      <section className="pt-4">
        <div className="flex h-10 items-center justify-between">
          <Skeleton width="150px" height="18px" />
          <Skeleton width="64px" height="14px" />
        </div>
        <div className="grid grid-cols-[2fr_1fr] gap-2">
          <div className="overflow-hidden rounded-rmd" style={{ aspectRatio: "3 / 4" }}>
            <Skeleton className="h-full w-full" rounded="rmd" />
          </div>
          <div className="flex flex-col gap-2">
            {[0, 1].map((i) => (
              <div key={i} className="flex-1 overflow-hidden rounded-rmd">
                <Skeleton className="h-full w-full" rounded="rmd" />
              </div>
            ))}
          </div>
        </div>
        <div className="mt-3 flex gap-2.5">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className={i < 2 ? "w-[30%] shrink-0 overflow-hidden rounded-rmd" : "w-[22%] shrink-0 overflow-hidden rounded-rmd"}
              style={{ aspectRatio: "3 / 4" }}
            >
              <Skeleton className="h-full w-full" rounded="rmd" />
            </div>
          ))}
        </div>
      </section>
      <section className="pt-7">
        <div className="flex h-10 items-center">
          <Skeleton width="120px" height="18px" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="overflow-hidden rounded-rmd border border-line bg-surface">
              <Skeleton className="aspect-square w-full" rounded="rsm" />
              <div className="space-y-1.5 p-2.5">
                <Skeleton width="90%" height="13px" />
                <Skeleton width="40%" height="13px" />
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="pt-7">
        <div className="pb-3">
          <Skeleton width="220px" height="24px" />
        </div>
        <div className="flex gap-3 pb-1">
          {[0, 1, 2].map((i) => (
            <div key={i} className="w-[150px] shrink-0 space-y-2 rounded-rmd border border-line bg-surface p-3">
              <Skeleton width="48px" height="48px" rounded="full" className="mx-auto" />
              <Skeleton width="80%" height="13px" className="mx-auto" />
              <Skeleton className="h-9 w-full" rounded="rmd" />
            </div>
          ))}
        </div>
      </section>
      <section className="pt-7">
        <div className="flex h-10 items-center">
          <Skeleton width="100px" height="18px" />
        </div>
        <div className="grid grid-cols-2 gap-3 pb-8">
          {Array.from({ length: Math.min(count, 4) }).map((_, i) => (
            <div key={i} className="overflow-hidden rounded-rmd" style={{ aspectRatio: "3 / 4" }}>
              <Skeleton className="h-full w-full" rounded="rmd" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
