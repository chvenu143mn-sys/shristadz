import { cn } from "@/utils/cn";
import { ChevronRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import "@/features/ui/ui.css";

type SettingsRowProps = {
  icon?: LucideIcon;
  label: string;
  value?: string;
  onPress?: () => void;
  className?: string;
};

export function SettingsRow({ icon: Icon, label, value, onPress, className }: SettingsRowProps) {
  return (
    <button type="button" onClick={onPress} className={cn("ui-settingsrow", className)}>
      {Icon && (
        <span className="ui-settingsrow-icon">
          <Icon size={18} />
        </span>
      )}
      <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 15, color: "#F4F5F7" }}>{label}</span>
      {value && <span style={{ flexShrink: 0, fontSize: 12, color: "rgba(244,245,247,.46)" }}>{value}</span>}
      {onPress && <ChevronRight size={18} style={{ flexShrink: 0, color: "rgba(244,245,247,.46)" } as React.CSSProperties} />}
    </button>
  );
}