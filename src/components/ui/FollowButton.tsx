import { cn } from "@/utils/cn";
import { haptics } from "@/lib/haptics";
import "@/features/ui/ui.css";
import "@/features/native/native.css";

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
      onClick={() => {
        haptics.toggle();
        onToggle();
      }}
      className={cn("ui-follow ntv-pressable ntv-pressable-sm", following ? "ui-follow--on" : "ui-follow--off", className)}
    >
      <span key={following ? "on" : "off"} className="ntv-crossfade">
        {following ? "Following" : "Follow"}
      </span>
    </button>
  );
}