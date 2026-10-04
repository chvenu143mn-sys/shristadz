import { cn } from "@/utils/cn";

type StatusBadgeProps = {
  status: string;
  className?: string;
};

const tones: Record<string, string> = {
  active: "bg-emerald-400/10 text-emerald-400",
  published: "bg-emerald-400/10 text-emerald-400",
  resolved: "bg-emerald-400/10 text-emerald-400",
  approved: "bg-emerald-400/10 text-emerald-400",
  confirmed: "bg-emerald-400/10 text-emerald-400",
  paid: "bg-emerald-400/10 text-emerald-400",
  open: "bg-amber-400/10 text-amber-400",
  flagged: "bg-amber-400/10 text-amber-400",
  pending: "bg-amber-400/10 text-amber-400",
  pending_review: "bg-amber-400/10 text-amber-400",
  draft: "bg-white/8 text-ink-3",
  expired: "bg-white/8 text-ink-3",
  archived: "bg-white/8 text-ink-3",
  in_review: "bg-amber-400/10 text-amber-400",
  escalated: "bg-like/10 text-like",
  suspended: "bg-like/10 text-like",
  removed: "bg-like/10 text-like",
  deleted: "bg-like/10 text-like",
  rejected: "bg-like/10 text-like",
  reversed: "bg-like/10 text-like",
  dismissed: "bg-white/8 text-ink-3",
  high: "bg-like/10 text-like",
  medium: "bg-amber-400/10 text-amber-400",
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
