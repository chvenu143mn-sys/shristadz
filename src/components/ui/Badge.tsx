import { cn } from "@/utils/cn";

export function Divider({ className }: { className?: string }) {
  return <div className={cn("h-px w-full bg-line", className)} />;
}

type BadgeProps = {
  children: React.ReactNode;
  variant?: "default" | "accent" | "muted";
  className?: string;
};

export function Badge({ children, variant = "default", className }: BadgeProps) {
  const variants = {
    default: "bg-surface-2 text-ink border-line",
    accent: "bg-accent-soft text-accent border-transparent",
    muted: "bg-transparent text-ink-2 border-line",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-rsm border px-2 py-0.5 text-micro leading-5",
        variants[variant],
        className
      )}
    >
      {children}
    </span>
  );
}

export function VerifiedBadge({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-label="Verified"
      className="shrink-0"
    >
      <circle cx="12" cy="12" r="10" fill="#1DA1F2" />
      <path
        d="M7.5 12.2l2.8 2.8 5.2-5.2"
        stroke="#fff"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
