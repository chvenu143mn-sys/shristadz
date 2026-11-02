import { cn } from "@/utils/cn";
import "@/features/ui/ui.css";
import { colors } from "@/design-system";
import { Check } from "lucide-react";

type CheckboxProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: string;
  className?: string;
};

export function Checkbox({ checked, onCheckedChange, label, className }: CheckboxProps) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-label={label} onClick={() => onCheckedChange(!checked)} className={cn("inline-flex items-center gap-2.5", className)} style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
      <span className={cn("ui-checkbox", checked ? "ui-checkbox--on" : "ui-checkbox--off")}>
        <Check size={13} strokeWidth={3} />
      </span>
      {label && <span style={{ fontSize: 15, color: colors.ink }}>{label}</span>}
    </button>
  );
}