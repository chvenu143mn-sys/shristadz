import { cn } from "@/utils/cn";
import "@/features/ui/ui.css";
import { colors } from "@/design-system";
import { ChevronRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";

type ListRowProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: LucideIcon;
  label: string;
  value?: string;
  chevron?: boolean;
};

export function ListRow({ icon: Icon, label, value, chevron = true, className, ...rest }: ListRowProps) {
  return (
    <button type="button" className={cn("ui-listrow", className)} {...rest}>
      {Icon && (
        <span className="ui-listrow-icon">
          <Icon size={18} />
        </span>
      )}
      <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 15, color: colors.ink }}>{label}</span>
      {value && <span style={{ flexShrink: 0, fontSize: 12, color: "rgba(255,255,255,.48)" }}>{value}</span>}
      {chevron && <ChevronRight size={18} style={{ flexShrink: 0, color: "rgba(255,255,255,.48)" } as React.CSSProperties} />}
    </button>
  );
}