import { cn } from "@/utils/cn";
import { Check } from "lucide-react";
import "@/features/ui/ui.css";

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
      {label && <span style={{ fontSize: 15, color: "#F4F5F7" }}>{label}</span>}
    </button>
  );
}