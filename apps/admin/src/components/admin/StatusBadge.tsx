import { cn } from "@/utils/cn";

type StatusBadgeProps = {
  status: string;
  className?: string;
};

const tones: Record<string, string> = {
  active: "bg-success/10 text-success",
  published: "bg-success/10 text-success",
  resolved: "bg-success/10 text-success",
  approved: "bg-success/10 text-success",
  confirmed: "bg-success/10 text-success",
  paid: "bg-success/10 text-success",
  open: "bg-warning/10 text-warning",
  flagged: "bg-warning/10 text-warning",
  pending: "bg-warning/10 text-warning",
  pending_review: "bg-warning/10 text-warning",
  draft: "bg-white/8 text-ink-3",
  expired: "bg-white/8 text-ink-3",
  archived: "bg-white/8 text-ink-3",
  in_review: "bg-warning/10 text-warning",
  escalated: "bg-like/10 text-error",
  suspended: "bg-like/10 text-error",
  removed: "bg-like/10 text-error",
  deleted: "bg-like/10 text-error",
  rejected: "bg-like/10 text-error",
  reversed: "bg-like/10 text-error",
  dismissed: "bg-white/8 text-ink-3",
  high: "bg-like/10 text-error",
  medium: "bg-warning/10 text-warning",
  low: "bg-white/8 text-ink-3",
};

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const tone = tones[status.toLowerCase()] ?? "bg-white/8 text-ink-2";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-micro font-medium capitalize",
        tone,
        className
      )}
    >
      {status}
    </span>
  );
}
