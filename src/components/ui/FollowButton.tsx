import { cn } from "@/utils/cn";

type FollowButtonProps = {
  following: boolean;
  onToggle: () => void;
  className?: string;
};

export function FollowButton({ following, onToggle, className }: FollowButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={following}
      onClick={onToggle}
      className={cn(
        "inline-flex h-9 items-center justify-center rounded-rmd px-4 text-label font-semibold transition-all duration-state ease-calm",
        following
          ? "border border-line bg-surface text-ink-2 hover:bg-surface-2"
          : "bg-accent text-accent-ink hover:bg-accent-hover",
        className
      )}
    >
      {following ? "Following" : "Follow"}
    </button>
  );
}