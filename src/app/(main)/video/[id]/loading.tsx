import { Skeleton } from "@/lib/ui/Skeleton";
import { colors } from "@/design-system";

export default function VideoLoading() {
  return (
    <div role="status" aria-label="Loading video" style={{ position: "relative", height: "100dvh", width: "100%", background: colors.bg }}>
      <Skeleton className="absolute inset-0" rounded="rsm" />
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 30, display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12, padding: 16, paddingBottom: "calc(76px + env(safe-area-inset-bottom))" }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Skeleton width="38px" height="38px" rounded="full" />
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <Skeleton width="120px" height="14px" />
              <Skeleton width="80px" height="11px" />
            </div>
          </div>
          <Skeleton width="240px" height="14px" />
          <Skeleton width="200px" height="44px" rounded="rlg" />
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 20 }}>
          {[30, 28, 26, 27].map((s, i) => (
            <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
              <Skeleton width={`${s}px`} height={`${s}px`} rounded="full" />
              <Skeleton width="32px" height="10px" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
