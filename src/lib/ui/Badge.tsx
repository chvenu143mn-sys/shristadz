import { cn } from "@/utils/cn";
import "@/features/ui/ui.css";
import { colors } from "@/design-system";

export function Divider({ className }: { className?: string }) {
  return <div className={cn("ui-root", className)} style={{ height: 1, background: "rgba(255,255,255,.08)", width: "100%" }} />;
}

type BadgeProps = {
  children: React.ReactNode;
  variant?: "default" | "muted";
  className?: string;
};

export function Badge({ children, variant = "default", className }: BadgeProps) {
  return (
    <span className={cn("ui-badge", variant === "muted" && "ui-badge--muted", className)}>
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
      className="shrink-0 text-verified"
    >
      <circle cx="12" cy="12" r="10" fill="currentColor" />
      <path
        d="M7.5 12.2l2.8 2.8 5.2-5.2"
        stroke={colors.ink}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
