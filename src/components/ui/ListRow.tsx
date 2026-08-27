import { cn } from "@/utils/cn";
import { ChevronRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import "@/features/ui/ui.css";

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
      <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 15, color: "#F4F5F7" }}>{label}</span>
      {value && <span style={{ flexShrink: 0, fontSize: 12, color: "rgba(244,245,247,.46)" }}>{value}</span>}
      {chevron && <ChevronRight size={18} style={{ flexShrink: 0, color: "rgba(244,245,247,.46)" } as React.CSSProperties} />}
    </button>
  );
}