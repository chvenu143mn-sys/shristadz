const tones: Record<string, string> = {
  high: "bg-like/10 text-like",
  medium: "bg-amber-400/10 text-amber-400",
  low: "bg-white/8 text-ink-3",
};

export function PriorityBadge({ level = "high" }: { level?: "high" | "medium" | "low" }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-micro font-medium ${tones[level]}`}>
      Priority
    </span>
  );
}
