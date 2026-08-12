import { cn } from "@/utils/cn";
import { ChevronRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";

type SettingsRowProps = {
  icon?: LucideIcon;
  label: string;
  value?: string;
  onPress?: () => void;
  className?: string;
};

export function SettingsRow({ icon: Icon, label, value, onPress, className }: SettingsRowProps) {
  return (
    <button
      type="button"
      onClick={onPress}
      className={cn(
        "flex h-14 w-full items-center gap-3 rounded-rmd px-3 text-left transition-colors duration-state ease-calm hover:bg-surface-2",
        className
      )}
    >
      {Icon && (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-3 text-ink-2">
          <Icon size={18} />
        </span>
      )}
      <span className="flex-1 truncate text-body text-ink">{label}</span>
      {value && <span className="shrink-0 text-caption text-ink-3">{value}</span>}
      {onPress && <ChevronRight size={18} className="shrink-0 text-ink-3" />}
    </button>
  );
}