import { cn } from "@/utils/cn";
import "@/features/ui/ui.css";

type SkeletonProps = {
  className?: string;
  width?: string;
  height?: string;
  rounded?: "rsm" | "rmd" | "rlg" | "full";
};

export function Skeleton({ className, width, height, rounded = "rsm" }: SkeletonProps) {
  const r = { rsm: "8px", rmd: "12px", rlg: "16px", full: "999px" }[rounded];
  return <div className={cn("ui-skeleton", className)} style={{ width, height, borderRadius: r }} aria-hidden="true" />;
}
