import { cn } from "@/utils/cn";
import "@/features/ui/ui.css";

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
      className={cn("ui-follow", following ? "ui-follow--on" : "ui-follow--off", className)}
    >
      {following ? "Following" : "Follow"}
    </button>
  );
}